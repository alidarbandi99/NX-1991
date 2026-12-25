"""Offline diagnostic envelopes for a simulated peer. No transport or dispatch."""
import math

from pydantic import Field

from ..snapshot_identity import snapshot_fingerprint
from .industrial_control import PLCPanelIntent, ec_multiplier
from .industrial_session import _FlowReview, _review_flows
from .injection_control import _process_sample_coherent, _valid_ec_reading, _valid_ph_reading
from .injection_gateway import (
    GatewayCheckpoint,
    GatewayFrame,
    GatewayProof,
    PanelReceiptReference,
    review_session_gateway,
)
from .volume_review import VolumeProgram


class PanelSimulation(_FlowReview):
    program: VolumeProgram | None = None
    session_id: str = Field(min_length=1, max_length=120)
    gateway_frame: GatewayFrame
    gateway_previous: GatewayCheckpoint
    gateway_proof: GatewayProof
    panel_intent: PLCPanelIntent | None = None
    panel_receipt_reference: PanelReceiptReference | None = None


def review_panel_simulation(settings: PanelSimulation) -> dict:
    reasons = []
    settings, gateway = review_session_gateway(settings, reasons)
    profile = settings.profile
    if not gateway["device_authentication_verified"] or not profile.plc_id:
        reasons.append("signed_plc_frame_required")
    intent = settings.panel_intent
    action = intent.action if intent is not None else "active_review"
    if action == "stop":
        # A safe-stop request is never blocked by process evidence (flow, EC, pH, level, pressure);
        # the findings stay in the report. Identity, signature and lease checks still apply.
        process_reasons: list[str] = []
        report = _review_flows(settings, process_reasons, enforce_flow_match=False)
        report["process_findings_not_blocking_stop"] = process_reasons
        report["stop_reasons"] = [*reasons, *process_reasons]
        report["stop_required"] = report["stop_latched_preview"] = True
    else:
        # Requests to claim, release or start (apply) are issued while pumps are off, so measured channel
        # flow cannot be required to match yet. A review of active injection (no panel intent) enforces it.
        report = _review_flows(settings, reasons, enforce_flow_match=action == "active_review")
    report["gateway_review"] = gateway
    meters = report["meters"]
    mode = settings.mode_settings
    inlet, outlet = mode.ec_inlet_reading, mode.ec_reading
    coherent = (all(_valid_ec_reading(settings, r) and _process_sample_coherent(settings, meters, r)
                    for r in (inlet, outlet)) and settings.max_channel_skew_s is not None
                and abs(inlet.sampled_at_s - outlet.sampled_at_s) <= settings.max_channel_skew_s)
    report["mode_review"]["dual_ec"] = {"coherent": coherent}
    report["mode_review"]["dual_ph"] = {
        key: r.value if _valid_ph_reading(settings, r) else None
        for key, r in (("inlet", mode.ph_inlet_reading), ("outlet", mode.ph_reading))
    }
    if intent is None:
        return report
    result = report["plc_panel_request"] = {
        "status": "blocked", "request": None, "hardware_command": False,
        "execution_authorized": False, "operator_authenticated": False,
    }
    now = settings.evaluated_at_s
    if intent.action == "release":
        # Do not relinquish ownership with active or unverified delivery.
        for channel in settings.channel_targets_l_per_h:
            meter = report["meters"].get(channel, {})
            if meter.get("status") != "valid" or meter.get("flow_m3_h") != 0:
                reasons.append(f"{channel}:release_requires_verified_zero_delivery_flow")
        if reasons:
            report.update(stop_required=True, stop_latched_preview=True, targets=None)
    if reasons:
        return report
    max_age = min(settings.max_sample_age_s, profile.ble_binding.max_sample_age_s)
    expires = min((sample.sampled_at_s + max_age for sample in settings.gateway_frame.samples.values()), default=now)
    if not math.isfinite(expires) or expires <= now:
        reasons.append("no_valid_panel_lease")
    estimates = {}
    if not reasons and intent.action == "apply_recipe":
        targets = settings.channel_targets_l_per_h
        program = settings.program
        if program is not None:
            try:
                targets = _panel_targets(settings, meters, coherent)
            except (ValueError, OverflowError) as exc:
                reasons.append(str(exc))
        elif mode.mode != "proportional" or mode.ec_adjustment is not None:
            reasons.append("numeric_program_required")
        for channel, target in targets.items():
            if reasons:
                break
            curve = profile.pump_curves.get(channel)
            if curve is None:
                reasons.append(f"{channel}:pump_curve_required")
                break
            try:
                value = curve.interpolate(target, profile.pumps[channel].calibrated_pressure_bar)
            except ValueError:
                reasons.append(f"{channel}:uncalibrated_setpoint")
                break
            estimates[channel] = {"value": value, "unit": curve.unit}
            if mode.mode == "fixed_session":
                estimates[channel]["session_limit_liters"] = program.doses[channel]
    if reasons:
        report.update(stop_required=True, stop_latched_preview=True, targets=None)
        return report
    body = {
        **intent.model_dump(mode="json"), "schema_version": 1,
        "purpose": "diagnostic_request", "hardware_command": False,
        "plc_id": profile.plc_id, "profile_fingerprint": settings.profile_fingerprint,
        "session_id": settings.session_id, "issued_at_s": now, "expires_at_s": expires,
        "draft_fingerprint": snapshot_fingerprint(targets) if estimates else None,
        "setpoint_estimates": estimates,
    }
    result.update(status="prepared_not_sent", request={**body, "fingerprint": snapshot_fingerprint(body)})
    return report

def _panel_targets(settings, meters, coherent):
    """Apply signed carrier observations to an explicit, simulated concentrate program."""
    program = settings.program
    mode = settings.mode_settings
    profile = settings.profile
    if (program.doses.keys() != settings.channel_targets_l_per_h.keys() or "direct" in program.doses
            or program.acid_reconciliation_pending or program.acid_receipt or program.acid_inventory
            or set(profile.ph_reagent_channels.values()) & program.doses.keys()):
        raise ValueError("unsupported_or_unreconciled_panel_program")
    carrier = meters["main"]["flow_m3_h"] * 1000
    delivered = meters["main"]["session_volume_m3"]
    if delivered is None or delivered * 1000 >= program.carrier_liters:
        raise ValueError("carrier_budget_missing_or_exhausted")
    remaining = 1 - delivered * 1000 / program.carrier_liters
    multiplier = 1.0
    policy = mode.ec_adjustment
    if mode.mode in ("hybrid", "target_ec"):
        if (not coherent or not policy or policy.nutrient_bounds_mg_per_l
                or not mode.industrial_review or not mode.require_dual_ec
                or not {"ph", "ph_inlet", "pressure", "level"} <= set(profile.ble_binding.process_sensors)):
            raise ValueError("incomplete_panel_ec_evidence")
        reading = mode.ec_reading
        if reading.sampled_at_s < policy.last_change_at_s:
            raise ValueError("ec_reading_predates_last_change")
        multiplier, _ = ec_multiplier(settings, reading.value, mode.ec_target_mS_cm, policy)
    elif policy is not None:
        raise ValueError("invalid_panel_adjustment_mode")
    targets = {}
    for channel, amount in program.doses.items():
        meter = meters[channel]
        flow = carrier * amount / program.carrier_liters
        actual = meter["flow_m3_h"] * 1000
        if policy and (actual or multiplier != 1):
            expected = flow * policy.previous_multiplier
            if abs(actual - expected) > expected * settings.tolerance_percent / 100:
                raise ValueError("ec_actual_flow_requires_review")
        target = flow * multiplier
        pump = profile.pumps[channel]
        consumed = meter["session_volume_m3"]
        ceiling = min(program.available_liters.get(channel, 0), amount * (policy.maximum_multiplier if policy else 1))
        if consumed is None or consumed * 1000 >= ceiling:
            raise ValueError("panel_inventory_missing_or_exhausted")
        projected = consumed * 1000 + remaining * amount * multiplier
        if ((projected > ceiling and not math.isclose(projected, ceiling, rel_tol=1e-9))
                or program.available_liters.get(channel, 0) < amount * multiplier
                or not math.isfinite(target) or not pump.min_flow_l_per_h <= target <= pump.max_flow_l_per_h):
            raise ValueError("panel_inventory_or_calibration_limit")
        if mode.industrial_review and not math.isclose(mode.pressure_reading.value, pump.calibrated_pressure_bar):
            raise ValueError("panel_pressure_outside_calibration")
        targets[channel] = target
    if math.fsum(targets.values()) > (profile.simultaneous_max_flow_l_per_h or 0):
        raise ValueError("simultaneous_capacity_exceeded")
    return targets
