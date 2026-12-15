"""Non-executable irrigation-session preview from explicit meter observations."""

import json
import math
import os
import tempfile
import threading
import time
from types import SimpleNamespace
from typing import Annotated, Literal

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

from .industrial_control import PLCPanelIntent, prepare_plc_panel_request
from .injection_control import ModeSettings, ProcessReading, process_guard, process_observations, review_mode
from .injection_equipment import Channel, EquipmentProfile, MeterChannel, ProcessName
from .injection_observations import CounterCheckpoint as CounterCheckpoint
from .injection_observations import CounterValue as CounterValue
from .injection_observations import MeterObservation as MeterObservation
from .injection_observations import _counter_discontinuity_kind as _counter_discontinuity_kind
from .injection_observations import _counter_evidence_complete as _counter_evidence_complete
from .injection_observations import _counter_has_evidence as _counter_has_evidence
from .injection_observations import _counter_volume as _counter_volume
from .injection_observations import _invalid_meter as _invalid_meter
from .injection_observations import _meter as _meter
from .injection_observations import review_meter_observations as review_meter_observations
from .injection_feedback import _compare as _compare
from .injection_feedback import _feedback_sample_skew as _feedback_sample_skew
from .injection_feedback import _proportional_contract as _proportional_contract
from .injection_feedback import _session_feedback as _session_feedback
from .injection_feedback import _session_material_amounts as _session_material_amounts
from .injection_feedback import extend_feedback_history as extend_feedback_history
from .injection_acid_review import _acid_capacity_review as _acid_capacity_review
from .injection_acid_review import _acid_pump_review as _acid_pump_review
from .injection_acid_review import _industrial_acid_handoff as _industrial_acid_handoff
from .paths import user_dir
from .solver_history import snapshot_fingerprint
from .stock_delivery_balance import _session_delivery_plan as _session_delivery_plan
from .stock_injection import plan_stock_injection
from .stock_models import InjectionSettings, PumpOperatingPoint
from .stock_preparation_evidence import preparation_snapshot

Fingerprint = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]


class GatewayIdentity(BaseModel):
    model_config = ConfigDict(extra="forbid")
    boot_id: str = Field(min_length=1, max_length=120)
    sequence: CounterValue
    profile_fingerprint: Fingerprint


class GatewayCheckpoint(GatewayIdentity):
    sample_times: dict[MeterChannel, Annotated[FiniteFloat, Field(ge=0)]] = Field(default_factory=dict, max_length=14)
    process_times: dict[ProcessName, Annotated[FiniteFloat, Field(ge=0)]] = Field(
        default_factory=dict, max_length=8, exclude_if=lambda value: not value
    )


class PanelReceiptReference(PLCPanelIntent):
    """The complete prepared diagnostic request, not an operator authorization."""

    schema_version: Literal[1]
    purpose: Literal["diagnostic_request"]
    hardware_command: Literal[False]
    route: Literal["ble"]
    fingerprint: Fingerprint
    session_id: str = Field(min_length=1, max_length=120)
    plc_id: str = Field(min_length=1, max_length=80)
    profile_fingerprint: Fingerprint
    issued_at_s: FiniteFloat = Field(ge=0)
    expires_at_s: FiniteFloat = Field(gt=0)
    draft_fingerprint: Fingerprint | None
    setpoint_estimates: dict[Channel, dict] = Field(max_length=13)
    completed_session_liters: dict[Channel, Annotated[FiniteFloat, Field(gt=0)]] = Field(
        default_factory=dict, max_length=13, exclude_if=lambda value: not value
    )

    def fingerprint_valid(self):
        try:
            return self.fingerprint == snapshot_fingerprint(self.model_dump(mode="json", exclude={"fingerprint"}))
        except (ValueError, TypeError, RecursionError):
            return False


class GatewayPanelReceipt(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_id: str = Field(min_length=1, max_length=120, pattern=r"^[a-zA-Z0-9_-]+$")
    request_fingerprint: Fingerprint
    session_id: str = Field(min_length=1, max_length=120)
    plc_id: str = Field(min_length=1, max_length=80)
    revision: CounterValue
    received_at_s: FiniteFloat = Field(ge=0)
    status: Literal["received", "rejected"]


class GatewaySimulationRequestCapability(BaseModel):
    """Signed declaration of a non-physical PLC peer and its separate request mailbox."""

    model_config = ConfigDict(extra="forbid")
    protocol: Literal["agrinest-simulation-request-v1"]
    characteristic_uuid: Annotated[
        str, Field(pattern=r"^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$")
    ]


class GatewayFrame(GatewayIdentity):
    schema_version: Literal[1]
    device_id: str = Field(min_length=1, max_length=120)
    plc_id: str | None = Field(default=None, min_length=1, max_length=80, exclude_if=lambda value: value is None)
    samples: dict[MeterChannel, MeterObservation] = Field(max_length=14)
    panel_receipt: GatewayPanelReceipt | None = Field(default=None, exclude_if=lambda value: value is None)
    simulation_request_capability: GatewaySimulationRequestCapability | None = Field(
        default=None, exclude_if=lambda value: value is None
    )
    process: dict[ProcessName, ProcessReading] = Field(
        default_factory=dict, max_length=8, exclude_if=lambda value: not value
    )


class SimulationRequestTransfer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    profile: EquipmentProfile
    reference: PanelReceiptReference


class WindowsBLEProbeRequest(SimulationRequestTransfer):
    simulation: bool = False


SIMULATION_REQUEST_MAX_BYTES = 16384
SIMULATION_REQUEST_PACKET_BYTES = 160
SIMULATION_REQUEST_HEADER_BYTES = 21


def simulation_request_transfer(settings: SimulationRequestTransfer, now: float | None = None) -> dict:
    """Serialize a full prepared request for an explicitly isolated PLC simulation mailbox."""
    profile, reference = settings.profile, settings.reference
    binding = profile.ble_binding
    now = time.time() if now is None else now
    if (
        binding is None
        or binding.public_key_hex is None
        or binding.simulation_request_uuid is None
        or profile.plc_id != reference.plc_id
        or profile.descriptor()["fingerprint"] != reference.profile_fingerprint
        or not reference.fingerprint_valid()
        or not reference.issued_at_s <= now < reference.expires_at_s
    ):
        raise ValueError("Signed simulation request binding and unexpired prepared reference required")
    # Keep the canonical request body used by the existing fingerprint function.
    # No caller-supplied serialized bytes, executable authorization or raw write endpoint.
    envelope = {
        "protocol": "agrinest-simulation-request-v1",
        "hardware_command": False,
        "execution_authorized": False,
        "request": reference.model_dump(mode="json"),
    }
    encoded = json.dumps(envelope, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    if not 1 <= len(encoded) <= SIMULATION_REQUEST_MAX_BYTES:
        raise ValueError("Simulation request exceeds maximum transfer size")
    return {
        "characteristic_uuid": binding.simulation_request_uuid,
        "envelope_hex": encoded.hex(),
        "hardware_command": False,
        "execution_authorized": False,
    }


def simulation_request_packets(envelope: bytes, fingerprint: str) -> list[bytes]:
    """Version byte, 16-byte request tag, uint16 index/count, then the payload slice."""
    if not 1 <= len(envelope) <= SIMULATION_REQUEST_MAX_BYTES:
        raise ValueError("Invalid simulation request transfer size")
    tag = bytes.fromhex(fingerprint)
    if len(tag) != 32:
        raise ValueError("Invalid simulation request fingerprint")
    capacity = SIMULATION_REQUEST_PACKET_BYTES - SIMULATION_REQUEST_HEADER_BYTES
    count = (len(envelope) + capacity - 1) // capacity
    return [
        b"\x01"
        + tag[:16]
        + index.to_bytes(2, "big")
        + count.to_bytes(2, "big")
        + envelope[index * capacity : (index + 1) * capacity]
        for index in range(count)
    ]


class GatewayProof(BaseModel):
    """Exact signed bytes, not a client assertion of authenticity."""

    model_config = ConfigDict(extra="forbid")
    payload_hex: str = Field(min_length=2, max_length=32768, pattern=r"^(?:[0-9a-f]{2})+$")
    signature_hex: str = Field(pattern=r"^[0-9a-f]{128}$")


def _unique_json_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate gateway JSON key")
        result[key] = value
    return result


def _verify_gateway_proof(public_key_hex: str, proof: GatewayProof, frame: GatewayFrame) -> bool:
    """Verify the original bytes with the declared P-256 key and bind them to the parsed frame."""
    try:
        payload = bytes.fromhex(proof.payload_hex)
        signature = bytes.fromhex(proof.signature_hex)
        key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), bytes.fromhex(public_key_hex))
        der = encode_dss_signature(int.from_bytes(signature[:32], "big"), int.from_bytes(signature[32:], "big"))
        key.verify(der, payload, ec.ECDSA(hashes.SHA256()))
        signed_frame = GatewayFrame.model_validate(
            json.loads(payload.decode("utf-8"), object_pairs_hook=_unique_json_object)
        )
        return signed_frame == frame
    except (ValueError, InvalidSignature, RecursionError):
        return False


class GatewayReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    profile: EquipmentProfile
    evaluated_at_s: FiniteFloat = Field(ge=0)
    frame: GatewayFrame
    previous: GatewayCheckpoint | None = None
    proof: GatewayProof | None = None
    panel_receipt_reference: PanelReceiptReference | None = None


def acid_sensor_evidence(profile, sensors, meters, now, max_age, source, max_skew=None):
    """Common C16.3 evidence review for the existing wired, gateway and preview paths."""
    module = profile.chemistry_module
    channel = profile.ph_reagent_channels.get("acid")
    names = ("ph_inlet", "ph", "temperature_inlet", "temperature")
    reasons = []
    times = []
    rows = {}
    limit = module.acid_sensor_max_skew_s if module is not None else None
    if limit is None:
        reasons.append("acid_sensor_policy_not_declared")
    elif max_skew is not None:
        limit = min(limit, max_skew)
    for name in names:
        declaration = module.sensors.get(name) if module is not None else None
        observation = sensors.get(name, {})
        value = observation.get("value")
        stamp = observation.get("sampled_at_s")
        unit = "°C" if name.startswith("temperature") else "pH"
        valid = (
            observation.get("status") == "valid"
            and observation.get("quality") == "good"
            and observation.get("unit") == unit
            and value is not None
            and stamp is not None
            and 0 <= now - stamp <= max_age
        )
        if source == "local_plc_read" and observation.get("sample_time_source") != "plc":
            valid = False
            reasons.append(f"{name}:plc_timestamp_required")
        if declaration is None:
            valid = False
            reasons.append(f"{name}:sensor_identity_or_calibration_missing")
        elif observation.get("status") == "outside_declared_calibration" or (
            valid and not declaration.minimum <= value <= declaration.maximum
        ):
            valid = False
            reasons.append(f"{name}:outside_declared_calibration")
        if not valid:
            reasons.append(f"{name}:acid_sensor_evidence_invalid")
        else:
            times.append(stamp)
        rows[name] = {
            "declaration": declaration.model_dump(mode="json") if declaration is not None else None,
            "observation": observation if valid else {**observation, "value": None, "status": "invalid_or_unverified"},
            "accepted": valid and declaration is not None,
        }
    meter_rows = {}
    for key in ("main", channel):
        calibration = profile.flowmeters.get(key)
        meter = meters.get(key, {})
        counter = meter.get("counter") or {}
        stamp = meter.get("sampled_at_s")
        counter_time = counter.get("sampled_at_s")
        if (
            calibration is None
            or calibration.meter_id is None
            or calibration.pulses_per_liter is None
            or meter.get("status") != "valid"
            or meter.get("counter_status") != "calculated_from_counter"
            or stamp is None
            or not 0 <= now - stamp <= max_age
        ):
            reasons.append(f"{key}:acid_meter_or_counter_invalid")
        else:
            times.append(stamp)
        if source == "local_plc_read" and meter.get("sample_time_source") != "plc":
            reasons.append(f"{key}:plc_timestamp_required")
        if source in ("local_plc_read", "signed_gateway_read", "supplied_gateway_frame"):
            if (
                counter_time is None
                or counter.get("quality") != "good"
                or counter.get("event") != "normal"
                or counter.get("sequence") is None
                or not 0 <= now - counter_time <= max_age
            ):
                reasons.append(f"{key}:timestamped_counter_evidence_required")
            else:
                times.append(counter_time)
        meter_rows[key or "acid"] = meter
    skew = max(times) - min(times) if times else None
    if limit is not None and skew is not None and skew > limit:
        reasons.append("acid_sensor_and_meter_skew_exceeded")
    return {
        "schema_version": 1,
        "status": "blocked" if reasons else "evidence_complete",
        "source": source,
        "profile_fingerprint": profile.descriptor()["fingerprint"],
        "module_id": module.module_id if module is not None else None,
        "sensors": rows,
        "meters": meter_rows,
        "sample_skew_s": skew,
        "maximum_skew_s": limit,
        "reasons": list(dict.fromkeys(reasons)),
        "hardware_command": False,
        "execution_authorized": False,
    }


def _gateway_process_review(settings):
    frame, binding = settings.frame, settings.profile.ble_binding
    expected = set(binding.process_sensors) if binding else set()
    reasons = []
    if set(frame.process) != expected:
        reasons.append("gateway_process_mapping_mismatch")
    if binding is None:
        return {}, reasons
    context = SimpleNamespace(
        mode_settings=ModeSettings(**{name + "_reading": value for name, value in frame.process.items()}),
        evaluated_at_s=settings.evaluated_at_s,
        max_sample_age_s=binding.max_sample_age_s,
    )
    sensors = process_observations(context)
    module = settings.profile.chemistry_module
    for name, sensor in sensors.items():
        declaration = module.sensors.get(name) if module is not None else None
        if sensor["status"] == "valid":
            value = sensor["value"]
            if name in {"ph", "ph_inlet"} and not 0 <= value <= 14 or name in {"ec", "ec_inlet"} and value < 0:
                sensor.update(status="outside_physical_range", value=None)
            elif declaration is not None and not declaration.minimum <= value <= declaration.maximum:
                sensor.update(status="outside_declared_calibration", value=None)
        if sensor["status"] != "valid":
            reasons.append(f"{name}:invalid_gateway_process_sample")
    if settings.previous is not None:
        reasons.extend(_gateway_process_continuity(settings.previous, frame))
    return sensors, reasons


def _gateway_process_continuity(checkpoint, frame):
    if set(checkpoint.process_times) != set(frame.process):
        return ["gateway_checkpoint_process_mapping_mismatch"]
    return [
        f"{name}:gateway_process_time_not_increasing"
        for name, sample in frame.process.items()
        if sample.sampled_at_s <= checkpoint.process_times[name]
    ]


def _panel_receipt_review(profile, frame, evaluated_at_s, reference, authenticated):
    receipt = frame.panel_receipt
    if receipt is None and reference is None:
        return None
    reasons = []
    binding = profile.ble_binding
    if receipt is None:
        reasons.append("panel_receipt_missing")
    elif not authenticated or binding is None:
        reasons.append("panel_receipt_signature_unverified")
    elif (
        profile.plc_id is None
        or receipt.plc_id != profile.plc_id
        or frame.plc_id != receipt.plc_id
        or not 0 <= evaluated_at_s - receipt.received_at_s <= binding.max_sample_age_s
    ):
        reasons.append("panel_receipt_identity_or_time_invalid")
    if reasons:
        return {
            "status": "blocked",
            "reasons": reasons,
            "receipt": None,
            "matched": False,
            "hardware_command": False,
        }
    if reference is None:
        status = "signed_unmatched"
    elif (
        not reference.fingerprint_valid()
        or reference.request_id != receipt.request_id
        or reference.fingerprint != receipt.request_fingerprint
        or reference.plc_id != receipt.plc_id
        or reference.session_id != receipt.session_id
        or reference.profile_fingerprint != frame.profile_fingerprint
        or not reference.issued_at_s <= receipt.received_at_s <= evaluated_at_s < reference.expires_at_s
    ):
        status = "blocked"
        reasons.append("panel_receipt_request_mismatch_or_expired")
    else:
        status = "matched_" + receipt.status
    return {
        "status": status,
        "reasons": reasons,
        "receipt": receipt.model_dump(mode="json") if not reasons else None,
        "matched": status.startswith("matched_"),
        "hardware_command": False,
    }


def review_gateway_frame(settings: GatewayReviewRequest) -> dict:
    """Check identity, exact signed bytes and continuity; never authorize hardware."""
    binding = settings.profile.ble_binding
    frame = settings.frame
    fingerprint = settings.profile.descriptor()["fingerprint"]
    reasons = []
    authenticated = False
    if binding is not None and binding.public_key_hex is not None:
        if settings.proof is None:
            reasons.append("gateway_signature_missing")
        elif not _verify_gateway_proof(binding.public_key_hex, settings.proof, frame):
            reasons.append("gateway_signature_invalid")
        else:
            authenticated = True
    elif settings.proof is not None:
        reasons.append("gateway_signing_key_missing")
    if binding is None:
        reasons.append("ble_binding_missing")
    elif frame.device_id != binding.device_id:
        reasons.append("gateway_device_mismatch")
    if settings.profile.plc_id is not None and (frame.plc_id != settings.profile.plc_id or not authenticated):
        reasons.append("gateway_plc_identity_unverified")
    if frame.profile_fingerprint != fingerprint:
        reasons.append("equipment_profile_changed")
    capability = frame.simulation_request_capability
    if capability is not None and (
        not authenticated or binding is None or capability.characteristic_uuid != binding.simulation_request_uuid
    ):
        reasons.append("simulation_request_capability_unverified")
    previous = settings.previous
    if previous is not None:
        if previous.profile_fingerprint != fingerprint:
            reasons.append("gateway_checkpoint_profile_changed")
        if previous.boot_id != frame.boot_id:
            reasons.append("gateway_boot_changed")
        elif frame.sequence <= previous.sequence:
            reasons.append("gateway_sequence_not_increasing")
        if previous.sample_times and set(previous.sample_times) != set(frame.samples):
            reasons.append("gateway_checkpoint_meter_mapping_mismatch")
    if "main" not in settings.profile.flowmeters or set(frame.samples) != set(settings.profile.flowmeters):
        reasons.append("gateway_meter_mapping_mismatch")
    if binding is not None:
        for channel, sample in frame.samples.items():
            calibration = settings.profile.flowmeters.get(channel)
            if calibration is None:
                continue
            age = settings.evaluated_at_s - sample.sampled_at_s
            if age < 0 or age > binding.max_sample_age_s:
                reasons.append(f"{channel}:invalid_sample_time")
            if (
                previous is not None
                and channel in previous.sample_times
                and sample.sampled_at_s <= previous.sample_times[channel]
            ):
                reasons.append(f"{channel}:gateway_sample_time_not_increasing")
            if sample.quality != "good" or sample.raw is None or sample.raw_unit != calibration.raw_unit:
                reasons.append(f"{channel}:invalid_sample_quality_or_unit")
                continue
            try:
                calibration.convert(sample.raw, sample.counter.count if sample.counter is not None else None)
            except (ValueError, OverflowError):
                reasons.append(f"{channel}:invalid_calibration_sample")
    sensors, process_reasons = _gateway_process_review(settings)
    reasons.extend(process_reasons)
    accepted = not reasons
    receipt_review = _panel_receipt_review(
        settings.profile, frame, settings.evaluated_at_s, settings.panel_receipt_reference, authenticated and accepted
    )
    return {
        "schema_version": 1,
        "accepted": accepted,
        **({"panel_receipt_review": receipt_review} if receipt_review is not None else {}),
        "reasons": reasons,
        "samples": frame.model_dump(mode="json")["samples"] if accepted else {},
        "process_observations": sensors if accepted else {},
        "checkpoint": {
            "boot_id": frame.boot_id,
            "sequence": frame.sequence,
            "profile_fingerprint": fingerprint,
            "sample_times": {channel: sample.sampled_at_s for channel, sample in frame.samples.items()},
            **(
                {"process_times": {name: sample.sampled_at_s for name, sample in frame.process.items()}}
                if frame.process
                else {}
            ),
        }
        if accepted
        else None,
        "device_authentication_verified": authenticated and accepted,
        "live_measurement": False,
        "hardware_command": False,
        "automatic_restart_allowed": False,
    }


class GatewayAcceptRequest(BaseModel):
    """Stateful, signed, read-only ingestion; the runtime owns time and continuity."""

    model_config = ConfigDict(extra="forbid")
    profile: EquipmentProfile
    frame: GatewayFrame
    proof: GatewayProof
    previous: GatewayCheckpoint | None = None
    recover_from_boot_id: str | None = Field(default=None, min_length=1, max_length=120)
    monitor_diagnostic: bool = False
    panel_receipt_reference: PanelReceiptReference | None = None


class GatewayHistoryEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")
    checkpoint: GatewayCheckpoint
    proof: GatewayProof
    accepted_at_s: FiniteFloat = Field(ge=0)


class GatewayHistory(BaseModel):
    model_config = ConfigDict(extra="forbid")
    schema_version: Literal[1] = 1
    retired_boots: list[Annotated[str, Field(min_length=1, max_length=120)]] = Field(
        default_factory=list, max_length=4096
    )
    recent: list[GatewayHistoryEntry] = Field(min_length=1, max_length=64)
    monitor_gap: bool = Field(default=False, exclude_if=lambda value: not value)


_gateway_history_lock = threading.RLock()


def _verify_history(history: GatewayHistory, profile: EquipmentProfile, fingerprint: str) -> None:
    """Never let structurally valid but damaged saved checkpoints weaken continuity."""
    retired = set(history.retired_boots)
    if len(retired) != len(history.retired_boots) or history.recent[-1].checkpoint.boot_id in retired:
        raise ValueError("Invalid stored gateway history; original data retained")
    previous = None
    last_accepted = None
    for entry in history.recent:
        frame = GatewayFrame.model_validate(
            json.loads(bytes.fromhex(entry.proof.payload_hex).decode("utf-8"), object_pairs_hook=_unique_json_object)
        )
        report = review_gateway_frame(
            GatewayReviewRequest(profile=profile, evaluated_at_s=entry.accepted_at_s, frame=frame, proof=entry.proof)
        )
        checkpoint = entry.checkpoint
        if (
            not report["device_authentication_verified"]
            or checkpoint.profile_fingerprint != fingerprint
            or report["checkpoint"] != checkpoint.model_dump(mode="json")
            or (last_accepted is not None and entry.accepted_at_s < last_accepted)
        ):
            raise ValueError("Invalid signed gateway history; original data retained")
        if previous is not None and (
            (previous.boot_id == checkpoint.boot_id and previous.sequence >= checkpoint.sequence)
            or (previous.boot_id != checkpoint.boot_id and previous.boot_id not in retired)
            or set(previous.process_times) != set(checkpoint.process_times)
            or any(value <= previous.process_times[key] for key, value in checkpoint.process_times.items())
            or set(previous.sample_times) != set(checkpoint.sample_times)
            or any(value <= previous.sample_times[key] for key, value in checkpoint.sample_times.items())
        ):
            raise ValueError("Invalid gateway history continuity; original data retained")
        previous, last_accepted = checkpoint, entry.accepted_at_s


def _gateway_counter_fresh_at_acceptance(counter, accepted_at, max_age):
    if counter is None or not _counter_has_evidence(counter):
        return True
    return _counter_evidence_complete(counter) and 0 <= accepted_at - counter.sampled_at_s <= max_age


def _gateway_monitor_report(settings, history, now, report):
    frame = settings.frame
    previous_frame = None
    if history:
        previous_frame = GatewayFrame.model_validate_json(bytes.fromhex(history.recent[-1].proof.payload_hex))
    same_boot = previous_frame is not None and previous_frame.boot_id == frame.boot_id
    contiguous = same_boot and frame.sequence == previous_frame.sequence + 1 and not history.monitor_gap
    max_age = settings.profile.ble_binding.max_sample_age_s
    previous = {
        name: sample.counter
        for name, sample in (previous_frame.samples.items() if previous_frame else ())
        if sample.counter is not None and contiguous
    }
    meters = review_meter_observations(
        settings.profile, frame.samples, now, settings.profile.ble_binding.max_sample_age_s, previous, previous
    )
    # The signed frame can be valid while its counter evidence is not.
    # Never bridge a failed or missing previous flow sample into a valid interval.
    for channel, meter in meters.items():
        before = previous_frame.samples.get(channel) if previous_frame is not None else None
        if before is not None and (
            before.quality != "good"
            or before.raw is None
            or before.raw_unit != settings.profile.flowmeters[channel].raw_unit
        ):
            meter.update(counter_volume_m3=None, session_volume_m3=None, counter_status="counter_evidence_invalid")
        if contiguous and not _gateway_counter_fresh_at_acceptance(
            before.counter, history.recent[-1].accepted_at_s, max_age
        ):
            meter.update(counter_volume_m3=None, session_volume_m3=None, counter_status="counter_evidence_invalid")
        meter["interval_volume_m3"] = meter.pop("session_volume_m3")
        meter["sample_time_source"] = "signed_gateway"
        if previous_frame is not None and not contiguous and meter["counter"] is not None:
            meter.update(counter_volume_m3=None, interval_volume_m3=None, counter_status="counter_discontinuity")
            meter["counter_discontinuity_kind"] = "gateway_sample_gap" if same_boot else "gateway_boot_changed"
    sensors = {
        name: {**sensor, "sample_time_source": "signed_gateway"}
        for name, sensor in report["process_observations"].items()
    }
    acid_evidence = None
    if settings.profile.ph_reagent_channels.get("acid"):
        acid_evidence = acid_sensor_evidence(settings.profile, sensors, meters, now, max_age, "signed_gateway_read")
    # The display deadline applies to usable measurements, not rejected counter evidence.
    times = [meter["sampled_at_s"] for meter in meters.values() if meter["status"] == "valid"]
    times.extend(sensor["sampled_at_s"] for sensor in sensors.values() if sensor["status"] == "valid")
    times.extend(
        sample.counter.sampled_at_s
        for name, sample in frame.samples.items()
        if meters[name]["counter_status"] == "calculated_from_counter"
        and sample.counter is not None
        and sample.counter.sampled_at_s is not None
    )
    partial = any(
        meter["status"] != "valid" or meter["counter_status"] not in ("not_declared", "calculated_from_counter")
        for meter in meters.values()
    ) or any(sensor["status"] != "valid" for sensor in sensors.values())
    partial = partial or (acid_evidence is not None and acid_evidence["status"] != "evidence_complete")
    return {
        "schema_version": 1,
        "source": "signed_gateway_read",
        "profile_fingerprint": frame.profile_fingerprint,
        "evaluated_at_s": now,
        "max_observation_age_s": max(now - value for value in times),
        "meters": meters,
        "process_observations": sensors,
        "observation_status": "partial_or_invalid" if partial else "read_complete",
        **({"acid_sensor_evidence": acid_evidence} if acid_evidence is not None else {}),
        "history_persisted": True,
        "hardware_command": False,
        "authorization": "not_authorized",
    }


def _save_gateway_history(path, history):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as stream:
            temporary = stream.name
            stream.write(history.model_dump_json())
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        if temporary is not None and os.path.exists(temporary):
            os.unlink(temporary)


def _gateway_fault_diagnostic(settings, reasons, now):
    """Report only independently valid signed instantaneous evidence, without accepting the frame."""
    allowed = {
        f"{channel}:{reason}"
        for channel in settings.frame.samples
        for reason in ("invalid_sample_time", "invalid_sample_quality_or_unit", "invalid_calibration_sample")
    }
    allowed.update(f"{name}:invalid_gateway_process_sample" for name in settings.frame.process)
    binding = settings.profile.ble_binding
    if (
        not settings.monitor_diagnostic
        or not reasons
        or not set(reasons) <= allowed
        or binding is None
        or binding.public_key_hex is None
        or not _verify_gateway_proof(binding.public_key_hex, settings.proof, settings.frame)
    ):
        return None
    meters = review_meter_observations(settings.profile, settings.frame.samples, now, binding.max_sample_age_s, {}, {})
    for name, meter in meters.items():
        failures = [reason for reason in reasons if reason.startswith(name + ":")]
        if failures:
            meter.update(flow_m3_h=None, status=failures[0].split(":", 1)[1])
        meter.update(
            counter_volume_m3=None,
            session_volume_m3=None,
            interval_volume_m3=None,
            counter_status="not_available_from_rejected_frame",
            sample_time_source="signed_gateway",
        )
    sensors, _ = _gateway_process_review(
        GatewayReviewRequest(profile=settings.profile, evaluated_at_s=now, frame=settings.frame, proof=settings.proof)
    )
    for sensor in sensors.values():
        sensor["sample_time_source"] = "signed_gateway"
    valid_times = [meter["sampled_at_s"] for meter in meters.values() if meter["status"] == "valid"]
    valid_times.extend(sensor["sampled_at_s"] for sensor in sensors.values() if sensor["status"] == "valid")
    if not valid_times:
        return None
    acid_evidence = None
    if settings.profile.ph_reagent_channels.get("acid"):
        acid_evidence = acid_sensor_evidence(
            settings.profile, sensors, meters, now, binding.max_sample_age_s, "signed_gateway_fault_diagnostic"
        )
        acid_evidence["status"] = "blocked"
        acid_evidence["reasons"].append("signed_frame_rejected")
    return {
        "schema_version": 1,
        "source": "signed_gateway_fault_diagnostic",
        "profile_fingerprint": settings.frame.profile_fingerprint,
        "evaluated_at_s": now,
        "max_observation_age_s": max(now - value for value in valid_times),
        "meters": meters,
        "process_observations": sensors,
        "sensor_faults": {reason: reason for reason in dict.fromkeys(reasons)},
        **({"acid_sensor_evidence": acid_evidence} if acid_evidence is not None else {}),
        "history_persisted": False,
        "hardware_command": False,
        "authorization": "not_authorized",
    }


def accept_gateway_frame(settings: GatewayAcceptRequest) -> dict:
    """Persist signed continuity independently of the caller's diagnostic checkpoint."""
    fingerprint = settings.profile.descriptor()["fingerprint"]
    path = user_dir() / "gateway_history" / (fingerprint + ".json")
    frame = settings.frame
    with _gateway_history_lock:
        try:
            raw = path.read_text(encoding="utf-8")
        except FileNotFoundError:
            history = None
        else:
            history = GatewayHistory.model_validate(json.loads(raw, object_pairs_hook=_unique_json_object))
        previous = history.recent[-1].checkpoint if history else None
        retired = list(history.retired_boots) if history else []
        if history is not None:
            _verify_history(history, settings.profile, fingerprint)
        now = time.time()
        if history is not None and now < history.recent[-1].accepted_at_s:
            raise ValueError("Runtime clock moved backwards; gateway history retained")
        # The existing verifier remains the only signature and calibration engine.
        report = review_gateway_frame(
            GatewayReviewRequest(
                profile=settings.profile,
                evaluated_at_s=now,
                frame=frame,
                proof=settings.proof,
                panel_receipt_reference=settings.panel_receipt_reference,
            )
        )
        reasons = report["reasons"]
        if not report["device_authentication_verified"] and not reasons:
            reasons.append("gateway_signature_invalid")
        if frame.boot_id in retired:
            reasons.append("gateway_retired_boot")
        boot_changed = False
        recovery_candidates = set()
        for checkpoint in (previous, settings.previous):
            if checkpoint is None:
                continue
            if checkpoint.profile_fingerprint != fingerprint:
                reasons.append("gateway_checkpoint_profile_changed")
                continue
            if checkpoint.sample_times and set(checkpoint.sample_times) != set(frame.samples):
                reasons.append("gateway_checkpoint_meter_mapping_mismatch")
            for channel, sample in frame.samples.items():
                if channel in checkpoint.sample_times and sample.sampled_at_s <= checkpoint.sample_times[channel]:
                    reasons.append(f"{channel}:gateway_sample_time_not_increasing")
            reasons.extend(_gateway_process_continuity(checkpoint, frame))
            if checkpoint.boot_id == frame.boot_id:
                if frame.sequence <= checkpoint.sequence:
                    reasons.append("gateway_sequence_not_increasing")
            elif checkpoint.boot_id not in retired:
                boot_changed = True
                if checkpoint.sample_times:
                    recovery_candidates.add(checkpoint.boot_id)
                # A recovery needs the specific previous boot, full newer signed samples,
                # and an explicit operator request. Never reset history to recover.
                if settings.recover_from_boot_id != checkpoint.boot_id or not checkpoint.sample_times:
                    reasons.append("gateway_boot_changed")
                elif checkpoint.boot_id not in retired:
                    retired.append(checkpoint.boot_id)
        if settings.recover_from_boot_id is not None and not boot_changed:
            reasons.append("gateway_recovery_not_required")
        if len(retired) > 4096:
            reasons.append("gateway_history_capacity_exceeded")
        if reasons:
            diagnostic = _gateway_fault_diagnostic(settings, reasons, now)
            if diagnostic is not None and history is not None:
                # The last accepted checkpoint is untouched; the next interval cannot bridge this fault.
                _save_gateway_history(path, history.model_copy(update={"monitor_gap": True}))
            return {
                **report,
                "accepted": False,
                **({"diagnostic_monitor": diagnostic} if diagnostic is not None else {}),
                "reasons": list(dict.fromkeys(reasons)),
                "samples": {},
                "process_observations": {},
                "checkpoint": None,
                "device_authentication_verified": False,
                **(
                    {
                        "panel_receipt_review": _panel_receipt_review(
                            settings.profile, frame, now, settings.panel_receipt_reference, False
                        )
                    }
                    if frame.panel_receipt is not None or settings.panel_receipt_reference is not None
                    else {}
                ),
                "history_persisted": False,
                "boot_recovered": False,
                "recovery_from_boot_id": next(iter(recovery_candidates))
                if set(reasons) == {"gateway_boot_changed"} and len(recovery_candidates) == 1
                else None,
            }
        entry = GatewayHistoryEntry(
            checkpoint=GatewayCheckpoint.model_validate(report["checkpoint"]),
            proof=settings.proof,
            accepted_at_s=now,
        )
        updated = GatewayHistory(
            retired_boots=retired,
            recent=([*history.recent, entry] if history else [entry])[-64:],
        )
        _save_gateway_history(path, updated)
        receipt_review = report.get("panel_receipt_review")
        if settings.panel_receipt_reference is not None and (
            boot_changed
            or (
                receipt_review is not None
                and receipt_review["matched"]
                and history is not None
                and frame.panel_receipt.received_at_s <= history.recent[-1].accepted_at_s
            )
        ):
            report["panel_receipt_review"] = {
                "status": "blocked",
                "reasons": ["panel_receipt_boot_changed" if boot_changed else "panel_receipt_not_new_since_history"],
                "receipt": None,
                "matched": False,
                "hardware_command": False,
            }
        return {
            **report,
            "history_persisted": True,
            "monitor": _gateway_monitor_report(settings, history, now, report),
            "boot_recovered": boot_changed,
            "client_checkpoint_retired": settings.previous is not None
            and settings.previous.boot_id in retired
            and not boot_changed,
            "previous_checkpoint": previous.model_dump(mode="json") if previous else None,
        }


class SessionPreviewSettings(BaseModel):
    """Simulation/diagnostic input, not a PLC state or a trusted live measurement."""

    model_config = ConfigDict(extra="forbid")
    session_id: str = Field(min_length=1, max_length=120)
    evaluated_at_s: FiniteFloat = Field(ge=0)
    max_sample_age_s: FiniteFloat = Field(gt=0)
    max_channel_skew_s: FiniteFloat | None = Field(default=None, gt=0, exclude_if=lambda value: value is None)
    max_observation_gap_s: FiniteFloat | None = Field(default=None, gt=0, exclude_if=lambda value: value is None)
    minimum_main_flow_m3_h: FiniteFloat = Field(ge=0)
    tolerance_percent: FiniteFloat = Field(ge=0, le=100)
    communication_ok: bool
    previous_stop_latched: bool
    profile: EquipmentProfile
    profile_fingerprint: Fingerprint
    main_flow_basis: Literal["carrier", "final"]
    mode_settings: ModeSettings = Field(default_factory=ModeSettings)
    panel_intent: PLCPanelIntent | None = Field(default=None, exclude_if=lambda value: value is None)
    panel_receipt_reference: PanelReceiptReference | None = Field(default=None, exclude_if=lambda value: value is None)
    industrial_contract_fingerprint: Fingerprint | None = Field(default=None, exclude_if=lambda value: value is None)
    acid_receipt_fingerprint: Fingerprint | None = Field(default=None, exclude_if=lambda value: value is None)
    acid_capacity_fingerprint: Fingerprint | None = Field(default=None, exclude_if=lambda value: value is None)
    pumps: dict[Channel, PumpOperatingPoint] = Field(default_factory=dict, max_length=13)
    simultaneous_max_flow_l_per_h: FiniteFloat | None = Field(default=None, gt=0)
    samples: dict[MeterChannel, MeterObservation] = Field(default_factory=dict, max_length=14)
    gateway_frame: GatewayFrame | None = None
    gateway_previous: GatewayCheckpoint | None = None
    gateway_proof: GatewayProof | None = None
    counter_baselines: dict[MeterChannel, CounterCheckpoint] = Field(default_factory=dict, max_length=14)
    previous_counters: dict[MeterChannel, CounterCheckpoint] = Field(default_factory=dict, max_length=14)


def _fixed_nominal_flow_review_only(targets):
    """Allow residual-budget review only for nominal flow-capacity findings."""
    allowed = {
        "equipment_or_inventory_review",
        "simultaneous_capacity_exceeded",
        "no_common_calibrated_flow_range",
    }
    if not targets["channels"] or not set(targets["findings"]) <= allowed:
        return False
    return all(set(row["findings"]) <= {"outside_declared_flow_range"} for row in targets["channels"])


def _industrial_contract(plan, settings, acid_handoff=None):
    mode = settings.mode_settings
    policy = mode.model_dump(
        exclude={
            name + "_reading"
            for name in ("ec", "ec_inlet", "ph", "ph_inlet", "pressure", "level", "temperature", "temperature_inlet")
        }
    )
    if mode.ec_adjustment is not None:
        policy["ec_adjustment"] = mode.ec_adjustment.model_dump(exclude={"previous_multiplier", "last_change_at_s"})
    body = {
        "schema_version": 1,
        "preparation_fingerprint": snapshot_fingerprint(preparation_snapshot(plan)),
        "profile_fingerprint": settings.profile.descriptor()["fingerprint"],
        "session_id": settings.session_id,
        "main_flow_basis": settings.main_flow_basis,
        "mode_policy": policy,
        "pumps": {key: value.model_dump(mode="json") for key, value in settings.pumps.items()},
        "simultaneous_max_flow_l_per_h": settings.simultaneous_max_flow_l_per_h,
        "max_sample_age_s": settings.max_sample_age_s,
        "max_channel_skew_s": settings.max_channel_skew_s,
        "max_observation_gap_s": settings.max_observation_gap_s,
        "minimum_main_flow_m3_h": settings.minimum_main_flow_m3_h,
        "tolerance_percent": settings.tolerance_percent,
        "hardware_command": False,
    }
    if acid_handoff is not None:
        body["acid_handoff"] = acid_handoff
    return {**body, "fingerprint": snapshot_fingerprint(body)}


def _industrial_profile_reasons(settings, channels):
    """Review declared installation readiness, not a physical or execution authorization."""
    profile = settings.profile
    reasons = []
    reserved = set(profile.ph_reagent_channels.values())
    required = {"main", *channels, *reserved}
    if not required <= set(profile.flowmeters):
        reasons.append("industrial_flowmeter_mapping_incomplete")
    if not set(channels) <= set(profile.pumps):
        reasons.append("industrial_pump_mapping_incomplete")
    if not set(channels) <= set(profile.pump_curves):
        reasons.append("industrial_pump_curve_mapping_incomplete")
    if profile.chemistry_module is None:
        reasons.append("industrial_chemistry_module_declaration_required")
    if profile.transport in ("modbus_tcp", "modbus_rtu") and settings.gateway_frame is None:
        instruments = profile.live_instrumentation
        if profile.wired_endpoint is None or instruments is None:
            reasons.append("industrial_wired_instrumentation_required")
        elif (
            not instruments.timestamped
            or not {"ec", "ec_inlet", "ph", "ph_inlet"} <= set(instruments.process)
            or not required <= set(instruments.counters)
        ):
            reasons.append("industrial_timestamped_four_sensors_and_counters_required")
    elif profile.ble_binding is not None or profile.transport == "ble_gateway":
        binding = profile.ble_binding
        if (
            binding is None
            or binding.public_key_hex is None
            or not {"ec", "ec_inlet", "ph", "ph_inlet"} <= set(binding.process_sensors)
            or settings.gateway_frame is None
        ):
            reasons.append("industrial_signed_four_sensor_gateway_required")
    else:
        reasons.append("industrial_equipment_profile_required")
    return reasons


def preview_injection_session(plan, settings: SessionPreviewSettings):
    """Reuse the existing injection planner; never issue or authorize a command."""
    acid_handoff = _industrial_acid_handoff(plan) if settings.mode_settings.industrial_review else None
    plan, operator_review = _session_delivery_plan(plan, settings.mode_settings)
    direct = plan["mode"] == "direct"
    expected_basis = "final" if direct else "carrier"
    channels = ["direct"] if direct else [tank["id"] for tank in plan["tanks"]]
    reasons = []
    gateway = None
    if settings.gateway_frame is not None:
        if settings.samples:
            raise ValueError("Choose supplied samples or a gateway frame, not both")
        gateway = review_gateway_frame(
            GatewayReviewRequest(
                profile=settings.profile,
                evaluated_at_s=settings.evaluated_at_s,
                frame=settings.gateway_frame,
                previous=settings.gateway_previous,
                proof=settings.gateway_proof,
                panel_receipt_reference=settings.panel_receipt_reference,
            )
        )
        reasons.extend(gateway["reasons"])
        samples = settings.gateway_frame.samples if gateway["accepted"] else {}
        mode = settings.mode_settings
        if settings.profile.ble_binding and settings.profile.ble_binding.process_sensors:
            names = settings.profile.ble_binding.process_sensors
            if any(getattr(mode, name + "_reading") is not None for name in names):
                reasons.append("mixed_gateway_process_observations")
            mode = mode.model_copy(
                update={
                    name + "_reading": settings.gateway_frame.process.get(name) if gateway["accepted"] else None
                    for name in names
                }
            )
        settings = settings.model_copy(update={"samples": samples, "mode_settings": mode})
    elif (
        settings.gateway_previous is not None
        or settings.gateway_proof is not None
        or settings.panel_receipt_reference is not None
    ):
        raise ValueError("Gateway checkpoint, proof or panel receipt reference requires a gateway frame")
    meters = {channel: _meter(settings, channel) for channel in ["main", *channels]}
    observation_meters = dict(meters)
    unplanned = (settings.samples.keys() | settings.profile.flowmeters.keys()) - meters.keys()
    for channel in sorted(unplanned):
        extra = _meter(settings, channel)
        observation_meters[channel] = extra
        if extra["status"] != "valid" or extra["flow_m3_h"] != 0:
            reasons.append(f"{channel}:unplanned_channel_flow_unverified_or_nonzero")
        if extra["counter_status"] not in ("not_declared", "calculated_from_counter"):
            reasons.append(f"{channel}:unplanned_channel_counter_invalid")
        elif extra["session_volume_m3"] is not None and extra["session_volume_m3"] > 0:
            reasons.append(f"{channel}:unplanned_channel_delivery_detected")
    fingerprint = settings.profile.descriptor()["fingerprint"]
    if settings.profile_fingerprint != fingerprint:
        reasons.append("equipment_profile_changed")
    if settings.main_flow_basis != expected_basis:
        reasons.append("wrong_main_flow_basis")
    if not settings.communication_ok:
        reasons.append("communication_lost")
    if settings.previous_stop_latched:
        reasons.append("previous_stop_latched")
    if not plan["complete"] or not plan["exportable"] or not channels:
        reasons.append("preparation_not_ready")
    for channel, meter in meters.items():
        if meter["status"] != "valid":
            reasons.append(f"{channel}:{meter['status']}")
        elif meter["counter_status"] not in ("not_declared", "calculated_from_counter"):
            reasons.append(f"{channel}:{meter['counter_status']}")
    reasons.extend(_feedback_sample_skew(settings, observation_meters))
    reasons.extend(process_guard(settings, settings.mode_settings, observation_meters))
    contract = None
    if set(settings.profile.ph_reagent_channels.values()) & set(channels):
        reasons.append("ph_reagent_channel_reserved_until_stage_8")
    if settings.mode_settings.industrial_review:
        contract = _industrial_contract(plan, settings, acid_handoff)
        if acid_handoff is not None:
            if acid_handoff["status"] == "requires_upstream_review":
                reasons.append("industrial_acid_requires_upstream_recipe_reconciliation")
            if acid_handoff["adjusters"]:
                if settings.mode_settings.ec_adjustment is not None:
                    reasons.append("industrial_ec_adjustment_cannot_scale_ph_adjuster_doses")
                if operator_review is not None and any(
                    not math.isclose(row["recipe_amount"], row["session_amount"], rel_tol=1e-9, abs_tol=1e-9)
                    for row in operator_review["materials"]
                ):
                    reasons.append("industrial_changed_acid_recipe_requires_upstream_review")
        if settings.industrial_contract_fingerprint != contract["fingerprint"]:
            reasons.append("industrial_contract_requires_confirmation")
        reasons.extend(_industrial_profile_reasons(settings, channels))
        if direct and settings.mode_settings.mode == "target_ec":
            reasons.append("direct_transfer_cannot_regulate_ec")
        for channel, meter in observation_meters.items():
            if meter["counter_status"] != "calculated_from_counter":
                reasons.append(f"{channel}:industrial_counter_evidence_required")
    main_flow = meters["main"]["flow_m3_h"]
    if main_flow is not None and main_flow <= settings.minimum_main_flow_m3_h:
        reasons.append("insufficient_main_flow")
    targets = None
    comparisons = []
    if not reasons:
        try:
            injection = InjectionSettings(
                flow_basis=expected_basis,
                flow_l_per_h=main_flow * 1000,
                pumps=settings.pumps,
                simultaneous_max_flow_l_per_h=settings.simultaneous_max_flow_l_per_h,
                equipment_profile=settings.profile,
            )
            targets = plan_stock_injection(plan, injection)
            for target in targets["channels"]:
                channel = target["channel_id"]
                comparisons.append(
                    _compare(
                        channel,
                        meters[channel]["flow_m3_h"],
                        target["required_flow_l_per_h"],
                        settings.tolerance_percent,
                    )
                )
            if targets["status"] != "calculated_draft" and not (
                settings.mode_settings.mode == "fixed_session" and _fixed_nominal_flow_review_only(targets)
            ):
                reasons.append("target_requires_equipment_or_preparation_review")
        except (ValueError, OverflowError):
            targets = None
            comparisons = []
            reasons.append("invalid_target_calculation")
    mode_report, mode_reasons = review_mode(plan, settings, meters, targets if not reasons else None)
    if operator_review is not None:
        mode_report["operator_targets"] = operator_review
    reasons.extend(mode_reasons)
    # The opening stock is a session budget, not the instantaneous tank level.
    # Fixed-volume and EC-adjustment modes also enforce their own residual budgets.
    if targets is not None and settings.mode_settings.mode != "fixed_session":
        for row in targets["channels"]:
            channel = row["channel_id"]
            opening = row["available_liters"]
            delivered = meters[channel]["session_volume_m3"]
            if opening is not None and delivered is not None and delivered * 1000 >= opening:
                reasons.append(f"{channel}:session_inventory_exhausted")
    effective_targets = mode_report["effective_flow_targets_l_per_h"]
    if effective_targets:
        try:
            comparisons = [
                _compare(
                    channel,
                    meters[channel]["flow_m3_h"],
                    target,
                    settings.tolerance_percent,
                )
                for channel, target in effective_targets.items()
            ]
        except (ValueError, OverflowError):
            comparisons = []
            reasons.append("invalid_corrected_flow_comparison")
    active = {row["channel_id"] for row in targets["channels"]} if targets is not None else set()
    # A completed channel has independent counter and zero-flow evidence.
    # It must remain stopped. Only unfinished channels need a calibrated setpoint.
    budget = mode_report.get("fixed_session_budget")
    if budget and not reasons:
        active.difference_update(budget["completed_channels"])
    setpoints = mode_report["pump_setpoints"]
    mode_report["setpoint_review"] = {
        "status": "blocked"
        if reasons
        else "calibrated_candidate"
        if active and set(setpoints) == active
        else "incomplete",
        "missing_channels": sorted(active - set(setpoints)),
        "mode": settings.mode_settings.mode,
        "requires_local_approval_and_independent_safety": True,
        "hardware_command": False,
    }
    if reasons:
        mode_report["pump_setpoints"] = {}
        mode_report["effective_flow_targets_l_per_h"] = {}
        mode_report["automatic_correction_allowed"] = False
        mode_report["ec_adjustment"] = None
    if settings.mode_settings.acid_review:
        acid_review = _acid_pump_review(plan, settings, observation_meters, gateway)
        capacity = _acid_capacity_review(plan, settings, observation_meters, gateway, reasons)
        acid_review["capacity_review"] = capacity
        acid_review["sensor_evidence"] = acid_sensor_evidence(
            settings.profile,
            process_observations(settings),
            observation_meters,
            settings.evaluated_at_s,
            settings.max_sample_age_s,
            "supplied_gateway_frame" if gateway is not None else "supplied_observations_only",
            settings.max_channel_skew_s,
        )
        if gateway is not None and (
            not gateway["accepted"]
            or not gateway["device_authentication_verified"]
            or "mixed_gateway_process_observations" in reasons
        ):
            evidence = acid_review["sensor_evidence"]
            evidence["status"] = "blocked"
            evidence["reasons"].append("acid_signed_gateway_authentication_required")
            for sensor in evidence["sensors"].values():
                sensor["accepted"] = False
                sensor["observation"].update(value=None, status="invalid_or_unverified")
        acid_review["nominal_flow_l_per_h"] = capacity["nominal_flow_l_per_h"]
        mode_report["acid_pump_review"] = acid_review
    if settings.mode_settings.industrial_review:
        mode_report["industrial_readiness"] = {
            "status": "blocked" if reasons else "diagnostic_review_complete",
            "reasons": list(reasons),
            "execution_authorized": False,
            "requires_independent_plc_safety": True,
            "ph_reagent_channels": settings.profile.ph_reagent_channels,
            "ph_reagent_execution_authorized": False,
            "ph_reagent_declarations": {
                role: reagent.diagnostic() for role, reagent in settings.profile.ph_reagents.items()
            },
            "ph_reagent_declarations_missing": sorted(
                settings.profile.ph_reagent_channels.keys() - settings.profile.ph_reagents.keys()
            ),
            "chemistry_module_declared": settings.profile.chemistry_module is not None,
            "physical_module_verified": False,
            "control_basis": {
                "proportional": "recipe_derived_ratio_per_carrier_volume",
                "fixed_session": "recipe_derived_total_channel_volume",
                "target_ec": "explicit_outlet_ec_with_bounded_recipe_ratio",
                "hybrid": "recipe_delivery_with_optional_bounded_ec_correction",
            }[settings.mode_settings.mode]
            if operator_review is None
            else operator_review["input_unit"],
            "ec_correction_configured": settings.mode_settings.ec_adjustment is not None,
            "acid_handoff": acid_handoff,
            "contract": contract,
            "contract_confirmed": settings.industrial_contract_fingerprint == contract["fingerprint"],
        }
    report = {
        "schema_version": 1,
        "session_id": settings.session_id,
        "mode_review": mode_report,
        "evaluated_at_s": settings.evaluated_at_s,
        "source": "supplied_gateway_frame" if gateway is not None else "supplied_observations_only",
        "gateway_review": gateway,
        "live_measurement": False,
        "equipment_profile_fingerprint": fingerprint,
        "main_flow_basis": expected_basis,
        "meters": meters,
        "session_material_amounts": _session_material_amounts(plan, meters, settings, fingerprint),
        "targets": targets if not reasons else None,
        "diagnostic_targets": targets if reasons else None,
        "comparisons": comparisons if not reasons else [],
        "feedback": _session_feedback(settings, meters, targets, comparisons, reasons),
        "proportional_contract": _proportional_contract(settings, meters, targets, reasons),
        "stop_required": bool(reasons),
        "safety_review": {
            "host_observation_stop_required": bool(reasons),
            "independent_plc_safety_verified": False,
            "hardware_stop_verified": False,
            "automatic_restart_allowed": False,
            "required_independent_protections": [
                "no_water_flow",
                "invalid_or_stale_sensor",
                "lease_expiry",
                "emergency_stop",
                "pressure_and_level",
            ],
        },
        "stop_latched_preview": bool(reasons),
        "stop_reasons": reasons,
        "automatic_restart_allowed": False,
        "hardware_command": False,
        "authorization": "not_authorized",
    }
    if settings.panel_intent is not None:
        report["plc_panel_request"] = prepare_plc_panel_request(report, settings)
    return report
