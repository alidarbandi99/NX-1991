
"""Contextual ambiguity and conversational correction intelligence."""

import re
from .persian_language import normalize_conversational_persian


REFERENCES = {
    "entity": (
        "این مورد", "اون مورد", "آن مورد",
        "همین مورد", "همون مورد",
        "این یکی", "اون یکی",
    ),
    "quantity": (
        "عدد قبلی", "همون عدد",
        "همان عدد", "مقدار قبلی",
        "همون مقدار", "همان مقدار",
    ),
    "cause": (
        "علتش", "دلیلش", "چرا اینجوری",
        "چرا این طور", "عاملش",
    ),
    "result": (
        "نتیجه اش", "نتیجه آن",
        "تاثیرش", "اثرش", "پیامدش",
    ),
    "action": (
        "چیکار کنم", "چه کار کنم",
        "چطور درستش کنم",
        "چطور اصلاحش کنم",
    ),
    "comparison": (
        "کدوم بهتره", "کدام بهتر است",
        "کدومش", "کدام یک",
        "بین این دوتا",
    ),
}


CORRECTIONS = (
    "اشتباه گفتم",
    "منظورم این نبود",
    "منظورم این بود",
    "منظورم اینه",
    "منظورم این است",
    "نه منظورم",
    "اصلاح می کنم",
    "اصلاح میکنم",
    "در واقع منظورم",
)


CONTRASTS = (
    "نه بلکه",
    "بلکه",
    "به جای",
    "نه این",
    "نه اون",
    "نه آن",
)


VARIABLES = {
    "air_temperature": (
        "دمای هوا", "دمای داخل",
        "دمای گلخانه",
    ),
    "leaf_temperature": (
        "دمای برگ", "حرارت برگ",
    ),
    "root_temperature": (
        "دمای ریشه", "حرارت ریشه",
    ),
    "humidity": (
        "رطوبت نسبی", "رطوبت هوا", "rh",
    ),
    "vpd": (
        "vpd", "کسری فشار بخار",
    ),
    "dew_point": (
        "نقطه شبنم", "دمای شبنم",
    ),
    "co2": (
        "co2", "دی اکسید کربن",
    ),
    "radiation": (
        "تابش", "شدت نور", "ppfd",
        "لوکس", "dli",
    ),
    "vwc": (
        "vwc", "رطوبت بستر",
        "رطوبت حجمی",
    ),
    "irrigation": (
        "آبیاری", "آبدهی",
    ),
    "photosynthesis": (
        "فتوسنتز", "جذب کربن",
    ),
    "transpiration": (
        "تعرق", "تبخیر گیاه",
    ),
}


NUMBER = re.compile(
    r"(?<![\w.])"
    r"[+-]?\d+(?:[.٫]\d+)?"
    r"(?![\w.])"
)


UNIT = re.compile(
    r"\s*(درجه سانتیگراد|درجه|"
    r"درصد|کیلوپاسکال|پاسکال|"
    r"ppm|ppfd|kpa|لوکس|"
    r"ساعت|دقیقه|ثانیه|%|°c)"
)


def normalize(value):
    return normalize_conversational_persian(
        str(value or "")
    ).lower()


def strings(value):
    if not isinstance(value, (tuple, list)):
        return []

    return [
        item for item in value
        if isinstance(item, str)
    ]


def unique(values):
    return list(dict.fromkeys(values))


def phrase_hits(text, phrases):
    result = []

    for phrase in phrases:
        phrase = normalize(phrase)

        if not phrase:
            continue

        pattern = (
            r"(?<!\w)"
            + re.escape(phrase)
            + r"(?!\w)"
        )

        for match in re.finditer(pattern, text):
            result.append({
                "phrase": phrase,
                "start": match.start(),
                "end": match.end(),
            })

    return sorted(
        result,
        key=lambda item: (
            item["start"],
            -(item["end"] - item["start"])
        )
    )


def variable_mentions(text):
    result = []

    for variable, phrases in VARIABLES.items():
        for hit in phrase_hits(text, phrases):
            result.append({
                "variable": variable,
                **hit,
            })

    return sorted(
        result,
        key=lambda item: item["start"]
    )


def reference_mentions(text):
    result = []

    for category, phrases in REFERENCES.items():
        for hit in phrase_hits(text, phrases):
            result.append({
                "category": category,
                **hit,
            })

    return sorted(
        result,
        key=lambda item: item["start"]
    )


def clause_bounds(text, position):
    separators = list(
        re.finditer(r"[؛;؟?!\n]", text)
    )

    start = 0
    end = len(text)

    for marker in separators:
        if marker.end() <= position:
            start = marker.end()

        elif marker.start() >= position:
            end = marker.start()
            break

    return start, end


def bind_quantities(text):
    variables = variable_mentions(text)
    result = []

    for match in NUMBER.finditer(text):
        start, end = clause_bounds(
            text, match.start()
        )

        unit_match = UNIT.match(
            text, match.end()
        )

        unit = (
            unit_match.group(1)
            if unit_match else None
        )

        candidates = []

        for variable in variables:
            if not (
                start <= variable["start"] < end
            ):
                continue

            distance = min(
                abs(match.start() - variable["end"]),
                abs(match.end() - variable["start"])
            )

            if distance <= 45:
                candidates.append((
                    distance,
                    variable["variable"]
                ))

        candidates.sort()

        bound = None

        if candidates:
            nearest = candidates[0][0]

            close = unique([
                name for distance, name
                in candidates
                if distance <= nearest + 4
            ])

            if len(close) == 1:
                bound = close[0]

        result.append({
            "value": match.group(),
            "unit": unit,
            "variable": bound,
            "position": match.start(),
            "candidate_variables": unique([
                name for _, name in candidates
            ]),
            "origin": "current_user_message",
        })

    return result


def historical_context(session):
    turns = session.get("turns", [])

    if not isinstance(turns, list):
        return []

    records = []

    for index, turn in enumerate(turns):
        if not isinstance(turn, dict):
            continue

        if turn.get("context_epoch", 0) != session.get("context_epoch", 0):
            continue
        if turn.get("intent") in ("dialogue_control", "clarification", "scope_mismatch"):
            continue
        from .dialogue_context import entity_keys
        question = normalize(
            turn.get("resolved_question") or turn.get("question")
        )

        records.append({
            "turn_index": index,
            "question": question,
            "topics": strings(
                turn.get("topics")
            ),
            "entities": entity_keys(
                turn.get("semantic_entities")
            ),
            "crops": strings(
                turn.get("semantic_crops")
            ),
            "variables": unique([
                item["variable"]
                for item in variable_mentions(
                    question
                )
            ]),
            "quantities": bind_quantities(
                question
            ),
        })

    return records[-12:]


def compatible_records(records, crops):
    crops = set(strings(crops))

    return [
        record for record in records
        if (
            not crops
            or not record["crops"]
            or crops.intersection(
                record["crops"]
            )
        )
    ]


def correction_scope(text):
    hits = phrase_hits(
        text, CORRECTIONS
    )

    contrasts = phrase_hits(
        text, CONTRASTS
    )

    if not hits and not contrasts:
        return {
            "detected": False,
            "replacement_text": "",
            "variables": [],
            "quantities": [],
        }

    marker = (
        hits[-1] if hits else contrasts[-1]
    )

    replacement = text[
        marker["end"]:
    ].strip(" ،,:؛")

    return {
        "detected": True,
        "marker": marker["phrase"],
        "replacement_text": replacement,
        "variables": unique([
            item["variable"]
            for item in variable_mentions(
                replacement
            )
        ]),
        "quantities": bind_quantities(
            replacement
        ),
    }


def rank_reference_candidates(
    records, current_variables,
    current_topics
):
    ranked = []

    variables = set(current_variables)
    topics = set(current_topics)

    if not records:
        return ranked

    latest = records[-1]["turn_index"]

    for record in records:
        variable_overlap = len(
            variables.intersection(
                record["variables"]
            )
        )

        topic_overlap = len(
            topics.intersection(
                record["topics"]
            )
        )

        recency = 1.0 / (
            1.0 + latest - record["turn_index"]
        )

        score = (
            variable_overlap * 3.0
            + topic_overlap * 2.0
            + recency
        )

        ranked.append({
            "turn_index": record["turn_index"],
            "score": round(score, 5),
            "topics": record["topics"],
            "variables": record["variables"],
            "quantities": record["quantities"],
        })

    return sorted(
        ranked,
        key=lambda item: (
            item["score"],
            item["turn_index"]
        ),
        reverse=True
    )


def detect_quantity_ambiguity(quantities):
    issues = []

    for quantity in quantities:
        candidates = quantity[
            "candidate_variables"
        ]

        if (
            not quantity["variable"]
            and len(candidates) > 1
        ):
            issues.append({
                "kind": "quantity_binding",
                "value": quantity["value"],
                "candidates": candidates,
                "material": True,
            })

    return issues


def interpret_ambiguity(
    question, reference, semantics, session
):
    text = normalize(question)

    variables = unique([
        item["variable"]
        for item in variable_mentions(text)
    ])

    quantities = bind_quantities(text)
    references = reference_mentions(text)
    correction = correction_scope(text)

    records = compatible_records(
        historical_context(session),
        reference.get("crops")
    )

    topics = strings(
        reference.get("topics")
    )

    candidates = rank_reference_candidates(
        records, variables, topics
    )

    issues = detect_quantity_ambiguity(
        quantities
    )

    selected = None

    if references and candidates:
        best = candidates[0]

        competing = (
            len(candidates) > 1
            and best["score"]
            - candidates[1]["score"] < 0.20
            and best["topics"]
            != candidates[1]["topics"]
        )

        if competing and not variables:
            issues.append({
                "kind": "competing_context",
                "material": True,
                "candidates": [
                    best["topics"],
                    candidates[1]["topics"],
                ],
            })

        else:
            selected = best

    if (
        reference.get("crop_changed")
        or reference.get("explicit_topic")
        or correction["detected"]
        or reference.get("navigation", {}).get(
            "clear_context"
        )
    ):
        selected = None

    if reference.get("ambiguous_references"):
        issues.append({
            "kind": "existing_reference_ambiguity",
            "material": True,
            "details": reference[
                "ambiguous_references"
            ],
        })

    return {
        "variables": variables,
        "quantities": quantities,
        "reference_mentions": references,
        "correction": correction,
        "candidate_contexts": candidates[:4],
        "selected_context": selected,
        "issues": issues,
        "material_ambiguity": any(
            issue.get("material")
            for issue in issues
        ),
        "historical_values_are_current": False,
        "method": "contextual_rule_based",
    }


def adapt_ambiguity_context(
    state, reference, profile
):
    correction = profile["correction"]

    if correction["detected"]:
        if correction["variables"]:
            state["scenario_ids"] = []
            state["research_keys"] = []
            state["previous_model_topics"] = []
            state["previous_physiological_domains"] = []

    if (
        profile["material_ambiguity"]
        and not reference.get("explicit_topic")
        and not reference.get("correction")
    ):
        state["previous_topic"] = None
        state["previous_topics"] = []
        state["previous_model_topics"] = []
        state["scenario_ids"] = []

    return state


def adapt_ambiguity_plan(plan, profile):
    result = dict(plan)

    result["ambiguity_intelligence"] = profile

    result["contextual_assumptions"] = {
        "use_current_user_quantities": True,
        "reuse_historical_quantities": False,
        "correction_detected": profile[
            "correction"
        ]["detected"],
    }

    result["requires_disambiguation"] = (
        profile["material_ambiguity"]
    )

    return result


def ambiguity_note(profile):
    for issue in profile["issues"]:
        if issue["kind"] == "quantity_binding":
            return (
                "ارتباط عدد "
                + issue["value"]
                + " با متغیر موردنظر مشخص نیست؛ "
                "برای محاسبه دقیق، نام متغیر را مشخص کنید."
            )

        if issue["kind"] == "competing_context":
            return (
                "این پرسش ممکن است به بیش از یک "
                "موضوع قبلی اشاره داشته باشد. "
                "برای پاسخ دقیق‌تر، موضوع موردنظر را مشخص کنید."
            )

    return ""


def annotate_ambiguity_response(response, profile):
    result = dict(response)

    result["ambiguity_intelligence"] = profile

    note = ambiguity_note(profile)

    if note:
        result["clarification_fa"] = note

    return result
