
"""Adaptive conversation navigation and context management."""

import re
from .pragmatic_intelligence import canonical


NAVIGATION_MARKERS = {
    "resume": (
        "برگردیم به",
        "برگرد به",
        "بحث قبلی",
        "موضوع قبلی",
        "همان بحث قبلی",
        "همون بحث قبلی",
        "از همان جا ادامه",
        "از همون جا ادامه",
    ),
    "switch": (
        "موضوع جدید",
        "بحث جدید",
        "حالا درباره",
        "حالا بریم سراغ",
        "بریم سراغ",
        "یه سوال دیگه",
        "یک سوال دیگر",
        "موضوع رو عوض",
    ),
    "narrow": (
        "فقط درباره",
        "فقط روی",
        "صرفا درباره",
        "محدود به",
        "بقیه رو کنار",
        "فقط همین بخش",
    ),
    "expand": (
        "همه جوانب",
        "در کنار این",
        "به علاوه",
        "این رو هم اضافه",
        "اینم در نظر بگیر",
        "همزمان",
        "ارتباطش با",
        "از این فراتر",
    ),
    "revise": (
        "منظورم این نبود",
        "منظورم اینه",
        "اصلاح کن",
        "اشتباه گفتم",
        "دوباره بررسی کن",
        "درست متوجه نشدی",
    ),
    "continue": (
        "ادامه بده",
        "مرحله بعد",
        "بعدش چی",
        "بقیه اش",
        "حالا بعدش",
        "بیشتر توضیح بده",
    ),
    "conclude": (
        "نتیجه نهایی",
        "جمع بندی",
        "حرف آخر",
        "خلاصه نتیجه",
        "در نهایت چه کار کنم",
    ),
    "reset": (
        "از اول شروع کنیم",
        "بحث قبلی رو کنار بذار",
        "موضوع قبلی را کنار بگذار",
        "این بحث رو تمام کنیم",
    ),
}


TOPIC_RELATION_GROUPS = (
    frozenset((
        "temperature", "air_temperature",
        "leaf_temperature", "humidity",
        "vpd", "dew_point", "condensation",
    )),
    frozenset((
        "photosynthesis", "radiation",
        "light", "dli", "ppfd",
        "co2", "carbon_dioxide",
        "respiration",
    )),
    frozenset((
        "transpiration", "stomata",
        "vpd", "water_stress",
        "irrigation", "vwc",
        "root_temperature",
    )),
    frozenset((
        "growth", "fruit", "flower",
        "photosynthesis", "respiration",
        "nutrition",
    )),
)


def strings(value):
    if not isinstance(value, (tuple, list)):
        return []

    return [
        item for item in value
        if isinstance(item, str)
    ]


def unique(values):
    return list(dict.fromkeys(values))


def detect_navigation(text):
    text = canonical(text)
    matches = []

    for action, phrases in NAVIGATION_MARKERS.items():
        for phrase in phrases:
            pattern = (
                r"(?<!\w)"
                + re.escape(canonical(phrase))
                + r"(?!\w)"
            )

            for match in re.finditer(
                pattern, text
            ):
                matches.append({
                    "action": action,
                    "marker": match.group(),
                    "start": match.start(),
                    "end": match.end(),
                    "weight": len(phrase.split()),
                })

    return sorted(
        matches,
        key=lambda item: (
            item["start"],
            -item["weight"]
        )
    )


def navigation_scores(matches):
    scores = {}

    for match in matches:
        action = match["action"]

        scores[action] = (
            scores.get(action, 0)
            + match["weight"]
        )

    return scores


def topic_similarity(left, right):
    left = set(strings(left))
    right = set(strings(right))

    if not left or not right:
        return 0.0

    direct = len(
        left & right
    ) / len(left | right)

    related = 0

    for group in TOPIC_RELATION_GROUPS:
        if left & group and right & group:
            related += 1

    conceptual = min(
        0.6, related * 0.2
    )

    return max(direct, conceptual)


def build_topic_history(session):
    turns = session.get("turns", [])

    if not isinstance(turns, list):
        return []

    history = []

    for index, turn in enumerate(turns):
        if not isinstance(turn, dict):
            continue

        topics = unique(
            strings(turn.get("topics"))
        )

        if not topics:
            continue

        history.append({
            "turn_index": index,
            "topics": topics,
            "question": str(
                turn.get("question") or ""
            ),
            "crops": strings(
                turn.get("semantic_crops")
            ),
            "operations": strings(
                turn.get("conversation_operations")
            ),
            "depth": turn.get(
                "conversation_depth"
            ),
        })

    return history


def build_topic_threads(history):
    threads = []

    for item in history:
        if threads:
            last = threads[-1]

            compatible_crop = (
                not item["crops"]
                or not last["crops"]
                or bool(
                    set(item["crops"])
                    & set(last["crops"])
                )
            )

            similarity = topic_similarity(
                item["topics"],
                last["topics"]
            )

            if compatible_crop and similarity >= 0.5:
                last["topics"] = unique(
                    last["topics"]
                    + item["topics"]
                )

                last["crops"] = unique(
                    last["crops"]
                    + item["crops"]
                )

                last["turn_indices"].append(
                    item["turn_index"]
                )

                last["last_question"] = (
                    item["question"]
                )

                last["last_turn"] = (
                    item["turn_index"]
                )

                continue

        threads.append({
            "thread_id": len(threads),
            "topics": list(item["topics"]),
            "crops": list(item["crops"]),
            "turn_indices": [
                item["turn_index"]
            ],
            "last_question": item["question"],
            "last_turn": item["turn_index"],
        })

    return threads


def select_previous_thread(
    threads, current_topics, current_crops
):
    if len(threads) < 2:
        return None

    candidates = []

    for thread in threads[:-1]:
        if (
            current_crops
            and thread["crops"]
            and not (
                set(current_crops)
                & set(thread["crops"])
            )
        ):
            continue

        similarity = topic_similarity(
            current_topics,
            thread["topics"]
        )

        candidates.append((
            similarity,
            thread["last_turn"],
            thread
        ))

    if not candidates:
        return None

    candidates.sort(
        key=lambda item: (
            item[0], item[1]
        ),
        reverse=True
    )

    if current_topics and candidates[0][0] == 0:
        return None

    return candidates[0][2]


def resolve_navigation(
    question, reference, semantics, session
):
    matches = detect_navigation(question)
    scores = navigation_scores(matches)

    history = build_topic_history(session)
    threads = build_topic_threads(history)

    current_topics = strings(
        reference.get("topics")
    )

    current_crops = strings(
        reference.get("crops")
    )

    previous_topics = strings(
        session.get("previous_topics")
    )

    pragmatic = (
        reference.get("pragmatic_profile")
        or {}
    )

    actions = list(scores)

    mode = "normal"

    if reference.get("crop_changed"):
        mode = "crop_switch"

    elif reference.get("correction"):
        mode = "revision"

    elif "reset" in scores:
        mode = "reset"

    elif "switch" in scores:
        mode = "topic_switch"

    elif "resume" in scores:
        mode = "resume"

    elif "revise" in scores:
        mode = "revision"

    elif "narrow" in scores:
        mode = "narrow"

    elif "expand" in scores:
        mode = "expand"

    elif "conclude" in scores:
        mode = "conclude"

    elif "continue" in scores:
        mode = "continue"

    elif reference.get("followup"):
        mode = "continue"

    if (
        reference.get("ambiguous_references")
        and mode not in (
            "reset", "crop_switch",
            "topic_switch", "revision"
        )
    ):
        mode = "ambiguous"

    selected = None

    if mode == "resume":
        selected = select_previous_thread(
            threads,
            current_topics,
            current_crops
        )

    clear_context = mode in (
        "reset", "crop_switch",
        "topic_switch"
    )

    inherited_topics = []

    if selected:
        inherited_topics = list(
            selected["topics"]
        )

    elif mode in (
        "continue", "expand",
        "conclude"
    ):
        inherited_topics = previous_topics

    if reference.get("explicit_topic"):
        inherited_topics = []

    if mode == "ambiguous":
        inherited_topics = []

    return {
        "mode": mode,
        "actions": actions,
        "action_scores": scores,
        "evidence": matches,
        "thread_count": len(threads),
        "threads": threads[-8:],
        "selected_thread": selected,
        "inherited_topics": inherited_topics,
        "clear_context": clear_context,
        "preserve_explicit_topic": bool(
            reference.get("explicit_topic")
        ),
        "pragmatic_categories": pragmatic.get(
            "categories", []
        ),
        "requires_joint_context": mode in (
            "expand", "revision",
            "resume", "continue"
        ),
    }


def apply_navigation_context(
    state, reference, navigation
):
    mode = navigation["mode"]

    if navigation["clear_context"]:
        state.update({
            "previous_topic": None,
            "previous_topics": [],
            "previous_model_topics": [],
            "previous_physiological_domains": [],
            "scenario_ids": [],
            "research_keys": [],
            "study_topic": False,
            "reason_topic": False,
        })

    elif (
        mode == "resume"
        and navigation["selected_thread"]
        and not navigation["preserve_explicit_topic"]
        and not reference.get(
            "ambiguous_references"
        )
    ):
        topics = list(
            navigation["inherited_topics"]
        )

        state["previous_topics"] = topics

        state["previous_topic"] = (
            topics[0]
            if len(topics) == 1
            else None
        )

        state["previous_model_topics"] = []
        state["previous_physiological_domains"] = []
        state["scenario_ids"] = []
        state["research_keys"] = []
        state["study_topic"] = False
        state["reason_topic"] = False

    return state


def apply_navigation_plan(plan, navigation):
    plan = dict(plan)

    mode = navigation["mode"]

    plan["navigation"] = navigation

    constraints = dict(
        plan.get("constraints") or {}
    )

    if mode == "conclude":
        if not constraints.get("detailed"):
            plan["response_depth"] = "concise"

        structure = list(
            plan.get("response_structure") or []
        )

        plan["response_structure"] = unique(
            ["direct_answer", "main_conclusion"]
            + structure
        )

    elif mode == "expand":
        if not constraints.get("concise"):
            plan["response_depth"] = "detailed"

    if navigation["requires_joint_context"]:
        plan["requires_context"] = True

    if navigation["clear_context"]:
        plan["requires_context"] = False

    return plan
