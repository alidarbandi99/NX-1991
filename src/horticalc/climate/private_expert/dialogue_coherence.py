
"""Evidence-preserving conversational response coherence."""

import re
from collections import Counter
from decimal import Decimal, InvalidOperation

DIGITS = str.maketrans(
    "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٫",
    "01234567890123456789."
)

UNITS = (
    r"کیلوپاسکال|پاسکال|درصد|"
    r"درجه سانتی گراد|درجه|"
    r"میکرومول|میلی مول|"
    r"لوکس|ساعت|دقیقه|ثانیه|"
    r"ppfd|ppm|kpa|pa|lux|"
    r"°c|%|°"
)

NUMBER = re.compile(
    r"(?<![\w.])"
    r"(?P<number>[+-]?\d+(?:\.\d+)?)"
    r"\s*(?P<unit>" + UNITS + r")?"
    r"(?![\w.])",
    re.I
)

TOPICS = {
    "air_temperature": (
        "دمای هوا", "دمای داخل",
        "دمای گلخانه"
    ),
    "leaf_temperature": (
        "دمای برگ",
    ),
    "root_temperature": (
        "دمای ریشه",
    ),
    "humidity": (
        "رطوبت نسبی", "رطوبت هوا"
    ),
    "vpd": (
        "vpd", "کسری فشار بخار"
    ),
    "radiation": (
        "نور", "تابش", "ppfd", "dli"
    ),
    "co2": (
        "co2", "دی اکسید کربن"
    ),
    "irrigation": (
        "آبیاری", "آبدهی"
    ),
    "substrate_water": (
        "رطوبت بستر", "vwc"
    ),
    "photosynthesis": (
        "فتوسنتز",
    ),
    "transpiration": (
        "تعرق",
    ),
    "ventilation": (
        "تهویه",
    ),
    "heating": (
        "گرمایش",
    ),
}

DIRECTION = {
    "increase": (
        "افزایش دهید",
        "افزایش بده",
        "بالا ببرید",
        "زیاد کنید"
    ),
    "decrease": (
        "کاهش دهید",
        "کاهش بده",
        "پایین بیاورید",
        "کم کنید"
    ),
    "maintain": (
        "ثابت نگه دارید",
        "بدون تغییر",
        "حفظ کنید"
    ),
}

CONDITION = re.compile(
    r"اگر|در صورتی|هنگامی که|"
    r"در شب|در روز|"
    r"صبح|ظهر|عصر|"
    r"در مرحله|به شرط|"
    r"در مقابل|اما|ولی|"
    r"نباید|نکنید|عدم"
)

OPERATION_MARKERS = {
    "explain": (
        r"است|می شود|می کند|"
        r"یعنی|فرایند|سازوکار"
    ),
    "diagnose": (
        r"علت|عامل|دلیل|"
        r"ناشی|محدودیت"
    ),
    "recommend": (
        r"توصیه|پیشنهاد|"
        r"تنظیم|افزایش|کاهش|"
        r"حفظ کنید"
    ),
    "calculate": r"\d",
    "compare": (
        r"تفاوت|مقایسه|"
        r"بیشتر|کمتر|نسبت به"
    ),
    "predict": (
        r"اگر|احتمال|"
        r"خواهد|انتظار"
    ),
    "verify": (
        r"شواهد|داده|"
        r"بررسی|محاسبه|منبع"
    ),
}


def mapping(value):
    return value if isinstance(value, dict) else {}


def normalize(text):
    return re.sub(
        r"\s+", " ",
        str(text or "")
        .translate(DIGITS)
        .replace("ي", "ی")
        .replace("ك", "ک")
        .replace("\u200c", " ")
        .lower()
    ).strip()


def numeric_signature(text):
    result = []

    for match in NUMBER.finditer(
        normalize(text)
    ):
        try:
            number = str(
                Decimal(
                    match.group("number")
                ).normalize()
            )
        except InvalidOperation:
            continue

        result.append((
            number,
            normalize(
                match.group("unit")
            )
        ))

    return result


def numeric_preservation(before, after):
    old = Counter(
        numeric_signature(before)
    )

    new = Counter(
        numeric_signature(after)
    )

    return {
        "preserved": old == new,
        "removed": [
            {
                "value": key[0],
                "unit": key[1],
                "count": count
            }
            for key, count
            in (old - new).items()
        ],
        "added": [
            {
                "value": key[0],
                "unit": key[1],
                "count": count
            }
            for key, count
            in (new - old).items()
        ]
    }


def sentences(text):
    return [
        part.strip()
        for part in re.split(
            r"[؟؛!\n]+|"
            r"(?<!\d)\.(?!\d)",
            str(text or "")
        )
        if part.strip()
    ]


def phrase_present(text, phrase):
    return bool(re.search(
        r"(?<!\w)"
        + re.escape(phrase)
        + r"(?!\w)",
        text
    ))


def extract_topics(text):
    return [
        topic
        for topic, aliases in TOPICS.items()
        if any(
            phrase_present(text, alias)
            for alias in aliases
        )
    ]


def extract_directions(text):
    return [
        direction
        for direction, phrases
        in DIRECTION.items()
        if any(
            phrase_present(text, phrase)
            for phrase in phrases
        )
    ]


def recommendation_records(answer):
    result = []

    for index, sentence in enumerate(
        sentences(answer)
    ):
        text = normalize(sentence)

        topics = extract_topics(text)
        directions = extract_directions(text)

        if (
            len(topics) != 1
            or len(directions) != 1
        ):
            continue

        result.append({
            "sentence_index": index,
            "topic": topics[0],
            "direction": directions[0],
            "conditional": bool(
                CONDITION.search(text)
            ),
            "sentence": sentence,
            "numbers": numeric_signature(
                sentence
            ),
        })

    return result


def possible_contradictions(answer):
    records = recommendation_records(
        answer
    )

    result = []

    for index, left in enumerate(records):
        for right in records[index+1:]:

            if left["topic"] != right["topic"]:
                continue

            if (
                left["conditional"]
                or right["conditional"]
            ):
                continue

            if {
                left["direction"],
                right["direction"]
            } != {
                "increase",
                "decrease"
            }:
                continue

            result.append({
                "topic": left["topic"],
                "first": left["sentence"],
                "second": right["sentence"],
                "status": (
                    "possible_conflict"
                ),
                "requires_context_review": True,
            })

    return result


def operation_coverage(answer, plan):
    text = normalize(answer)

    operations = plan.get(
        "operations", []
    )

    if not isinstance(
        operations, (list, tuple)
    ):
        operations = []

    covered = []
    missing = []
    unevaluated = []

    for operation in operations:

        if not isinstance(operation, str):
            continue

        pattern = OPERATION_MARKERS.get(
            operation
        )

        if pattern is None:
            unevaluated.append(operation)
        elif re.search(pattern, text):
            covered.append(operation)
        else:
            missing.append(operation)

    return {
        "covered": covered,
        "missing": missing,
        "unevaluated": unevaluated,
        "method": "heuristic",
    }


def duplicate_lines(answer):
    seen = set()
    duplicates = []

    for index, line in enumerate(
        str(answer or "").splitlines()
    ):
        text = normalize(line)

        if not text:
            continue

        if text in seen:
            duplicates.append(index)

        seen.add(text)

    return duplicates


def preserve_meaning_cleanup(answer):
    original = str(answer or "")
    result = []
    seen = set()

    for line in original.splitlines():

        key = normalize(line)

        # Preserve numeric and conditional
        # statements and their original order.
        protected = bool(
            numeric_signature(line)
            or CONDITION.search(key)
        )

        if (
            key
            and key in seen
            and not protected
        ):
            continue

        result.append(line.rstrip())

        if key:
            seen.add(key)

    candidate = "\n".join(result).strip()

    if not numeric_preservation(
        original, candidate
    )["preserved"]:
        return original

    return candidate


def review_dialogue_coherence(
    question, response, plan
):
    response = mapping(response)
    plan = mapping(plan)

    answer = str(
        response.get("answer_fa") or ""
    )

    coverage = operation_coverage(
        answer, plan
    )

    contradictions = (
        possible_contradictions(answer)
    )

    duplicates = duplicate_lines(answer)

    warnings = []

    if not answer.strip():
        warnings.append("empty_answer")

    if coverage["missing"]:
        warnings.append(
            "possible_incomplete_coverage"
        )

    if contradictions:
        warnings.append(
            "possible_contradictory_advice"
        )

    if duplicates:
        warnings.append(
            "duplicate_response_lines"
        )

    return {
        "version": "CL172.11",
        "coverage": coverage,
        "possible_contradictions": (
            contradictions
        ),
        "duplicate_line_indexes": (
            duplicates
        ),
        "numeric_evidence": [
            {"value": value, "unit": unit}
            for value, unit
            in numeric_signature(answer)
        ],
        "warnings": warnings,
        "method": "heuristic_review",
        "scientific_validity_verified": False,
    }


def repair_is_improvement(
    original, candidate, plan
):
    old = review_dialogue_coherence(
        "", original, plan
    )

    new = review_dialogue_coherence(
        "", candidate, plan
    )

    old_answer = original.get(
        "answer_fa", ""
    )

    new_answer = candidate.get(
        "answer_fa", ""
    )

    old_numbers = Counter(
        numeric_signature(old_answer)
    )

    new_numbers = Counter(
        numeric_signature(new_answer)
    )

    old_missing = set(
        old["coverage"]["missing"]
    )

    new_missing = set(
        new["coverage"]["missing"]
    )

    if old_numbers - new_numbers:
        return False

    if not new_missing.issubset(
        old_missing
    ):
        return False

    if len(
        new["possible_contradictions"]
    ) > len(
        old["possible_contradictions"]
    ):
        return False

    return (
        new_missing < old_missing
        or len(
            new["possible_contradictions"]
        ) < len(
            old["possible_contradictions"]
        )
    )


def finalize_dialogue_coherence(
    question, response, plan
):
    if not isinstance(response, dict):
        return response

    result = dict(response)

    answer = result.get("answer_fa")

    if not isinstance(answer, str):
        return result

    # Review without rewriting scientific
    # claims or desynchronizing speech text.
    result["dialogue_coherence"] = (
        review_dialogue_coherence(
            question, result, plan
        )
    )

    return result
