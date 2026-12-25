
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

def normalize(text):
    text = unicodedata.normalize("NFKC",str(text))
    text = text.translate(str.maketrans(
        "يكۀ", "یکه"
    ))
    text = re.sub(r"[\u064b-\u065f]","",text)
    text = text.replace("\u200c"," ")
    return " ".join(text.lower().split())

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
