
"""Adaptive Persian conversational presentation."""

import re
from collections import Counter

from .persian_language import normalize_conversational_persian


STYLE_SIGNALS = {
    "concise": (
        "خلاصه بگو",
        "کوتاه بگو",
        "مختصر بگو",
        "فقط نتیجه",
        "فقط جواب",
        "فقط عدد",
        "حاشیه نرو",
        "توضیح اضافه نده",
        "مستقیم بگو",
    ),
    "detailed": (
        "کامل توضیح بده",
        "با جزئیات",
        "عمیق بررسی کن",
        "بیشتر توضیح بده",
        "همه جوانب",
        "مرحله به مرحله",
        "مفصل توضیح بده",
        "تحلیل کامل",
        "ریشه ای بررسی کن",
    ),
    "technical": (
        "تخصصی",
        "علمی",
        "دانشگاهی",
        "فیزیولوژیک",
        "مکانیسم",
        "سازوکار",
        "معادله",
        "مدل ریاضی",
        "تحلیل کمی",
        "ضریب",
        "سینتیک",
        "پارامتر",
    ),
    "accessible": (
        "ساده بگو",
        "ساده توضیح بده",
        "قابل فهم",
        "به زبان ساده",
        "عامیانه",
        "خودمانی",
        "اصطلاح تخصصی نگو",
    ),
    "practical": (
        "عملی بگو",
        "چه کار کنم",
        "راهکار اجرایی",
        "چطور تنظیم کنم",
        "چه اقدامی",
        "توصیه عملی",
        "برای گلخانه",
    ),
    "quantitative": (
        "با عدد",
        "عددی بگو",
        "دقیق حساب کن",
        "محاسبه کن",
        "چند درصد",
        "چه مقدار",
        "فرمول محاسبه",
    ),
    "critical": (
        "نقد کن",
        "اشکالش چیست",
        "مطمئنی",
        "دوباره بررسی کن",
        "مقایسه کن",
        "معایب",
        "مزایا",
        "نقاط ضعف",
    ),
    "formal": (
        "رسمی بنویس",
        "گزارش رسمی",
        "متن دانشگاهی",
        "گزارش تخصصی",
    ),
    "conversational": (
        "محاوره ای",
        "خودمانی بگو",
        "مثل گفتگو",
        "راحت توضیح بده",
    ),
}

DOMAIN_TERMS = (
    "vpd", "dli", "ppfd", "vwc",
    "co2", "wue", "par",
    "فتوسنتز", "هدایت روزنه",
    "تنفس نگهداری", "تنفس رشد",
    "پتانسیل آب", "فشار اسمزی",
    "تبادل گازی", "تراز انرژی",
    "مقاومت روزنه ای",
    "هدایت هیدرولیکی",
    "تخصیص کربن",
    "فوتواینهابیشن",
    "فوتوپریود",
    "دمای برگ", "نقطه شبنم",
    "کمبود فشار بخار",
    "تنش اکسیداتیو",
    "تعرق", "روابط منبع مخزن",
    "تابش فعال فتوسنتزی",
    "هدایت الکتریکی",
    "غلظت دی اکسید کربن",
)

PERSISTENCE_MARKERS = (
    "از این به بعد",
    "همیشه",
    "در ادامه",
    "از حالا به بعد",
)

RESET_MARKERS = (
    "مثل قبل جواب بده",
    "به حالت قبل برگرد",
    "سبک قبلی",
    "تنظیمات پیش فرض",
)

NUMBER = re.compile(
    r"[+-]?[0-9۰-۹٠-٩]+"
    r"(?:[.٫,٬][0-9۰-۹٠-٩]+)*"
)

PROTECTED = re.compile(
    r"`[^`]*`|https?://\S+|"
    r"\[[^\]]+\]\([^)]+\)"
)

SOCIAL_PATTERNS = {
    "greeting": (
        "سلام",
        "درود",
        "سلام خوبی",
        "سلام خوب هستی",
    ),
    "thanks": (
        "ممنون",
        "متشکرم",
        "سپاس",
        "خیلی ممنون",
        "دستت درد نکند",
    ),
    "acknowledgement": (
        "باشه",
        "خوب",
        "درسته",
        "متوجه شدم",
    ),
}


def normalized(value):
    text = normalize_conversational_persian(
        str(value or "")
    )

    return re.sub(
        r"\s+", " ",
        text.replace("\u200c", " ")
    ).strip().lower()


def phrase_matches(text, phrase):
    phrase = normalized(phrase)

    return list(re.finditer(
        r"(?<!\w)"
        + re.escape(phrase)
        + r"(?!\w)",
        text
    ))


def negated_instruction(text, match):
    prefix = text[
        max(0, match.start()-22):
        match.start()
    ]

    suffix = text[
        match.end():match.end()+18
    ]

    return bool(
        re.search(
            r"(?:نمی خواهم|نمی خوام|"
            r"لازم نیست|نباید|نه)\s*$",
            prefix
        )
        or re.match(
            r"\s*(?:نکن|نگو|نباشد)",
            suffix
        )
    )


def detect_style_signals(question):
    text = normalized(question)
    result = []

    for category, phrases in STYLE_SIGNALS.items():
        for phrase in phrases:
            for match in phrase_matches(
                text, phrase
            ):
                if negated_instruction(
                    text, match
                ):
                    continue

                result.append({
                    "category": category,
                    "phrase": phrase,
                    "position": match.start(),
                    "end": match.end(),
                })

    return sorted(
        result,
        key=lambda item: (
            item["position"],
            -len(item["phrase"])
        )
    )


def choose_latest(signals, allowed):
    candidates = [
        item for item in signals
        if item["category"] in allowed
    ]

    if not candidates:
        return None

    return candidates[-1]["category"]


def expertise_profile(question, session):
    text = normalized(question)

    terms = [
        term for term in DOMAIN_TERMS
        if phrase_matches(text, term)
    ]

    turns = session.get("turns", [])

    if not isinstance(turns, list):
        turns = []

    historical = Counter()

    for turn in turns[-8:]:
        if not isinstance(turn, dict):
            continue

        previous = normalized(
            turn.get("question", "")
        )

        for term in DOMAIN_TERMS:
            if phrase_matches(previous, term):
                historical[term] += 1

    score = (
        len(terms) * 2
        + min(len(historical), 8)
    )

    if score >= 10:
        level = "advanced"
    elif score >= 4:
        level = "intermediate"
    else:
        level = "unspecified"

    return {
        "level": level,
        "current_terms": terms,
        "historical_terms": sorted(
            historical
        ),
        "heuristic_score": score,
    }


def persistent_style(session):
    turns = session.get("turns", [])

    if not isinstance(turns, list):
        return {}

    from .dialogue_context import sanitize_preferences
    preferences = sanitize_preferences(session.get("style_preferences"))

    for turn in turns:
        if not isinstance(turn, dict):
            continue

        question = normalized(
            turn.get("question", "")
        )

        if any(
            marker in question
            for marker in RESET_MARKERS
        ):
            preferences.clear()

        if not any(
            marker in question
            for marker in PERSISTENCE_MARKERS
        ):
            continue

        signals = detect_style_signals(
            question
        )

        for field, categories in (
            (
                "depth",
                ("concise", "detailed")
            ),
            (
                "register",
                ("technical", "accessible")
            ),
            (
                "tone",
                ("formal", "conversational")
            ),
            (
                "focus",
                (
                    "practical",
                    "quantitative",
                    "critical"
                )
            ),
        ):
            value = choose_latest(
                signals, categories
            )

            if value:
                preferences[field] = value

    return preferences


def social_intent(question):
    text = normalized(question)

    text = text.strip(
        " .،!؟?"
    )

    for category, phrases in SOCIAL_PATTERNS.items():
        if text in phrases:
            return category

    return None


def build_style_profile(
    question, plan, session=None
):
    session = (
        session if isinstance(session, dict)
        else {}
    )

    plan = (
        plan if isinstance(plan, dict)
        else {}
    )

    signals = detect_style_signals(
        question
    )

    preferences = persistent_style(
        session
    )

    if any(
        marker in normalized(question)
        for marker in RESET_MARKERS
    ):
        preferences = {}

    expertise = expertise_profile(
        question, session
    )

    constraints = plan.get(
        "constraints"
    ) or {}

    operations = plan.get(
        "operations"
    ) or []

    depth = (
        choose_latest(
            signals,
            ("concise", "detailed")
        )
        or preferences.get("depth")
        or plan.get(
            "response_depth", "standard"
        )
    )

    if constraints.get("concise"):
        depth = "concise"

    elif constraints.get("detailed"):
        depth = "detailed"

    register = (
        choose_latest(
            signals,
            ("technical", "accessible")
        )
        or preferences.get("register")
        or (
            "technical"
            if expertise["level"] == "advanced"
            else "balanced"
        )
    )

    tone = (
        choose_latest(
            signals,
            ("formal", "conversational")
        )
        or preferences.get("tone")
        or "professional"
    )

    focus = (
        choose_latest(
            signals,
            (
                "practical",
                "quantitative",
                "critical"
            )
        )
        or preferences.get("focus")
    )

    if not focus:
        if "calculate" in operations:
            focus = "quantitative"

        elif "recommend" in operations:
            focus = "practical"

        elif "compare" in operations:
            focus = "critical"

        else:
            focus = "explanatory"

    return {
        "depth": depth,
        "register": register,
        "tone": tone,
        "focus": focus,
        "expertise": expertise,
        "explicit_signals": signals,
        "persistent_preferences": preferences,
        "social_intent": social_intent(question),
        "method": "adaptive_rule_based_style",
    }


def preferred_sections(profile):
    focus = profile.get("focus")

    if focus == "practical":
        return [
            "conclusion",
            "management",
            "diagnosis",
            "evidence",
            "mechanism",
            "uncertainty",
        ]

    if focus == "quantitative":
        return [
            "conclusion",
            "evidence",
            "mechanism",
            "management",
            "uncertainty",
        ]

    if focus == "critical":
        return [
            "conclusion",
            "comparison",
            "evidence",
            "diagnosis",
            "uncertainty",
            "management",
        ]

    return [
        "conclusion",
        "diagnosis",
        "mechanism",
        "evidence",
        "management",
        "uncertainty",
    ]


def apply_style_to_plan(plan, profile):
    result = dict(plan)

    result["adaptive_style"] = profile

    result["response_depth"] = (
        profile["depth"]
    )

    result["preferred_section_order"] = (
        preferred_sections(profile)
    )

    return result


ACCESSIBLE_TERMS = {
    "کسری فشار بخار": (
        "کسری فشار بخار "
        "(اختلاف فشار بخار اشباع و واقعی)"
    ),
    "هدایت روزنه‌ای": (
        "هدایت روزنه‌ای "
        "(سهولت عبور گازها از روزنه برگ)"
    ),
    "تعرق": (
        "تعرق (خروج بخار آب از گیاه)"
    ),
    "تابش فعال فتوسنتزی": (
        "تابش فعال فتوسنتزی "
        "(نور قابل استفاده در فتوسنتز)"
    ),
}


CONVERSATIONAL_REPLACEMENTS = {
    "لازم است که": "لازم است",
    "به عبارت دیگر": "یعنی",
    "در نتیجه می‌توان گفت": "در نتیجه",
    "در شرایط فعلی": "در این شرایط",
}


def expand_first_term(text, term, expansion):
    match = re.search(
        r"(?<!\w)"
        + re.escape(term)
        + r"(?!\w)",
        text
    )

    if not match:
        return text

    following = text[
        match.end():match.end()+12
    ]

    if following.lstrip().startswith("("):
        return text

    line_start = text.rfind(
        "\n", 0, match.start()
    ) + 1

    line_end = text.find(
        "\n", match.end()
    )

    if line_end < 0:
        line_end = len(text)

    line = text[line_start:line_end]

    if (
        PROTECTED.search(line)
        or line.lstrip().startswith(
            ("|", "#", "```")
        )
    ):
        return text

    return (
        text[:match.start()]
        + expansion
        + text[match.end():]
    )


def adapt_accessibility(text):
    if "```" in text or "~~~" in text:
        return text

    for term, expansion in ACCESSIBLE_TERMS.items():
        text = expand_first_term(
            text, term, expansion
        )

    return text


def adapt_tone(text, tone):
    if tone != "conversational":
        return text

    result = []

    for line in text.splitlines():
        if (
            PROTECTED.search(line)
            or NUMBER.search(line)
            or line.lstrip().startswith(
                ("|", "#", "```")
            )
        ):
            result.append(line)
            continue

        for old, new in CONVERSATIONAL_REPLACEMENTS.items():
            line = re.sub(
                r"(?<!\w)"
                + re.escape(old)
                + r"(?!\w)",
                lambda _: new,
                line
            )

        result.append(line)

    return "\n".join(result)


def adapt_response(response, plan):
    from .persian_expression import (
        prepare_spoken_expression
    )

    if not isinstance(response, dict):
        return response

    result = dict(response)

    profile = plan.get(
        "adaptive_style"
    ) or {}

    original = result.get(
        "answer_fa"
    )

    if not isinstance(original, str):
        return result

    candidate = original

    if profile.get("register") == "accessible":
        candidate = adapt_accessibility(
            candidate
        )

    if not (
        "```" in candidate
        or "~~~" in candidate
    ):
        candidate = adapt_tone(
            candidate,
            profile.get("tone")
        )

    if (
        NUMBER.findall(original)
        != NUMBER.findall(candidate)
        or PROTECTED.findall(original)
        != PROTECTED.findall(candidate)
    ):
        candidate = original

    result["answer_fa"] = candidate

    if candidate != original:
        from .persian_expression import (
            build_expression_sections
        )

        result["expression_sections"] = (
            build_expression_sections(
                candidate
            )
        )

        result["answer_speech_fa"] = (
            prepare_spoken_expression(
                candidate
            )
        )

    result["adaptive_style"] = profile

    result["style_review"] = {
        "numeric_sequence_preserved": True,
        "protected_content_preserved": True,
        "presentation_changed": (
            candidate != original
        ),
        "scientific_engine_unchanged": True,
    }

    return result
