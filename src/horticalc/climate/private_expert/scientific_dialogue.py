
"""Evidence-grounded climate expert dialogue."""

import re
import unicodedata

TOPICS = {
    "ventilation": (
        "تهویه","پنجره","هواکش","ventilation"
    ),
    "heating": (
        "گرمایش","بخاری","گرم کردن","heating"
    ),
    "shading": (
        "سایه","شید","پرده","shading"
    ),
    "evaporative_cooling": (
        "پد","فن و پد","مه پاش","سرمایش تبخیری"
    ),
    "dehumidification": (
        "رطوبت زدایی","رطوبت گیری"
    ),
    "root_management": (
        "ریشه","آبیاری","بستر","زهکشی","root"
    ),
    "carbon_management": (
        "کربن","co2","دی اکسید کربن","فتوسنتز"
    )
}

LABELS = {
    "ventilation":"تهویه",
    "heating":"گرمایش",
    "shading":"سایه اندازی",
    "evaporative_cooling":"سرمایش تبخیری",
    "dehumidification":"رطوبت زدایی",
    "root_management":"مدیریت محیط ریشه",
    "carbon_management":"مدیریت دی اکسید کربن"
}

STATUS = {
    "candidate":"راهکار قابل بررسی",
    "coordinate":"نیازمند هماهنگی با سایر اقدامات",
    "defer":"فعلا دارای محدودیت",
    "conditional":"مشروط",
    "insufficient_evidence":"شواهد ناکافی"
}


# CL171.1 Persian language intelligence
PERSIAN_ALIASES = {
    "واسه": "برای",
    "برا": "برای",
    "چجوری": "چطور",
    "چه جوری": "چطور",
    "چطوری": "چطور",
    "چیه": "چیست",
    "چقدره": "چقدر است",
    "چقد": "چقدر",
    "چن": "چند",
    "چندتا": "چند",
    "میفهمم": "می فهمم",
    "نفهمیدم": "متوجه نشدم",
    "چراشو": "علت آن را",
    "دلیلشو": "دلیل آن را",
    "چطوریه": "چگونه است",
    "بهترش کنم": "بهبود بدهم",
    "کمش کنم": "کاهش بدهم",
    "زیادش کنم": "افزایش بدهم",
    "ببرم بالا": "افزایش بدهم",
    "بیارم پایین": "کاهش بدهم",
    "حسابشو بکن": "محاسبه کن",
    "یعنی چی": "یعنی چه",
    "چیه داستان": "موضوع چیست",
    "دمای توی گلخانه": "دمای هوا",
    "رطوبت توی گلخانه": "رطوبت هوا",
    "دما برگ": "دمای برگ",
    "دما ریشه": "دمای ریشه",
    "سی او دوئه": "co2 است",
    "وی پی دیه": "vpd است",
    "روزنه هاش": "روزنه های آن",
    "فتوسنتزش": "فتوسنتز آن",
    "تعرقش": "تعرق آن",
    "شوره": "شور است",
    "بالاشه": "بالا است",
    "پایینشه": "پایین است",
    "میشه": "می شود",
    "نمیشه": "نمی شود",
    "میکنه": "می کند",
    "نمیکنه": "نمی کند",
    "میتونه": "می تواند",
    "نمیتونه": "نمی تواند",
    "میخوام": "می خواهم",
    "میخواد": "می خواهد",
    "بخوام": "بخواهم",
    "بخوایم": "بخواهیم",
    "بشه": "بشود",
    "نشده": "نشده",
    "اگه": "اگر",
    "اینو": "این را",
    "اونو": "آن را",
    "اینا": "این موارد",
    "اونا": "آن موارد",
    "توی": "در",
    "تو گلخونه": "در گلخانه",
    "گلخونه": "گلخانه",
    "گیاهام": "گیاهان من",
    "بوته هام": "بوته های من",
    "بوته ها": "بوته ها",
    "برگاش": "برگ های آن",
    "ریشه هاش": "ریشه های آن",
    "دماش": "دمای آن",
    "رطوبتش": "رطوبت آن",
    "نورش": "نور آن",
    "آبش": "آب آن",
    "بالاس": "بالا است",
    "پایینه": "پایین است",
    "زیاده": "زیاد است",
    "کمه": "کم است",
    "گرمه": "گرم است",
    "سرده": "سرد است",
    "خشکه": "خشک است",
    "خیسه": "خیس است",
    "خوبه": "خوب است",
    "خیلی بده": "خیلی بد است",
    "بالا ببرم": "افزایش بدهم",
    "پایین بیارم": "کاهش بدهم",
    "کم کنم": "کاهش بدهم",
    "زیاد کنم": "افزایش بدهم",
    "چی کار کنم": "چه کار کنم",
    "چیکار کنم": "چه کار کنم",
    "دلیلش چیه": "علت چیست",
    "وی پی دی": "vpd",
    "ویپی دی": "vpd",
    "وی پی دی برگ": "vpd برگ",
    "وی پی دی هوا": "vpd هوا",
    "دی ال آی": "dli",
    "دی ال ای": "dli",
    "پی پی اف دی": "ppfd",
    "پی پی اف": "ppf",
    "سی او دو": "co2",
    "سی او 2": "co2",
    "co₂": "co2",
    "دی اکسیدکربن": "دی اکسید کربن",
    "دی اکسید کربن": "دی اکسید کربن",
    "فتو سنتز": "فتوسنتز",
    "فتوسنتیز": "فتوسنتز",
    "فوتوسنتز": "فتوسنتز",
    "استوماتا": "روزنه",
    "استوماتال": "روزنه ای",
    "روزنه های برگ": "روزنه های برگ",
    "عرق گیاه": "تعرق گیاه",
    "تعرق برگ": "تعرق برگ",
    "تبخیر تعرق": "تبخیر و تعرق",
    "دمای برگی": "دمای برگ",
    "دمای ریشه ای": "دمای ریشه",
    "نقطه شب نم": "نقطه شبنم",
    "شب نم": "شبنم",
    "رطوبت نسبی هوا": "رطوبت نسبی هوا",
    "رطوبت خاک": "رطوبت خاک",
    "وی دبلیو سی": "vwc",
    "میکرو مول": "میکرومول",
    "کیلو پاسکال": "کیلوپاسکال",
    "سانتی گراد": "سانتیگراد",
    "مهپاش": "مه پاش",
    "هوا کش": "هواکش",
    "رطوبتگیری": "رطوبت گیری",
    "رطوبتزدایی": "رطوبت زدایی",
    "سایهاندازی": "سایه اندازی",
    "فلفل دلمهای": "فلفل دلمه ای",
    "گوجه فرنگی": "گوجه فرنگی",
}

_ALIAS_PATTERN = re.compile(
    r"(?<!\w)(?:" +
    "|".join(
        re.escape(k)
        for k in sorted(
            PERSIAN_ALIASES,
            key=len,
            reverse=True
        )
    ) +
    r")(?!\w)"
)

def normalize(text):
    text = unicodedata.normalize("NFKC", str(text))
    text = text.translate(str.maketrans(
        "يكۀى٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹٫",
        "یکهی01234567890123456789."
    ))
    text = re.sub(r"[\u064b-\u065f\u0640]", "", text)
    text = text.replace("\u200c", " ")
    text = text.replace("\u200d", "")
    text = text.replace("\u200e", "")
    text = text.replace("\u200f", "")
    text = " ".join(text.lower().split())
    from .persian_language import normalize_conversational_persian
    text = normalize_conversational_persian(text)
    text = _ALIAS_PATTERN.sub(
        lambda m: PERSIAN_ALIASES[m.group(0)],
        text
    )
    return " ".join(text.split())

def language_profile(question):
    text = normalize(question)

    intents = {
        "diagnosis": (
            "چرا", "علت", "دلیل", "مشکل"
        ),
        "management": (
            "چه کار کنم", "راهکار",
            "بهتر است", "توصیه"
        ),
        "comparison": (
            "مقایسه", "کدام بهتر",
            "تفاوت", "فرق"
        ),
        "calculation": (
            "محاسبه", "چقدر",
            "چه مقدار", "چند"
        ),
        "explanation": (
            "چیست", "توضیح",
            "چطور", "چگونه"
        ),
        "scenario": (
            "اگر", "فرض کنیم",
            "افزایش بدهم", "کاهش بدهم"
        ),
        "followup": (
            "بعدش", "همان", "قبلی",
            "این مورد", "آن مورد",
            "ادامه", "دوباره"
        ),
        "history": (
            "دیروز", "هفته گذشته",
            "قبلا", "تاریخچه", "روند"
        )
    }

    scores = {
        key: sum(term in text for term in terms)
        for key, terms in intents.items()
    }

    ranked = sorted(
        (k for k in scores if scores[k]),
        key=lambda k: scores[k],
        reverse=True
    )

    clauses = [
        part.strip()
        for part in re.split(
            r"[؟?!؛;\n]+|(?:\s+و همچنین\s+)",
            text
        )
        if part.strip()
    ]

    return {
        "original": str(question),
        "normalized": text,
        "intents": ranked,
        "primary_intent": (
            ranked[0] if ranked else "general"
        ),
        "clauses": clauses,
        "multi_intent": len(ranked) > 1,
        "has_numeric_input": bool(
            re.search(r"\d", text)
        ),
        "has_negation": bool(
            re.search(
                r"(?<!\w)(نه|نیست|نمی|نباید|بدون)(?!\w)",
                text
            )
        )
    }


def unique(items):
    seen = set()
    out = []
    for item in items:
        if not isinstance(item,str):
            continue
        key = normalize(item)
        if key and key not in seen:
            seen.add(key)
            out.append(item)
    return out

def identify_topics(question):
    return [
        key for key,words in TOPICS.items()
        if any(normalize(w) in question for w in words)
    ]

def decision_text(item):
    key = item.get("key")
    lines = [
        LABELS.get(key,key or "راهکار"),
        "ارزیابی: " + STATUS.get(
            item.get("status"),"نامشخص"
        )
    ]

    for field,prefix in (
        ("support_fa","دلیل بررسی: "),
        ("risks_fa","محدودیت: "),
        ("requirements_fa","پیش شرط: ")
    ):
        for value in item.get(field,[]):
            if isinstance(value,str):
                lines.append(prefix+value)

    return lines

def relevant_conflicts(review,topics):
    output = []
    for item in review.get("conflicts",[]):
        actions = item.get("actions",[])
        if not topics or any(t in actions for t in topics):
            reason = item.get("reason_fa")
            if reason:
                output.append("تعارض: "+reason)
    return output

def compare(review,topics):
    decisions = {
        x.get("key"):x
        for x in review.get("decisions",[])
    }

    lines = []

    for topic in topics:
        item = decisions.get(topic)

        if item:
            lines.extend(decision_text(item))
        else:
            lines.append(
                "برای ارزیابی "+LABELS.get(topic,topic)
                +" شواهد کافی در گزارش موجود نیست."
            )

    lines.extend(relevant_conflicts(review,topics))

    lines.append(
        "انتخاب نهایی باید با توجه به پیش شرط ها، "
        "تعارض اقدامات و پاسخ واقعی گیاه انجام شود."
    )

    return lines

def priorities(review):
    lines = [
        x.get("text_fa","")
        for x in sorted(
            review.get("management_priorities",[]),
            key=lambda x:x.get("priority",99)
        )
    ]

    if not lines:
        lines.append(
            "با شواهد موجود اولویت قطعی تعیین نشده است."
        )

    return lines

def verification(review):
    return [
        x.get("purpose_fa","")
        for x in review.get("verification_plan",[])
    ]

def answer(question,report,previous_topic=None):
    text = normalize(question)
    review = report.get("decision_intelligence") or {}

    if not isinstance(review,dict) or not review:
        return None

    topics = identify_topics(text)

    followup = any(x in text for x in (
        "چرا","چطور","بعدش","چه تاثیری",
        "مطمئنی","محدودیت","عوارض"
    ))

    if not topics and followup:
        if previous_topic in TOPICS:
            topics = [previous_topic]

    lines = []
    intent = None

    if any(x in text for x in (
        "مقایسه","بهتر","یا کدام","کدام راهکار"
    )) and topics:
        intent = "comparison"
        lines.extend(compare(review,topics))

    elif topics:
        intent = "management_reasoning"
        lines.extend(compare(review,topics))

    elif any(x in text for x in (
        "اولویت","اول چه","اول چکار",
        "اول چیکار","از کجا شروع"
    )):
        intent = "prioritization"
        lines.extend(priorities(review))

    elif any(x in text for x in (
        "تعارض","تناقض","تداخل"
    )):
        intent = "conflict_analysis"
        lines.extend(relevant_conflicts(review,[]))
        if not lines:
            lines.append(
                "در تحلیل موجود تعارض مشخصی ثبت نشده است؛ "
                "این به معنی نبود همه تعارض های ممکن نیست."
            )

    elif any(x in text for x in (
        "بازبینی","اندازه گیری","کنترل نتیجه",
        "از کجا بفهمم","بعد از اقدام"
    )):
        intent = "verification"
        lines.extend(verification(review))

    elif any(x in text for x in (
        "اطلاعات ناقص","داده ناقص",
        "چه اطلاعاتی","عدم قطعیت"
    )):
        intent = "missing_evidence"
        missing = review.get("missing_evidence",[])

        if missing:
            lines.append(
                "داده های تکمیلی مورد نیاز: "
                + "، ".join(map(str,missing))
            )
        else:
            lines.append(
                "در فهرست بررسی فعلی داده مفقود ثبت نشده؛ "
                "اعتبار اندازه گیری همچنان باید بررسی شود."
            )

    else:
        return None

    lines = unique(lines)

    if not lines:
        lines = [
            "شواهد موجود برای پاسخ مشخص کافی نیست."
        ]

    return {
        "answer_fa":"\n".join(lines),
        "intent":intent,
        "topic":topics[0] if len(topics)==1 else None,
        "topics":topics,
        "evidence_source":"decision_intelligence",
        "conditional_reasoning":True,
        "automatic_execution":False,
        "actuator_commands":[],
        "field_validation_required":True
    }


# CL171.2 contextual semantic understanding

SEMANTIC_SIGNALS = {
    "correction": (
        "اشتباه گفتم", "اصلاح کن",
        "منظورم", "در واقع",
        "نه منظورم", "درستش",
        "به جای", "تصحیح"
    ),
    "continuation": (
        "ادامه بده", "بیشتر توضیح",
        "کامل تر", "دقیق تر",
        "بعدش", "حالا چی",
        "نتیجه اش", "علتش",
        "دلیلش", "تاثیرش"
    ),
    "reference": (
        "همان", "همون", "قبلی",
        "این مورد", "آن مورد",
        "این شرایط", "آن شرایط",
        "مورد اول", "مورد دوم",
        "این وضعیت", "آن وضعیت"
    ),
    "comparison": (
        "کدام بهتر", "مقایسه",
        "فرق", "تفاوت",
        "نسبت به", "بهتر از",
        "بدتر از"
    ),
    "condition": (
        "اگر", "در صورتی که",
        "فرض کنیم", "به شرط",
        "وقتی که", "چنانچه"
    ),
    "exclusion": (
        "غیر از", "به جز",
        "بدون", "نمی خواهم",
        "بررسی نکن", "فقط"
    ),
    "priority": (
        "مهم ترین", "مهمترین",
        "اولویت", "اول از همه",
        "عامل اصلی", "بیشترین"
    ),
    "verification": (
        "مطمئنی", "دوباره بررسی",
        "دقیق بررسی", "بازبینی",
        "درست است", "درسته"
    ),
    "simplification": (
        "ساده بگو", "خلاصه",
        "کوتاه بگو", "فقط جواب",
        "مختصر", "نتیجه نهایی"
    ),
    "deep_analysis": (
        "عمیق", "کامل تحلیل",
        "با جزئیات", "تخصصی",
        "دقیق تحلیل", "همه عوامل"
    ),
    "action": (
        "چه کار کنم", "راهکار",
        "اقدام", "تنظیم کنم",
        "افزایش بدهم", "کاهش بدهم"
    )
}

SPOKEN_NUMBERS = {
    "صفر": 0, "یک": 1, "یه": 1,
    "دو": 2, "سه": 3, "چهار": 4,
    "پنج": 5, "شش": 6, "شیش": 6,
    "هفت": 7, "هشت": 8, "نه": 9,
    "ده": 10, "یازده": 11,
    "دوازده": 12, "سیزده": 13,
    "چهارده": 14, "پانزده": 15,
    "شانزده": 16, "هفده": 17,
    "هجده": 18, "نوزده": 19,
    "بیست": 20, "سی": 30,
    "چهل": 40, "پنجاه": 50,
    "شصت": 60, "هفتاد": 70,
    "هشتاد": 80, "نود": 90,
    "صد": 100, "دویست": 200,
    "سیصد": 300, "چهارصد": 400,
    "پانصد": 500, "ششصد": 600,
    "هفتصد": 700, "هشتصد": 800,
    "نهصد": 900, "هزار": 1000
}

_UNIT_PATTERN = (
    r"(?:درجه(?:\s+سانتیگراد)?|"
    r"واحد درصد|درصد|٪|%|ppm|پی پی ام|"
    r"کیلوپاسکال|kpa|"
    r"میکرومول|µmol|umol|"
    r"لوکس|lux|"
    r"ساعت|دقیقه|ثانیه|"
    r"لیتر|میلی متر)"
)

_NUMBER_WORD = "(?:" + "|".join(
    re.escape(x) for x in sorted(
        SPOKEN_NUMBERS, key=len, reverse=True
    )
) + ")"

_SPOKEN_VALUE_PATTERN = re.compile(
    r"(?<!\w)(" + _NUMBER_WORD +
    r"(?:(?:\s+و\s+|\s+(?=هزار\b))" + _NUMBER_WORD +
    r"){0,7})(?:\s+و\s+نیم)?"
    r"\s*(?=" + _UNIT_PATTERN + r")"
)

def spoken_number_values(text):
    from .dialogue_quantities import normalize_spoken_quantities
    return normalize_spoken_quantities(text)


def semantic_segments(text):
    segments = re.split(
        r"[؟?!؛;\n]+|"
        r"\s+(?:اما|ولی|با این حال|"
        r"از طرف دیگر|در عین حال|"
        r"و همچنین|ضمنا)\s+",
        text
    )

    result = []

    for segment in segments:
        segment = segment.strip()

        if not segment:
            continue

        signals = [
            name
            for name, phrases in SEMANTIC_SIGNALS.items()
            if any(x in segment for x in phrases)
        ]

        result.append({
            "text": segment,
            "signals": signals,
            "topics": list(identify_topics(segment)),
            "negated": bool(re.search(
                r"(?<!\w)(?:نه|نیست|نبود|"
                r"نباید|بدون|نمی\s*\w+)(?!\w)",
                segment
            ))
        })

    return result


def semantic_quantities(text):
    result = []

    pattern = (
        r"(?<![\w.])"
        r"([-+]?\d+(?:\.\d+)?)"
        r"\s*(" + _UNIT_PATTERN + r")"
    )

    for match in re.finditer(pattern, text):
        result.append({
            "value": float(match.group(1)),
            "unit": match.group(2),
            "context": text[
                max(0, match.start() - 45):
                min(len(text), match.end() + 30)
            ],
            "start": match.start(),
            "end": match.end()
        })

    return result


def contextual_semantic_profile(question, session=None):
    original = str(question)
    # Preserve clause boundaries erased by general whitespace normalization.
    text = spoken_number_values(normalize(re.sub(r"[\r\n]+", "؛ ", original)))
    from .dialogue_quantities import normalize_bare_quantity
    text = normalize_bare_quantity(text)
    session = session if isinstance(session, dict) else {}

    segments = semantic_segments(text)

    signals = {
        name: [
            phrase for phrase in phrases
            if phrase in text
        ]
        for name, phrases in SEMANTIC_SIGNALS.items()
    }

    signals = {
        key: value
        for key, value in signals.items()
        if value
    }

    current_topics = list(identify_topics(text))

    previous_topics = session.get(
        "previous_topics", []
    )

    if not isinstance(previous_topics, list):
        previous_topics = []

    reference = bool(
        "reference" in signals or
        "continuation" in signals
    )

    topic_change = bool(
        current_topics and previous_topics and
        not set(current_topics).intersection(
            previous_topics
        ) and not reference
    )

    inherited = []

    if reference and not current_topics:
        inherited = [
            x for x in previous_topics
            if isinstance(x, str) and x in LABELS
        ][:4]

    resolved = text

    if inherited:
        resolved += " درباره " + " و ".join(
            LABELS[x] for x in inherited
        )

    if "simplification" in signals:
        style = "concise"
    elif "deep_analysis" in signals:
        style = "detailed"
    else:
        style = "adaptive"


    from .semantic_intelligence import interpret_semantics

    deep = interpret_semantics(
        original, text, session
    )

    preferences = deep["preferences"]

    for frame in deep["frames"]:
        for marker in frame["relations"]:
            category = marker["category"]

            if category in (
                "condition", "correction",
                "comparison", "priority",
                "reference", "verification"
            ):
                values = signals.setdefault(
                    category, []
                )

                if marker["phrase"] not in values:
                    values.append(marker["phrase"])

    if preferences["has_reference"]:
        reference = True

    return {
        "deep_semantics": deep,
        "semantic_preferences": preferences,
        "original": original,
        "normalized": text,
        "resolved": resolved,
        "signals": signals,
        "segments": segments,
        "quantities": semantic_quantities(text),
        "current_topics": current_topics,
        "inherited_topics": inherited,
        "topic_change": topic_change,
        "is_correction": "correction" in signals,
        "is_conditional": "condition" in signals,
        "is_followup": reference,
        "response_style": style,
        "segment_count": len(segments)
    }



# CL171.3 Semantic contextual intelligence

CONTEXT_ENTITIES = {
    "leaf_temperature": (
        "دمای برگ", "حرارت برگ"
    ),
    "root_temperature": (
        "دمای ریشه", "دمای بستر"
    ),
    "outside_temperature": (
        "دمای بیرون", "دمای خارج"
    ),
    "air_temperature": (
        "دمای هوا", "دمای گلخانه",
        "دمای داخل"
    ),
    "leaf_vpd": (
        "vpd برگ", "کسری فشار بخار برگ"
    ),
    "air_vpd": (
        "vpd هوا", "کسری فشار بخار هوا"
    ),
    "humidity": (
        "رطوبت نسبی", "رطوبت هوا",
        "رطوبت"
    ),
    "substrate_water": (
        "رطوبت بستر", "رطوبت خاک",
        "vwc"
    ),
    "radiation": (
        "شدت نور", "تابش", "ppfd",
        "لوکس", "نور"
    ),
    "daily_light": (
        "dli", "نور روزانه"
    ),
    "photosynthesis": (
        "فتوسنتز", "جذب کربن"
    ),
    "transpiration": (
        "تعرق", "تبخیر و تعرق"
    ),
    "stomata": (
        "هدایت روزنه ای", "روزنه"
    ),
    "carbon_dioxide": (
        "co2", "دی اکسید کربن"
    ),
    "irrigation": (
        "آبیاری", "آب دادن"
    ),
    "ventilation": (
        "تهویه", "هواکش", "پنجره"
    ),
    "heating": (
        "گرمایش", "بخاری"
    ),
    "dew_point": (
        "نقطه شبنم", "شبنم"
    ),
    "root": (
        "ریشه", "جذب آب"
    ),
    "respiration": (
        "تنفس گیاه", "تنفس"
    ),
    "shading": (
        "سایه اندازی", "شید", "پرده"
    )
}

CONTEXT_CROPS = {
    "فلفل دلمه ای": (
        "فلفل دلمه ای", "فلفل دلمه",
        "فلفل"
    ),
    "گوجه فرنگی": (
        "گوجه فرنگی", "گوجه"
    ),
    "بادمجان": ("بادمجان",),
    "خیار": ("خیار",),
    "کاهو": ("کاهو",),
    "توت فرنگی": ("توت فرنگی",),
    "بلوبری": ("بلوبری",),
    "کلم بروکلی": ("کلم بروکلی",),
    "کلم": ("کلم",),
    "موز": ("موز",),
    "آناناس": ("آناناس",),
    "پاپایا": ("پاپایا",),
    "گندم": ("گندم",),
    "هندوانه": ("هندوانه",)
}

CONTEXT_REFERENCES = (
    "همان", "همون", "قبلی",
    "این مورد", "آن مورد",
    "این شرایط", "آن شرایط",
    "کمترش", "بیشترش",
    "بالاش", "پایینش",
    "علتش", "دلیلش", "تاثیرش",
    "نتیجه اش", "اثر آن",
    "اون یکی", "این یکی",
    "بعدش", "چقدرش",
    "ادامه بده", "حالا چی",
    "چرا", "چه تاثیری"
)

def context_phrase_match(text, phrase):
    return bool(re.search(
        r"(?<!\w)" + re.escape(phrase) +
        r"(?!\w)", text
    ))


def context_extract_entities(text):
    text = normalize(text)
    matches = []

    for key, aliases in CONTEXT_ENTITIES.items():
        for alias in aliases:
            for m in re.finditer(
                r"(?<!\w)" + re.escape(alias) +
                r"(?!\w)", text
            ):
                matches.append({
                    "key": key,
                    "label": alias,
                    "start": m.start(),
                    "end": m.end()
                })

    matches.sort(key=lambda x: (
        -(x["end"] - x["start"]),
        x["start"]
    ))

    selected = []

    for item in matches:
        if any(
            item["start"] < old["end"] and
            item["end"] > old["start"]
            for old in selected
        ):
            continue

        selected.append(item)

    selected.sort(key=lambda x: x["start"])
    return selected


def context_extract_crops(text):
    text = normalize(text)
    matches = []

    for crop, aliases in CONTEXT_CROPS.items():
        for alias in aliases:
            for m in re.finditer(
                r"(?<!\w)" + re.escape(alias) +
                r"(?!\w)", text
            ):
                matches.append((
                    crop, m.start(), m.end()
                ))

    matches.sort(
        key=lambda x: -(x[2] - x[1])
    )

    selected = []

    for item in matches:
        if not any(
            item[1] < old[2] and
            item[2] > old[1]
            for old in selected
        ):
            selected.append(item)

    return list(dict.fromkeys(
        x[0] for x in selected
    ))


def context_memory_index(session):
    memory = {}

    turns = session.get("turns", [])

    if not isinstance(turns, list):
        return []

    active_crops = []

    for age, turn in enumerate(
        reversed(turns[-24:])
    ):
        if not isinstance(turn, dict):
            continue

        question = str(
            turn.get("question") or ""
        )

        crops = context_extract_crops(question)

        if crops:
            if not active_crops:
                active_crops = crops
            elif not set(crops).intersection(
                active_crops
            ):
                break

        entities = turn.get("semantic_entities")

        if not isinstance(entities, list):
            entities = context_extract_entities(
                question
            )

        if not entities:
            entities = context_extract_entities(
                str(turn.get(
                    "resolved_question", ""
                ))
            )

        for entity in entities:
            if not isinstance(entity, dict):
                continue

            key = entity.get("key")

            if key not in CONTEXT_ENTITIES:
                continue

            if key not in memory:
                memory[key] = {
                    "key": key,
                    "label": entity.get(
                        "label",
                        CONTEXT_ENTITIES[key][0]
                    ),
                    "age": age,
                    "mentions": 0,
                    "score": 0.0,
                    "source_question": question
                }

            memory[key]["mentions"] += 1
            memory[key]["score"] += (
                1.0 / (age + 1)
            )

    return sorted(
        memory.values(),
        key=lambda x: (
            x["age"], -x["score"]
        )
    )


def context_reference_profile(
    question, session, semantics
):
    text = semantics["normalized"]

    current = context_extract_entities(text)
    memory = context_memory_index(session)

    crops = context_extract_crops(text)

    references = [
        word for word in CONTEXT_REFERENCES
        if context_phrase_match(text, word)
    ]

    previous_crops = []

    for turn in reversed(
        session.get("turns", [])[-24:]
    ):
        if not isinstance(turn, dict):
            continue

        previous_crops = context_extract_crops(
            str(turn.get("question") or "")
        )

        if previous_crops:
            break

    crop_changed = bool(
        crops and previous_crops and
        not set(crops).intersection(
            previous_crops
        )
    )

    correction = bool(
        semantics.get("is_correction")
    )

    relative_change = bool(re.search(
        r"کمترش|بیشترش|"
        r"کاهش بدهم|افزایش بدهم|"
        r"کمتر کنم|بیشتر کنم",
        text
    ))

    followup = bool(
        references or relative_change or
        semantics.get("is_followup")
    )

    inherited = []
    ambiguous = []

    if (
        followup and not current and
        not crop_changed and
        not correction and memory
    ):
        nearest = [
            x for x in memory
            if x["age"] == memory[0]["age"]
        ]

        if len(nearest) == 1:
            inherited = nearest
        else:
            ambiguous = nearest[:5]

    resolved = text

    if inherited:
        resolved += (
            " درباره " + inherited[0]["label"]
        )

    return {
        "resolved": resolved,
        "entities": current,
        "memory_candidates": memory[:12],
        "inherited_entities": inherited,
        "ambiguous_references": ambiguous,
        "references": references,
        "crops": crops,
        "previous_crops": previous_crops,
        "crop_changed": crop_changed,
        "correction": correction,
        "relative_change": relative_change,
        "followup": followup,
        "explicit_topic": bool(current),
        "quantities": semantics.get(
            "quantities", []
        )
    }



# CL171.4 Adaptive conversational planning

REQUEST_OPERATIONS = {
    "diagnose": (
        "چرا", "علت", "دلیل",
        "مشکل", "عامل محدود کننده"
    ),
    "calculate": (
        "محاسبه", "حساب کن",
        "چقدر", "چه مقدار", "چند"
    ),
    "explain": (
        "توضیح", "چیست", "چطور",
        "چگونه", "یعنی چه"
    ),
    "recommend": (
        "چه کار کنم", "راهکار",
        "پیشنهاد", "توصیه",
        "بهتر است"
    ),
    "compare": (
        "مقایسه", "تفاوت",
        "فرق", "کدام بهتر",
        "نسبت به"
    ),
    "predict": (
        "چه می شود", "چه اتفاقی",
        "چه خواهد شد", "پیش بینی",
        "چه تاثیری"
    ),
    "evaluate": (
        "بررسی کن", "تحلیل کن",
        "ارزیابی", "درست است",
        "مناسب است", "نظرت"
    ),
    "correct": (
        "اصلاح کن", "تصحیح",
        "اشتباه گفتم", "منظورم"
    ),
    "summarize": (
        "خلاصه", "جمع بندی",
        "نتیجه نهایی"
    ),
    "continue": (
        "ادامه بده", "بیشتر توضیح",
        "کامل تر", "دقیق تر"
    )
}

OPERATION_ORDER = {
    "correct": 0,
    "calculate": 1,
    "diagnose": 2,
    "evaluate": 3,
    "compare": 4,
    "predict": 5,
    "recommend": 6,
    "explain": 7,
    "continue": 8,
    "summarize": 9
}

RESPONSE_STRUCTURES = {
    "diagnose": [
        "direct_answer",
        "dominant_factors",
        "supporting_evidence",
        "management"
    ],
    "calculate": [
        "numerical_result",
        "unit",
        "calculation_basis",
        "interpretation"
    ],
    "compare": [
        "alternatives",
        "differences",
        "tradeoffs",
        "conclusion"
    ],
    "predict": [
        "scenario",
        "expected_changes",
        "consequences",
        "management"
    ],
    "recommend": [
        "priority_action",
        "supporting_actions",
        "expected_effect"
    ],
    "explain": [
        "direct_explanation",
        "mechanism",
        "practical_meaning"
    ],
    "evaluate": [
        "assessment",
        "supporting_evidence",
        "limitations",
        "conclusion"
    ],
    "correct": [
        "corrected_context",
        "updated_analysis"
    ],
    "summarize": [
        "key_findings",
        "conclusion"
    ],
    "continue": [
        "contextual_answer",
        "additional_detail"
    ]
}


def request_operation_scores(text):
    scores = {}

    for operation, phrases in REQUEST_OPERATIONS.items():
        matches = [
            phrase for phrase in phrases
            if context_phrase_match(text, phrase)
        ]

        if matches:
            scores[operation] = sum(
                1.0 + min(len(x.split()), 4) * 0.3
                for x in matches
            )

    return scores


def split_conversational_requests(text):
    parts = re.split(
        r"[؟?!؛;\n]+|"
        r"\s+(?:و همچنین|ضمنا|"
        r"علاوه بر این|از طرف دیگر|"
        r"سوال دوم|سوال بعدی)\s+|"
        r"\s+و\s+(?=چرا|چطور|چقدر|"
        r"چه کار|محاسبه|توضیح|"
        r"مقایسه|بررسی|تحلیل)",
        text
    )

    return [
        part.strip(" ،,:")
        for part in parts
        if part.strip(" ،,:")
    ]


def request_constraints(text):
    result = {
        "concise": False,
        "detailed": False,
        "numeric": False,
        "practical": False,
        "technical": False,
        "comparison": False,
        "excluded_topics": [],
        "exclusive_topics": []
    }

    flags = {
        "concise": (
            "خلاصه", "کوتاه بگو",
            "فقط جواب", "مختصر",
            "فقط عدد"
        ),
        "detailed": (
            "کامل توضیح", "عمیق",
            "با جزئیات", "دقیق تر"
        ),
        "numeric": (
            "عدد", "عددی", "محاسبه",
            "مقدار دقیق"
        ),
        "practical": (
            "کاربردی", "عملی",
            "چه کار کنم", "راهکار"
        ),
        "technical": (
            "تخصصی", "فنی",
            "فرمول", "مکانیسم"
        ),
        "comparison": (
            "مقایسه", "تفاوت",
            "کدام بهتر"
        )
    }

    for key, phrases in flags.items():
        result[key] = any(
            context_phrase_match(text, phrase)
            for phrase in phrases
        )

    for match in re.finditer(
        r"(?:غیر از|به جز|بررسی نکن)"
        r"\s+([^،؛؟.!]+)", text
    ):
        result["excluded_topics"].extend(
            x["key"]
            for x in context_extract_entities(
                match.group(1)
            )
        )

    for match in re.finditer(
        r"(?<!\w)فقط\s+([^،؛؟.!]+)",
        text
    ):
        result["exclusive_topics"].extend(
            x["key"]
            for x in context_extract_entities(
                match.group(1)
            )
        )

    for key in (
        "excluded_topics",
        "exclusive_topics"
    ):
        result[key] = list(dict.fromkeys(
            result[key]
        ))

    return result


def classify_request_clause(clause):
    scores = request_operation_scores(clause)

    operations = sorted(
        scores,
        key=lambda x: (
            -scores[x],
            OPERATION_ORDER.get(x, 99)
        )
    )

    entities = context_extract_entities(clause)
    quantities = semantic_quantities(clause)

    conditional = any(
        context_phrase_match(clause, word)
        for word in (
            "اگر", "فرض کنیم",
            "در صورتی که", "به شرط"
        )
    )

    if conditional and "predict" not in operations:
        if not operations:
            operations.append("predict")

    if not operations:
        operations = ["evaluate"]

    return {
        "text": clause,
        "operations": operations,
        "primary_operation": operations[0],
        "operation_scores": scores,
        "entities": entities,
        "topics": list(identify_topics(clause)),
        "quantities": quantities,
        "conditional": conditional,
        "constraints": request_constraints(clause)
    }


def build_conversation_plan(
    question, semantics, reference
):
    text = reference.get(
        "resolved",
        semantics["normalized"]
    )

    clauses = split_conversational_requests(text)

    requests = [
        classify_request_clause(clause)
        for clause in clauses
    ]

    operations = list(dict.fromkeys(
        operation
        for request in requests
        for operation in request["operations"]
    ))

    constraints = request_constraints(text)

    primary = (
        operations[0]
        if operations else "explain"
    )

    structure = []

    for operation in operations:
        structure.extend(
            RESPONSE_STRUCTURES.get(
                operation, ["direct_answer"]
            )
        )

    structure = list(dict.fromkeys(structure))

    complexity = (
        len(requests)
        + len(operations)
        + len(reference.get("entities", []))
        + len(semantics.get("quantities", []))
        + int(semantics.get(
            "is_conditional", False
        )) * 2
    )

    if constraints["concise"]:
        depth = "concise"
    elif constraints["detailed"] or complexity >= 8:
        depth = "detailed"
    elif complexity >= 4:
        depth = "standard"
    else:
        depth = "direct"

    ambiguity = reference.get(
        "ambiguous_references", []
    )

    return {
        "primary_operation": primary,
        "operations": operations,
        "requests": requests,
        "request_count": len(requests),
        "multi_request": len(requests) > 1,
        "response_structure": structure,
        "response_depth": depth,
        "complexity": complexity,
        "constraints": constraints,
        "ambiguous_references": ambiguity,
        "requires_numeric_answer": (
            "calculate" in operations
            or constraints["numeric"]
        ),
        "requires_management": (
            "recommend" in operations
            or constraints["practical"]
        ),
        "requires_comparison": (
            "compare" in operations
        ),
        "requires_prediction": (
            "predict" in operations
        ),
        "requires_context": reference.get(
            "followup", False
        )
    }


def conversation_answer_coverage(answer, plan):
    text = normalize(answer or "")

    markers = {
        "calculate": r"\d",
        "diagnose": (
            r"علت|عامل|به دلیل|ناشی|محدود"
        ),
        "recommend": (
            r"پیشنهاد|توصیه|بهتر|"
            r"افزایش|کاهش|تنظیم"
        ),
        "compare": (
            r"نسبت به|مقایسه|"
            r"بیشتر|کمتر|تفاوت"
        ),
        "predict": (
            r"اگر|احتمال|خواهد|"
            r"انتظار|پیامد"
        )
    }

    covered = []
    missing = []

    for operation in plan.get("operations", []):
        pattern = markers.get(operation)

        if pattern is None:
            continue

        if re.search(pattern, text):
            covered.append(operation)
        else:
            missing.append(operation)

    return {
        "covered_operations": covered,
        "missing_operations": missing,
        "evaluated_operations": (
            len(covered) + len(missing)
        ),
        "heuristic_review": True
    }



# CL171.5 Adaptive conversation execution

EXECUTION_LABELS = {
    "diagnose": "علت و عوامل موثر",
    "calculate": "محاسبه و نتیجه عددی",
    "explain": "توضیح موضوع",
    "recommend": "راهکار مدیریتی",
    "compare": "مقایسه شرایط",
    "predict": "پیامد تغییر شرایط",
    "evaluate": "ارزیابی شرایط",
    "correct": "تحلیل اصلاح شده",
    "summarize": "جمع بندی",
    "continue": "ادامه تحلیل"
}


def executable_conversation_requests(
    plan, semantics, reference
):
    requests = plan.get("requests") or []

    result = {
        "mode": "integrated",
        "requests": [],
        "reason": "single_context"
    }

    if len(requests) < 2:
        return result

    # Keep conditional and corrective questions
    # together to preserve their dependencies.

    if (
        semantics.get("is_conditional")
        or reference.get("correction")
        or reference.get("crop_changed")
        or reference.get("ambiguous_references")
    ):
        result["reason"] = "dependent_context"
        return result

    constraints = plan.get("constraints") or {}

    if (
        constraints.get("excluded_topics")
        or constraints.get("exclusive_topics")
    ):
        result["reason"] = "shared_constraints"
        return result

    for request in requests:
        text = str(request.get("text") or "").strip()

        if not text:
            continue

        entities = request.get("entities") or []
        topics = request.get("topics") or []
        scores = request.get("operation_scores") or {}

        # Do not execute incomplete clauses as
        # independent scientific questions.

        if (
            not scores
            or not (entities or topics)
            or request.get("conditional")
        ):
            result["reason"] = "dependent_clause"
            return result

        result["requests"].append({
            "text": text,
            "operation": request.get(
                "primary_operation", "evaluate"
            ),
            "topics": topics,
            "entities": entities
        })

    if len(result["requests"]) < 2:
        return result

    result["mode"] = "multi_request"
    result["reason"] = "independent_requests"

    return result


def unique_answer_lines(text):
    lines = []
    seen = set()

    for line in str(text or "").splitlines():
        line = line.strip()

        if not line:
            continue

        key = normalize(line)

        if key in seen:
            continue

        seen.add(key)
        lines.append(line)

    return lines


def compose_conversation_answers(results):
    sections = []
    seen = set()

    for index, item in enumerate(results, 1):
        response = item["response"]
        request = item["request"]

        operation = request["operation"]

        label = EXECUTION_LABELS.get(
            operation, "پاسخ"
        )

        lines = []

        for line in unique_answer_lines(
            response.get("answer_fa")
        ):
            key = normalize(line)

            if key in seen:
                continue

            seen.add(key)
            lines.append(line)

        if not lines:
            lines = [
                "این بخش اطلاعات مستقل بیشتری "
                "به پاسخ قبلی اضافه نمی کند."
            ]

        sections.append(
            str(index) + ". " + label
            + "\n" + "\n".join(lines)
        )

    return "\n\n".join(sections)


def conversation_execution_review(results):
    completed = []
    incomplete = []

    for index, item in enumerate(results, 1):
        response = item["response"]
        review = response.get("answer_review") or {}
        coverage = response.get(
            "conversation_coverage"
        ) or {}

        record = {
            "request_index": index,
            "question": item["request"]["text"],
            "operation": item["request"]["operation"],
            "missing_operations": coverage.get(
                "missing_operations", []
            )
        }

        if (
            not review.get("valid", False)
            or not response.get("answer_fa")
            or record["missing_operations"]
        ):
            incomplete.append(record)
        else:
            completed.append(record)

    return {
        "completed": completed,
        "incomplete": incomplete,
        "executed_count": len(results),
        "heuristic_review": True,
        "automatic_execution": False
    }



# CL171.6 Persian natural response intelligence

PERSIAN_RESPONSE_TERMS = {
    "VPD": "VPD",
    "PPFD": "PPFD",
    "DLI": "DLI",
    "VWC": "VWC",
    "CO2": "CO2",
    "leaf_temperature": "دمای برگ",
    "air_temperature": "دمای هوا",
    "root_temperature": "دمای ریشه",
    "outside_temperature": "دمای بیرون",
    "relative_humidity": "رطوبت نسبی",
    "photosynthesis": "فتوسنتز",
    "transpiration": "تعرق",
    "stomatal_conductance": "هدایت روزنه‌ای",
    "leaf_vpd": "VPD برگ",
    "air_vpd": "VPD هوا",
    "dew_point": "نقطه شبنم",
    "root_water_uptake": "جذب آب توسط ریشه",
    "substrate_water": "رطوبت بستر"
}

PERSIAN_SPEECH_TERMS = {
    "VPD": "وی پی دی",
    "PPFD": "پی پی اف دی",
    "DLI": "دی ال آی",
    "VWC": "وی دبلیو سی",
    "CO2": "دی اکسید کربن",
    "CO₂": "دی اکسید کربن",
    "kPa": "کیلوپاسکال",
    "ppm": "قسمت در میلیون",
    "°C": "درجه سانتی گراد",
    "µmol": "میکرومول",
    "μmol": "میکرومول",
    "lux": "لوکس"
}

PERSIAN_ORTHOGRAPHY = {
    "می شود": "می‌شود",
    "می کند": "می‌کند",
    "می تواند": "می‌تواند",
    "می دهند": "می‌دهند",
    "می یابد": "می‌یابد",
    "نمی شود": "نمی‌شود",
    "نمی کند": "نمی‌کند",
    "نمی تواند": "نمی‌تواند",
    "روزنه ای": "روزنه‌ای",
    "سایه اندازی": "سایه‌اندازی",
    "جمع بندی": "جمع‌بندی",
    "محدود کننده": "محدودکننده",
    "پیش بینی": "پیش‌بینی",
    "اندازه گیری": "اندازه‌گیری",
    "بهره وری": "بهره‌وری",
    "بهینه سازی": "بهینه‌سازی",
    "هم زمان": "هم‌زمان",
    "داده ها": "داده‌ها",
    "مدل ها": "مدل‌ها",
    "راهکار ها": "راهکارها",
    "نتیجه گیری": "نتیجه‌گیری"
}

RESPONSE_SECTION_NAMES = {
    "direct": "پاسخ مستقیم",
    "calculation": "نتیجه محاسبه",
    "mechanism": "علت و سازوکار",
    "management": "راهکار مدیریتی",
    "comparison": "مقایسه شرایط",
    "prediction": "پیامد تغییر شرایط",
    "evidence": "شواهد و داده‌های مرتبط",
    "limitation": "ملاحظات",
    "model": "مدل مورد استفاده",
    "general": "توضیحات تکمیلی"
}


def response_numeric_signature(text):
    return re.findall(
        r"[-+−]?[0-9۰-۹٠-٩]+"
        r"(?:[.,٫٬][0-9۰-۹٠-٩]+)*"
        r"(?:[eE][-+]?[0-9]+)?",
        str(text or "")
    )


def replace_response_terms(text, terms):
    for old in sorted(
        terms, key=len, reverse=True
    ):
        text = re.sub(
            r"(?<!\w)" + re.escape(old) +
            r"(?!\w)",
            lambda match: terms[old],
            text
        )

    return text


def polish_persian_line(line):
    original = str(line)
    text = original.strip()

    text = text.translate(str.maketrans({
        "ي": "ی",
        "ك": "ک"
    }))

    text = replace_response_terms(
        text, PERSIAN_RESPONSE_TERMS
    )

    text = replace_response_terms(
        text, PERSIAN_ORTHOGRAPHY
    )

    text = re.sub(
        r"[ \t]{2,}", " ", text
    )

    text = re.sub(
        r"\s+([،؛؟])", r"\1", text
    )

    text = re.sub(
        r"([،؛؟])(?=[^\s\d])",
        r"\1 ", text
    )

    if (
        response_numeric_signature(text)
        != response_numeric_signature(original)
    ):
        return original

    return text


def classify_response_sentence(line):
    text = normalize(line)

    if re.search(
        r"تعارض|عدم قطعیت|"
        r"نامشخص|اطلاعات کافی نیست|"
        r"محدودیت|قابل تعیین نیست",
        text
    ):
        return "limitation"

    if re.search(
        r"مدل اصلی این پرسش|"
        r"مدل مورد استفاده",
        text
    ):
        return "model"

    if re.search(
        r"راهکار|توصیه|پیشنهاد|"
        r"بهتر است|اولویت مدیریتی",
        text
    ):
        return "management"

    if re.search(
        r"نتیجه محاسبه|"
        r"مقدار محاسبه|"
        r"برابر است با",
        text
    ):
        return "calculation"

    if re.search(
        r"عامل محدودکننده اصلی|"
        r"عامل محدود کننده اصلی|"
        r"علت اصلی|دلیل اصلی",
        text
    ):
        return "direct"

    if re.search(
        r"شواهد|داده های مرتبط|"
        r"حساسیت|اندازه گیری",
        text
    ):
        return "evidence"

    if re.search(
        r"در مقایسه|نسبت به|"
        r"تفاوت اصلی",
        text
    ):
        return "comparison"

    if re.search(
        r"پیامد|انتظار می رود|"
        r"خواهد شد",
        text
    ):
        return "prediction"

    if re.search(
        r"به دلیل|ناشی از|"
        r"سازوکار|مکانیسم",
        text
    ):
        return "mechanism"

    return "general"


def response_section_priority(operation):
    priorities = {
        "diagnose": (
            "direct", "mechanism",
            "evidence", "management"
        ),
        "calculate": (
            "calculation", "direct",
            "evidence", "mechanism"
        ),
        "recommend": (
            "management", "direct",
            "mechanism", "evidence"
        ),
        "compare": (
            "comparison", "direct",
            "evidence", "management"
        ),
        "predict": (
            "prediction", "direct",
            "mechanism", "management"
        )
    }

    return priorities.get(
        operation,
        ("direct", "general", "mechanism")
    )


def prepare_persian_speech(text):
    speech = replace_response_terms(
        str(text or ""),
        PERSIAN_SPEECH_TERMS
    )

    speech = re.sub(
        r"(?m)^\s*[-•*]\s+", "", speech
    )

    speech = re.sub(
        r"(?m)^#{1,6}\s*", "", speech
    )

    speech = speech.replace("**", "")

    return speech


def _base_natural_persian_response(
    response, plan
):
    original = str(
        response.get("answer_fa") or ""
    )

    depth = plan.get(
        "response_depth", "standard"
    )

    operation = plan.get(
        "primary_operation", "explain"
    )

    lines = []
    seen = set()
    duplicates = 0

    for raw in original.splitlines():
        if not raw.strip():
            if lines and lines[-1]:
                lines.append("")
            continue

        line = polish_persian_line(raw)

        # Preserve numeric evidence and its context.
        if (
            line in seen
            and not response_numeric_signature(line)
        ):
            duplicates += 1
            continue

        seen.add(line)
        lines.append(line)

    text = "\n".join(lines).strip()

    # Never discard or alter numerical results.
    numeric_preserved = (
        response_numeric_signature(original)
        == response_numeric_signature(text)
    )

    if not numeric_preserved:
        text = original

    sections = {}

    for line in text.splitlines():
        if not line.strip():
            continue

        category = classify_response_sentence(
            line
        )

        sections.setdefault(
            category, []
        ).append(line)

    priority = response_section_priority(
        operation
    )

    ordered_categories = list(dict.fromkeys(
        [
            *priority,
            *sections.keys()
        ]
    ))

    structured = [
        {
            "category": category,
            "title_fa": RESPONSE_SECTION_NAMES.get(
                category, category
            ),
            "lines": sections[category]
        }
        for category in ordered_categories
        if category in sections
    ]

    # Preserve the original sequence of dependent
    # calculations and scientific explanations.
    # Only promote an independent leading conclusion
    # when it has no numeric or contextual dependency.

    promoted = False

    if (
        operation == "diagnose"
        and response.get("intent") != "multi_request"
        and not plan.get("multi_request")
        and not plan.get("requires_prediction")
        and not plan.get("requires_comparison")
    ):
        candidate = None

        for line in text.splitlines():
            if (
                classify_response_sentence(line)
                == "direct"
                and not response_numeric_signature(line)
                and not re.search(
                    r"این|آن|قبلی|فوق|زیر",
                    line
                )
            ):
                candidate = line
                break

        if (
            candidate
            and not text.startswith(candidate)
        ):
            remainder = text.splitlines()
            remainder.remove(candidate)

            text = (
                candidate + "\n\n"
                + "\n".join(remainder).strip()
            )

            promoted = True

    if (
        response_numeric_signature(original)
        != response_numeric_signature(text)
    ):
        text = original
        promoted = False

    response["answer_fa"] = text

    response["answer_speech_fa"] = (
        prepare_persian_speech(text)
    )

    response["answer_sections"] = structured

    response["natural_language_review"] = {
        "version": "CL171.6",
        "primary_operation": operation,
        "requested_depth": depth,
        "numeric_sequence_preserved": (
            response_numeric_signature(original)
            == response_numeric_signature(text)
        ),
        "duplicates_removed": duplicates,
        "direct_answer_promoted": promoted,
        "original_character_count": len(original),
        "final_character_count": len(text),
        "section_count": len(structured),
        "speech_text_available": bool(
            response["answer_speech_fa"]
        ),
        "generative_model_used": False
    }

    return response


def _expression_natural_response(response, plan):
    from .persian_expression import realize_response

    result = _base_natural_persian_response(
        response, plan
    )

    return realize_response(result, plan)


def natural_persian_response(response, plan):
    from .adaptive_dialogue_style import adapt_response

    result = _expression_natural_response(
        response, plan
    )

    return adapt_response(result, plan)





# CL171.7 Adaptive response review and repair

REPAIR_OPERATION_PROMPTS = {
    "diagnose": "علت و عوامل موثر را توضیح بده",
    "calculate": "نتیجه محاسبه را مشخص کن",
    "explain": "موضوع را توضیح بده",
    "recommend": "راهکار مدیریتی ارائه کن",
    "compare": "شرایط را مقایسه کن",
    "predict": "پیامد تغییر شرایط را توضیح بده",
    "evaluate": "شرایط را ارزیابی کن"
}


def response_content_lines(text):
    return [
        x.strip()
        for x in str(text or "").splitlines()
        if x.strip()
    ]


def response_relevance_profile(
    question, answer, reference
):
    requested = {
        x["key"]
        for x in (
            reference.get("entities")
            or reference.get("inherited_entities")
            or []
        )
        if isinstance(x, dict) and "key" in x
    }

    answered = {
        x["key"]
        for x in context_extract_entities(answer)
    }

    matched = requested.intersection(answered)
    missing = requested.difference(answered)

    return {
        "requested_entities": sorted(requested),
        "answered_entities": sorted(answered),
        "matched_entities": sorted(matched),
        "missing_entities": sorted(missing),
        "entity_coverage": (
            len(matched) / len(requested)
            if requested else None
        ),
        "heuristic": True
    }


def response_integrity_profile(answer):
    lines = response_content_lines(answer)

    normalized = [
        normalize(line) for line in lines
    ]

    duplicates = len(normalized) - len(
        set(normalized)
    )

    placeholders = [
        line for line in lines
        if re.search(
            r"\b(?:undefined|NaN|TODO|FIXME)\b",
            line
        )
    ]

    return {
        "line_count": len(lines),
        "character_count": len(str(answer or "")),
        "duplicate_count": duplicates,
        "placeholder_lines": placeholders,
        "numeric_tokens": (
            response_numeric_signature(answer)
        ),
        "empty": not bool(lines)
    }


def adaptive_response_review(
    question, response, plan, reference
):
    answer = str(
        response.get("answer_fa") or ""
    )

    coverage = conversation_answer_coverage(
        answer, plan
    )

    relevance = response_relevance_profile(
        question, answer, reference
    )

    integrity = response_integrity_profile(
        answer
    )

    missing = coverage.get(
        "missing_operations", []
    )

    if not isinstance(missing, list):
        missing = []

    missing = [
        x for x in missing
        if isinstance(x, str)
    ]

    issues = []

    if integrity["empty"]:
        issues.append("empty_answer")

    if integrity["placeholder_lines"]:
        issues.append("unresolved_placeholders")

    if missing:
        issues.append("possible_missing_operations")

    if relevance["missing_entities"]:
        issues.append("possible_missing_entities")

    if integrity["duplicate_count"]:
        issues.append("repeated_content")

    return {
        "version": "CL171.7",
        "issues": issues,
        "missing_operations": missing,
        "coverage": coverage,
        "relevance": relevance,
        "integrity": integrity,
        "heuristic_review": True,
        "scientific_accuracy_verified": False
    }


def build_response_repair_requests(
    question, plan, reference, review
):
    if (
        reference.get("ambiguous_references")
        or reference.get("correction")
        or reference.get("crop_changed")
    ):
        return []

    constraints = plan.get("constraints") or {}

    if constraints:
        if not isinstance(constraints, dict):
            return []

        if any(constraints.values()):
            return []

    missing = set(
        review.get("missing_operations") or []
    )

    result = []
    seen = set()

    for request in plan.get("requests") or []:
        if not isinstance(request, dict):
            continue

        operation = request.get(
            "primary_operation"
        )

        if operation not in missing:
            continue

        if operation not in REPAIR_OPERATION_PROMPTS:
            continue

        if request.get("conditional"):
            continue

        if operation in ("calculate", "predict"):
            # Avoid changing the original numerical
            # scenario or its assumptions.
            continue

        if not (
            request.get("entities")
            or request.get("topics")
        ):
            continue

        text = str(
            request.get("text") or ""
        ).strip()

        if not text:
            continue

        repair_question = (
            text + "؛ "
            + REPAIR_OPERATION_PROMPTS[operation]
        )

        if len(repair_question) > 12000:
            continue

        key = normalize(repair_question)

        if key in seen:
            continue

        seen.add(key)

        result.append({
            "operation": operation,
            "question": repair_question,
            "original_request": text
        })

    # Limit additional inference cost on mobile.
    return result[:2]


def merge_response_repair(
    response, candidate, operation
):
    original = str(
        response.get("answer_fa") or ""
    )

    extra = str(
        candidate.get("answer_fa") or ""
    )

    if not extra.strip():
        return False

    seen = {
        normalize(x)
        for x in response_content_lines(original)
    }

    new_lines = []

    for line in response_content_lines(extra):
        key = normalize(line)

        if key in seen:
            continue

        if re.search(
            r"\b(?:undefined|NaN|TODO|FIXME)\b",
            line
        ):
            continue

        seen.add(key)
        new_lines.append(line)

    if not new_lines:
        return False

    # Keep supplementary evidence together with
    # its original explanation and limitations.
    addition = "\n".join(new_lines)

    label = EXECUTION_LABELS.get(
        operation, "توضیح تکمیلی"
    )

    response["answer_fa"] = (
        original.rstrip()
        + "\n\n"
        + label
        + ":\n"
        + addition
    ).strip()

    return True


def finalize_response_review(
    before, after, attempts
):
    return {
        "version": "CL171.7",
        "initial_issues": before["issues"],
        "remaining_issues": after["issues"],
        "initial_missing_operations": (
            before["missing_operations"]
        ),
        "remaining_missing_operations": (
            after["missing_operations"]
        ),
        "repair_attempts": attempts,
        "repair_count": sum(
            bool(x.get("accepted"))
            for x in attempts
        ),
        "relevance": after["relevance"],
        "integrity": after["integrity"],
        "heuristic_review": True,
        "automatic_execution": False,
        "scientific_accuracy_verified": False
    }

