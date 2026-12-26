"""Experimental context, never a cultivar coefficient lookup."""
import re
from .cross_model_reasoning import DYNAMIC, get
from .crop_physiology import UNITS, normalize

# Exact cultivar scope; no transfer of study treatments to operating setpoints.
STUDIES = {
    "pepper": (("Ace","Bell Boy"),("flower","fruit"),
        "در آزمایش فلفل، اثر دمای بالا و کسری فشار بخار روی تشکیل میوه جداگانه بررسی شد. VPD مناسب به‌تنهایی تنش گرمایی گل را رد نمی‌کند.",
        "دمای دوره گل‌دهی و نسبت گل‌های میوه‌بسته در همان خوشه را دارید؟",
        "https://journals.ashs.org/view/journals/jashs/126/6/article-p697.xml"),
    "eggplant": (("BL205","BL215","BR123"),("flower","fruit"),
        "در مقایسه فصلی بادمجان، تفاوت عملکرد ژنوتیپ‌ها با باروری گرده و تشکیل میوه همراه بود. از دمای یک لحظه نمی‌توان تحمل رقم را نتیجه گرفت.",
        "در گرما، درصد تشکیل میوه و زنده‌مانی گرده نسبت به دوره خنک چگونه تغییر کرد؟",
        "https://isvsvegsci.in/index.php/vegetable/article/view/269"),
    "strawberry": (("Korona",),("seedling","vegetative","flower"),
        "در توت‌فرنگی کورونا، طول روز، تعداد روزهای کوتاه، دما و سن بوته در بررسی ظهور گل دخیل بودند. نور لحظه‌ای برای تفسیر القای گل کافی نیست.",
        "سن بوته، طول روز و مدت مواجهه با روز کوتاه پیش از گل‌دهی چقدر بود؟",
        "https://www.sciencedirect.com/science/article/pii/S030442380500258X"),
    "tomato": (("NC 8288","Piedmont","FLA 7156","TH 318","FM 9"),("flower","fruit"),
        "در تنش گرمایی مداوم گوجه، برای تفسیر تشکیل میوه باید آزاد شدن و جوانه‌زنی گرده را هم بررسی کرد. شمار گرده به‌تنهایی کافی نیست.",
        "دمای شب‌های پیش از گل‌دهی و وضعیت رهاسازی گرده در گل‌های باز چگونه بود؟",
        "https://doi.org/10.1046/j.1365-3040.2000.00589.x"),
    "cucumber": ((),("fruit",),
        "در خیار، افزایش تعداد میوه می‌تواند سهم رشد رویشی را کاهش دهد. تفسیر بار میوه به دما، تعداد و جرم میوه وابسته است.",
        "تعداد و جرم میوه هر بوته و سرعت رشد برگ‌های جدید چقدر است؟",
        "https://doi.org/10.1016/0304-4238(93)90059-Y"),
    "lettuce": ((),("vegetative","harvest"),
        "در کاهوی کره‌ای آب‌کشت، جریان هوا در برگ‌های درونی با تعرق و انتقال کلسیم مرتبط بود. سنجش راهرو نماینده ریزاقلیم قلب بوته نیست.",
        "نوک‌سوزی در برگ‌های داخلی جوان دیده می‌شود یا برگ‌های بیرونی؟",
        "https://elibrary.asabe.org/abstract.asp?aid=28644"),
}
STAGES = {
    "seedling": ("seedling","نشا","جوانه","نشایی"),
    "vegetative": ("vegetative","رویشی","رشد رویشی"),
    "flower": ("flowering","bloom","گلدهی","گل دهی","گل","تشکیل گل","گلدهی و تشکیل میوه"),
    "fruit": ("fruiting","fruit set","fruit development","باردهی","میوه دهی","زایشی","تشکیل میوه","رشد میوه"),
    "harvest": ("harvest","برداشت"),
}
PARAMETERS = {
    "vcmax25": "ظرفیت کربوکسیلاسیون روبیسکو در ۲۵ درجه",
    "jmax25": "ظرفیت انتقال الکترون در ۲۵ درجه",
    "g1": "حساسیت روزنه‌ای مدل مدلن",
    "gm": "هدایت مزوفیل برای انتشار CO₂",
    "rd25": "تنفس برگ در ۲۵ درجه",
    "extinction_k": "ضریب خاموشی نور تاج",
    "psi50_stomata": "پتانسیل نیمه‌پاسخ روزنه",
    "tau_open_s": "ثابت زمانی باز شدن روزنه",
    "tau_close_s": "ثابت زمانی بسته شدن روزنه",
    "fruit_demand": "تقاضای کربن هر میوه",
}
ORIGINS = {"measured":"اندازه‌گیری ثبت‌شده","fitted":"برازش ثبت‌شده","published":"انتشار علمی ثبت‌شده",
           "supplied":"ورودی کاربر، نیازمند بررسی کالیبراسیون","estimated":"فرض تخمینی غربالگری",
           "missing":"نیازمند کالیبراسیون","conflict":"تعارض، غیرقابل اتکا"}


def context(data, report):
    route = report["model_selection"]
    stage = next((k for k,v in STAGES.items() if normalize(route["stage"]) in v),None)
    result = dict(stage=stage,parameters={},field_validated=False)
    study = STUDIES.get(route["crop"])
    if study:
        cultivars, stages, text, ask, url = study
        compact = lambda x: re.sub(r"[\s-]","",normalize(x))
        match = next((x for x in cultivars if compact(x)==compact(data.get("cultivar"))),None)
        result["study"] = dict(cultivars=cultivars,matched_cultivar=match,stage_match=stage in stages,
            evidence_fa=text,question_fa=ask,source=url,transfer_coefficients=False)
        if stage in stages:
            report["pdf_lines_fa"].extend([text,"دامنه مطالعه، بدون انتقال ضرایب به مزرعه: "+url])
            if url not in report["references"]:
                report["references"].append(url)
    crop = get(report,DYNAMIC+".crop_physiology") or {}
    profile = report["scenario_review"]["profile"]
    supplied = data.get("coupled_dynamic_parameters") or {}
    conflicts = (report.get("physiology_input_audit") or {}).get("conflicts",[])
    for key in sorted(set(UNITS)|set(PARAMETERS)):
        record = crop.get("accepted",{}).get(key)
        value, source, origin = None, None, "missing"
        if key in conflicts or (record and key in supplied and supplied[key]!=record["value"]):
            origin = "conflict"
        elif record:
            value,source,origin = record["value"],record["reference"],record["origin"]
        elif supplied.get(key) is not None:
            value,source,origin = supplied[key],supplied.get("parameter_reference"),"supplied"
        elif profile["c3_eligible"] and key in profile["params"]:
            value,source,origin = profile["params"][key],profile["sources"].get(key),"estimated"
        result["parameters"][key]=dict(origin=origin,value=value,source=source,unit=UNITS.get(key))
    return result


def specialized(text, report, state):
    ctx = report.get("research_context")
    if not ctx:
        return None
    route=report["model_selection"]
    study=ctx.get("study")
    lines=[]
    sources=[]
    keys = [k for k in ctx["parameters"] if re.search(r"(?<![a-z0-9_])"+k+r"(?![a-z0-9_])",text)]
    for term,key in (("vcmax","vcmax25"),("jmax","jmax25"),("روزنه مدلن","g1"),("مزوفیل","gm")):
        if term in text and key not in keys:
            keys.append(key)
    follow = text.strip(" ؟?") in ("منبع","منبعش","از کجا","چرا","بعدش","بعدی","مطمئنی","منبعش چیه")
    if follow:
        keys = [k for k in state.get("research_keys",[]) if k in ctx["parameters"]]
    for key in keys:
        item=ctx["parameters"][key]
        line=f"{key} — {PARAMETERS.get(key,key)}، {ORIGINS[item['origin']]}"
        if item["value"] is not None:
            line+=f"، {item['value']} {item['unit'] or ''}"
        lines.append(line)
        if item["source"] and item["origin"]!="estimated":
            sources.append(item["source"])
    if keys:
        lines.append("انطباق رقم، مرحله و دامنه دما باید جداگانه تأیید شود.")
    ask_crop = any(w in text for w in ("رقم","گلدهی","گل دهی","ریزش گل","گرده","میوه بندی","تشکیل میوه","بار میوه","نوک سوزی","القا","مطالعه","cultivar"))
    if ask_crop or (follow and state.get("study_topic")):
        if study:
            lines.append(study["evidence_fa"])
            if study["cultivars"]:
                lines.append("ارقام مطالعه: "+ "، ".join(study["cultivars"]))
                lines.append("رقم ثبت‌شده در مطالعه وجود دارد." if study["matched_cultivar"] else "تطابق رقم احراز نشده است.")
            if not study["stage_match"]:
                lines.append("مرحله فعلی با دامنه این مطالعه تطبیق داده نشده است.")
            sources.append(study["source"])
            lines.append(study["question_fa"])
        else:
            lines.append("برای این محصول در بانک تخصصی رقم، پژوهش منطبق ثبت نشده است.")
    reasoning=any(w in text for w in ("انتخاب مدل","کدام مدل","کدوم مدل","محدودکننده","محدود کننده","عامل اصلی","تعارض","تناقض","اولویت","چرا این","مدل منتخب","بازخورد","مدل مناسب"))
    if reasoning or (follow and state.get("reason_topic")):
        lines.extend(route["lines_fa"])
        for item in route["co_limitations"]:
            lines.extend([item["finding"],item["verify"]])
    if not lines:
        return None
    if route["blocked"]:
        lines.append("توصیه ترکیبی قطعی نیست.")
    state.update(research_keys=keys,study_topic=ask_crop or (follow and bool(state.get("study_topic"))),
                 reason_topic=reasoning or (follow and bool(state.get("reason_topic"))))
    return dict(answer_fa="\n".join(dict.fromkeys(lines+sources)),intent="research_context",
        evidence_source="scientific_report",sources=sources,automatic_execution=False,actuator_commands=[])
