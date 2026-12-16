"""Shared read-only wired monitoring and exclusive connection ownership.

The API and local runner use the same lock, declared mappings, evidence and
transport. This module never imports the API or grants physical authorization.
"""

import os
import tempfile
import threading
import time
from contextlib import ExitStack, contextmanager
from pathlib import Path
from types import SimpleNamespace
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator

from .industrial_measurements import read_instrumentation
from .industrial_modbus import ModbusRTU, read_budget
from .industrial_session import read_flow_observations
from .injection_acid_review import acid_sensor_evidence
from .injection_control import ModeSettings, process_observations
from .injection_equipment import EquipmentProfile, MeterChannel, RTUEndpoint, TCPEndpoint
from .injection_gateway import Fingerprint
from .injection_observations import CounterCheckpoint, review_meter_observations
from ..paths import user_dir

_wired_lock = threading.Lock()


@contextmanager
def wired_exclusive(*, directory_provider=None):
    """One wired owner across threads and processes of this installation."""
    if not _wired_lock.acquire(blocking=False):
        raise ValueError("Another industrial connection is active")
    try:
        folder = (directory_provider or user_dir)()
        folder.mkdir(parents=True, exist_ok=True)
        with (folder / "industrial.connection.lock").open("a+b") as lock:
            lock.seek(0, os.SEEK_END)
            if lock.tell() == 0:
                lock.write(b"0")
                lock.flush()
            lock.seek(0)
            if os.name == "nt":
                import msvcrt

                try:
                    msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                except OSError as exc:
                    raise ValueError("Another industrial connection is active") from exc
                try:
                    yield
                finally:
                    lock.seek(0)
                    msvcrt.locking(lock.fileno(), msvcrt.LK_UNLCK, 1)
            elif os.name == "posix":
                import fcntl

                try:
                    fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                except OSError as exc:
                    raise ValueError("Another industrial connection is active") from exc
                try:
                    yield
                finally:
                    fcntl.flock(lock.fileno(), fcntl.LOCK_UN)
            else:
                raise ValueError("Local industrial locking is unavailable")
    finally:
        _wired_lock.release()


@contextmanager
def local_transport(endpoint, *, on_open_error=None, directory_provider=None):
    with wired_exclusive(directory_provider=directory_provider), ExitStack() as stack:
        try:
            if isinstance(endpoint, RTUEndpoint):
                stream = stack.enter_context(endpoint.open())
                transport = ModbusRTU(stream, endpoint.unit_id)
            else:
                transport = endpoint.open()
        except (OSError, ValueError, OverflowError) as exc:
            if on_open_error is not None:
                on_open_error(exc)
            raise
        yield transport


def _endpoint_matches(profile, endpoint):
    transport = "modbus_rtu" if isinstance(endpoint, RTUEndpoint) else "modbus_tcp"
    binding = profile.modbus_read
    return profile.transport == transport and binding is not None and binding.unit_id == endpoint.unit_id


class ConnectionProbeConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")
    schema_version: Literal[1]
    profile: EquipmentProfile
    tcp: TCPEndpoint | None = None
    rtu: RTUEndpoint | None = None
    scan_timeout_s: FiniteFloat = Field(default=15, gt=0, le=60)

    @model_validator(mode="after")
    def matching_endpoint(self):
        if (self.tcp is None) == (self.rtu is None):
            raise ValueError("Exactly one local wired endpoint is required")
        endpoint = self.tcp if self.tcp is not None else self.rtu
        if not _endpoint_matches(self.profile, endpoint):
            raise ValueError("Endpoint must match explicit profile transport and unit")
        return self


def probe_connection(config: ConnectionProbeConfig, *, directory_provider=None) -> dict:
    """Read declared meter registers only; a connection test is not a safety or actuator test."""
    endpoint = config.rtu if config.rtu is not None else config.tcp
    with (
        local_transport(endpoint, directory_provider=directory_provider) as transport,
        read_budget(transport, config.scan_timeout_s),
    ):
        observations = read_flow_observations(transport, config.profile)
    bound_profile = config.profile
    if bound_profile.wired_endpoint != endpoint:
        values = bound_profile.model_dump()
        values.update(wired_endpoint=endpoint.model_dump(), revision=bound_profile.revision + 1)
        bound_profile = EquipmentProfile.model_validate(values)
    meters = {
        channel: {
            "raw": sample.raw,
            "quality": sample.quality,
            "request_started_at_s": sample.sampled_at_s,
            "flow_m3_h": config.profile.flowmeters[channel].convert(sample.raw)["flow_m3_h"],
        }
        for channel, sample in observations.items()
    }
    return {
        "status": "registers_read",
        "evidence_scope": "register_read_only",
        "physical_approval": False,
        "plc_hardware_identity_verified": False,
        "profile_fingerprint": config.profile.descriptor()["fingerprint"],
        "bound_equipment": bound_profile.descriptor(),
        "transport": config.profile.transport,
        "meters": meters,
        "sensor_quality_verified": False,
        "hardware_command": False,
        "authorization": "not_authorized",
    }


class WiredMonitorRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    profile: EquipmentProfile
    max_sample_age_s: FiniteFloat = Field(gt=0, le=60)

    @model_validator(mode="after")
    def check_monitor(self):
        if self.profile.wired_endpoint is None or self.profile.live_instrumentation is None:
            raise ValueError("A bound wired profile and declared instrumentation are required")
        if "main" not in self.profile.flowmeters:
            raise ValueError("Main flowmeter is required")
        return self


class WiredMonitorState(BaseModel):
    model_config = ConfigDict(extra="forbid")
    schema_version: Literal[1] = 1
    fingerprint: Fingerprint
    sequences: dict[str, Annotated[int, Field(ge=0, le=65535)]] = Field(max_length=33)
    sample_times: dict[str, FiniteFloat] = Field(max_length=33)
    baseline: dict[MeterChannel, CounterCheckpoint] = Field(default_factory=dict, max_length=14)
    previous: dict[MeterChannel, CounterCheckpoint] = Field(default_factory=dict, max_length=14)
    blocked_counters: list[MeterChannel] = Field(default_factory=list, max_length=14)


def _write_monitor_state(path, state):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(state.model_dump_json())
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def _validate_monitor_counter_history(state, instruments):
    """Check stored unblocked counter checkpoints against their recorded evidence."""
    blocked = set(state.blocked_counters)
    for name in set(instruments.counters) - blocked:
        start = state.baseline.get(name)
        previous = state.previous.get(name)
        key = "counter:" + name
        if start is None:
            if key in state.sequences:
                raise ValueError("Stored counter checkpoint missing; history retained")
            continue
        if previous is None or start.epoch != previous.epoch or start.count > previous.count:
            raise ValueError("Stored counter continuity is invalid; history retained")
        if instruments.timestamped and (
            start.quality != "good"
            or start.event != "normal"
            or start.sequence is None
            or start.sampled_at_s is None
            or previous.quality != "good"
            or previous.event != "normal"
            or previous.sequence is None
            or previous.sampled_at_s is None
            or start.sampled_at_s > previous.sampled_at_s
            or (start.sampled_at_s == previous.sampled_at_s and start != previous)
            or previous.sequence != state.sequences.get(key)
            or previous.sampled_at_s != state.sample_times.get(key)
        ):
            raise ValueError("Stored counter evidence differs from checkpoint; history retained")


def read_wired_monitor(config: WiredMonitorRequest, *, directory_provider=None) -> dict:
    """A bounded, local read of the declared meters, independent of any recipe."""
    profile = config.profile
    instruments = profile.live_instrumentation
    fingerprint = profile.descriptor()["fingerprint"]
    path = (directory_provider or user_dir)() / "wired_observations" / (fingerprint + ".json")
    with (
        local_transport(profile.wired_endpoint, directory_provider=directory_provider) as transport,
        read_budget(transport, config.max_sample_age_s),
    ):
        try:
            state = WiredMonitorState.model_validate_json(path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            state = WiredMonitorState(fingerprint=fingerprint, sequences={}, sample_times={})
        if state.fingerprint != fingerprint:
            raise ValueError("Stored monitoring profile differs; history retained")
        declared_counters = set(instruments.counters)
        declared_keys = {"flow:" + name for name in instruments.flow_headers}
        declared_keys.update("process:" + name for name in instruments.process_headers)
        if instruments.timestamped:
            declared_keys.update("counter:" + name for name in declared_counters)
        if (
            set(state.sequences) != set(state.sample_times)
            or not set(state.sequences) <= declared_keys
            or any(value < 0 for value in state.sample_times.values())
        ):
            raise ValueError("Invalid stored sensor mapping; history retained")
        if (
            set(state.baseline) != set(state.previous)
            or not set(state.previous) <= declared_counters
            or not set(state.blocked_counters) <= declared_counters
        ):
            raise ValueError("Invalid stored counter mapping; history retained")
        _validate_monitor_counter_history(state, instruments)
        faults = {}
        samples, process, sequences = read_instrumentation(
            transport,
            profile,
            instruments,
            state.sequences,
            previous_times=state.sample_times,
            max_age=config.max_sample_age_s,
            faults=faults,
        )
        now = time.time()
        times = {"flow:" + name: sample.sampled_at_s for name, sample in samples.items()}
        times.update(
            {"process:" + name.removesuffix("_reading"): sample.sampled_at_s for name, sample in process.items()}
        )
        times.update(
            {
                "counter:" + name: sample.counter.sampled_at_s
                for name, sample in samples.items()
                if sample.counter is not None and sample.counter.sampled_at_s is not None
            }
        )
        stale = {
            key
            for key, value in times.items()
            if not 0 <= now - value <= config.max_sample_age_s
            or (key in state.sample_times and value <= state.sample_times[key])
        }
        for key in stale:
            kind, name = key.split(":", 1)
            faults[key] = "Observation expired or became non-increasing before cycle completion"
            if kind == "flow":
                samples.pop(name, None)
                if "counter:" + name in times:
                    faults["counter:" + name] = "Counter flow evidence unavailable"
                    times.pop("counter:" + name, None)
                    sequences.pop("counter:" + name, None)
            elif kind == "counter" and name in samples:
                samples[name] = samples[name].model_copy(update={"counter": None})
            elif kind == "process":
                process.pop(name + "_reading", None)
            times.pop(key, None)
            sequences.pop(key, None)
        baseline = dict(state.baseline)
        previous = dict(state.previous)
        blocked = set(state.blocked_counters)
        blocked.update(name for name in declared_counters if "counter:" + name in faults or "flow:" + name in faults)
        counters = {name: sample.counter for name, sample in samples.items() if sample.counter is not None}
        for name, counter in counters.items():
            baseline.setdefault(name, counter)
            previous.setdefault(name, counter)
        meters = review_meter_observations(profile, samples, now, config.max_sample_age_s, baseline, previous)
        for name, meter in meters.items():
            if "flow:" + name in faults:
                meter.update(status="sensor_evidence_invalid", quality="fault")
            if "counter:" + name in faults:
                meter.update(counter_status="counter_evidence_invalid")
            if name in declared_counters and meter["counter_status"] != "calculated_from_counter":
                blocked.add(name)
            if name in blocked:
                meter.update(counter_volume_m3=None, session_volume_m3=None)
                if meter["counter_status"] in ("calculated_from_counter", "not_declared"):
                    meter["counter_status"] = "counter_discontinuity"
            elif meter["counter_status"] == "calculated_from_counter":
                previous[name] = counters[name]
        context = SimpleNamespace(
            mode_settings=ModeSettings(**process),
            evaluated_at_s=now,
            max_sample_age_s=config.max_sample_age_s,
        )
        sensors = process_observations(context)
        units = {
            "pressure": "bar",
            "level": "L",
            "ec": "mS/cm",
            "ec_inlet": "mS/cm",
            "ph": "pH",
            "ph_inlet": "pH",
            "temperature": "°C",
            "temperature_inlet": "°C",
        }
        for name in instruments.process:
            if "process:" + name in faults:
                # Preserve the specific rejected calibration fault for every
                # downstream diagnostic without treating it as a valid sample.
                fault = faults["process:" + name]
                status = (
                    "outside_declared_calibration"
                    if fault.startswith("Outside declared sensor calibration")
                    else "sensor_evidence_invalid"
                )
                sensors[name] = {
                    "status": status,
                    "value": None,
                    "unit": units[name],
                    "quality": "fault",
                    "sampled_at_s": None,
                    "sample_time_source": None,
                    "age_s": None,
                }
        updated = WiredMonitorState(
            fingerprint=fingerprint,
            sequences=state.sequences | sequences,
            sample_times=state.sample_times | times,
            baseline=baseline,
            previous=previous,
            blocked_counters=sorted(blocked),
        )
        _write_monitor_state(path, updated)
    partial = bool(faults) or any(
        meter["status"] != "valid" or meter["counter_status"] not in ("not_declared", "calculated_from_counter")
        for meter in meters.values()
    )
    partial = partial or any(sensor["status"] != "valid" for sensor in sensors.values())
    acid_evidence = None
    if profile.ph_reagent_channels.get("acid"):
        acid_evidence = acid_sensor_evidence(profile, sensors, meters, now, config.max_sample_age_s, "local_plc_read")
        partial = partial or acid_evidence["status"] != "evidence_complete"
    return {
        "schema_version": 1,
        "source": "local_plc_read",
        "evidence_scope": "instrumentation_observation_only",
        "physical_approval": False,
        "plc_hardware_identity_verified": False,
        "profile_fingerprint": fingerprint,
        "evaluated_at_s": now,
        "max_observation_age_s": max((now - value for value in times.values()), default=0),
        "meters": meters,
        "process_observations": sensors,
        "sensor_faults": faults,
        "observation_status": "partial_or_invalid" if partial else "read_complete",
        "timestamped": instruments.timestamped,
        **({"acid_sensor_evidence": acid_evidence} if acid_evidence is not None else {}),
        "history_persisted": True,
        "hardware_command": False,
        "authorization": "not_authorized",
    }
