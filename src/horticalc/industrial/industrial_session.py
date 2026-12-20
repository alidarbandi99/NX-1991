"""Read-only flow observations, independent of recipe preparation."""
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


def _review_flows(settings: _FlowReview, reasons: list[str]) -> dict:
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
        if main_check["status"] != "within_tolerance":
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
