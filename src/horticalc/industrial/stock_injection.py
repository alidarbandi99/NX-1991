"""Hydraulic draft targets derived from a preparation, without physical commands."""

from __future__ import annotations

import math

from ..snapshot_identity import snapshot_fingerprint
from ..validation import positive_float
from .stock_models import InjectionSettings
from .stock_preparation_evidence import preparation_snapshot


def _pump_target(channel, required_liters, duration, operating_point, stock_available_liters=None):
    required_flow = positive_float(required_liters / duration, "required pump flow")
    findings = []
    pump_inventory = operating_point.available_liters if operating_point is not None else None
    if (
        stock_available_liters is not None
        and pump_inventory is not None
        and not math.isclose(stock_available_liters, pump_inventory, rel_tol=1e-9, abs_tol=1e-9)
    ):
        raise ValueError(f"Pump inventory for channel {channel} disagrees with prepared stock inventory")
    available = stock_available_liters if stock_available_liters is not None else pump_inventory
    if operating_point is None:
        findings.append("equipment_not_declared")
    else:
        if not operating_point.min_flow_l_per_h <= required_flow <= operating_point.max_flow_l_per_h:
            findings.append("outside_declared_flow_range")
        if not math.isclose(
            operating_point.operating_pressure_bar, operating_point.calibrated_pressure_bar, rel_tol=1e-9, abs_tol=1e-9
        ):
            findings.append("pressure_not_at_calibrated_point")
        if available is None:
            findings.append("inventory_not_declared")
    if available is not None and available < required_liters:
        findings.append("insufficient_available_inventory")
    return {
        "channel_id": channel,
        "required_flow_l_per_h": required_flow,
        "required_liters": required_liters,
        "operating_point": operating_point.model_dump() if operating_point is not None else None,
        "available_liters": available,
        "available_runtime_h": available / required_flow if available is not None else None,
        "findings": findings,
    }


def _simultaneous_capacity(channels, settings, final_flow):
    """Check declared shared throughput and intersect calibrated channel ranges."""
    total = math.fsum(channel["required_flow_l_per_h"] for channel in channels)
    limit = settings.simultaneous_max_flow_l_per_h
    findings = []
    if len(channels) > 1 and limit is None:
        findings.append("simultaneous_capacity_not_declared")
    if limit is not None and total > limit:
        findings.append("simultaneous_capacity_exceeded")
    lower, upper = [], []
    for channel in channels:
        point = channel["operating_point"]
        if point is None or "pressure_not_at_calibrated_point" in channel["findings"]:
            break
        fraction = channel["required_flow_l_per_h"] / final_flow
        lower.append(point["min_flow_l_per_h"] / fraction)
        upper.append(point["max_flow_l_per_h"] / fraction)
    else:
        if upper and (len(channels) == 1 or limit is not None):
            if limit is not None:
                upper.append(limit / (total / final_flow))
            if max(lower) > min(upper):
                findings.append("no_common_calibrated_flow_range")
            else:
                return {
                    "total_target_flow_l_per_h": total,
                    "declared_max_flow_l_per_h": limit,
                    "min_final_flow_l_per_h": max(lower),
                    "max_final_flow_l_per_h": min(upper),
                }, findings
    return {
        "total_target_flow_l_per_h": total,
        "declared_max_flow_l_per_h": limit,
        "min_final_flow_l_per_h": None,
        "max_final_flow_l_per_h": None,
    }, findings


def _controller_draft(plan, injection, settings):
    """Bind the non-executable target data to its preparation and declared equipment."""
    preparation = preparation_snapshot(plan)
    preparation_id = snapshot_fingerprint(preparation)
    draft = {
        "schema": "agrinest.injection-targets",
        "schema_version": 1,
        "hardware_command": False,
        "authorization": "not_authorized",
        "requires_operator_review": True,
        "preparation_fingerprint": preparation_id,
        "preparation": preparation,
        "flow_basis": settings.flow_basis,
        "final_flow_l_per_h": injection["final_flow_l_per_h"],
        "carrier_flow_l_per_h": injection["carrier_flow_l_per_h"],
        "duration_h": injection["duration_h"],
        "channels": injection["channels"],
        "simultaneous_capacity": injection["simultaneous_capacity"],
        "status": injection["status"],
        "findings": injection["findings"],
        "separate_materials": injection["separate_materials"],
    }
    if settings.equipment_profile is not None:
        draft["equipment_profile"] = settings.equipment_profile.descriptor()
    draft["draft_fingerprint"] = snapshot_fingerprint(draft)
    return draft


def plan_stock_injection(plan: dict, settings: InjectionSettings) -> dict:
    """Size a draft using the existing plan's volume balance; no hardware I/O."""
    if not plan["complete"]:
        return {"status": "incomplete_preparation", "hardware_command": False, "channels": []}
    direct = plan["mode"] == "direct"
    delivery = plan["delivery"]
    volume = plan["liters"]
    carrier_fraction = delivery["carrier_water_liters"] / volume
    if direct and settings.flow_basis != "final":
        raise ValueError("Direct transfer requires the flow of the finished nutrient solution")
    final_flow = settings.flow_l_per_h if settings.flow_basis == "final" else settings.flow_l_per_h / carrier_fraction
    final_flow = positive_float(final_flow, "final flow")
    duration = positive_float(volume / final_flow, "delivery duration")
    required = {"direct": volume} if direct else {tank["id"]: tank["dose_ml"] / 1000 for tank in plan["tanks"]}
    if set(settings.pumps) - set(required):
        raise ValueError("Pump details refer to an inactive delivery channel")
    profile = settings.equipment_profile
    if profile is not None:
        for channel, point in settings.pumps.items():
            calibration = profile.pumps.get(channel)
            if calibration is None or any(
                getattr(point, key) != value for key, value in calibration.model_dump().items()
            ):
                raise ValueError(f"Pump calibration for channel {channel} disagrees with equipment profile")
        if profile.simultaneous_max_flow_l_per_h is not None:
            if settings.simultaneous_max_flow_l_per_h not in (None, profile.simultaneous_max_flow_l_per_h):
                raise ValueError("Shared pump capacity disagrees with equipment profile")
            settings = settings.model_copy(
                update={"simultaneous_max_flow_l_per_h": profile.simultaneous_max_flow_l_per_h}
            )
    stock_inventory = {tank["id"]: tank["available_liters"] for tank in plan["tanks"] if "available_liters" in tank}
    channels = [
        _pump_target(channel, amount, duration, settings.pumps.get(channel), stock_inventory.get(channel))
        for channel, amount in required.items()
    ]
    separate = [] if direct else [item["name"] for item in plan["ingredients"] if item["assignment"] == "separate"]
    findings = []
    if not plan["exportable"]:
        findings.append("preparation_not_exportable")
    if separate:
        findings.append("separate_material_additions_not_in_pump_targets")
    if any(channel["findings"] for channel in channels):
        findings.append("equipment_or_inventory_review")
    capacity, capacity_findings = _simultaneous_capacity(channels, settings, final_flow)
    findings.extend(capacity_findings)
    report = {
        "schema_version": 1,
        "status": "review_required" if findings else "calculated_draft",
        "hardware_command": False,
        "mode": "direct_transfer" if direct else "concentrate_injection",
        "input_flow_basis": settings.flow_basis,
        "input_flow_l_per_h": settings.flow_l_per_h,
        "final_flow_l_per_h": final_flow,
        "carrier_flow_l_per_h": None if direct else final_flow * carrier_fraction,
        "direct_liquid_flow_l_per_h": None if direct else delivery["direct_liquid_liters"] / duration,
        "duration_h": duration,
        "channels": channels,
        "simultaneous_capacity": capacity,
        "separate_materials": separate,
        "findings": findings,
        "assumptions": ["constant_flow", "additive_volume", "no_hydraulic_or_hardware_approval"],
    }
    report["controller_draft"] = _controller_draft(plan, report, settings)
    return report
