"""Read-only assessment of one independent, timestamped wired observation."""
import math

from pydantic import Field

from .industrial_session import _FlowReview, _review_flows


class WiredObservation(_FlowReview):
    session_id: str = Field(min_length=1, max_length=120)

    @property
    def gateway_frame(self):
        return None


def review_wired_snapshot(settings: WiredObservation, mailbox, inventory, journal):
    """No transport access. Existing or unresolved journals must never restart."""
    if journal.exists():
        raise ValueError("Existing session cannot be resumed")
    profile = settings.profile
    instruments = profile.live_instrumentation
    if profile.transport not in {"modbus_tcp", "modbus_rtu"} or not instruments or not instruments.timestamped:
        raise ValueError("Timestamped wired instrumentation required")
    mailbox.validate_measurements(profile, instruments)
    report = _review_flows(settings, [])
    reasons = report["stop_reasons"]
    points = {}
    pressure = settings.mode_settings.pressure_reading
    if pressure is None or settings.mode_settings.pressure_limit is None:
        reasons.append("pressure_evidence_required")
    if settings.mode_settings.level_reading is None or settings.mode_settings.level_limit is None:
        reasons.append("level_evidence_required")
    if not reasons:
        for channel, target in settings.channel_targets_l_per_h.items():
            curve = profile.pump_curves.get(channel)
            available = inventory.get(channel)
            if (not curve or type(available) not in (int, float) or not math.isfinite(available)
                    or not 0 < target * mailbox.lease_ms / 3600000 <= available):
                reasons.append(f"{channel}:curve_or_inventory_missing")
                break
            try:
                value = curve.interpolate(target, pressure.value)
            except ValueError:
                reasons.append(f"{channel}:curve_outside_calibration")
                break
            points[channel] = {"unit": curve.unit, "value": value}
    if reasons:
        report.update(stop_required=True, stop_latched_preview=True, targets=None)
        points = {}
    else:
        mailbox.encode_setpoints(points, require_declared_units=True)
    return {
        "report": report, "estimates": points,
        "status": "blocked" if reasons else "software_prerequisites_reviewed",
        "physical_dispatch_authorized": False,
    }
