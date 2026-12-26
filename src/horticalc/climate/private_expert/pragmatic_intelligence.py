
"""Persian pragmatic and conversational intent intelligence."""

import re
import unicodedata


BEHAVIOR_PATTERNS = {
    "disagreement": (
        "موافق نیستم",
        "این درست نیست",
        "این اشتباه است",
        "این اشتباهه",
        "قبول ندارم",
        "اینطور نیست",
        "این طوری نیست",
        "برعکس",
        "اشتباه می کنی",
    ),
    "correction": (
        "منظورم این نبود",
        "منظور من این نیست",
        "منظورم اینه",
        "منظورم این است",
        "اشتباه گفتم",
        "بد متوجه شدی",
        "درست متوجه نشدی",
        "نه منظورم",
        "اصلاح می کنم",
        "دقت کن چی می گم",
    ),
    "dissatisfaction": (
        "جوابم رو ندادی",
        "جواب سوال من نیست",
        "این چیزی نیست که خواستم",
        "باز هم همون",
        "چند بار بگم",
        "درست توضیح ندادی",
        "کامل نیست",
        "خیلی سطحی",
        "قانع نشدم",
    ),
    "verification": (
        "مطمئنی",
        "واقعا درسته",
        "دوباره بررسی کن",
        "یه بار دیگه چک کن",
        "از کجا معلوم",
        "مبنای این حرف",
        "چطور به این نتیجه رسیدی",
        "دلیلش چیه",
    ),
    "continuation": (
        "ادامه بده",
        "از همون جا",
        "از همان جا",
        "مرحله بعد",
        "بقیه اش",
        "ادامه اش",
        "بعدش چی",
        "حالا بعدش",
        "برو جلو",
    ),
    "deepening": (
        "عمیق تر",
        "تخصصی تر",
        "دقیق تر",
        "بیشتر توضیح بده",
        "کامل تر",
        "جزئیات بیشتر",
        "از این فراتر",
        "همه جوانب",
        "ریشه ای بررسی کن",
    ),
    "simplification": (
        "ساده تر",
        "خلاصه بگو",
        "کوتاه بگو",
        "روان تر",
        "به زبان ساده",
        "فقط نتیجه",
        "فقط جواب",
        "عددشو بگو",
        "مختصر بگو",
    ),
    "urgency": (
        "همین الان",
        "فوری",
        "سریع بگو",
        "وقت ندارم",
        "عجله دارم",
        "معطل نکن",
        "مستقیم بگو",
    ),
    "emphasis": (
        "حتما",
        "مخصوصا",
        "به خصوص",
        "مهم ترین",
        "خیلی مهمه",
        "اولویت",
        "قبل از هر چیز",
        "تاکید می کنم",
    ),
    "restriction": (
        "فقط",
        "صرفا",
        "به جز",
        "غیر از",
        "دست نزن",
        "تغییر نده",
        "کاری نداشته باش",
        "در نظر نگیر",
        "حذف نکن",
    ),
    "approval": (
        "درسته",
        "درست گفتی",
        "همینه",
        "دقیقا",
        "آفرین",
        "موافقم",
        "تایید می کنم",
    ),
    "uncertainty": (
        "فکر کنم",
        "شاید",
        "احتمالا",
        "مطمئن نیستم",
        "به نظرم",
        "اگر اشتباه نکنم",
        "نمی دونم",
    ),
    "decision_request": (
        "تو چی می گی",
        "نظر تو چیه",
        "خودت انتخاب کن",
        "کدوم بهتره",
        "چه کار کنم",
        "چی کار کنم",
        "بهترین راه",
        "ارزش داره",
        "تو پیشنهاد بده",
    ),
}


INDIRECT_REQUESTS = {
    "recommend": (
        "نمی دونم چه کار کنم",
        "نمی دانم چه کار کنم",
        "به نظرت بهتر نیست",
        "راه دیگه ای نیست",
        "چاره اش چیه",
        "چطور درستش کنم",
        "بهتره چیکار کنم",
        "اگه جای من بودی",
    ),
    "diagnose": (
        "نمی فهمم چرا",
        "مشکل از کجاست",
        "چی شده که",
        "چرا اینجوری شده",
        "چه اتفاقی افتاده",
        "دلیل این وضعیت",
    ),
    "compare": (
        "ارزشش رو داره",
        "ارزش داره",
        "کدوم رو انتخاب کنم",
        "کدوم مناسب تره",
        "کدوم بهتره",
        "چه فرقی می کنه",
    ),
    "predict": (
        "اگه همینطور ادامه پیدا کنه",
        "آخرش چی میشه",
        "بعدش چی میشه",
        "اگه این کارو بکنم",
        "اگر تغییرش بدم",
        "چه اتفاقی می افته",
    ),
    "verify": (
        "از کجا مطمئن بشم",
        "مطمئنی",
        "می شه بهش اعتماد کرد",
        "واقعا همینطوره",
        "اشتباه نکردی",
    ),
}


RESPONSE_POLICIES = {
    "disagreement": "reconsider_previous_claim",
    "correction": "prioritize_corrected_meaning",
    "dissatisfaction": "address_missing_answer",
    "verification": "explain_basis_and_recheck",
    "continuation": "preserve_conversation_context",
    "deepening": "increase_explanatory_depth",
    "simplification": "reduce_nonessential_detail",
    "urgency": "prioritize_direct_answer",
    "emphasis": "prioritize_explicit_focus",
    "restriction": "preserve_user_scope",
    "approval": "preserve_accepted_context",
    "uncertainty": "distinguish_assumption_from_fact",
    "decision_request": "provide_actionable_comparison",
}


def canonical(text):
    text = unicodedata.normalize(
        "NFKC", str(text or "")
    )

    text = text.translate(str.maketrans({
        "ي": "ی",
        "ك": "ک",
        "ى": "ی",
        "\u200c": " ",
        "\u200d": " ",
        "أ": "ا",
        "إ": "ا",
        "ة": "ه",
    }))

    text = re.sub(
        r"[\u064b-\u065f\u0670]", "", text
    )

    return re.sub(
        r"\s+", " ", text
    ).strip().lower()


def phrase_regex(phrase):
    return (
        r"(?<!\w)"
        + re.escape(canonical(phrase))
        + r"(?!\w)"
    )


def collect_matches(text, dictionary):
    results = []

    for category, phrases in dictionary.items():
        for phrase in phrases:
            for match in re.finditer(
                phrase_regex(phrase), text
            ):
                results.append({
                    "category": category,
                    "phrase": match.group(),
                    "start": match.start(),
                    "end": match.end(),
                    "weight": min(
                        5,
                        len(phrase.split()) + 1
                    )
                })

    results.sort(
        key=lambda item: (
            item["start"],
            -item["weight"]
        )
    )

    accepted = []

    for item in results:
        if any(
            old["category"] == item["category"]
            and old["start"] <= item["start"]
            and old["end"] >= item["end"]
            for old in accepted
        ):
            continue

        accepted.append(item)

    return accepted


def is_quoted(text, position):
    pairs = (
        ("«", "»"),
        ('"', '"'),
    )

    for left, right in pairs:
        if left == right:
            if text[:position].count(left) % 2:
                return True
        else:
            if (
                text[:position].rfind(left)
                > text[:position].rfind(right)
            ):
                return True

    return False


def active_matches(text, matches):
    active = []

    for match in matches:
        if is_quoted(text, match["start"]):
            continue

        prefix = text[
            max(0, match["start"] - 30):
            match["start"]
        ]

        if re.search(
            r"(?:نگفتم|نخواستم|نمی گویم|"
            r"نمی گم|من نگفتم)\s*$",
            prefix
        ):
            continue

        active.append(match)

    return active


def category_scores(matches):
    scores = {}

    for match in matches:
        category = match["category"]

        scores[category] = (
            scores.get(category, 0)
            + match["weight"]
        )

    return dict(sorted(
        scores.items(),
        key=lambda item: -item[1]
    ))


def previous_context(session):
    turns = session.get("turns", [])

    if not isinstance(turns, list):
        return {}

    for turn in reversed(turns):
        if isinstance(turn, dict):
            return {
                "question": str(
                    turn.get("question") or ""
                ),
                "answer": str(
                    turn.get("answer_fa") or ""
                )[:1200],
                "topics": turn.get("topics") or [],
                "operations": turn.get(
                    "conversation_operations"
                ) or [],
                "depth": turn.get(
                    "conversation_depth"
                ),
            }

    return {}


def extract_scope(text, matches):
    restrictions = []
    priorities = []

    for match in matches:
        if match["category"] not in (
            "restriction", "emphasis"
        ):
            continue

        tail = text[match["end"]:]

        tail = re.split(
            r"[،؛؟.!;\n]",
            tail,
            maxsplit=1
        )[0].strip()

        item = {
            "marker": match["phrase"],
            "scope_text": tail[:160],
        }

        if match["category"] == "restriction":
            restrictions.append(item)
        else:
            priorities.append(item)

    return restrictions, priorities


def infer_depth(categories, previous):
    if (
        "deepening" in categories
        and "simplification" in categories
    ):
        return "unchanged"

    if "simplification" in categories:
        return "concise"

    if "deepening" in categories:
        return "detailed"

    if "urgency" in categories:
        return "direct"

    if "continuation" in categories:
        return previous.get("depth") or "unchanged"

    return "unchanged"


def interpret_pragmatics(
    question, semantics, reference, session
):
    text = canonical(question)

    matches = active_matches(
        text,
        collect_matches(
            text, BEHAVIOR_PATTERNS
        )
    )

    indirect = active_matches(
        text,
        collect_matches(
            text, INDIRECT_REQUESTS
        )
    )

    scores = category_scores(matches)
    categories = list(scores)

    previous = previous_context(session)

    restrictions, priorities = extract_scope(
        text, matches
    )

    operations = list(
        category_scores(indirect)
    )

    policies = [
        RESPONSE_POLICIES[name]
        for name in categories
    ]

    revises_previous = bool(
        previous and any(
            name in categories
            for name in (
                "correction",
                "disagreement",
                "dissatisfaction",
                "verification",
            )
        )
    )

    explicit_context_change = bool(
        reference.get("crop_changed")
        or reference.get("explicit_topic")
    )

    preserve_context = bool(
        previous
        and not explicit_context_change
        and not reference.get(
            "ambiguous_references"
        )
        and any(
            name in categories
            for name in (
                "continuation",
                "deepening",
                "simplification",
                "verification",
            )
        )
    )

    conflicts = []

    if (
        "approval" in categories
        and "disagreement" in categories
    ):
        conflicts.append("mixed_feedback")

    if (
        "deepening" in categories
        and "simplification" in categories
    ):
        conflicts.append("mixed_depth_request")

    return {
        "method": "pragmatic_rule_inference",
        "categories": categories,
        "category_scores": scores,
        "evidence": matches,
        "indirect_operations": operations,
        "indirect_evidence": indirect,
        "response_policies": policies,
        "requested_depth": infer_depth(
            categories, previous
        ),
        "restrictions": restrictions,
        "priorities": priorities,
        "revises_previous": revises_previous,
        "preserve_context": preserve_context,
        "previous_context": previous,
        "explicit_context_change": (
            explicit_context_change
        ),
        "conflicts": conflicts,
    }


def adapt_conversation_plan(plan, pragmatic):
    plan = dict(plan)

    constraints = dict(
        plan.get("constraints") or {}
    )

    operations = list(
        plan.get("operations") or []
    )

    categories = pragmatic["categories"]

    # Explicit user requests retain precedence.
    if not operations or operations == ["explain"]:
        inferred = pragmatic[
            "indirect_operations"
        ]

        if inferred:
            operations = list(dict.fromkeys(
                inferred + operations
            ))

    depth = pragmatic["requested_depth"]

    if (
        depth != "unchanged"
        and not constraints.get("concise")
        and not constraints.get("detailed")
    ):
        plan["response_depth"] = depth

    if "simplification" in categories:
        if not constraints.get("detailed"):
            constraints["concise"] = True

    if "deepening" in categories:
        if not constraints.get("concise"):
            constraints["detailed"] = True

    plan["operations"] = operations

    if operations:
        plan["primary_operation"] = operations[0]

    plan["requires_management"] = bool(
        plan.get("requires_management")
        or "recommend" in operations
    )

    plan["requires_comparison"] = bool(
        plan.get("requires_comparison")
        or "compare" in operations
    )

    plan["requires_prediction"] = bool(
        plan.get("requires_prediction")
        or "predict" in operations
    )

    plan["requires_context"] = bool(
        plan.get("requires_context")
        or pragmatic["preserve_context"]
    )

    plan["constraints"] = constraints
    plan["pragmatic_profile"] = pragmatic

    return plan
