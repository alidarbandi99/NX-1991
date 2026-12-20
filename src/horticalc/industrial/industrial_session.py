"""Read-only flow observations, independent of recipe preparation."""
from ..snapshot_identity import snapshot_fingerprint
import json
import os
import threading
from .industrial_measurements import read_instrumentation
from .industrial_modbus import ModbusError, read_budget
from .injection_equipment import plc_sequence_advances
from .injection_feedback import extend_feedback_history
from .volume_session import preview_injection_session
import math
import time
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator

from .industrial_modbus import read_registers
from .injection_control import ModeSettings, process_guard, process_observations
from .injection_equipment import Channel, EquipmentProfile, MeterChannel
from .injection_feedback import _compare
from .injection_observations import CounterCheckpoint, MeterObservation, review_meter_observations


def read_flow_observations(transport, profile, clock=time.time):
    binding = profile.modbus_read
    if binding is None:
        raise ValueError("Explicit Modbus mapping required")
    observations = {}
    for channel, mapping in binding.meters.items():
        started = clock()
        words = read_registers(transport, mapping.function, mapping.address, mapping.quantity)
        value = mapping.decode(words)
        profile.flowmeters[channel].convert(value)
        observations[channel] = MeterObservation(
            sampled_at_s=started, quality="unknown", raw_unit="register", raw=value
        )
    return observations


class _FlowReview(BaseModel):
    """Independent review. Explicit flows, no recipe, no device access."""

    model_config = ConfigDict(extra="forbid")
    profile: EquipmentProfile
    profile_fingerprint: str = Field(pattern=r"^[a-f0-9]{64}$")
    evaluated_at_s: FiniteFloat = Field(ge=0)
    max_sample_age_s: FiniteFloat = Field(gt=0)
    max_channel_skew_s: FiniteFloat | None = Field(default=None, gt=0)
    minimum_main_flow_m3_h: FiniteFloat = Field(gt=0)
    tolerance_percent: FiniteFloat = Field(ge=0, le=100)
    communication_ok: bool = Field(strict=True)
    previous_stop_latched: bool = Field(strict=True)
    samples: dict[MeterChannel, MeterObservation]
    counter_baselines: dict[MeterChannel, CounterCheckpoint] = Field(default_factory=dict)
    previous_counters: dict[MeterChannel, CounterCheckpoint] = Field(default_factory=dict)
    channel_targets_l_per_h: dict[Channel, Annotated[FiniteFloat, Field(gt=0)]]
    mode_settings: ModeSettings = Field(default_factory=ModeSettings)

    @model_validator(mode="after")
    def check_scope(self):
        channels = set(self.channel_targets_l_per_h)
        if not channels or ("direct" in channels and channels != {"direct"}):
            raise ValueError("Declare direct or independent tank channels, not both")
        if set(self.profile.flowmeters) != {"main", *channels}:
            raise ValueError("Profile must match the declared main and delivery channels")
        if not (set(self.samples) | set(self.counter_baselines) | set(self.previous_counters)) <= set(self.profile.flowmeters):
            raise ValueError("Unknown observation channel")
        if self.profile.descriptor()["fingerprint"] != self.profile_fingerprint:
            raise ValueError("Profile fingerprint mismatch")
        if self.mode_settings.channel_targets is not None:
            raise ValueError("Use the explicit channel flow declaration")
        return self


class ObservationReview(_FlowReview):
    @model_validator(mode="after")
    def manual_only(self):
        if self.profile.transport != "manual":
            raise ValueError("Manual observation review does not accept live transports")
        return self

    @property
    def gateway_frame(self):
        return None


def review_manual_observations(settings: ObservationReview) -> dict:
    """Fail closed on invalid evidence; never authorize or dispatch commands."""
    return _review_flows(settings, [])


def _review_flows(settings: _FlowReview, reasons: list[str], *, enforce_flow_match: bool = True) -> dict:
    meters = review_meter_observations(
        settings.profile, settings.samples, settings.evaluated_at_s,
        settings.max_sample_age_s, settings.counter_baselines, settings.previous_counters,
    )
    if not settings.communication_ok:
        reasons.append("communication_lost")
    if settings.previous_stop_latched:
        reasons.append("previous_stop_latched")
    for channel, meter in meters.items():
        if meter["status"] != "valid":
            reasons.append(f"{channel}:{meter['status']}")
        elif meter["counter_status"] not in {"not_declared", "calculated_from_counter"}:
            reasons.append(f"{channel}:{meter['counter_status']}")
    if meters["main"]["status"] == "valid" and meters["main"]["flow_m3_h"] <= settings.minimum_main_flow_m3_h:
        reasons.append("insufficient_main_flow")
    if settings.max_channel_skew_s is not None and all(m["status"] == "valid" for m in meters.values()):
        times = [meter["sampled_at_s"] for meter in meters.values()]
        if max(times) - min(times) > settings.max_channel_skew_s:
            reasons.append("meter_sample_skew_exceeds_declared_limit")
    for channel, target in settings.channel_targets_l_per_h.items():
        calibration = settings.profile.pumps.get(channel)
        if calibration is None:
            reasons.append(f"{channel}:pump_calibration_required")
        elif not calibration.min_flow_l_per_h <= target <= calibration.max_flow_l_per_h:
            reasons.append(f"{channel}:target_outside_calibrated_flow")
    capacity = settings.profile.simultaneous_max_flow_l_per_h
    total_target = sum(settings.channel_targets_l_per_h.values())
    if not math.isfinite(total_target):
        raise ValueError("Nonfinite simultaneous target")
    if capacity is not None and total_target > capacity:
        reasons.append("simultaneous_capacity_exceeded")
    if settings.mode_settings.mode != "proportional" and not settings.mode_settings.industrial_review:
        reasons.append("industrial_review_required_for_mode")
    reasons.extend(process_guard(settings, settings.mode_settings, meters))
    comparisons = []
    if not reasons and "direct" in settings.channel_targets_l_per_h:
        main_check = _compare("main", meters["main"]["flow_m3_h"], settings.channel_targets_l_per_h["direct"], settings.tolerance_percent)
        if main_check["status"] != "within_tolerance" and enforce_flow_match:
            reasons.append("direct_main_flow_mismatch")
    measured_final_flow = None
    if not reasons and all(meter["status"] == "valid" for meter in meters.values()):
        measured_final_flow = meters["main"]["flow_m3_h"] * 1000
        if "direct" not in settings.channel_targets_l_per_h:
            measured_final_flow += sum(meters[channel]["flow_m3_h"] * 1000 for channel in settings.channel_targets_l_per_h)
        if not math.isfinite(measured_final_flow):
            raise ValueError("Nonfinite final flow")
    targets = None
    if not reasons:
        comparisons = [
            _compare(channel, meters[channel]["flow_m3_h"], target, settings.tolerance_percent)
            for channel, target in settings.channel_targets_l_per_h.items()
        ]
        if any(row["status"] != "within_tolerance" for row in comparisons):
            # Flow mismatch is reported always; it blocks only where injection is being applied.
            if enforce_flow_match:
                reasons.append("channel_flow_outside_tolerance")
        else:
            targets = {"final_flow_l_per_h": measured_final_flow,
                       "channel_targets_l_per_h": settings.channel_targets_l_per_h}
    return {
        "mode": settings.mode_settings.mode, "meters": meters, "comparisons": comparisons,
        "targets": targets, "measured_final_flow_l_per_h": measured_final_flow, "stop_reasons": reasons, "stop_required": bool(reasons),
        "stop_latched_preview": bool(reasons), "automatic_restart_allowed": False,
        "authorization": "not_authorized", "hardware_command": False, "live_measurement": False,
        "mode_review": {"mode": settings.mode_settings.mode, "pump_setpoints": {},
                        "process_observations": process_observations(settings),
                        "industrial_readiness": {"execution_authorized": False}},
    }


class LocalInjectionSession:
    """Trusted local host only; the PLC owns the independent real-time safety loop."""

    def __init__(
        self, transport, preparation_fingerprint, profile_fingerprint, *, instrumentation=None, journal=None
    ):
        self.transport = transport
        self.latched = False
        self.preparation_fingerprint = preparation_fingerprint
        self.profile_fingerprint = profile_fingerprint
        self.instrumentation = instrumentation
        self.journal = journal
        self._lock = threading.Lock()
        self._sequences = {}
        self._baseline = {}
        self._previous = {}
        self._policy = None
        self._ec_checkpoint = None
        self._observation_started_at = None
        self._session_policy = None
        self._journal_loaded = False
        self._journal_settings = None
        self._last_observed_at = None
        self._last_report = None
        self._last_cycle_monotonic = None
        self._sample_times = {}
        self._journal_digest = None
        self._terminal_recorded = False

    def _record(self, event):
        if self.journal is not None:
            event = {**event, "previous_record_fingerprint": self._journal_digest}
            digest = snapshot_fingerprint(event)
            with open(self.journal, "a", encoding="utf-8") as stream:
                stream.write(
                    json.dumps({**event, "record_fingerprint": digest}, allow_nan=False, separators=(",", ":")) + "\n"
                )
                stream.flush()
                os.fsync(stream.fileno())
            if self._journal_digest is None and os.name == "posix":
                directory = os.open(os.path.dirname(os.path.abspath(self.journal)), os.O_RDONLY | os.O_DIRECTORY)
                try:
                    os.fsync(directory)
                finally:
                    os.close(directory)
            self._journal_digest = digest

    def _continuity_identity(self, settings):
        return snapshot_fingerprint(
            {
                # Transient stop flags are observations, not a change of session identity.
                "settings": settings.model_copy(
                    update={"communication_ok": True, "previous_stop_latched": False}
                ).model_dump(mode="json"),
                "preparation": self.preparation_fingerprint,
                "instrumentation": self.instrumentation.model_dump(mode="json") if self.instrumentation else None,
            }
        )

    def _restore_continuity(self, settings):
        if self._journal_loaded:
            if self._journal_settings and self._continuity_identity(settings) != self._continuity_identity(self._journal_settings):
                raise ValueError("Session identity changed")
            return
        if self.journal is not None:
            try:
                with open(self.journal, encoding="utf-8") as stream:
                    for line in stream:
                        if not line.endswith("\n"):
                            raise ValueError("Incomplete session journal record; original history retained")
                        self._restore_record(json.loads(line), settings)
            except FileNotFoundError:
                pass
            except (KeyError, TypeError, AttributeError) as exc:
                raise ValueError("Invalid stored session journal; original history retained") from exc
        self._journal_settings = settings.model_copy(deep=True)
        self._journal_loaded = True

    def _restore_record(self, record, settings):
        if not isinstance(record, dict) or record.get("event") != "observed":
            raise ValueError("Session journal cannot be resumed; original history retained")
        if "record_fingerprint" in record:
            digest = record["record_fingerprint"]
            payload = {key: value for key, value in record.items() if key != "record_fingerprint"}
            if (
                payload.get("previous_record_fingerprint") != self._journal_digest
                or snapshot_fingerprint(payload) != digest
            ):
                raise ValueError("Stored journal fingerprint mismatch; original history retained")
        else:
            raise ValueError("Missing stored journal fingerprint; original history retained")
        checkpoint = record["continuity"]
        report = record["report"]
        if (
            checkpoint["identity"] != self._continuity_identity(settings)
            or report["session_id"] != settings.session_id
            or report["equipment_profile_fingerprint"] != self.profile_fingerprint
            or report["stop_required"] is not False
            or report["targets"]["controller_draft"]["preparation_fingerprint"] != self.preparation_fingerprint
        ):
            raise ValueError("Stored session binding differs; original history retained")
        observed_at = report["evaluated_at_s"]
        if (
            type(observed_at) not in (int, float)
            or not math.isfinite(observed_at)
            or observed_at < 0
            or (self._last_observed_at is not None and observed_at < self._last_observed_at)
        ):
            raise ValueError("Invalid journal observation time")
        sequences = checkpoint["sequences"]
        baseline = {
            channel: CounterCheckpoint.model_validate(value) for channel, value in checkpoint["baseline"].items()
        }
        previous = {
            channel: CounterCheckpoint.model_validate(value) for channel, value in checkpoint["previous"].items()
        }
        times = self._restore_times(checkpoint, report, previous)
        self._validate_restored_maps(settings, sequences, times, baseline, previous, observed_at)
        self._baseline = baseline
        self._previous = previous
        self._sequences = sequences
        self._sample_times = times
        if self._observation_started_at is None:
            self._observation_started_at = observed_at
        self._last_observed_at = observed_at
        self._last_report = report
        self._journal_digest = digest

    def _restore_times(self, checkpoint, report, previous):
        if "sample_times" in checkpoint:
            times = checkpoint["sample_times"]
        else:
            times = {
                "flow:" + name: meter["sampled_at_s"]
                for name, meter in report["meters"].items()
                if meter["status"] == "valid"
            }
            times.update(
                {
                    "process:" + name: sensor["sampled_at_s"]
                    for name, sensor in report["mode_review"]["process_observations"].items()
                }
            )
            times.update(
                {
                    "counter:" + name: counter.sampled_at_s
                    for name, counter in previous.items()
                    if counter.sampled_at_s is not None
                }
            )
        for name, meter in report["meters"].items():
            if meter["status"] != "valid" or times.get("flow:" + name) != meter["sampled_at_s"]:
                raise ValueError("Stored flow evidence differs from its report")
            declared = meter.get("counter")
            if (CounterCheckpoint.model_validate(declared) if declared is not None else None) != previous.get(name):
                raise ValueError("Stored counter differs from its report")
        for name, sensor in report["mode_review"]["process_observations"].items():
            if times.get("process:" + name) != sensor["sampled_at_s"]:
                raise ValueError("Stored process time differs from its report")
        return times

    def _validate_restored_maps(self, settings, sequences, times, baseline, previous, observed_at):
        instruments = self.instrumentation
        if instruments is None:
            raise ValueError("Stored live continuity requires declared instrumentation")
        expected = {"flow:" + name for name in instruments.flow_headers}
        expected.update("process:" + name for name in instruments.process_headers)
        if instruments.timestamped:
            expected.update("counter:" + name for name in instruments.counters)
        if (
            set(sequences) != expected
            or set(times) != expected
            or any(type(value) is not int or not 0 <= value <= 65535 for value in sequences.values())
        ):
            raise ValueError("Stored sensor mapping or sequence is invalid")
        if any(
            type(value) not in (int, float)
            or not math.isfinite(value)
            or not 0 <= observed_at - value <= settings.max_sample_age_s
            or (key in self._sample_times and value <= self._sample_times[key])
            for key, value in times.items()
        ):
            raise ValueError("Stored sensor time is invalid")
        if any(
            key in self._sequences
            and not plc_sequence_advances(
                self._sequences[key], value, self._sample_times[key], times[key], instruments.sequence_wrap
            )
            for key, value in sequences.items()
        ):
            raise ValueError("Stored sensor sequence is not increasing")
        self._validate_restored_counters(instruments, baseline, previous, times, sequences)

    def _validate_restored_counters(self, instruments, baseline, previous, times, sequences):
        if set(baseline) != set(previous) or set(previous) != set(instruments.counters):
            raise ValueError("Stored counter mapping differs")
        if self._last_observed_at is None and baseline != previous:
            raise ValueError("Initial counter baseline differs from first observation")
        if self._last_observed_at is not None and baseline != self._baseline:
            raise ValueError("Stored irrigation baseline changed")
        for name, current in previous.items():
            start = baseline[name]
            before = self._previous.get(name, start)
            if not start.epoch == before.epoch == current.epoch or not start.count <= before.count <= current.count:
                raise ValueError("Stored counter continuity is invalid")
            if instruments.timestamped:
                key = "counter:" + name
                if (
                    current.quality != "good"
                    or current.event != "normal"
                    or current.sequence != sequences[key]
                    or current.sampled_at_s != times[key]
                    or start.quality != "good"
                    or start.event != "normal"
                    or start.sequence is None
                    or start.sampled_at_s is None
                    or start.sampled_at_s > current.sampled_at_s
                ):
                    raise ValueError("Stored independent counter evidence is invalid")

    def record_interruption(self, settings, error):
        """Persist a terminal observation failure only in a verified journal scope."""
        if self._terminal_recorded:
            return
        self.latched = True
        self._restore_continuity(settings)
        if self._journal_settings is not None:
            settings = self._journal_settings
        wall_at = time.time()
        ordered_at = max(wall_at, self._last_observed_at if self._last_observed_at is not None else 0)
        self._record(
            {
                "event": "observation_interrupted",
                "session_id": settings.session_id,
                "evaluated_at_s": ordered_at,
                "interruption_wall_at_s": wall_at,
                "interruption_clock_regressed": wall_at < ordered_at,
                "preparation_fingerprint": self.preparation_fingerprint,
                "profile_fingerprint": self.profile_fingerprint,
                "last_verified_observed_at_s": self._last_observed_at,
                "last_verified_volumes": self._last_report["feedback"]["session_volumes"] if self._last_report else {},
                "failure": type(error).__name__,
                "detail": str(error),
                "hardware_command": False,
                "automatic_restart_allowed": False,
            }
        )
        self._terminal_recorded = True

    def _measure(self, settings, approved):
        mode = settings.mode_settings
        if self.instrumentation is None:
            if approved or mode.industrial_review or mode.require_dual_ec or mode.mode != "proportional":
                raise ValueError("Dispatch requires explicit PLC instrumentation")
            return read_flow_observations(self.transport, settings.profile), mode, {}
        if any(
            getattr(mode, name + "_reading") is not None
            for name in ("ec", "ec_inlet", "ph", "ph_inlet", "pressure", "level", "temperature", "temperature_inlet")
        ):
            raise ValueError("Live process measurements cannot be supplied by the caller")
        samples, process, sequences = read_instrumentation(
            self.transport,
            settings.profile,
            self.instrumentation,
            self._sequences,
            previous_times=self._sample_times,
            max_age=settings.max_sample_age_s,
        )
        if approved and (
            mode.pressure_limit is None
            or mode.level_limit is None
            or not {"pressure_reading", "level_reading"} <= set(process)
        ):
            raise ValueError("Live dispatch requires pressure and level interlocks and valid measurements")
        if (mode.require_dual_ec or mode.industrial_review) and (
            not self.instrumentation.timestamped or not {"ec_reading", "ec_inlet_reading"} <= set(process)
        ):
            raise ValueError("Dual EC requires two independently timestamped PLC measurements")
        if mode.industrial_review and not {"ph_reading", "ph_inlet_reading"} <= set(process):
            raise ValueError("Industrial review requires two independently timestamped pH measurements")
        if approved and any(sample.counter is None for sample in samples.values()):
            raise ValueError("Live dispatch requires cumulative counters for all measured channels")
        return samples, mode.model_copy(update=process), sequences

    def _policy_mode(self, mode, now):
        correction = mode.ec_adjustment
        policy = mode.model_dump(
            exclude={
                "ec_reading",
                "ec_inlet_reading",
                "ph_reading",
                "ph_inlet_reading",
                "pressure_reading",
                "level_reading",
                "temperature_reading",
                "temperature_inlet_reading",
            }
        )
        if correction is not None:
            policy["ec_adjustment"] = correction.model_dump(exclude={"previous_multiplier", "last_change_at_s"})
        if self._policy is None:
            self._policy = policy
        elif policy != self._policy:
            raise ValueError("Live mode or approved policy changed; explicit new session required")
        if correction is not None:
            if self._observation_started_at is None:
                self._observation_started_at = now
            previous, changed = self._ec_checkpoint or (1.0, self._observation_started_at)
            correction = correction.model_copy(update={"previous_multiplier": previous, "last_change_at_s": changed})
            mode = mode.model_copy(update={"ec_adjustment": correction})
        return mode

    def step(self, plan, settings, *, local_operator_approved=False):
        with self._lock:
            if self.latched:
                raise ValueError("Local session is latched; operator intervention required")
            try:
                if local_operator_approved:
                    raise ValueError(
                        "Wired session is observation-only until independent PLC command safety acceptance"
                    )
                return self._step(plan, settings, local_operator_approved)
            except (Exception, KeyboardInterrupt) as exc:
                # Even an unexpected software fault must fail closed at the session boundary.
                self.latched = True
                if self._journal_loaded and not local_operator_approved:
                    self.record_interruption(settings, exc)
                raise

    def _step(self, plan, settings, approved):
        if self.journal is None:
            raise ValueError("Observation requires a durable journal")
        if snapshot_fingerprint(plan) != self.preparation_fingerprint:
            raise ValueError("Approved preparation fingerprint changed")
        if (
            settings.profile.descriptor()["fingerprint"] != self.profile_fingerprint
            or settings.profile_fingerprint != self.profile_fingerprint
            or settings.gateway_frame is not None
            or settings.samples
            or settings.counter_baselines
            or settings.previous_counters
        ):
            raise ValueError("Live step requires matching local Modbus profile and no supplied observations")
        # Verify the journal scope before recording any bound session fault.
        # A foreign profile or damaged journal must never receive new records.
        self._restore_continuity(settings)
        if not settings.communication_ok or settings.previous_stop_latched:
            raise ValueError("Local session has lost communication or is stopped")
        binding = settings.profile.modbus_read
        if binding is None or getattr(self.transport, "unit_id", None) != binding.unit_id:
            raise ValueError("Transport unit differs from approved profile")
        endpoint = settings.profile.wired_endpoint
        if endpoint is None or not endpoint.matches_transport(self.transport):
            raise ValueError("Transport endpoint differs from approved profile")
        policy = (
            settings.session_id,
            settings.max_sample_age_s,
            settings.max_channel_skew_s,
            settings.max_observation_gap_s,
            settings.minimum_main_flow_m3_h,
            settings.tolerance_percent,
            settings.main_flow_basis,
            settings.simultaneous_max_flow_l_per_h,
            {key: value.model_dump() for key, value in settings.pumps.items()},
        )
        if self._session_policy is None:
            self._session_policy = policy
        elif self._session_policy != policy:
            raise ValueError("Approved session configuration changed")
        if settings.panel_intent is not None or settings.panel_receipt_reference is not None:
            raise ValueError("Panel request preparation and receipt review are not wired session settings")
        self._check_observation_watchdog(settings)
        # Finish the complete scan deadline check before publishing any observation.
        with read_budget(self.transport, settings.max_sample_age_s):
            samples, mode, sequences = self._measure(settings, approved)
        self._check_observation_watchdog(settings)
        now = time.time()
        times = {"flow:" + name: sample.sampled_at_s for name, sample in samples.items()}
        times.update(
            {
                "process:" + name: reading.sampled_at_s
                for name in (
                    "ec",
                    "ec_inlet",
                    "ph",
                    "ph_inlet",
                    "pressure",
                    "level",
                    "temperature",
                    "temperature_inlet",
                )
                if (reading := getattr(mode, name + "_reading")) is not None
            }
        )
        times.update(
            {
                "counter:" + name: sample.counter.sampled_at_s
                for name, sample in samples.items()
                if sample.counter is not None and sample.counter.sampled_at_s is not None
            }
        )
        if self._last_observed_at is not None and now < self._last_observed_at:
            raise ModbusError("Runtime clock moved backwards; session continuity unavailable")
        if any(
            not 0 <= now - value <= settings.max_sample_age_s
            or (key in self._sample_times and value <= self._sample_times[key])
            for key, value in times.items()
        ):
            raise ModbusError("Stale, future or non-increasing session sensor time")
        mode = self._policy_mode(mode, now)
        counters = {channel: sample.counter for channel, sample in samples.items() if sample.counter is not None}
        baseline = self._baseline or counters
        previous = self._previous or counters
        current = settings.model_copy(
            update={
                "samples": samples,
                "mode_settings": mode,
                "evaluated_at_s": now,
                "communication_ok": True,
                "counter_baselines": baseline,
                "previous_counters": previous,
            }
        )
        report = preview_injection_session(plan, current)
        feedback_gap = min(settings.max_sample_age_s, settings.max_observation_gap_s or settings.max_sample_age_s)
        extend_feedback_history(report, self._last_report, feedback_gap)
        targets = report["targets"]
        if report["stop_required"] or targets is None:
            self._record(
                {
                    "event": "stop_required",
                    "session_id": settings.session_id,
                    "evaluated_at_s": now,
                    "preparation_fingerprint": self.preparation_fingerprint,
                    "profile_fingerprint": self.profile_fingerprint,
                    "last_verified_observed_at_s": self._last_observed_at,
                    "report": report,
                }
            )
            self._terminal_recorded = True
            raise ModbusError("Live observations or preparation require stop")
        if targets["controller_draft"]["preparation_fingerprint"] != self.preparation_fingerprint:
            raise ValueError("Approved preparation fingerprint changed")
        output = {
            "report": report,
            "live_observations": True,
            "dispatch": None,
        }
        self._check_observation_watchdog(settings)
        completed_at = time.time()
        if any(not 0 <= completed_at - value <= settings.max_sample_age_s for value in times.values()):
            raise ModbusError("Measurements expired before observation record")
        self._record(
            {
                "event": "observed",
                "session_id": settings.session_id,
                "evaluated_at_s": now,
                "preparation_fingerprint": self.preparation_fingerprint,
                "profile_fingerprint": self.profile_fingerprint,
                "volume_record": {
                    "source": "local_plc_counter",
                    "main_flow_basis": settings.main_flow_basis,
                    "channels": report["feedback"]["session_volumes"],
                    "product_amounts_calculated": report["session_material_amounts"],
                },
                "report": report,

                "continuity": {
                    "identity": self._continuity_identity(settings),
                    "baseline": {key: value.model_dump(mode="json") for key, value in baseline.items()},
                    "previous": {key: value.model_dump(mode="json") for key, value in (previous | counters).items()},
                    "sequences": self._sequences | sequences,
                    "sample_times": times,
                },
            }
        )
        self._last_observed_at = now
        self._last_cycle_monotonic = time.monotonic()
        self._last_report = report
        self._sample_times = times
        self._baseline = baseline
        self._previous = previous | counters
        self._sequences.update(sequences)
        return output

    def _check_observation_watchdog(self, settings):
        maximum = settings.max_observation_gap_s or settings.max_sample_age_s
        if self._last_observed_at is None:
            return
        wall_gap = time.time() - self._last_observed_at
        monotonic_gap = (
            time.monotonic() - self._last_cycle_monotonic if self._last_cycle_monotonic is not None else wall_gap
        )
        if not 0 <= wall_gap <= maximum or not 0 <= monotonic_gap <= maximum:
            raise ModbusError("Observation watchdog expired; a new local session is required")

