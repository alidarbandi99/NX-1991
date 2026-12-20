"""Offline diagnostic envelopes for a simulated peer. No transport or dispatch."""
import math

from pydantic import Field

from ..snapshot_identity import snapshot_fingerprint
from .industrial_control import PLCPanelIntent
from .industrial_session import _FlowReview, _review_flows
from .injection_gateway import (
    GatewayCheckpoint, GatewayFrame, GatewayProof, PanelReceiptReference,
    review_session_gateway,
)


class PanelSimulation(_FlowReview):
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
    report = _review_flows(settings, reasons)
    report["gateway_review"] = gateway
    intent = settings.panel_intent
    if intent is None:
        return report
    result = report["plc_panel_request"] = {
        "status": "blocked", "request": None, "hardware_command": False,
        "execution_authorized": False, "operator_authenticated": False,
    }
    now = settings.evaluated_at_s
    if reasons:
        return report
    max_age = min(settings.max_sample_age_s, profile.ble_binding.max_sample_age_s)
    expires = min(sample.sampled_at_s + max_age for sample in settings.gateway_frame.samples.values())
    if not math.isfinite(expires) or expires <= now:
        reasons.append("no_valid_panel_lease")
    estimates = {}
    if not reasons and intent.action == "apply_recipe":
        for channel, target in settings.channel_targets_l_per_h.items():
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
    if reasons:
        report.update(stop_required=True, stop_latched_preview=True, targets=None)
        return report
    body = {
        **intent.model_dump(mode="json"), "schema_version": 1,
        "purpose": "diagnostic_request", "hardware_command": False,
        "plc_id": profile.plc_id, "profile_fingerprint": settings.profile_fingerprint,
        "session_id": settings.session_id, "issued_at_s": now, "expires_at_s": expires,
        "draft_fingerprint": snapshot_fingerprint(settings.channel_targets_l_per_h) if estimates else None,
        "setpoint_estimates": estimates,
    }
    result.update(status="prepared_not_sent", request={**body, "fingerprint": snapshot_fingerprint(body)})
    return report
