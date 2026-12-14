"""Independent soil laboratory HTTP adapter."""

from fastapi import APIRouter, HTTPException

from api.science_payload import SciencePayload
from horticalc.science_reference.soil_expert_report import BANK as SOIL_EXPERT_BANK
from horticalc.science_reference.soil_interpreter import ELEMENTS, METALS_BANK, NAMES, PROPERTIES, diagnose_manual
from horticalc.science_reference.soil_threshold_engine import BANK
from horticalc.soil_report_en import english_report, name_en

router = APIRouter()


@router.get("/soil-test/schema")
def soil_schema() -> dict:
    methods = {}
    for key in sorted(ELEMENTS | set(PROPERTIES)):
        known = sorted(
            {rule["method"] for rule in BANK["soil_rules"] if rule["key"] == key and isinstance(rule["method"], str)}
        )
        extras = {
            "EC": ["saturated_paste_extract_25c"],
            "pH": ["saturated_paste_extract", "water_1_2_5"],
            "OM": ["loss_on_ignition", "lab_reported_organic_matter"],
            "BS": ["ammonium_acetate"],
            "bulk_density": ["undisturbed_core"],
            "penetration_resistance": ["cone_penetrometer_field_capacity", "cone_penetrometer_other_moisture"],
            "infiltration_rate": ["double_ring_infiltrometer"],
            "aggregate_stability": ["wet_sieving"],
            "OC": ["walkley_black"],
            "N_total": ["kjeldahl"],
            "TNV": ["back_titration"],
            "sand": ["hydrometer"],
            "silt": ["hydrometer"],
            "clay": ["hydrometer"],
            "SAR": ["saturated_paste_extract"],
        }
        if key in METALS_BANK:
            known.append(METALS_BANK[key]["method"])
        methods[key] = {
            "unit": PROPERTIES.get(key, "mg/kg_dry_soil"),
            "methods": ["unknown", *sorted(set(known + extras.get(key, [])))],
            "name_fa": NAMES.get(key, key),
            "name_en": METALS_BANK[key]["name_en"] if key in METALS_BANK else name_en(key),
        }
    return {
        "measurements": methods,
        "profiles": ["iran_lab_general", "iran_calcareous_olsen", "fao_mediterranean_greenhouse"],
        "source": "AGRINEST reference soil engine",
        "crops": {key: entry[2] for key, entry in SOIL_EXPERT_BANK["crops"].items()},
    }


@router.post("/soil-test/diagnose")
def soil_test(payload: SciencePayload) -> dict:
    try:
        result = diagnose_manual(payload.data)
        result["report_en"] = english_report(result)
        return result
    except (ValueError, KeyError, TypeError, ArithmeticError) as exc:
        raise HTTPException(422, detail=str(exc)) from exc
