"""Signed, read-only gateway review and durable continuity; no physical dispatch."""

import json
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

from ..paths import user_dir
from ..snapshot_identity import snapshot_fingerprint
from .industrial_control import PLCPanelIntent
from .injection_acid_review import acid_sensor_evidence
from .injection_control import ModeSettings, ProcessReading, process_observations
from .injection_equipment import Channel, EquipmentProfile, MeterChannel, ProcessName
from .injection_observations import (
    CounterValue,
    MeterObservation,
    _counter_evidence_complete,
    _counter_has_evidence,
    review_meter_observations,
)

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


def review_session_gateway(settings, reasons):
    """Use the existing authenticated gateway review to select session observations."""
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
    return settings, gateway
