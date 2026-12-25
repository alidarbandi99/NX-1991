"""Readable irrigation narrative from the single evaluated water reference, never a second classifier."""

NAMES = {"ECw":"هدایت الکتریکی (EC)","pH":"واکنش آب (pH)","HCO3":"بی‌کربنات", "Cl":"کلراید", "SO4":"سولفات", "Na":"سدیم", "Ca_Mg":"مجموع کلسیم و منیزیم", "SAR":"نسبت جذب سدیم (SAR)"}
UNITS = {"dS/m":"دسی‌زیمنس بر متر", "meq/L":"میلی‌اکی‌والان بر لیتر", "pH":"", "ratio":""}
LABELS = {"none":"بدون محدودیت در مرجع", "moderate":"محدودیت خفیف تا متوسط", "severe":"محدودیت شدید", "non_saline":"غیرشور در طبقه عمومی", "saline":"شور در طبقه عمومی", "usual":"در دامنه مطلوب", "acidic":"اسیدی", "alkaline":"قلیایی", "low":"کمتر از حد کفایت", "adequate":"در دامنه کفایت", "high":"بالاتر از حد کفایت"}
MEANINGS = {
 "ECw":"هدایت الکتریکی معیار غلظت نمک‌های محلول است. افزایش بار نمک، جذب آب توسط ریشه را دشوار می‌کند. تحمل شوری با محصول، مرحله رشد و زهکشی تعیین می‌شود.",
 "pH":"واکنش آب بر تعادل شیمیایی ترکیبات محلول، سازگاری کود و دسترسی عناصر غذایی اثر دارد. در آب قلیایی، همراهی بی‌کربنات و کلسیم زمینه رسوب کربنات را ایجاد می‌کند. مقدار pH به تنهایی نیاز اسید را تعیین نمی‌کند.",
 "HCO3":"بی‌کربنات بخش مهم قلیائیت آب است. افزایش بی‌کربنات در شرایط رسوب کربنات، کلسیم محلول را کاهش می‌دهد و رسوب قطره‌چکان و محدودیت جذب ریزمغذی‌ها را تشدید می‌کند.",
 "Cl":"کلراید در غلظت بالا بار نمک آب و خطر تجمع یونی در برگ محصولات حساس را افزایش می‌دهد. حساسیت محصول و تماس آب با برگ در مدیریت کلراید اهمیت دارد.",
 "SO4":"سولفات از یون‌های عمده آب و منبع گوگرد گیاه است. افزایش غلظت آن بار نمک را افزایش می‌دهد؛ سهم گوگرد آب در برنامه کوددهی محاسبه شود.",
 "Na":"سدیم زیاد در نسبت با کلسیم و منیزیم، خطر پراکندگی خاکدانه و افت نفوذ آب را افزایش می‌دهد. شوری کل، SAR و بافت خاک در ارزیابی این خطر نقش دارند.",
 "Ca_Mg":"کلسیم در پایداری خاکدانه و تغذیه گیاه نقش دارد و منیزیم جزء کلروفیل است. مجموع این دو یون در برابر سدیم و در سختی آب اهمیت دارد. کفایت مجموع به معنای کفایت جداگانه هر عنصر برای محصول نیست.",
 "SAR":"نسبت جذب سدیم از تقسیم سدیم بر جذر میانگین کلسیم و منیزیم، بر مبنای میلی‌اکی‌والان بر لیتر، محاسبه می‌شود. این شاخص خطر سدیمی‌شدن را بیان می‌کند؛ بررسی نفوذپذیری به EC نیز وابسته است.",
}
ACTIONS = {
 "ECw":"شوری ناحیه ریشه و آب زهکش پایش و برنامه آبیاری بر اساس تحمل شوری محصول تنظیم شود.",
 "pH":"قلیائیت و ظرفیت بافری آب اندازه‌گیری و نیاز به اصلاح pH با هدف مصرف تعیین شود.",
 "HCO3":"قلیائیت کل و نیاز واقعی اسید اندازه‌گیری و رسوب سامانه آبیاری پایش شود. مقدار اسید بدون آزمون نیاز اسید تعیین نشود.",
 "Cl":"حساسیت محصول به کلراید و روش آبیاری در انتخاب آب لحاظ و تجمع کلراید در ناحیه ریشه پایش شود.",
 "SO4":"سهم گوگرد آب در فرمول تغذیه منظور و شوری ناحیه ریشه پایش شود.",
 "Na":"نفوذ آب، شوری و سدیمی بودن خاک بررسی شود؛ انتخاب ماده اصلاحی به آزمایش خاک وابسته است.",
 "Ca_Mg":"تعادل کلسیم، منیزیم و سدیم بررسی و سهم هر عنصر در تغذیه محاسبه شود.",
 "SAR":"نفوذپذیری و سدیمی بودن خاک با توجه به EC آب، بافت خاک و آزمایش SAR یا ESP خاک ارزیابی شود.",
}


def number(value):
    return f"{value:.5g}".translate(str.maketrans("0123456789.", "۰۱۲۳۴۵۶۷۸۹٫"))


def reading(value, unit):
    return (number(value) + " " + UNITS.get(unit, unit)).strip()


def band_description(row):
    parts, previous = [], None
    for band in row["bands"]:
        lower = "" if previous is None else ("بیشتر از " if previous["inclusive"] else "از ") + number(previous["max"])
        upper = "" if band["max"] is None else ("تا و شامل " if band["inclusive"] else "کمتر از ") + number(band["max"])
        span = " ".join(filter(None, (lower, upper)))
        parts.append(span + "، " + LABELS[band["status"]])
        previous = band
    return "حدود مرجع" + (" (" + UNITS[row["unit"]] + ")" if UNITS.get(row["unit"]) else "") + ": " + "؛ ".join(parts) + "."


def describe_water(rows, analytics, balance, screening=(), *, values=None, metrics=None, mm=None):
    by_key = {row["key"]: row for row in rows}
    fao = {row["key"]: row for row in screening if row.get("status") in LABELS}
    sections, conclusions, priorities = [], [], []
    ions = analytics["ions_meq_L"]
    for key in ("ECw", "pH", "HCO3", "Cl", "SO4", "Ca_Mg", "Na", "SAR"):
        row = by_key.get(key)
        if row is None:
            continue
        status = row["status"]
        result = f"{NAMES[key]} در آب آزمایش‌شده برابر {reading(row['value'], row['unit'])} است و وضعیت آن «{LABELS[status]}» است."
        if key == "Ca_Mg":
            result = f"کلسیم برابر {reading(ions['Ca'], 'meq/L')} و منیزیم برابر {reading(ions['Mg'], 'meq/L')} است. " + result
        text = MEANINGS[key] + " " + band_description(row) + " " + result
        if status not in {"none", "adequate", "non_saline", "usual"}:
            text += " " + ACTIONS[key]
            priorities.append(ACTIONS[key])
        elif key == "SO4":
            text += " " + ACTIONS[key]
        secondary = fao.get(key)
        if key in {"ECw", "pH"} and secondary:
            text += " معیار فوق از حدود عمومی نمونه‌های رویان است. در راهنمای مستقل فائو، " + NAMES[key] + " در رده «" + LABELS[secondary["status"]] + "» قرار دارد."
            if key == "ECw" and secondary["status"] != "none":
                priorities.append(ACTIONS[key])
        if key == "SAR" and "infiltration" in fao:
            text += " در ارزیابی توأم EC و SAR فائو، نفوذ آب در رده «" + LABELS[fao["infiltration"]["status"]] + "» قرار دارد."
            if fao["infiltration"]["status"] != "none":
                priorities.append(ACTIONS[key])
        sections.append({"key": key, "text": text})
        conclusions.append(f"{NAMES[key]} با مقدار {reading(row['value'], row['unit'])}، {LABELS[status]} است")
    if balance:
        status = "در محدوده کنترل ۱۰ درصد قرار دارد" if balance["status"] == "within_screen" else "خارج از محدوده کنترل ۱۰ درصد است و بازبینی آنالیز لازم است"
        text = f"مجموع کاتیون‌های گزارش‌شده {reading(balance['cations'], 'meq/L')} و مجموع آنیون‌ها {reading(balance['anions'], 'meq/L')} است. اختلاف توازن بار برابر {number(balance['percent'])} درصد و {status}."
        if not balance["complete"]:
            text += " این ارزیابی فقط بر یون‌های اندازه‌گیری‌شده استوار است؛ یون‌های گزارش‌نشده در توازن کامل وارد نشده‌اند."
        sections.append({"key":"balance", "text":text})
    summary = "آب مورد بررسی: " + "؛ ".join(conclusions) + "." if conclusions else "برای پارامترهای اندازه‌گیری‌شده، طبقه‌بندی عمومی مرجع در دسترس نیست."
    if fao.get("ECw") or fao.get("pH"):
        secondary_parts = [NAMES[key] + "، «" + LABELS[fao[key]["status"]] + "»" for key in ("ECw", "pH") if key in fao]
        summary += " در معیار مستقل فائو: " + "؛ ".join(secondary_parts) + ". این طبقه‌بندی با حدود عمومی رویان یکسان نیست."
    # Combine existing classifications without introducing new thresholds.
    combined = []
    ec = fao.get("ECw", {})
    infiltration = fao.get("infiltration", {})
    if ec.get("status") in {"moderate", "severe"} and infiltration.get("status") in {"moderate", "severe"}:
        combined.append("شوری آب و محدودیت نفوذ هم‌زمان وجود دارند. افزایش آبشویی بدون تأمین نفوذ و زهکشی مناسب کافی نیست؛ ابتدا وضعیت نفوذ خاک بررسی و سپس برنامه آبشویی تنظیم شود.")
    elif ec.get("status") in {"moderate", "severe"} and infiltration.get("status") == "none":
        combined.append("محدودیت اصلی در غربالگری توأم، بار نمک آب است نه افت نفوذ ناشی از ترکیب EC و SAR. مدیریت شوری ریشه و زهکشی در اولویت است.")
    elif ec.get("status") == "none" and infiltration.get("status") in {"moderate", "severe"}:
        combined.append("با وجود شوری پایین آب، ترکیب EC و SAR برای نفوذ خاک محدودیت دارد. کاهش بیشتر EC به‌تنهایی راهکار اصلاح نفوذ نیست.")
    if by_key.get("HCO3", {}).get("status") in {"moderate", "severe", "high"} and ions.get("Ca", 0) > 0:
        combined.append("بی‌کربنات بالا همراه با کلسیم محلول زمینه تشکیل رسوب کربناتی را فراهم می‌کند؛ رسوب قطره‌چکان و قلیائیت آب در اولویت مدیریت قرار گیرند. تشکیل قطعی رسوب از این دو مقدار به‌تنهایی تعیین نمی‌شود.")
    if by_key.get("Cl", {}).get("status") in {"moderate", "severe", "high"} and ec.get("status") in {"moderate", "severe"}:
        combined.append("کلراید بالا علاوه بر فشار اسمزی ناشی از شوری، برای محصولات حساس محدودیت یونی ایجاد می‌کند؛ انتخاب آب و مدیریت تجمع کلراید در ریشه اهمیت دارد.")
    for item in analytics.get("clogging", []):
        if item["status"] not in {"moderate", "severe"}:
            continue
        key = item["key"]
        name = {"Fe":"آهن", "Mn":"منگنز", "pH":"pH", "TDS":"جامدات محلول", "suspended_solids":"جامدات معلق", "H2S":"سولفید هیدروژن", "bacteria":"باکتری"}[key]
        combined.append(f"{name} با مقدار {number(item['value'])} در غربالگری گرفتگی قطره‌ای، {LABELS[item['status']]} دارد؛ نوع گرفتگی و روش تصفیه متناسب با آن بررسی شود.")
    # R2: interpret measured nutrient loads and existing screening results.
    values, metrics = values or {}, metrics or {}
    if mm:
        nutrients = {"Ca": "کلسیم", "Mg": "منیزیم", "K": "پتاسیم", "B": "بور"}
        loads = {key: values[key] for key in nutrients if key in values}
        for species, element in (("NO3", "N"), ("NH4", "N"), ("SO4", "S")):
            if species in ions:
                key = species + "_" + element
                loads[key] = ions[species] * mm[element] / (2 if species == "SO4" else 1)
        nutrients.update({"NO3_N": "نیتروژن نیتراتی", "NH4_N": "نیتروژن آمونیومی", "SO4_S": "گوگرد سولفاتی"})
        if loads:
            combined.append("سهم غذایی آب در هر مترمکعب: " + "؛ ".join(
                nutrients[k] + " " + number(v) + " گرم" for k, v in loads.items()) +
                ". این مقادیر در تعیین نیاز به کودهای حاوی همین عناصر لحاظ شوند؛ مقدار کود از نیاز محصول تعیین می‌شود.")
    if "hardness_calculated" in metrics:
        combined.append("سختی محاسبه‌شده آب معادل " + number(metrics["hardness_calculated"]) +
                        " میلی‌گرم بر لیتر کربنات کلسیم است؛ سختی با قلیائیت یکسان نیست.")
    for row in screening:
        key, status = row["key"], row["status"]
        if key == "RSC":
            combined.append("کربنات سدیم باقیمانده (RSC) برابر " + reading(row["value"], row["unit"]) + ". " + {
                "rsc_low": "در طبقه پایین مرجع قرار دارد.",
                "rsc_marginal": "در طبقه میانی مرجع قرار دارد؛ قلیائیت و نفوذ خاک مدیریت شوند.",
                "rsc_high": "در طبقه بالای مرجع قرار دارد؛ کاهش قلیائیت یا اختلاط با آب مناسب بررسی شود."
            }[status])
        elif key in {"B", "NO3_N", "TDS"} and status in LABELS:
            name = {"B": "بور", "NO3_N": "نیتروژن نیتراتی", "TDS": "جامدات محلول"}[key]
            action = {"B": "برای محصولات حساس، مصرف کود بور با توجه به سهم آب محدود شود.",
                      "NO3_N": "سهم نیتروژن آب در مصرف کودهای نیتروژنی لحاظ شود.",
                      "TDS": "مدیریت تجمع نمک و زهکشی در اولویت قرار گیرد."}[key]
            combined.append(name + " برابر " + reading(row["value"], row["unit"]) + "، " + LABELS[status] + ". " + (action if status != "none" or key == "NO3_N" else ""))
        elif status == "above_trace_max":
            combined.append(f"{key} با مقدار {number(row['value'])} میلی‌گرم بر لیتر از حد مصرف بلندمدت مرجع ({number(row['maximum'])}) بالاتر است؛ منبع آب و تجمع این عنصر بررسی و از افزودن غیرضروری آن خودداری شود.")
    # R3: rank interacting restrictions from the existing reference classifications.
    boron = fao.get("B", {}).get("status") in {"moderate", "severe"}
    chloride = by_key.get("Cl", {}).get("status") in {"moderate", "severe", "high"}
    sodium = by_key.get("Na", {}).get("status") in {"moderate", "severe", "high"}
    if boron and chloride:
        combined.append("محدودیت هم‌زمان بور و کلراید: انتخاب آب کم‌بور و کم‌کلراید و بررسی حساسیت محصول بر افزایش کود اولویت دارد؛ اصلاح pH به تنهایی این یون‌ها را حذف نمی‌کند.")
    if sodium and infiltration.get("status") in {"moderate", "severe"}:
        combined.append("سدیم و محدودیت نفوذ: پیش از انتخاب اصلاح‌کننده، بافت، ESP یا SAR خاک و زهکشی بررسی شود؛ مقدار گچ از آنالیز آب به تنهایی تعیین نمی‌شود.")
    if any(r["key"] == "RSC" and r["status"] == "rsc_high" for r in screening) and infiltration.get("status") in {"moderate", "severe"}:
        combined.append("قلیائیت باقیمانده و محدودیت نفوذ هم‌زمان هستند؛ اصلاح قلیائیت و ارزیابی نفوذ باید با هم بررسی شوند.")
    if balance and balance["status"] == "review":
        priorities.insert(0, "پیش از تصمیم اصلاحی عددی، واحدها و توازن یونی آنالیز بازبینی شوند.")
    if combined:
        summary += " تفسیر ترکیبی: " + " ".join(combined)
    if priorities:
        summary += " اولویت مدیریت: " + " ".join(dict.fromkeys(priorities))
    elif conclusions and not combined:
        summary += " پارامترهای طبقه‌بندی‌شده در حدود عمومی قرار دارند. کیفیت آب و شوری خاک به‌صورت دوره‌ای پایش شود."
    summary += " این جمع‌بندی مربوط به حدود عمومی آبیاری است؛ تصمیم مصرف به محصول و شرایط خاک و سامانه آبیاری وابسته است."
    return {"sections": sections, "summary": summary}

