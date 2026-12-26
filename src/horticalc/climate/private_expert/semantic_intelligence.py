
"""Structured Persian semantic and discourse interpretation."""

import re
from .persian_language import canonical_characters


RELATIONS = {
    "condition": (
        "اگر", "در صورتی که", "به شرطی که",
        "فرض کن", "فرض کنیم", "چنانچه"
    ),
    "consequence": (
        "در نتیجه", "آن وقت", "بنابراین",
        "در این صورت", "پس"
    ),
    "cause": (
        "چون", "زیرا", "به دلیل", "ناشی از",
        "به علت", "علتش", "دلیلش"
    ),
    "contrast": (
        "اما", "ولی", "با این حال",
        "در مقابل", "در حالی که"
    ),
    "comparison": (
        "نسبت به", "در مقایسه با",
        "تفاوت", "فرق", "کدام بهتر",
        "بیشتر از", "کمتر از"
    ),
    "exception": (
        "به جز", "غیر از", "به استثنای",
        "مگر اینکه", "مگر این که"
    ),
    "correction": (
        "منظورم این بود", "منظورم این است",
        "اشتباه گفتم", "اصلاح می کنم",
        "نه منظورم", "نه بلکه",
        "در واقع منظورم"
    ),
    "sequence": (
        "ابتدا", "اول", "سپس", "بعد از آن",
        "در مرحله بعد", "در نهایت"
    ),
    "priority": (
        "مهم تر", "مهمترین", "مهم ترین",
        "اولویت", "قبل از هر چیز",
        "بیش از همه"
    ),
    "restriction": (
        "فقط", "صرفا", "تنها",
        "بدون اینکه", "بدون این که"
    ),
    "uncertainty": (
        "شاید", "احتمالا", "ممکن است",
        "مطمئن نیستم", "به نظرم",
        "فکر می کنم"
    ),
    "addition": (
        "علاوه بر", "همچنین", "در کنار",
        "به علاوه", "ضمنا"
    ),
    "reference": (
        "همان", "مورد قبلی", "پاسخ قبلی",
        "عدد قبلی", "همین موضوع",
        "آن مورد", "این مورد"
    ),
    "purpose": (
        "برای اینکه", "برای این که",
        "به منظور", "با هدف", "تا بتوان"
    ),
    "verification": (
        "مطمئنی", "درست است", "بررسی کن",
        "دوباره بررسی", "صحت",
        "اشتباه نیست"
    ),
}


OPERATIONS = {
    "explain": (
        "توضیح", "شرح", "یعنی چه",
        "چیست", "چگونه کار"
    ),
    "diagnose": (
        "علت", "چرا", "مشکل",
        "دلیل", "عامل محدود"
    ),
    "recommend": (
        "چه کار کنم", "چه کار کنیم",
        "پیشنهاد", "توصیه", "راهکار",
        "بهتر است", "تنظیم کنم"
    ),
    "calculate": (
        "محاسبه", "حساب کن",
        "چقدر", "چه مقدار", "چند درصد"
    ),
    "compare": (
        "مقایسه", "تفاوت", "فرق",
        "کدام بهتر", "نسبت به"
    ),
    "predict": (
        "چه می شود", "چه خواهد شد",
        "پیش بینی", "پیامد", "نتیجه"
    ),
    "verify": (
        "بررسی کن", "مطمئنی",
        "درست است", "صحت"
    ),
    "summarize": (
        "خلاصه", "مختصر", "کوتاه",
        "فقط نتیجه"
    ),
    "elaborate": (
        "بیشتر توضیح", "عمیق تر",
        "کامل توضیح", "با جزئیات"
    ),
    "continue": (
        "ادامه بده", "ادامه اش",
        "مرحله بعد", "بقیه"
    ),
}


NEGATIVE = re.compile(
    r"(?<!\w)(?:نمی\s*\w+|نباید|"
    r"نیست|ندارد|ندارم|نبود|"
    r"نباشد|هرگز|بدون|عدم|نه)(?!\w)"
)

QUESTION = re.compile(
    r"چرا|چگونه|چقدر|چیست|کدام|"
    r"چه مقدار|چه کار|آیا|چند"
)

CLAUSE_BREAK = re.compile(
    r"[؛;؟?!\n]+|"
    r"(?<!\d)[.](?!\d)"
)

QUANTITY = re.compile(
    r"(?<!\w)(?P<value>[+-]?\d+"
    r"(?:\.\d+)?)"
    r"\s*(?P<unit>"
    r"درصد|درجه|کیلوپاسکال|"
    r"پاسکال|لوکس|ppm|ppfd|"
    r"kpa|pa|%|°c|°|"
    r"میلی مول|میکرومول|"
    r"ساعت|دقیقه|ثانیه"
    r")?(?!\w)"
)

DIRECTIONS = {
    "increase": (
        "افزایش", "بیشتر", "بالا ببر",
        "زیاد کن"
    ),
    "decrease": (
        "کاهش", "کمتر", "پایین ببر",
        "کم کن"
    ),
    "maintain": (
        "ثابت", "بدون تغییر",
        "حفظ کن", "دست نزن"
    )
}


def phrase_pattern(phrase):
    return re.compile(
        r"(?<!\w)" + re.escape(phrase)
        + r"(?!\w)"
    )


def compile_dictionary(dictionary):
    return {
        name: tuple(
            (phrase, phrase_pattern(phrase))
            for phrase in sorted(
                phrases, key=len, reverse=True
            )
        )
        for name, phrases in dictionary.items()
    }


RELATION_PATTERNS = compile_dictionary(RELATIONS)
OPERATION_PATTERNS = compile_dictionary(OPERATIONS)
DIRECTION_PATTERNS = compile_dictionary(DIRECTIONS)


def find_markers(text, patterns):
    matches = []

    for category, entries in patterns.items():
        for phrase, pattern in entries:
            for match in pattern.finditer(text):
                matches.append({
                    "category": category,
                    "phrase": phrase,
                    "start": match.start(),
                    "end": match.end()
                })

    return sorted(
        matches,
        key=lambda x: (
            x["start"],
            -(x["end"] - x["start"])
        )
    )


def discourse_clauses(text):
    clauses = []
    start = 0

    for match in CLAUSE_BREAK.finditer(text):
        part = text[start:match.start()].strip()

        if part:
            clauses.append({
                "text": part,
                "start": start,
                "end": match.start()
            })

        start = match.end()

    tail = text[start:].strip()

    if tail:
        clauses.append({
            "text": tail,
            "start": start,
            "end": len(text)
        })

    return clauses


def semantic_quantities_with_context(text):
    result = []

    for match in QUANTITY.finditer(text):
        left = text[max(0, match.start()-48):match.start()]
        right = text[match.end():match.end()+48]

        result.append({
            "value": match.group("value"),
            "unit": match.group("unit"),
            "start": match.start(),
            "end": match.end(),
            "left_context": left.strip(),
            "right_context": right.strip()
        })

    return result


def semantic_scope(text, marker):
    start = marker["end"]
    end = len(text)

    for match in CLAUSE_BREAK.finditer(text, start):
        end = match.start()
        break

    return text[start:end].strip()


def build_clause_frame(clause):
    text = clause["text"]

    operations = find_markers(
        text, OPERATION_PATTERNS
    )

    relations = find_markers(
        text, RELATION_PATTERNS
    )

    directions = find_markers(
        text, DIRECTION_PATTERNS
    )

    negative = [
        {
            "marker": m.group(),
            "start": m.start(),
            "end": m.end(),
            "following_text": text[
                m.end():m.end()+48
            ].strip()
        }
        for m in NEGATIVE.finditer(text)
    ]

    scores = {}

    for marker in operations:
        name = marker["category"]

        scores[name] = (
            scores.get(name, 0)
            + len(marker["phrase"].split())
        )

    ranked = sorted(
        scores,
        key=lambda x: -scores[x]
    )

    return {
        **clause,
        "operations": ranked,
        "operation_scores": scores,
        "operation_evidence": operations,
        "relations": relations,
        "directions": directions,
        "negative_markers": negative,
        "quantities": semantic_quantities_with_context(
            text
        ),
        "is_question": bool(QUESTION.search(text)),
        "contains_negation": bool(negative),
        "contains_condition": any(
            x["category"] == "condition"
            for x in relations
        )
    }


def discourse_edges(frames):
    edges = []

    for index, frame in enumerate(frames):
        for marker in frame["relations"]:
            category = marker["category"]

            if index > 0 and marker["start"] <= 3:
                edges.append({
                    "source": index - 1,
                    "target": index,
                    "relation": category,
                    "marker": marker["phrase"],
                    "scope": "cross_clause"
                })
            else:
                edges.append({
                    "source": index,
                    "target": index,
                    "relation": category,
                    "marker": marker["phrase"],
                    "scope": "within_clause",
                    "following_text": semantic_scope(
                        frame["text"], marker
                    )
                })

    return edges


def semantic_preferences(frames):
    operations = []
    scores = {}
    relations = set()

    for frame in frames:
        operations.extend(frame["operations"])

        for name, score in frame[
            "operation_scores"
        ].items():
            scores[name] = (
                scores.get(name, 0) + score
            )

        relations.update(
            x["category"]
            for x in frame["relations"]
        )

    return {
        "operations": list(dict.fromkeys(operations)),
        "operation_scores": scores,
        "has_condition": "condition" in relations,
        "has_exception": "exception" in relations,
        "has_correction": "correction" in relations,
        "has_comparison": "comparison" in relations,
        "has_restriction": "restriction" in relations,
        "has_priority": "priority" in relations,
        "has_uncertainty": "uncertainty" in relations,
        "has_reference": "reference" in relations
    }


def interpret_semantics(original, normalized, session=None):
    text = canonical_characters(normalized)

    session = (
        session if isinstance(session, dict)
        else {}
    )

    frames = [
        build_clause_frame(clause)
        for clause in discourse_clauses(text)
    ]

    preferences = semantic_preferences(frames)

    previous = session.get("previous_topics", [])

    if not isinstance(previous, list):
        previous = []

    return {
        "original": str(original),
        "normalized": text,
        "frames": frames,
        "discourse_edges": discourse_edges(frames),
        "preferences": preferences,
        "previous_topics": [
            x for x in previous
            if isinstance(x, str)
        ][:8],
        "quantities": semantic_quantities_with_context(
            text
        ),
        "contains_negation": any(
            x["contains_negation"]
            for x in frames
        ),
        "method": "structured_discourse_heuristics"
    }
