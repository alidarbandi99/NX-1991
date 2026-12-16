"""Additional measured soil indicators; no universal fertility score or dose."""

from math import isclose

from .soil_threshold_engine import method_match

BASE_SATURATION_SOURCE = "https://www.nrcs.usda.gov/sites/default/files/2022-10/SSIR42-v6-pt1.pdf"


def supplementary_metrics(rows):
    result = {}
    if "OM" in rows:
        result["organic_matter_reported_percent"] = rows["OM"]["value"]
    if "BS" in rows:
        result["base_saturation_reported_percent"] = rows["BS"]["value"]
    keys = ("Ca_exchangeable", "Mg_exchangeable", "K_exchangeable", "Na_exchangeable", "CEC")
    if all(
        key in rows and rows[key]["unit"] == "cmolc/kg" and method_match(rows[key]["method"], "ammonium_acetate")
        for key in keys
    ):
        cec = rows["CEC"]["value"]
        if cec <= 0:
            result["base_saturation_status"] = "invalid_cec"
            return result
        value = 100 * sum(rows[key]["value"] for key in keys[:-1]) / cec
        result["base_saturation_calculated_percent"] = value
        result["base_saturation_source"] = BASE_SATURATION_SOURCE
        result["base_saturation_status"] = "review_excess_bases" if value > 100 else "screening"
        if (
            "BS" in rows
            and method_match(rows["BS"]["method"], "ammonium_acetate")
            and not isclose(value, rows["BS"]["value"], rel_tol=0.03, abs_tol=0.5)
        ):
            result["base_saturation_status"] = "reported_calculated_conflict"
    return result


# A transparent reference-compliance screen, NOT Cornell CASH or a locally
# calibrated yield prediction. All six indicators must have matched bounds.
# Total N is a reserve indicator, not available N.
FERTILITY_KEYS = ("pH", "EC", "OC", "N_total", "P", "K")
FERTILITY_GOOD = {
    "pH": {"adequate", "slightly_alkaline"},
    "EC": {"non_saline"},
    "OC": {"adequate", "high"},
    "N_total": {"adequate", "high"},
    "P": {"adequate"},
    "K": {"adequate"},
}
FERTILITY_REFERENCE = (
    "https://blogs.cornell.edu/whatscroppingup/2016/11/30/update-of-scoring-functions-for-cornell-soil-health-test/"
)
COMPACTION_REFERENCE = (
    "https://extension.psu.edu/diagnosing-soil-compaction-using-a-penetrometer-soil-compaction-tester"
)
PSI_PER_MPA = 145.03773773


def fertility_screen(lab_rows):
    """Report compliance with existing method-specific reference bands."""
    indexed = {row["key"]: row for row in lab_rows}
    indicators = []
    for key in FERTILITY_KEYS:
        row = indexed.get(key, {})
        eligible = bool(
            row.get("source")
            and row.get("method") != "unknown"
            and row.get("bands")
            and row.get("status") not in {"unknown", "measured"}
            and any(b["status"] in FERTILITY_GOOD[key] for b in row["bands"])
        )
        indicators.append(
            {
                "key": key,
                "status": row.get("status") if eligible else None,
                "in_range": (row["status"] in FERTILITY_GOOD[key] and not row.get("toxicity_risk"))
                if eligible
                else None,
                "source": row.get("source") if eligible else None,
            }
        )
    assessed = [item for item in indicators if item["in_range"] is not None]
    count = sum(item["in_range"] for item in assessed)
    hazard = any(row.get("toxicity_risk") or row.get("status") == "metal_above" for row in lab_rows)
    return {
        "method": "agrinest_reference_compliance_v1",
        "score_percent": 100 * count / len(FERTILITY_KEYS)
        if len(assessed) == len(FERTILITY_KEYS) and not hazard
        else None,
        "coverage_percent": 100 * len(assessed) / len(FERTILITY_KEYS),
        "in_range_count": count,
        "assessed_count": len(assessed),
        "required_count": len(FERTILITY_KEYS),
        "hazard": hazard,
        "indicators": indicators,
        "calibrated_soil_health_index": False,
        "reference_context": FERTILITY_REFERENCE,
    }


def physical_screen(rows, depth, metadata, metrics):
    """Measured observations only; never infer root depth from crop name."""
    root_depth = float(metadata["root_depth_cm"]) if metadata.get("root_depth_cm") else None
    overlap = None
    if root_depth is not None and depth is not None:
        overlap = max(0.0, min(root_depth, depth[1]) - depth[0])
    resistance = rows.get("penetration_resistance")
    compaction = "unknown"
    if resistance and resistance["method"] == "cone_penetrometer_field_capacity":
        compaction = (
            "high_restriction_risk" if resistance["value"] * PSI_PER_MPA >= 300 else "below_screening_threshold"
        )
    return {
        "measured_root_depth_cm": root_depth,
        "sample_depth_cm": depth,
        "root_overlap_cm": overlap,
        "texture_usda": metrics.get("texture_usda"),
        "compaction": compaction,
        "compaction_threshold_mpa": 300 / PSI_PER_MPA,
        "compaction_source": COMPACTION_REFERENCE,
        "measurements": {
            key: rows[key]
            for key in ("bulk_density", "penetration_resistance", "infiltration_rate", "aggregate_stability")
            if key in rows
        },
        "physical_damage_confirmed": False,
    }
