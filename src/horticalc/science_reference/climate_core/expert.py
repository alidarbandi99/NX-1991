"""Deterministic local expert system: measured inputs, numerical constraints, ranked actions."""
from .climate import _inverse_svp, actual_vapor_pressure_kpa
from .reference_bank import classify, reference_bank

def _row(metric, value, limits, unit):
    nearest = min(max(value, limits["min"]), limits["max"])
    return {"metric":metric,"value":value,"min":limits["min"],"max":limits["max"],
            "unit":unit,"status":classify(value,limits),"target":nearest,
            "adjustment":nearest-value}

def diagnose(reading, physics, target_rh, *, light=None):
    rows = []
    actions = []
    required = []
    conflict = False
    bank = reference_bank()
    co2_enrichment_review = None
    limits = bank["greenhouse_climate_profiles"].get(reading.crop)
    for key, unit, bank_key in (("air_temp_c","°C",(reading.period or "day")+"_air_temp_c"),("rh_percent","%","rh_percent")):
        supplied = (reading.reference_limits or {}).get(key)
        bound = supplied.model_dump() if supplied is not None else (limits or {}).get(bank_key)
        if bound is not None:
            row = _row(key, getattr(reading,key), bound, unit)
            row["reference"] = bound.get("reference") or (limits or {}).get("source")
            row["reference_scope"] = "User calibration or documented range" if supplied is not None else (limits or {}).get("scope")
            rows.append(row)
    if physics["leaf_condensation_possible"]:
        actions.append({"priority":1,"code":"avoid_condensation","metric":"leaf_temp_c",
                        "current":reading.leaf_temp_c,"target":physics["dewpoint_c"],
                        "relation":"greater_than","unit":"°C"})
    if reading.leaf_temp_c is None:
        required.append("leaf_temp_c")
    vpd_limits = None
    if reading.leaf_vpd_target_min_kpa is not None:
        vpd_limits = {"min":reading.leaf_vpd_target_min_kpa,"max":reading.leaf_vpd_target_max_kpa}
        vpd = _row("leaf_vpd_kpa",physics["leaf_vpd_kpa"],vpd_limits,"kPa")
        vpd["reference"] = reading.leaf_vpd_target_reference
        rows.append(vpd)
        if target_rh is not None:
            lo,hi = target_rh["min_percent"],target_rh["max_percent"]
            rh_bound = next((row for row in rows if row["metric"]=="rh_percent"),None)
            if rh_bound is not None:
                lo=max(lo,rh_bound["min"])
                hi=min(hi,rh_bound["max"])
            if lo<=hi:
                rh_row=_row("rh_percent",reading.rh_percent,{"min":lo,"max":hi},"%")
                if rh_row["adjustment"]:
                    actions.append({"priority":2,"code":"vpd_rh_correction","metric":"rh_percent",
                                    "current":reading.rh_percent,"target":rh_row["target"],
                                    "adjustment":rh_row["adjustment"],"min":lo,"max":hi,"unit":"%",
                                    "holds":"air_and_leaf_temperature"})
            else:
                conflict=True
        else:
            conflict=True
        if conflict or vpd["status"]!="within":
            # Leaf temperature alternative at fixed air temperature and RH; not an air heater setpoint.
            vapor = actual_vapor_pressure_kpa(reading.air_temp_c, reading.rh_percent)
            lo=_inverse_svp(vapor+vpd_limits["min"]) if vapor+vpd_limits["min"]>0 else None
            hi=_inverse_svp(vapor+vpd_limits["max"])
            if lo is not None and -40<=lo<=hi<=70:
                row=_row("leaf_temp_c",reading.leaf_temp_c,{"min":lo,"max":hi},"°C")
                if row["adjustment"]:
                    actions.append({"priority":3,"code":"vpd_leaf_temperature_alternative","metric":"leaf_temp_c",
                                    "current":row["value"],"target":row["target"],"adjustment":row["adjustment"],
                                    "min":lo,"max":hi,"unit":"°C","holds":"air_temperature_and_rh"})
    missing_limits = []
    root_profiles = bank.get("rootzone_temperature_profiles", {})
    for key, unit in (("rootzone_temp_c", "°C"), ("rootzone_vwc_percent", "%"), ("co2_ppm", "ppm")):
        value = getattr(reading, key)
        if value is None:
            continue
        supplied = (reading.reference_limits or {}).get(key)
        limits = supplied.model_dump() if supplied is not None else root_profiles.get(reading.crop) if key == "rootzone_temp_c" else None
        if key == "rootzone_vwc_percent" and not reading.rootzone_substrate:
            limits = None
        if limits is None:
            missing_limits.append(key)
            continue
        row = _row(key, value, limits, unit)
        row["reference"] = limits.get("reference", limits.get("source"))
        rows.append(row)
        if key == "co2_ppm" and row["status"] == "below":
            # The reference range is still reported; a low CO2 measurement is not a dosing request.
            ppfd = (light or {}).get("inside", {}).get("ppfd_umol_m2_s", reading.ppfd_umol_m2_s)
            reason = ("light_unknown" if ppfd is None else "no_measured_light" if ppfd == 0
                      else "ventilation_active" if reading.ventilation_on is True
                      else "verify_light_ventilation_and_safety")
            co2_enrichment_review = {
                "reason": reason, "ppfd_umol_m2_s": ppfd,
                "ventilation_on": reading.ventilation_on,
                "reference": "https://www.ontario.ca/page/supplemental-carbon-dioxide-greenhouses",
            }
            # Never suggest a numerical increase without confirmed photosynthetic light/ventilation.
            if reason != "verify_light_ventilation_and_safety" or reading.ventilation_on is None:
                continue
        if row["adjustment"]:
            actions.append({"priority":5,"code":"review_documented_range","metric":key,
                            "current":value,"target":row["target"],"adjustment":row["adjustment"],
                            "min":row["min"],"max":row["max"],"unit":unit,"reference":row["reference"]})
    for row in rows:
        if row["metric"] not in ("air_temp_c", "rh_percent") or not row["adjustment"]:
            continue
        if row["metric"]=="rh_percent" and vpd_limits is not None:
            # Do not issue mutually incompatible humidity advice.
            continue
        actions.append({"priority":4,"code":"crop_range_correction","metric":row["metric"],
                        "current":row["value"],"target":row["target"],"adjustment":row["adjustment"],
                        "min":row["min"],"max":row["max"],"unit":row["unit"]})
    required_context = []
    if reading.crop is None:
        required_context.extend(["crop", "period"])
    elif reading.crop not in bank["greenhouse_climate_profiles"] and reading.crop not in bank.get("field_profiles", {}):
        required_context.append("crop")
    if vpd_limits is None:
        required_context.append("leaf_vpd_target")
    return {"kind":"offline_rule_based_expert_system","bank_version":bank["version"],
            "co2_enrichment_review":co2_enrichment_review,
            "crop":reading.crop,"period":reading.period,"diagnoses":rows,
            "actions":sorted(actions,key=lambda a:a["priority"]),
            "required_measurements":required,"required_context":required_context,"missing_documented_ranges":missing_limits,"constraint_conflict":conflict,
            "automatic_actuator_commands":[]}
