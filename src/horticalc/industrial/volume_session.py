"""Non-executable irrigation-session preview from explicit meter observations."""

import math
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

from ..snapshot_identity import snapshot_fingerprint as snapshot_fingerprint
from .volume_review import InjectionSettings, PumpOperatingPoint, review_delivery
from .volume_modes import (
    ReviewMode,
    industrial_readiness_report,
    review_mode,
    _fixed_nominal_flow_review_only,
    _industrial_contract,
)
from .injection_control import process_guard
from .injection_acid_review import review_session_acid
from .injection_equipment import Channel, EquipmentProfile, MeterChannel, _industrial_profile_reasons
from .injection_feedback import (
    _compare,
    _feedback_sample_skew,
    _proportional_contract,
    _session_feedback,
    _session_material_amounts,
)
from .injection_gateway import Fingerprint, GatewayFrame, GatewayCheckpoint, GatewayProof, review_session_gateway
from .injection_observations import CounterCheckpoint, MeterObservation, _meter


class SessionPreviewSettings(BaseModel):
    """Simulation/diagnostic input, not a PLC state or a trusted live measurement."""

    model_config = ConfigDict(extra="forbid")
    session_id: str = Field(min_length=1, max_length=120)
    evaluated_at_s: FiniteFloat = Field(ge=0)
    max_sample_age_s: FiniteFloat = Field(gt=0)
    max_channel_skew_s: FiniteFloat | None = Field(default=None, gt=0, exclude_if=lambda value: value is None)
    max_observation_gap_s: FiniteFloat | None = Field(default=None, gt=0, exclude_if=lambda value: value is None)
    minimum_main_flow_m3_h: FiniteFloat = Field(gt=0)
    tolerance_percent: FiniteFloat = Field(ge=0, le=100)
    communication_ok: bool = Field(strict=True)
    previous_stop_latched: bool = Field(strict=True)
    profile: EquipmentProfile
    profile_fingerprint: Fingerprint
    main_flow_basis: Literal["carrier", "final"]
    mode_settings: ReviewMode = Field(default_factory=ReviewMode)
    acid_receipt_fingerprint: Fingerprint | None = None
    acid_capacity_fingerprint: Fingerprint | None = None
    panel_intent: None = None
    panel_receipt_reference: None = None
    industrial_contract_fingerprint: Fingerprint | None = Field(default=None, exclude_if=lambda value: value is None)
    pumps: dict[Channel, PumpOperatingPoint] = Field(default_factory=dict, max_length=13)
    simultaneous_max_flow_l_per_h: FiniteFloat | None = Field(default=None, gt=0)
    samples: dict[MeterChannel, MeterObservation] = Field(default_factory=dict, max_length=14)
    gateway_frame: GatewayFrame | None = None
    gateway_previous: GatewayCheckpoint | None = None
    gateway_proof: GatewayProof | None = None
    counter_baselines: dict[MeterChannel, CounterCheckpoint] = Field(default_factory=dict, max_length=14)
    previous_counters: dict[MeterChannel, CounterCheckpoint] = Field(default_factory=dict, max_length=14)


def preview_injection_session(plan, settings: SessionPreviewSettings):
    """Reuse the existing injection planner; never issue or authorize a command."""
    acid_handoff = (
        {"status": "requires_upstream_review", "additional_acid_dose_authorized": False}
        if plan["acid_reconciliation_pending"]
        else None
    )
    inventory = plan.get("acid_inventory")
    if inventory and not acid_handoff:
        reconciled = inventory["balanced"] and math.isclose(inventory["dose_ml"], inventory["expected_ml"], rel_tol=1e-9)
        acid_handoff = {
            "status": "upstream_inventory_reconciled" if reconciled else "requires_upstream_review",
            "adjusters": {inventory["name"]: {"dose": inventory["dose_ml"], "unit": "mL"}},
            "nutrient_contribution_mg_per_l": inventory["contributions"],
            "additional_acid_dose_authorized": False,
        }
    operator_review = None
    mode = settings.mode_settings
    if mode.channel_targets is not None and plan["delivery"].get("acid_receipt"):
        raise ValueError("Acid receipt requires unchanged carrier and dose volumes")
    if mode.channel_targets is not None:
        supplied = mode.channel_targets
        if mode.mode not in {"proportional", "fixed_session"} or plan["mode"] == "direct":
            raise ValueError("Independent target overrides require concentrate delivery")
        if set(supplied) != {tank["id"] for tank in plan["tanks"]}:
            raise ValueError("Specify all active channels")
        volume = plan["liters"]
        if mode.mode == "fixed_session":
            volumes = supplied
            carrier = volume - math.fsum(volumes.values())
        else:
            carrier = volume / (1 + math.fsum(supplied.values()) / 1000)
            volumes = {name: carrier * (ratio / 1000) for name, ratio in supplied.items()}
        if not math.isfinite(carrier) or carrier <= 0:
            raise ValueError("Channel targets must leave positive carrier water")
        tanks, materials, differences = [], [], {}
        for tank in plan["tanks"]:
            channel = tank["id"]
            original = tank["dose_ml"] / 1000
            new = volumes[channel]
            if not math.isfinite(new * 1000) or new <= 0:
                raise ValueError("Invalid channel volume")
            tanks.append({**tank, "dose_ml": new * 1000})
            for name, concentration in tank.get("prepared", {}).get("amounts_per_l", {}).items():
                materials.append(
                    {
                        "name": name,
                        "unit": "g",
                        "recipe_amount": original * concentration,
                        "session_amount": new * concentration,
                    }
                )
                delta = (new - original) * concentration * 1000 / volume
                differences[name] = differences.get(name, 0) + delta
        operator_review = {
            "carrier_liters": carrier,
            "stock_liters": volumes,
            "materials": materials,
            "material_difference_mg_per_l": differences,
        }
        plan = {**plan, "tanks": tanks, "delivery": {**plan["delivery"], "carrier_water_liters": carrier}}

    direct = plan["mode"] == "direct"
    expected_basis = "final" if direct else "carrier"
    channels = ["direct"] if direct else [tank["id"] for tank in plan["tanks"]]
    reasons = []
    if plan["delivery"].get("acid_receipt") and not mode.acid_review:
        reasons.append("acid_receipt_requires_dedicated_review")
    if acid_handoff and acid_handoff["status"] == "requires_upstream_review":
        reasons.append("industrial_acid_requires_upstream_recipe_reconciliation")
    settings, gateway = review_session_gateway(settings, reasons)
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
            targets = review_delivery(plan, injection)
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
    if mode.acid_review:
        mode_report["acid_pump_review"] = review_session_acid(plan, settings, observation_meters, gateway, reasons)
    if operator_review is not None:
        mode_report["operator_targets"] = operator_review
    # Verified terminal counters remain relevant even when an interlock prevents planning.
    main_volume = meters["main"]["session_volume_m3"]
    if (mode.mode == "fixed_session" and main_volume is not None
            and meters["main"]["counter_status"] == "calculated_from_counter"
            and "session_water_target_reached" not in mode_reasons
            and main_volume * 1000 >= (plan["liters"] if direct else plan["delivery"]["carrier_water_liters"])):
        reasons.append("session_water_target_reached")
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
    if settings.mode_settings.industrial_review:
        mode_report["industrial_readiness"] = industrial_readiness_report(
            settings, reasons, acid_handoff, contract, operator_review
        )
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
    return report
