# OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
"""Independent soil laboratory HTTP adapter."""

from typing import Any

from fastapi import APIRouter
from pydantic import Field
from pydantic import BaseModel, ConfigDict

from api.response_fields import request_input_errors
from horticalc.soil.soil_expert_report import BANK as SOIL_EXPERT_BANK
from horticalc.soil.soil_interpreter import ELEMENTS, METALS_BANK, NAMES, PROPERTIES, diagnose_manual
from horticalc.soil.soil_report_en import english_report, name_en
from horticalc.soil.soil_threshold_engine import BANK

router = APIRouter()


class SoilPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    data: dict[str, Any]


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
            "NO3_N": ["kcl_extract"],
            "NH4_N": ["kcl_extract"],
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
def soil_test(payload: SoilPayload) -> dict:
    with request_input_errors(raw_mapping=True):
        result = diagnose_manual(payload.data)
        result["report_en"] = english_report(result)
        return result



class ExpertQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sample: SoilPayload
    question: str = Field(min_length=1,max_length=1000)
    session: dict | None = None
    previous: SoilPayload | None = None
    scenario: SoilPayload | None = None
    errors: dict[str, float] | None = None


@router.post("/soil-test/expert-question")
def expert_question(payload: ExpertQuestion) -> dict:
    from horticalc.soil.private_expert.dialogue import respond
    from horticalc.soil.private_expert.analysis import assess
    with request_input_errors():
        def review(sample, errors=None):
            if sample is None:
                return None
            outcome = soil_test(sample)
            if not errors:
                return outcome["private_expert"]
            if errors.keys()-outcome["private_expert"]["evidence"].keys():
                raise ValueError("Unknown metric in error bounds")
            return assess(outcome["laboratory_report"]["rows"],outcome["physical_screen"],outcome["fertility_screen"],sample.data,errors)
        return respond(payload.question,review(payload.sample,payload.errors),payload.session,
                       review(payload.previous),review(payload.scenario))
