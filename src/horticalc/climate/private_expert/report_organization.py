
"""Climate expert report organization."""

import re
import unicodedata

GROUPS = (
    ("condensation", "میعان و بیماری‌های گیاهی",
     ("میعان", "شبنم", "خیس", "تراکم")),
    ("root", "شرایط ریشه و جذب آب",
     ("ریشه", "بستر", "آبیاری", "اکسیژن")),
    ("ventilation", "تهویه و تبادل هوا",
     ("تهویه", "دریچه", "باد")),
    ("carbon", "دی‌اکسید کربن و فتوسنتز",
     ("co2", "co₂", "کربن", "فتوسنتز")),
    ("light", "نور و تابش",
     ("نور", "تابش", "ppfd", "dli")),
    ("vpd", "تعرق و کسری فشار بخار",
     ("vpd", "تعرق", "روزنه", "فشار بخار")),
    ("temperature", "دما و مدیریت حرارتی",
     ("دما", "گرمایش", "سرمایش")),
    ("humidity", "مدیریت رطوبت",
     ("رطوبت", "رطوبت‌زدایی"))
)

def normalize(text):
    text = unicodedata.normalize("NFKC", str(text))
    text = text.translate(str.maketrans(
        "يك", "یک"
    ))
    text = text.replace("\u200c", " ")
    text = re.sub(r"\s+", " ", text)
    return text.strip(" .،؛").casefold()

def deduplicate(items):
    output = []
    seen = set()

    for item in items:
        if not item:
            continue

        text = str(item).strip()
        key = normalize(text)

        if key and key not in seen:
            output.append(text)
            seen.add(key)

    return output

def classify(text):
    normalized = normalize(text)

    for key, title, words in GROUPS:
        if any(normalize(w) in normalized
               for w in words):
            return key, title

    return "general", "مدیریت عمومی گلخانه"

def organize_report(report):
    result = dict(report)

    items = deduplicate(
        report.get("recommendations_fa") or []
    )

    combined = deduplicate(
        report.get("combined_analysis_fa") or []
    )

    sections = {}

    for text in items:
        key, title = classify(text)

        if key not in sections:
            sections[key] = {
                "key": key,
                "title_fa": title,
                "items_fa": []
            }

        sections[key]["items_fa"].append(text)

    result["recommendations_fa"] = items
    result["combined_analysis_fa"] = combined
    result["management_sections"] = list(
        sections.values()
    )

    result["report_structure"] = [
        "summary",
        "observations",
        "combined_analysis",
        "management_sections",
        "references"
    ]

    result["references"] = deduplicate(
        report.get("references") or []
    )

    result["recommendation_count"] = len(items)
    result["management_section_count"] = len(sections)

    result["automatic_control"] = False
    result["actuator_commands"] = []

    return result
