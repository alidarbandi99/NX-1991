"""Bounded, deterministic multi-step simulation using the existing injection preview."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator

from ..snapshot_identity import snapshot_fingerprint
from .volume_modes import ReviewMode as ModeSettings
from .injection_equipment import MeterChannel
from .injection_feedback import extend_feedback_history
from .injection_gateway import Fingerprint, GatewayCheckpoint, GatewayFrame, GatewayProof
from .injection_observations import MeterObservation
from .volume_session import SessionPreviewSettings, preview_injection_session


class SimulatedAcknowledgement(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sequence: int = Field(ge=1)
    fingerprint: Fingerprint
    status: Literal["accepted", "rejected"]
    acknowledged_at_s: FiniteFloat = Field(ge=0)


class TraceStep(BaseModel):
    model_config = ConfigDict(extra="forbid")
    evaluated_at_s: FiniteFloat = Field(ge=0)
    communication_ok: bool = Field(strict=True)
    emergency_stop: bool = Field(default=False, strict=True)
    samples: dict[MeterChannel, MeterObservation] = Field(default_factory=dict, max_length=14)
    gateway_frame: GatewayFrame | None = None
    gateway_proof: GatewayProof | None = None
    mode_readings: ModeSettings | None = None
    acknowledgement: SimulatedAcknowledgement | None = None

    @model_validator(mode="after")
    def check_source(self):
        if self.samples and self.gateway_frame is not None:
            raise ValueError("Choose one observation source")
        if self.gateway_proof is not None and self.gateway_frame is None:
            raise ValueError("Gateway proof requires a gateway frame")
        return self


class SessionTraceSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    initial: SessionPreviewSettings
    max_step_gap_s: FiniteFloat = Field(gt=0)
    acknowledgement_timeout_s: FiniteFloat = Field(gt=0)
    steps: list[TraceStep] = Field(default_factory=list, max_length=100)


def _policy(mode):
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
    if mode.ec_adjustment is not None:
        policy["ec_adjustment"] = mode.ec_adjustment.model_dump(exclude={"previous_multiplier", "last_change_at_s"})
    return policy


def _ec_checkpoint(mode):
    adjustment = mode.ec_adjustment
    return (adjustment.previous_multiplier, adjustment.last_change_at_s) if adjustment is not None else None


def _trace_stopped(report):
    return report["stop_latched_preview"]


def _proposal(report, sequence):
    if report["stop_required"] or report["targets"] is None:
        return None
    curves = report["mode_review"]["pump_setpoints"]
    channels = {row["channel_id"] for row in report["targets"]["channels"]}
    if not channels or set(curves) != channels:
        return None
    body = {
        "schema_version": 1,
        "sequence": sequence,
        "session_id": report["session_id"],
        "issued_at_s": report["evaluated_at_s"],
        "profile_fingerprint": report["equipment_profile_fingerprint"],
        "draft_fingerprint": report["targets"]["controller_draft"]["draft_fingerprint"],
        "setpoint_estimates": curves,
        "hardware_command": False,
        "authorization": "not_authorized",
    }
    adjustment = report["mode_review"]["ec_adjustment"]
    if adjustment is not None:
        body["ec_multiplier_candidate"] = adjustment["multiplier"]
    return {**body, "fingerprint": snapshot_fingerprint(body)}


def _acknowledgement(pending, acknowledgement, now, timeout):
    if pending is None:
        return ("unexpected_acknowledgement" if acknowledgement is not None else "none"), None
    if acknowledgement is None:
        if now - pending["issued_at_s"] >= timeout:
            return "acknowledgement_timeout", None
        return "pending", pending
    if (
        acknowledgement.sequence != pending["sequence"]
        or acknowledgement.fingerprint != pending["fingerprint"]
        or not pending["issued_at_s"] <= acknowledgement.acknowledged_at_s <= now
        or now - pending["issued_at_s"] >= timeout
    ):
        return "acknowledgement_mismatch_or_expired", None
    return ("acknowledged" if acknowledgement.status == "accepted" else "acknowledgement_rejected"), None


def _observations(settings):
    return settings.gateway_frame.samples if settings.gateway_frame is not None else settings.samples


def _observation_reasons(previous, observed):
    reasons = []
    for channel, sample in observed.items():
        before = previous.get(channel)
        if before is None:
            continue
        if sample.sampled_at_s < before.sampled_at_s:
            reasons.append(f"{channel}:trace_sample_time_regressed")
        elif sample.sampled_at_s == before.sampled_at_s and sample != before:
            reasons.append(f"{channel}:trace_sample_changed_at_same_time")
    return reasons


def _checkpoints(settings, report):
    if settings.gateway_frame is not None:
        if not report["gateway_review"]["accepted"]:
            return {}, settings.gateway_previous
        samples = settings.gateway_frame.samples
        gateway = GatewayCheckpoint.model_validate(report["gateway_review"]["checkpoint"])
    else:
        samples = settings.samples
        gateway = settings.gateway_previous
    meters = dict(report["meters"])
    counters = {
        channel: sample.counter
        for channel, sample in samples.items()
        if sample.counter is not None and meters.get(channel, {}).get("counter_status") == "calculated_from_counter"
    }
    return counters, gateway


def _apply_stop(report, reasons):
    if reasons:
        report["stop_reasons"] = list(dict.fromkeys([*report["stop_reasons"], *reasons]))
        report["stop_required"] = True
        report["stop_latched_preview"] = True
        report["safety_review"]["host_observation_stop_required"] = True
        if report["targets"] is not None:
            report["diagnostic_targets"] = report["targets"]
        report["targets"] = None
        report["proportional_contract"] = None
        report["comparisons"] = []
        report["mode_review"]["pump_setpoints"] = {}
        report["mode_review"]["effective_flow_targets_l_per_h"] = {}
        report["mode_review"]["ec_adjustment"] = None
        report["mode_review"]["automatic_correction_allowed"] = False
        report["mode_review"]["setpoint_review"]["status"] = "blocked"
        readiness = report["mode_review"].get("industrial_readiness")
        if readiness is not None:
            readiness.update(status="blocked", reasons=list(report["stop_reasons"]))
        report["feedback"].update(
            channels={},
            status="unavailable",
            main_flow_m3_h=None,
            preparation_fingerprint=None,
            consecutive_within_tolerance_samples=0,
            observed_within_tolerance_duration_s=0.0,
        )


def _invalidate_trace_volumes(report, invalid_context, invalid_channels):
    # A broken trace cannot recover verified cumulative delivery merely because
    # a later sample is plausible. Keep independent channels diagnostic.
    for channel, volume in report["feedback"]["session_volumes"].items():
        if not invalid_context and channel not in invalid_channels:
            continue
        status = "trace_observation_context_invalid"
        volume.update(volume_m3=None, counter_status=status)
        volume.pop("remaining_inventory_liters", None)
        volume.pop("inventory_shortfall_liters", None)
        report["meters"][channel].update(counter_volume_m3=None, session_volume_m3=None, counter_status=status)
        if channel in report["session_material_amounts"]:
            report["session_material_amounts"][channel] = {"status": status, "materials": []}


def preview_session_trace(plan, settings: SessionTraceSettings):
    current = settings.initial
    first = preview_injection_session(plan, current)
    invalid_context = not current.communication_ok or (
        current.gateway_frame is not None and not (first.get("gateway_review") or {}).get("accepted")
    )
    if invalid_context:
        _invalidate_trace_volumes(first, True, set())
    pending = _proposal(first, 1)
    sequence = 1 if pending else 0
    history = [{"index": 0, "report": first, "proposal": pending, "acknowledgement": "none"}]
    latched = _trace_stopped(first)
    counters, gateway = _checkpoints(current, first)
    baseline = current.counter_baselines
    previous = {**current.previous_counters, **counters}
    observations = dict(_observations(current))
    process_history = dict(current.gateway_frame.process) if current.gateway_frame else {}
    process_names = ("ec", "ec_inlet", "ph", "ph_inlet", "pressure", "level", "temperature", "temperature_inlet")
    process_history.update(
        {
            name: reading
            for name in process_names
            if (reading := getattr(current.mode_settings, name + "_reading")) is not None
        }
    )
    gateway_source = current.gateway_frame is not None
    initial_ec_checkpoint = _ec_checkpoint(current.mode_settings)
    ec_checkpoint = initial_ec_checkpoint
    # Trace inputs cannot replace session identity, baseline, profile, source or safety policy.
    maximum_gap = settings.max_step_gap_s
    if current.max_observation_gap_s is not None:
        maximum_gap = min(maximum_gap, current.max_observation_gap_s)
    invalid_channels = set()
    for index, step in enumerate(settings.steps, start=1):
        reasons = []
        gap = step.evaluated_at_s - current.evaluated_at_s
        if gap <= 0 or gap > maximum_gap:
            reasons.append("trace_watchdog_or_time_order")
        if step.emergency_stop:
            reasons.append("simulated_emergency_stop")
        if (step.gateway_frame is not None) != gateway_source:
            reasons.append("trace_observation_source_changed")
        reasons.extend(_observation_reasons(observations, _observations(step)))
        issued = pending
        ack_status, pending = _acknowledgement(
            pending, step.acknowledgement, step.evaluated_at_s, settings.acknowledgement_timeout_s
        )
        if ack_status not in ("none", "pending", "acknowledged"):
            reasons.append(ack_status)
        if (
            ack_status == "acknowledged"
            and not latched
            and not reasons
            and ec_checkpoint is not None
            and "ec_multiplier_candidate" in issued
            and issued["ec_multiplier_candidate"] != ec_checkpoint[0]
        ):
            # Only a verified simulated ACK can advance the simulated correction checkpoint.
            # Use receipt time, never an earlier unverified physical mixing start.
            ec_checkpoint = (issued["ec_multiplier_candidate"], step.evaluated_at_s)
        mode = step.mode_readings if step.mode_readings is not None else current.mode_settings
        if _policy(mode) != _policy(settings.initial.mode_settings) or (
            step.mode_readings is not None and _ec_checkpoint(mode) != initial_ec_checkpoint
        ):
            reasons.append("trace_mode_or_limits_changed")
            mode = settings.initial.mode_settings
        if ec_checkpoint is not None:
            mode = mode.model_copy(
                update={
                    "ec_adjustment": mode.ec_adjustment.model_copy(
                        update={"previous_multiplier": ec_checkpoint[0], "last_change_at_s": ec_checkpoint[1]}
                    )
                }
            )
        process = dict(step.gateway_frame.process) if step.gateway_frame else {}
        process.update(
            {name: reading for name in process_names if (reading := getattr(mode, name + "_reading")) is not None}
        )
        reasons.extend(_observation_reasons(process_history, process))
        current = current.model_copy(
            update={
                "evaluated_at_s": step.evaluated_at_s,
                "communication_ok": step.communication_ok,
                "previous_stop_latched": latched or bool(reasons),
                "samples": step.samples,
                "gateway_frame": step.gateway_frame,
                "gateway_proof": step.gateway_proof,
                "gateway_previous": gateway if step.gateway_frame is not None else None,
                "counter_baselines": baseline,
                "previous_counters": previous,
                "mode_settings": mode,
            }
        )
        report = preview_injection_session(plan, current)
        _apply_stop(report, reasons)
        invalid_context = invalid_context or any(
            reason in {"trace_watchdog_or_time_order", "trace_observation_source_changed"} for reason in reasons
        )
        if not step.communication_ok or (gateway_source and not (report.get("gateway_review") or {}).get("accepted")):
            invalid_context = True
        invalid_channels.update(
            reason.split(":", 1)[0]
            for reason in reasons
            if reason.endswith((":trace_sample_time_regressed", ":trace_sample_changed_at_same_time"))
        )
        _invalidate_trace_volumes(report, invalid_context, invalid_channels)
        extend_feedback_history(report, history[-1]["report"], maximum_gap)
        latched = latched or _trace_stopped(report)
        counters, new_gateway = _checkpoints(current, report)
        if not latched:
            process_history.update(process)
            observations.update(_observations(current))
            previous.update(counters)
            if new_gateway is not None:
                gateway = new_gateway
        proposal = None
        if latched:
            pending = None
        elif pending is None:
            proposal = _proposal(report, sequence + 1)
            if proposal is not None:
                sequence += 1
                pending = proposal
        history.append({"index": index, "report": report, "proposal": proposal, "acknowledgement": ack_status})
    return {
        "schema_version": 1,
        "session_id": settings.initial.session_id,
        "source": "bounded_software_simulation",
        "history": history,
        "stop_latched": latched,
        "pending_proposal": pending,
        "live_measurement": False,
        "hardware_command": False,
        "automatic_restart_allowed": False,
        "authorization": "not_authorized",
    }
