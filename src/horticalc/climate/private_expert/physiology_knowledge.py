"""Private climate physiological knowledge.
Qualitative mechanisms; no invented crop thresholds.
"""
from math import isfinite

REFERENCES = {
    "FAO56": "Allen et al. (1998), FAO Irrigation and Drainage Paper 56.",
    "TAIZ": "Taiz et al., Plant Physiology and Development.",
    "JONES": "Jones, Plants and Microclimate, 3rd edition.",
    "LIGHT": "Michigan State University Extension, Daily Light Integral.",
}

def rule(topic, terms, fields, mechanism, limitation,
         action, question, refs):
    return dict(
        topic=topic, terms=terms, fields=fields,
        mechanism=mechanism, limitation=limitation,
        action=action, question=question,
        references=[REFERENCES[r] for r in refs]
    )

KNOWLEDGE = [
    rule("vpd",
        ("تعرق","vpd","روزنه","وی پی دی"),
        ("air_temp_c","rh_percent","leaf_temp_c",
         "rootzone_vwc_percent","ppfd_umol_m2_s"),
        "اختلاف فشار بخار برگ و هوا نیروی محرک انتقال بخار آب است. هدایت روزنه‌ای و مقاومت لایه مرزی مقدار واقعی تعرق را تعیین می‌کنند.",
        "VPD بالا الزاماً به معنی تعرق بالا نیست؛ بسته شدن روزنه‌ها یا محدودیت جذب آب می‌تواند تعرق را کاهش دهد.",
        "دمای برگ، رطوبت بستر و تابش را هم‌زمان بررسی کنید.",
        "آیا برگ‌ها در ساعات پرنور پژمرده می‌شوند؟",
        ("TAIZ","JONES","FAO56")),

    rule("carbon",
        ("فتوسنتز","co2","co₂","کربن"),
        ("co2_ppm","ppfd_umol_m2_s",
         "leaf_temp_c","rootzone_vwc_percent"),
        "فتوسنتز تابع هم‌زمان نور، دی‌اکسید کربن، دمای برگ، ظرفیت بیوشیمیایی و هدایت روزنه‌ای است.",
        "افزایش CO2 در نور محدود یا هنگام بسته بودن روزنه‌ها الزاماً پاسخ مطلوب ایجاد نمی‌کند.",
        "عامل محدودکننده را پیش از افزایش CO2 مشخص کنید.",
        "مقدار نور و CO2 هم‌زمان اندازه‌گیری شده است؟",
        ("TAIZ","JONES")),

    rule("condensation",
        ("میعان","شبنم","خیس","قطره"),
        ("leaf_temp_c","air_temp_c","rh_percent"),
        "وقتی دمای سطح برگ به نقطه شبنم هوای مجاور برسد یا پایین‌تر رود، شرایط فیزیکی میعان فراهم می‌شود.",
        "شرایط مساعد میعان با مشاهده قطعی خیسی برگ یکسان نیست.",
        "دمای سردترین بخش تاج گیاه و نقطه شبنم را مقایسه کنید.",
        "آیا روی برگ یا پوشش گلخانه قطرات آب مشاهده می‌شود؟",
        ("JONES",)),

    rule("root",
        ("ریشه","اکسیژن","خفگی","بستر","آبیاری"),
        ("rootzone_temp_c","rootzone_vwc_percent",
         "leaf_temp_c"),
        "جذب آب به پتانسیل آب، هدایت هیدرولیکی ریشه و وضعیت متابولیکی آن وابسته است. اشباع طولانی بستر می‌تواند انتشار اکسیژن را محدود کند.",
        "رطوبت حجمی بدون شناخت نوع بستر، تخلخل و ظرفیت نگهداری آب برای تشخیص کم‌آبی یا خفگی کافی نیست.",
        "نوع بستر، وضعیت زهکشی و تغییرات رطوبت پس از آبیاری بررسی شود.",
        "بستر خاکی است یا هیدروپونیک و زهکشی چگونه است؟",
        ("TAIZ","JONES")),

    rule("ventilation",
        ("تهویه","پنجره","فن","هواکش"),
        ("air_temp_c","rh_percent",
         "outside_temp_c","outside_rh_percent",
         "co2_ppm"),
        "تهویه به‌طور هم‌زمان بر انتقال گرما، بخار آب و دی‌اکسید کربن اثر می‌گذارد.",
        "رطوبت نسبی بیرون به تنهایی جهت انتقال بخار آب را تعیین نمی‌کند؛ دما و فشار بخار نیز لازم‌اند.",
        "پیش از تغییر تهویه، شرایط داخل و بیرون و خطر سرد شدن برگ مقایسه شود.",
        "دما و رطوبت بیرون و وضعیت پنجره‌ها چیست؟",
        ("JONES",)),

    rule("calcium",
        ("کلسیم","گلگاه","سوختگی نوک"),
        ("leaf_temp_c","rh_percent",
         "rootzone_vwc_percent"),
        "انتقال کلسیم به اندام‌های هوایی عمدتاً با جریان آوند چوبی مرتبط است. رقابت اندام‌ها و توزیع تعرق بر انتقال آن اثر دارد.",
        "اختلال انتقال کلسیم با کمبود کلسیم محلول یکسان نیست و از داده اقلیم به تنهایی قابل تشخیص قطعی نیست.",
        "پایداری آب‌رسانی ریشه و توزیع اقلیم تاج گیاه بررسی شود.",
        "علائم روی میوه جوان است یا برگ‌های جوان؟",
        ("TAIZ",)),

    rule("disease",
        ("بیماری","قارچ","بوتریتیس","کپک"),
        ("air_temp_c","rh_percent","leaf_temp_c"),
        "رطوبت، دما و مدت خیسی برگ بر امکان جوانه‌زنی و آلودگی بسیاری از عوامل بیماری‌زا اثر دارند.",
        "اقلیم مساعد وجود عامل بیماری‌زا یا وقوع قطعی بیماری را اثبات نمی‌کند.",
        "مدت خیسی برگ، گردش هوا و علائم واقعی گیاه بررسی شود.",
        "آیا علائم بیماری مشاهده شده یا فقط خطر اقلیمی مطرح است؟",
        ("JONES",)),

    rule("light",
        ("نور","ppfd","dli","تابش"),
        ("ppfd_umol_m2_s","leaf_temp_c","co2_ppm"),
        "DLI انتگرال زمانی شار فوتون فتوسنتزی است. نور لحظه‌ای و مجموع نور روزانه دو مفهوم متفاوت‌اند.",
        "از یک اندازه‌گیری لحظه‌ای PPFD نمی‌توان DLI واقعی روزانه را تعیین کرد.",
        "تاریخچه نور و طول دوره روشنایی ثبت شود.",
        "تاریخچه نور روزانه در اختیار دارید؟",
        ("LIGHT","TAIZ")),

    rule("temperature",
        ("دما","تنفس","رشد","گرما","سرما"),
        ("air_temp_c","leaf_temp_c","rootzone_temp_c"),
        "دما بر سرعت واکنش‌های متابولیکی، تنفس، رشد و نمو گیاه اثر دارد.",
        "دمای بهینه به گونه، رقم، مرحله رشد، نور و مدت مواجهه وابسته است.",
        "دمای برگ و روند شبانه‌روزی در کنار مرحله رشد بررسی شود.",
        "محصول در مرحله رشد رویشی است یا باردهی؟",
        ("TAIZ","JONES")),
]

def valid(value):
    return (
        isinstance(value, (int,float))
        and not isinstance(value,bool)
        and isfinite(value)
    )

def build_knowledge(result):
    reading = result.get("reading", {})
    physics = result.get("physics", {})
    values = {**reading, **physics}
    output = []
    for item in KNOWLEDGE:
        observed = {
            k: values[k] for k in item["fields"]
            if valid(values.get(k))
        }
        missing = [
            k for k in item["fields"]
            if k not in observed
        ]
        output.append({
            **item,
            "observations": observed,
            "missing": missing,
            "diagnosis_confirmed": False,
            "scope": "general_physiological_mechanism"
        })
    return output

def enrich_report(result, report):
    from .transpiration_science import analyze, report_lines
    reading = result.get('reading') or {}
    from .physiology_input_bridge import prepare
    inputs, audit = prepare(reading, result.get('light_snapshot'))
    report['physiology_input_audit'] = audit
    if result.get("analysis_topics"):
        inputs["analysis_topics"] = result["analysis_topics"]
    science = analyze({**inputs, "joint_evaluation": True})
    report['transpiration_science'] = science
    knowledge = build_knowledge(result)
    report["physiology_knowledge"] = knowledge
    lines = report.setdefault("pdf_lines_fa", [])
    lines.extend(report_lines(science))
    lines.append("مبانی فیزیولوژیک تفسیر اقلیم")
    refs = report.setdefault("references", [])
    for item in knowledge:
        if not item["observations"]:
            continue
        lines.extend([
            item["mechanism"],
            "محدودیت تفسیر: " + item["limitation"],
            "بررسی پیشنهادی: " + item["action"]
        ])
        for ref in item["references"]:
            if ref not in refs:
                refs.append(ref)
                lines.append("مرجع مبنایی: " + ref)
    return report

def knowledge_answer(question, report, state):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )
    items = report.get("physiology_knowledge", [])
    selected = [
        item for item in items
        if any(term in q for term in item["terms"])
    ]
    if not selected and any(
        x in q for x in ("چرا","چطور","بیشتر","بعد")
    ):
        previous = state.get("previous_topics", [])
        selected = [
            item for item in items
            if item["topic"] in previous
        ]
    from .transpiration_science import answer as transpiration_answer
    science = report.get('transpiration_science')
    advanced = transpiration_answer(question, science) if science else None
    if not selected and not advanced:
        return None

    lines = [advanced] if advanced else []
    refs = list(science.get('references', [])) if advanced else []
    topics = ['vpd'] if advanced else []
    for item in selected:
        topics.append(item["topic"])
        lines.extend([
            item["mechanism"],
            item["limitation"],
            "پیشنهاد کارشناسی: " + item["action"],
            "سؤال تکمیلی: " + item["question"]
        ])
        refs.extend(item["references"])

    return {
        "answer_fa": "\n".join(dict.fromkeys(lines)),
        "topics": topics,
        "topic": topics[0] if len(topics)==1 else None,
        "intent": "physiological_explanation",
        "evidence_source": "private_physiology_knowledge",
        "references": list(dict.fromkeys(refs)),
        "automatic_execution": False,
        "actuator_commands": [],
        "diagnosis_confirmed": False
    }
