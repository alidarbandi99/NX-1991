
from math import isfinite

FACT_METRICS = {
    "air_temperature_high": ("air_temp_c", "above"),
    "air_temperature_low": ("air_temp_c", "below"),
    "humidity_high": ("rh_percent", "above"),
    "humidity_low": ("rh_percent", "below"),
    "cold_root": ("rootzone_temp_c", "below"),
    "high_demand": ("leaf_vpd_kpa", "above"),
    "wet_root": ("rootzone_vwc_percent", "above"),
    "dry_root": ("rootzone_vwc_percent", "below"),
}

def apply_severity(decision, metrics, facts):
    actions = decision.get("actions", [])
    for action in actions:
        scores = {}
        deviations = {}
        for fact in action.get("required_evidence", []):
            if facts.get(fact) is not True:
                continue
            if fact not in FACT_METRICS:
                continue
            metric, direction = FACT_METRICS[fact]
            row = metrics.get(metric, {})
            deviation = row.get("deviation", {}).get(direction)
            if direction in ("below", "above"):
                if isinstance(deviation, (int, float)):
                    if isfinite(deviation) and deviation >= 0:
                        deviations[fact] = float(deviation)
            value = row.get(direction)
            if value is None:
                value = row.get("membership", {}).get(direction)
                if value is None:
                    value = row.get("memberships", {}).get(direction)
            if isinstance(value, (int, float)):
                if isfinite(value) and 0 <= value <= 1:
                    scores[fact] = float(value)

        action["fuzzy_severity"] = (
            max(scores.values()) if scores else None
        )
        action["severity_evidence"] = scores
        action["engineering_deviation"] = (
            max(deviations.values()) if deviations else None
        )
        action["deviation_evidence"] = deviations

    actions.sort(key=lambda a: (
        not a.get("physical_constraint", False),
        a.get("priority", 99),
        -(a["engineering_deviation"]
          if a["engineering_deviation"] is not None else -1),
        -(a["fuzzy_severity"]
          if a["fuzzy_severity"] is not None else -1),
        a["key"]
    ))
    return decision
