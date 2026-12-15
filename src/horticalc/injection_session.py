"""Non-executable irrigation-session preview from explicit meter observations."""

import json
import math
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

from .industrial_control import PLCPanelIntent, prepare_plc_panel_request
from .injection_control import ModeSettings, process_guard, process_observations, review_mode
from .injection_equipment import Channel, EquipmentProfile, MeterChannel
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
from .injection_acid_review import acid_sensor_evidence as acid_sensor_evidence
from .injection_gateway import Fingerprint as Fingerprint
from .injection_gateway import GatewayAcceptRequest as GatewayAcceptRequest
from .injection_gateway import GatewayCheckpoint as GatewayCheckpoint
from .injection_gateway import GatewayFrame as GatewayFrame
from .injection_gateway import GatewayHistory as GatewayHistory
from .injection_gateway import GatewayHistoryEntry as GatewayHistoryEntry
from .injection_gateway import GatewayIdentity as GatewayIdentity
from .injection_gateway import GatewayPanelReceipt as GatewayPanelReceipt
from .injection_gateway import GatewayProof as GatewayProof
from .injection_gateway import GatewayReviewRequest as GatewayReviewRequest
from .injection_gateway import GatewaySimulationRequestCapability as GatewaySimulationRequestCapability
from .injection_gateway import PanelReceiptReference as PanelReceiptReference
from .injection_gateway import SIMULATION_REQUEST_HEADER_BYTES as SIMULATION_REQUEST_HEADER_BYTES
from .injection_gateway import SIMULATION_REQUEST_MAX_BYTES as SIMULATION_REQUEST_MAX_BYTES
from .injection_gateway import SIMULATION_REQUEST_PACKET_BYTES as SIMULATION_REQUEST_PACKET_BYTES
from .injection_gateway import SimulationRequestTransfer as SimulationRequestTransfer
from .injection_gateway import WindowsBLEProbeRequest as WindowsBLEProbeRequest
from .injection_gateway import _gateway_counter_fresh_at_acceptance as _gateway_counter_fresh_at_acceptance
from .injection_gateway import _gateway_fault_diagnostic as _gateway_fault_diagnostic
from .injection_gateway import _gateway_history_lock as _gateway_history_lock
from .injection_gateway import _gateway_monitor_report as _gateway_monitor_report
from .injection_gateway import _gateway_process_continuity as _gateway_process_continuity
from .injection_gateway import _gateway_process_review as _gateway_process_review
from .injection_gateway import _panel_receipt_review as _panel_receipt_review
from .injection_gateway import _save_gateway_history as _save_gateway_history
from .injection_gateway import _unique_json_object as _unique_json_object
from .injection_gateway import _verify_gateway_proof as _verify_gateway_proof
from .injection_gateway import _verify_history as _verify_history
from .injection_gateway import accept_gateway_frame as accept_gateway_frame
from .injection_gateway import review_gateway_frame as review_gateway_frame
from .injection_gateway import simulation_request_packets as simulation_request_packets
from .injection_gateway import simulation_request_transfer as simulation_request_transfer
from .snapshot_identity import snapshot_fingerprint
from .stock_delivery_balance import _session_delivery_plan as _session_delivery_plan
from .stock_injection import plan_stock_injection
from .stock_models import InjectionSettings, PumpOperatingPoint
from .stock_preparation_evidence import preparation_snapshot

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
