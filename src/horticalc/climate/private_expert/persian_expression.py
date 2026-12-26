
"""Persian response realization with factual content preservation."""

import re
import unicodedata
from collections import Counter


FORMAL_REPLACEMENTS = {
    "می باشد": "است",
    "می‌باشد": "است",
    "نمی باشد": "نیست",
    "نمی‌باشد": "نیست",
    "می گردد": "می‌شود",
    "می‌گردد": "می‌شود",
    "می نماید": "می‌کند",
    "می‌نماید": "می‌کند",
    "لازم به ذکر است که": "",
    "شایان ذکر است که": "",
    "در خصوص": "درباره",
    "در ارتباط با": "درباره",
    "در راستای": "برای",
    "به منظور": "برای",
    "از این رو": "بنابراین",
    "علی رغم": "با وجود",
    "علی‌رغم": "با وجود",
    "از آنجایی که": "از آنجا که",
    "با توجه به این که": "با توجه به اینکه",
    "به دلیل این که": "به این دلیل که",
    "به صورت مستقیم": "مستقیم",
    "به صورت غیر مستقیم": "غیرمستقیم",
    "به طور همزمان": "هم‌زمان",
    "به صورت همزمان": "هم‌زمان",
    "در حال حاضر": "در حال حاضر",
    "مورد بررسی قرار می گیرد": "بررسی می‌شود",
    "مورد بررسی قرار می‌گیرد": "بررسی می‌شود",
    "قابل مشاهده می باشد": "قابل مشاهده است",
    "تاثیر": "تأثیر",
    "تاثیرات": "تأثیرات",
    "تامین": "تأمین",
    "تایید": "تأیید",
    "موثر": "مؤثر",
    "همزمان": "هم‌زمان",
    "بهینه سازی": "بهینه‌سازی",
    "پیش بینی": "پیش‌بینی",
    "تصمیم گیری": "تصمیم‌گیری",
    "اندازه گیری": "اندازه‌گیری",
    "جمع بندی": "جمع‌بندی",
    "گل دهی": "گل‌دهی",
    "میوه دهی": "میوه‌دهی",
    "بهره وری": "بهره‌وری",
    "به روز": "به‌روز",
    "داده ها": "داده‌ها",
    "مدل ها": "مدل‌ها",
    "عامل ها": "عامل‌ها",
    "پارامتر ها": "پارامترها",
    "شاخص ها": "شاخص‌ها",
    "روزنه ها": "روزنه‌ها",
    "گیاهان گلخانه ای": "گیاهان گلخانه‌ای",
    "شرایط گلخانه ای": "شرایط گلخانه‌ای",
}


SPEECH_TERMS = {
    "VPD": "وی پی دی",
    "DLI": "دی ال آی",
    "PPFD": "پی پی اف دی",
    "VWC": "وی دبلیو سی",
    "CO2": "دی‌اکسید کربن",
    "CO₂": "دی‌اکسید کربن",
    "RH": "رطوبت نسبی",
    "WUE": "کارایی مصرف آب",
    "PAR": "تابش فعال فتوسنتزی",
    "kPa": "کیلوپاسکال",
    "ppm": "قسمت در میلیون",
    "°C": "درجه سانتی‌گراد",
    "µmol": "میکرومول",
    "mmol": "میلی‌مول",
}


HEADINGS = {
    "conclusion": (
        "نتیجه نهایی",
        "نتیجه اصلی",
        "جمع‌بندی",
        "جمع بندی",
        "نتیجه",
    ),
    "diagnosis": (
        "تشخیص",
        "عامل محدودکننده",
        "عامل اصلی",
        "علت اصلی",
    ),
    "management": (
        "توصیه مدیریتی",
        "پیشنهاد عملی",
        "راهکار",
        "اقدام پیشنهادی",
        "توصیه",
    ),
    "mechanism": (
        "سازوکار",
        "مکانیسم",
        "توضیح فیزیولوژیک",
        "روابط فیزیولوژیک",
    ),
    "evidence": (
        "شواهد",
        "شواهد عددی",
        "داده‌های موجود",
        "مقادیر محاسبه‌شده",
    ),
    "uncertainty": (
        "عدم قطعیت",
        "محدودیت داده",
        "ملاحظات",
        "شرایط اعتبار",
    ),
    "comparison": (
        "مقایسه",
        "تفاوت",
        "گزینه‌های جایگزین",
    ),
    "prediction": (
        "پیش‌بینی",
        "پیامد",
        "نتیجه احتمالی",
    ),
}


NUMBER = re.compile(
    r"[+-]?[0-9۰-۹٠-٩]+"
    r"(?:[.٫,٬][0-9۰-۹٠-٩]+)*"
)

TECHNICAL = re.compile(
    r"[A-Za-zµμ][A-Za-z0-9µμ₂_/%²³.-]*"
)

PROTECTED = re.compile(
    r"`[^`]*`|https?://\S+|"
    r"\[[^\]]+\]\([^)]+\)"
)

NEGATION = re.compile(
    r"(?<!\w)(?:"
    r"نیست|نباید|عدم|بدون|"
    r"نمی[\s‌]?\w+|"
    r"نبود|ندارد|هرگز"
    r")(?!\w)"
)

MODALITY = re.compile(
    r"احتمال|ممکن|شاید|"
    r"قطعی|تقریبی|حدود|"
    r"در صورت|مشروط|"
    r"باید|نباید|ضروری"
)

DIRECTION = re.compile(
    r"افزایش|کاهش|بیشتر|"
    r"کمتر|بالا|پایین|ثابت"
)

STRUCTURAL_LINE = re.compile(
    r"^\s*(?:"
    r"```|~~~|\||#|"
    r"\d+[.)]\s|"
    r"[-*+]\s"
    r")"
)


def canonical(text):
    return unicodedata.normalize(
        "NFC", str(text or "")
    ).replace("ي", "ی").replace("ك", "ک")


def signature(text):
    return {
        "numbers": NUMBER.findall(text),
        "technical": TECHNICAL.findall(text),
        "negation": Counter(
            x.replace(" ", "").replace("‌", "")
            for x in NEGATION.findall(text)
        ),
        "modality": Counter(
            MODALITY.findall(text)
        ),
        "direction": Counter(
            DIRECTION.findall(text)
        ),
        "protected": PROTECTED.findall(text),
        "comparators": re.findall(
            r"<=|>=|≤|≥|<|>|=|±|%",
            text
        ),
    }


def preserves_content(before, after):
    return signature(before) == signature(after)


def replace_phrase(text, old, new):
    pattern = (
        r"(?<!\w)"
        + re.escape(old)
        + r"(?!\w)"
    )

    return re.sub(
        pattern, lambda _: new, text
    )


def transform_plain_text(text):
    result = canonical(text)

    for old, new in sorted(
        FORMAL_REPLACEMENTS.items(),
        key=lambda item: -len(item[0])
    ):
        result = replace_phrase(
            result, old, new
        )

    result = re.sub(
        r"[ \t]{2,}", " ", result
    )

    result = re.sub(
        r"[ \t]+([،؛؟!])",
        r"\1",
        result
    )

    result = re.sub(
        r"([،؛؟!])(?=[آ-ی])",
        r"\1 ",
        result
    )

    return result.strip()


def polish_line(line):
    if not line.strip():
        return line

    if STRUCTURAL_LINE.search(line):
        return line

    if PROTECTED.search(line):
        return line

    candidate = transform_plain_text(line)

    if not candidate:
        return line

    if preserves_content(line, candidate):
        return candidate

    return line


def classify_heading(line):
    clean = line.strip().strip("*# ")

    if ":" in clean:
        prefix = clean.split(":", 1)[0]
    elif "：" in clean:
        prefix = clean.split("：", 1)[0]
    else:
        prefix = clean

    prefix = prefix.strip()

    for category, headings in HEADINGS.items():
        if prefix in headings:
            return category

    return None


def build_expression_sections(text):
    sections = []
    current = {
        "category": "direct_answer",
        "lines": [],
    }

    for line in text.splitlines():
        category = classify_heading(line)

        if category:
            if current["lines"]:
                sections.append(current)

            current = {
                "category": category,
                "lines": [line],
            }
        else:
            current["lines"].append(line)

    if current["lines"]:
        sections.append(current)

    return [
        {
            "category": item["category"],
            "text": "\n".join(
                item["lines"]
            ).strip(),
        }
        for item in sections
        if any(
            line.strip()
            for line in item["lines"]
        )
    ]


def duplicate_key(line):
    return re.sub(
        r"\s+", " ",
        canonical(line).strip()
    )


def may_remove_duplicate(line):
    if not line.strip():
        return False

    if STRUCTURAL_LINE.search(line):
        return False

    if PROTECTED.search(line):
        return False

    if NUMBER.search(line):
        return False

    if TECHNICAL.search(line):
        return False

    if NEGATION.search(line):
        return False

    if MODALITY.search(line):
        return False

    if DIRECTION.search(line):
        return False

    if classify_heading(line):
        return False

    return len(line.split()) >= 5


def realize_text(text):
    result = []
    previous_key = None
    fenced = False
    changes = 0

    for line in text.splitlines():
        if line.lstrip().startswith(
            ("```", "~~~")
        ):
            fenced = not fenced
            result.append(line)
            previous_key = None
            continue

        if fenced:
            result.append(line)
            continue

        candidate = polish_line(line)
        key = duplicate_key(candidate)

        if (
            previous_key == key
            and may_remove_duplicate(candidate)
        ):
            changes += 1
            continue

        if candidate != line:
            changes += 1

        result.append(candidate)

        previous_key = (
            key if candidate.strip() else None
        )

    candidate = "\n".join(result)

    if not preserves_content(text, candidate):
        return text, 0

    return candidate, changes


def speech_replace(text):
    result = text

    for old, new in sorted(
        SPEECH_TERMS.items(),
        key=lambda item: -len(item[0])
    ):
        result = re.sub(
            r"(?<!\w)"
            + re.escape(old)
            + r"(?!\w)",
            lambda _: new,
            result,
            flags=re.I
        )

    return result


def speech_signature(text):
    normalized = re.sub(
        r"(?<!\w)CO[2₂](?!\w)",
        "دی اکسید کربن",
        text,
        flags=re.I
    )

    return NUMBER.findall(normalized)


def prepare_spoken_expression(text):
    result = []

    for line in text.splitlines():
        line = line.strip()

        if not line:
            continue

        if line.startswith(
            ("```", "~~~")
        ):
            continue

        line = re.sub(
            r"^#{1,6}\s+", "", line
        )

        line = re.sub(
            r"^[-*+]\s+", "", line
        )

        line = line.replace("**", "")
        line = speech_replace(line)

        if not line.endswith(
            (".", "؟", "!", "؛", ":", "،")
        ):
            line += "."

        result.append(line)

    candidate = "\n".join(result)

    if (
        speech_signature(text)
        != speech_signature(candidate)
    ):
        return text

    return candidate


def expression_preferences(plan):
    constraints = plan.get(
        "constraints"
    ) or {}

    operations = plan.get(
        "operations"
    ) or []

    depth = plan.get(
        "response_depth", "standard"
    )

    if constraints.get("concise"):
        depth = "concise"

    elif constraints.get("detailed"):
        depth = "detailed"

    if "calculate" in operations:
        register = "quantitative"

    elif "diagnose" in operations:
        register = "diagnostic"

    elif "recommend" in operations:
        register = "practical"

    elif "compare" in operations:
        register = "comparative"

    else:
        register = "explanatory"

    return {
        "depth": depth,
        "register": register,
        "language": "fa",
        "preserve_numeric_evidence": True,
        "preserve_scientific_qualifiers": True,
    }


def expression_review(before, after, changes):
    return {
        "method": "deterministic_persian_realization",
        "changed_lines": changes,
        "numeric_sequence_preserved": (
            NUMBER.findall(before)
            == NUMBER.findall(after)
        ),
        "technical_tokens_preserved": (
            TECHNICAL.findall(before)
            == TECHNICAL.findall(after)
        ),
        "protected_signature_preserved": (
            preserves_content(before, after)
        ),
        "original_characters": len(before),
        "final_characters": len(after),
    }


def realize_response(response, plan):
    if not isinstance(response, dict):
        return response

    result = dict(response)

    original = result.get("answer_fa")

    if not isinstance(original, str):
        return result

    if not original.strip():
        return result

    text, changes = realize_text(original)

    result["answer_fa"] = text

    result["expression_sections"] = (
        build_expression_sections(text)
    )

    result["expression_preferences"] = (
        expression_preferences(plan)
    )

    result["expression_review"] = (
        expression_review(
            original, text, changes
        )
    )

    previous_speech = result.get(
        "answer_speech_fa"
    )

    if isinstance(previous_speech, str):
        spoken = prepare_spoken_expression(
            previous_speech
        )
    else:
        spoken = prepare_spoken_expression(
            text
        )

    result["answer_speech_fa"] = spoken

    return result
