"""Dry-matter tissue classification and context-bound nutrient balance."""

import json
from pathlib import Path

from pydantic import BaseModel, ConfigDict, model_validator

from horticalc.tissue.plant_tissue import ELEMENTS, MACRO, _validate_assays
from horticalc.tissue.tissue_balance import balance_cnd, balance_dris


def references() -> dict:
    return json.loads((Path(__file__).parent / "tissue_diagnosis_references.json").read_text(encoding="utf-8"))


class DiagnosisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    reference_id: str
    composition: dict[str, float | None]
    sample_matches_reference: bool
    possible_spray_contamination: bool
    cultivar: str | None = None
    crop: str | None = None
    stage: str | None = None
    organ: str | None = None
    sample_basis: str = "dry_matter"

    @model_validator(mode="after")
    def validate_context(self):
        _validate_assays(self.composition, ELEMENTS, MACRO)
        if not self.sample_matches_reference:
            raise ValueError("Confirm that dry-matter sample part and stage match the reference")
        return self


def classify(value, rule):
    if value is None:
        return "unknownValue"
    if rule is None:
        return "noReference"
    deficient, low, high, excess = rule[:4]
    toxicity = rule[4] if len(rule) == 5 else None
    if toxicity is not None and value > toxicity:
        return "toxicity"
    if excess is not None and value > excess:
        return "excess"
    if deficient is not None and value < deficient:
        return "deficient"
    if value < low:
        return "below"
    if value > high:
        return "above"
    return "sufficient"


def deviation(value, rule, status):
    if value is None or rule is None or status in {"contamination", "methodReview"}:
        return None, None
    low, high = rule[1:3]
    boundary = min(max(value, low), high)
    delta = value - boundary
    percent = 0.0 if delta == 0 else 100 * delta / boundary if boundary > 0 else None
    return delta, percent


def action_code(key, status):
    if status in {"toxicity", "excess", "above"}:
        return "reviewSalinity" if key in {"Na", "Cl"} else "reviewExcess"
    if status in {"deficient", "below"}:
        if key in {"Ca", "B"}:
            return "reviewTransport"
        if key in {"Fe", "Mn", "Zn", "Cu"}:
            return "reviewPh"
        if key in {"K", "Mg"}:
            return "reviewCompetition"
        return "reviewSupply"
    if status in {"contamination", "methodReview"}:
        return "resample"
    return None


def diagnose(payload: DiagnosisRequest) -> dict:
    ref = next((item for item in references()["references"] if item["id"] == payload.reference_id), None)
    if ref is None:
        raise ValueError("Unknown diagnosis reference")
    for field in ("crop", "stage", "organ", "sample_basis"):
        given = getattr(payload, field)
        if given is not None and given != ref[field]:
            raise ValueError(f"Sample {field} does not match selected reference")
    if ref["cultivar"] and (payload.cultivar or "").strip().casefold() != ref["cultivar"].casefold():
        raise ValueError("Cultivar-specific reference requires exact cultivar match")
    rows = []
    for key in ELEMENTS:
        value = payload.composition.get(key)
        rule = ref["rules"].get(key)
        status = classify(value, rule)
        if value is not None and payload.possible_spray_contamination and key not in MACRO:
            status = "contamination"
        if key == "Fe" and ref["id"] == "cucumber_flower" and value is not None:
            status = "methodReview"
        delta, percent = deviation(value, rule, status)
        published = rule[4] if rule and len(rule) == 5 else None
        provisional = (
            rule[3]
            if rule and published is None and ref.get("provisional_toxicity_screen") == "excessive_cutoff"
            else None
        )
        threshold = published if published is not None else provisional
        screened = value is not None and status not in {"contamination", "methodReview"} and threshold is not None
        exceedance = max(0.0, 100 * (value - threshold) / threshold) if screened and threshold > 0 else None
        rows.append(
            {
                "element": key,
                "value": value,
                "unit": "%" if key in MACRO else "mg/kg",
                "status": status,
                "rule": rule,
                "deviation": delta,
                "deviation_percent": percent,
                "toxicity_screen_threshold": threshold,
                "toxicity_screen_basis": (
                    "published" if published is not None else "provisional" if provisional is not None else None
                ),
                "toxicity_screen_exceeded": value > threshold if screened else None,
                "toxicity_exceedance_percent": exceedance,
                "action": action_code(key, status),
            }
        )
    severity = {"toxicity": 0, "deficient": 1, "excess": 1, "below": 2, "above": 2}
    priorities = sorted(
        (row for row in rows if row["status"] in severity),
        key=lambda row: (severity[row["status"]], -abs(row["deviation_percent"] or 0), row["element"]),
    )
    for rank, row in enumerate(priorities, 1):
        row["priority"] = rank
    no_norm = {"available": False, "reason": "noBalanceReference"}
    dris = balance_dris(payload.composition, ref["dris"]) if "dris" in ref else no_norm
    if payload.possible_spray_contamination and "dris" in ref:
        dris = {"available": False, "reason": "contamination"}
    cnd = no_norm
    if "cnd" in ref:
        cnd = (
            {"available": False, "reason": "contamination"}
            if payload.possible_spray_contamination
            else balance_cnd(payload.composition, ref["cnd"])
        )

    # TISSUE EXPERT INTERPRETATION V1
    from .physiology_knowledge import explain, interactions

    states = {}
    interpretations = []

    for row in rows:
        element = row["element"]
        value = row.get("value")
        status = row["status"]

        if value is None:
            continue

        if status in {
            "contamination", "methodReview"
        }:
            continue

        state = str(status).lower()

        aliases = {
            "deficiency": "low",
            "deficient": "low",
            "below": "low",
            "sufficient": "adequate",
            "normal": "adequate",
            "optimal": "adequate",
            "above": "high",
            "excessive": "high",
            "toxicity": "toxic"
        }

        state = aliases.get(state,state)

        if state not in {
            "low","adequate","high","excess","toxic"
        }:
            continue

        states[element] = state
        explanation = explain(element,state)

        if not explanation:
            continue

        actions = {
            "low":
                "تامین و قابلیت جذب این عنصر در محیط ریشه بررسی و اصلاح شود.",
            "adequate":
                "تعادل فعلی این عنصر حفظ شود.",
            "high":
                "منابع تامین این عنصر بررسی و از مصرف اضافی جلوگیری شود.",
            "excess":
                "ورودی اضافی این عنصر کاهش یابد.",
            "toxic":
                "منبع تجمع عنصر شناسایی و اصلاح شود."
        }

        recommendation = actions[state]
        if element in {"Na", "Si"} and state == "low":
            recommendation = "صرفا بر اساس این مقدار، مصرف کود توصیه نمی‌شود."
        if element in {"Na", "Cl"} and state in {"high", "excess", "toxic"}:
            recommendation = "شوری و منابع سدیم و کلر در آب و محیط ریشه بررسی شوند."
        if state == "low" and element in {"Ca", "B"}:
            recommendation = "علاوه بر تامین عنصر، انتقال آب و سلامت ریشه بررسی شود."
        if state == "low" and element in {"Fe", "Mn", "Zn", "Cu"}:
            recommendation = "قابلیت جذب عنصر و pH محیط ریشه بررسی شود."
        item = {
            "element":element,
            "value":value,
            "unit":row.get("unit"),
            "status":status,
            "priority":row.get("priority"),
            "interpretation_fa":explanation,
            "recommendation_fa":recommendation
        }

        row["interpretation_fa"] = explanation
        row["recommendation_fa"] = recommendation
        interpretations.append(item)

    interpretations.sort(
        key=lambda item:item["priority"]
        if item["priority"] is not None else 999
    )

    combined_interpretation = interactions(states)

    return {
        "reference_id": ref["id"],
        "source": ref["source"],
        "context": {key: ref[key] for key in ("crop", "cultivar", "stage", "organ", "sample_basis")},
        "sample_cultivar": payload.cultivar,
        "rows": rows,
        "scientific_interpretation": interpretations,
        "combined_interpretation_fa": combined_interpretation,
        "private_expert": _private_tissue(rows),
        "specialist_evidence": tissue_evidence(rows),
        "possible_spray_contamination": payload.possible_spray_contamination,
        "dry_matter_mg_per_kg": {
            row["element"]: row["value"] * (10000 if row["unit"] == "%" else 1)
            if row["value"] is not None and row["status"] not in {"contamination", "methodReview"} else None
            for row in rows
        },
        "priorities": [row["element"] for row in priorities],
        "dris": dris,
        "cnd": cnd,
        "evidence": ref.get("evidence"),
        "field_use_approved": False,
        "automatic_actuator_commands": [],
    }

from .specialist_evidence import tissue_evidence

from .private_expert import run as run_private

def _private_tissue(rows):
    ev=tissue_evidence(rows)
    return run_private({'multiple_low':True if len(ev['low'])>=2 else None,'multiple_high':True if len(ev['high'])>=2 else None}, {r['element']:r['value'] for r in rows if r['value'] is not None and r['element'] not in ev['excluded']})
