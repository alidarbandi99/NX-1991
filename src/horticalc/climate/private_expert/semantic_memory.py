
"""Context-aware retrieval over existing conversation history."""

import re
import math
from collections import Counter
from .persian_language import normalize_conversational_persian


STOPWORDS = frozenset("""
از به در با برای که این آن و یا را یک
است هست بود باشد شد شود می نمی
من تو شما ما آنها آن ها این ها
چه چرا چگونه چقدر کدام آیا
کن بده بگو کنه کنم
""".split())


CONCEPTS = {
    "air_temperature": (
        "دمای هوا", "حرارت هوا",
        "دمای داخل", "دمای گلخانه"
    ),
    "leaf_temperature": (
        "دمای برگ", "حرارت برگ"
    ),
    "root_temperature": (
        "دمای ریشه", "حرارت ریشه"
    ),
    "humidity": (
        "رطوبت نسبی", "رطوبت هوا", "rh"
    ),
    "vpd": (
        "vpd", "کسری فشار بخار"
    ),
    "dew_point": (
        "نقطه شبنم", "میعان",
        "شبنم", "تراکم بخار"
    ),
    "photosynthesis": (
        "فتوسنتز", "جذب کربن",
        "تثبیت کربن"
    ),
    "transpiration": (
        "تعرق", "تبخیر گیاه"
    ),
    "stomata": (
        "روزنه", "هدایت روزنه",
        "بسته شدن روزنه"
    ),
    "radiation": (
        "نور", "تابش", "ppfd",
        "dli", "لوکس"
    ),
    "carbon_dioxide": (
        "co2", "دی اکسید کربن"
    ),
    "irrigation": (
        "آبیاری", "آبدهی",
        "رطوبت بستر", "vwc"
    ),
    "respiration": (
        "تنفس", "تنفس شبانه"
    ),
    "nutrition": (
        "تغذیه", "جذب عناصر",
        "جذب مواد غذایی"
    ),
    "water_stress": (
        "تنش آبی", "کم آبی",
        "پژمردگی"
    ),
    "thermal_stress": (
        "تنش گرمایی", "تنش سرمایی"
    ),
    "growth": (
        "رشد", "رشد رویشی",
        "رشد زایشی"
    ),
    "fruit": (
        "میوه", "میوه دهی",
        "تشکیل میوه", "باردهی"
    ),
    "flower": (
        "گلدهی", "گل دهی",
        "ریزش گل", "گرده افشانی"
    ),
    "pepper": (
        "فلفل", "فلفل دلمه"
    ),
    "tomato": (
        "گوجه", "گوجه فرنگی"
    ),
    "cucumber": (
        "خیار",
    ),
    "eggplant": (
        "بادمجان",
    ),
    "lettuce": (
        "کاهو",
    )
}


REFERENCE_MARKERS = (
    "همان", "قبلی", "ادامه",
    "آن مورد", "این مورد",
    "عدد قبلی", "پاسخ قبلی",
    "بیشتر توضیح", "دوباره",
    "نتیجه اش", "علتش", "دلیلش"
)


CORRECTION_MARKERS = (
    "اشتباه گفتم",
    "منظورم این بود",
    "منظورم این است",
    "نه منظورم",
    "اصلاح می کنم"
)


NUMBER = re.compile(
    r"(?<!\w)[+-]?\d+(?:\.\d+)?"
)


def normalize_text(value):
    return normalize_conversational_persian(
        str(value or "")
    )


def contains_phrase(text, phrase):
    return bool(re.search(
        r"(?<!\w)" + re.escape(phrase)
        + r"(?!\w)", text
    ))


def extract_concepts(text):
    return {
        name for name, phrases in CONCEPTS.items()
        if any(
            contains_phrase(text, phrase)
            for phrase in phrases
        )
    }


def tokenize(text):
    return [
        word for word in re.findall(
            r"[\w]+", text
        )
        if word not in STOPWORDS
        and len(word) > 1
        and not word.isdigit()
    ]


def strings(value):
    if not isinstance(value, (tuple, list)):
        return []

    return [
        item for item in value
        if isinstance(item, str)
    ]


def entity_names(value):
    from .dialogue_context import ENTITY_LABELS, entity_keys
    return [ENTITY_LABELS[k] for k in entity_keys(value)]


def turn_record(turn, index):
    question = normalize_text(
        turn.get("question")
    )

    resolved = normalize_text(
        turn.get("resolved_question")
        or question
    )

    answer = str(
        turn.get("answer_fa") or ""
    )

    entities = entity_names(
        turn.get("semantic_entities")
    )

    crops = strings(
        turn.get("semantic_crops")
    )

    topics = strings(
        turn.get("topics")
    )

    text = " ".join([
        question,
        resolved,
        *entities,
        *crops,
        *topics
    ])

    concepts = extract_concepts(text)

    return {
        "index": index,
        "question": question,
        "resolved_question": resolved,
        "answer": answer,
        "tokens": Counter(tokenize(text)),
        "concepts": concepts,
        "entities": entities,
        "crops": crops,
        "topics": topics,
        "numbers": NUMBER.findall(resolved),
        "corrected": False
    }


def build_memory_index(session):
    turns = session.get("turns", [])

    if not isinstance(turns, list):
        return []

    records = [
        turn_record(turn, index)
        for index, turn in enumerate(turns)
        if isinstance(turn, dict)
        and turn.get("context_epoch", 0) == session.get("context_epoch", 0)
        and turn.get("intent") not in ("dialogue_control", "clarification", "scope_mismatch")
    ]

    for index, record in enumerate(records):
        correction = any(
            marker in record["question"]
            for marker in CORRECTION_MARKERS
        )

        if not correction:
            continue

        for older in records[:index]:
            shared = (
                record["concepts"]
                & older["concepts"]
            )

            if shared and (
                record["numbers"]
                or record["entities"]
            ) and (not record["crops"] or not older["crops"] or
                   set(record["crops"]).intersection(older["crops"])):
                older["corrected"] = True

    return records


def document_frequency(records):
    frequency = Counter()

    for record in records:
        frequency.update(
            record["tokens"].keys()
        )

    return frequency


def lexical_similarity(query, document, frequency, size):
    if not query or not document:
        return 0.0

    def weight(word, count):
        return (
            1.0 + math.log(count)
        ) * (
            1.0 + math.log(
                (size + 1)
                / (frequency.get(word, 0) + 1)
            )
        )

    left = {
        word: weight(word, count)
        for word, count in query.items()
    }

    right = {
        word: weight(word, count)
        for word, count in document.items()
    }

    numerator = sum(
        value * right.get(word, 0.0)
        for word, value in left.items()
    )

    denominator = math.sqrt(
        sum(x*x for x in left.values())
        * sum(x*x for x in right.values())
    )

    return (
        numerator / denominator
        if denominator else 0.0
    )


def overlap_score(left, right):
    if not left or not right:
        return 0.0

    return len(left & right) / len(left | right)


def memory_candidates(question, session, reference):
    text = normalize_text(question)
    records = build_memory_index(session)

    if not records:
        return []

    query_tokens = Counter(tokenize(text))
    query_concepts = extract_concepts(text)

    query_entities = set(entity_names(
        reference.get("entities")
    ))

    query_crops = set(strings(
        reference.get("crops")
    ))

    frequency = document_frequency(records)

    is_followup = any(
        marker in text
        for marker in REFERENCE_MARKERS
    )

    latest = records[-1]["index"]
    candidates = []

    for record in records:
        old_crops = set(record["crops"])

        if (
            query_crops
            and old_crops
            and not query_crops & old_crops
        ):
            continue

        lexical = lexical_similarity(
            query_tokens,
            record["tokens"],
            frequency,
            len(records)
        )

        conceptual = overlap_score(
            query_concepts,
            record["concepts"]
        )

        entities = overlap_score(
            query_entities,
            set(record["entities"])
        )

        recency = 1.0 / (
            1.0 + 0.35
            * (latest - record["index"])
        )

        if not (
            lexical or conceptual
            or entities or is_followup
        ):
            continue

        score = (
            0.42 * lexical
            + 0.32 * conceptual
            + 0.16 * entities
            + 0.10 * recency
        )

        if is_followup:
            score += 0.16 * recency

        if record["corrected"]:
            score *= 0.25

        candidates.append({
            "turn_index": record["index"],
            "score": round(score, 6),
            "question": record["question"],
            "resolved_question": (
                record["resolved_question"]
            ),
            "topics": record["topics"],
            "entities": record["entities"],
            "crops": record["crops"],
            "concepts": sorted(
                record["concepts"]
            ),
            "historical_numbers": (
                record["numbers"]
            ),
            "potentially_superseded": (
                record["corrected"]
            ),
            "answer_excerpt": (
                record["answer"][:600]
            ),
            "evidence": {
                "lexical": round(lexical, 4),
                "conceptual": round(conceptual, 4),
                "entities": round(entities, 4),
                "recency": round(recency, 4)
            }
        })

    return sorted(
        candidates,
        key=lambda item: (
            item["score"],
            item["turn_index"]
        ),
        reverse=True
    )[:5]


def resolve_memory(question, session, reference):
    candidates = memory_candidates(
        question, session, reference
    )

    result = {
        "candidates": candidates,
        "selected": None,
        "inherited_topics": [],
        "resolution": "unchanged"
    }

    if (
        reference.get("crop_changed")
        or reference.get("correction")
        or reference.get("explicit_topic")
        or reference.get("ambiguous_references")
        or reference.get("inherited_entities")
    ):
        return result

    if not candidates:
        return result

    best = candidates[0]

    if best["potentially_superseded"]:
        return result

    second_score = (
        candidates[1]["score"]
        if len(candidates) > 1 else 0.0
    )

    result["score_margin"] = round(
        best["score"] - second_score, 6
    )

    followup = (
        reference.get("followup")
        or any(
            marker in normalize_text(question)
            for marker in REFERENCE_MARKERS
        )
    )

    if not followup:
        return result

    if best["score"] < 0.20:
        return result

    if (
        len(candidates) > 1
        and best["score"] - second_score < 0.06
        and best["topics"] != candidates[1]["topics"]
    ):
        result["resolution"] = (
            "competing_contexts"
        )
        return result

    if not best["topics"]:
        return result

    result["selected"] = best["turn_index"]
    result["inherited_topics"] = best["topics"]
    result["resolution"] = "retrieved_context"

    return result
