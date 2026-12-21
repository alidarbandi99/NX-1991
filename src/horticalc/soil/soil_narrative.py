"""Presentation of the selected laboratory bands. Never infer a missing measurement."""


def _number(value):
    return f"{value:g}".translate(str.maketrans("0123456789.", "۰۱۲۳۴۵۶۷۸۹٫"))


def _join(items):
    return "، ".join(items[:-1]) + " و " + items[-1] if len(items) > 1 else items[0]


def describe_sample(rows, texture_code, texture):
    by_key = {r["key"]: r for r in rows}
    parts = []
    properties = []
    for key, unit in (("EC", " دسی‌زیمنس بر متر"), ("pH", "")):
        row = by_key.get(key)
        if row and row["bands"]:
            properties.append(f"با {key} برابر {_number(row['value'])}{unit} {row['status_fa']}")
    if properties:
        parts.append("خاک مورد بررسی " + " و ".join(properties) + " است.")
    names = ("OC", "N_total", "P", "K", "Zn", "Fe", "Cu", "Mn")
    for status, phrase in [
        ({"adequate"}, "در حد مطلوب است"),
        ({"low", "very_low"}, "کمتر از حد کفایت است"),
        ({"high", "very_high"}, "در محدودهٔ بیش‌بود قرار دارد"),
    ]:
        group = [by_key[k]["name_fa"] for k in names if k in by_key and by_key[k]["status"] in status]
        if group:
            parts.append(f"میزان {_join(group)} {phrase}.")
    lime = by_key.get("TNV")
    if lime and lime["status"] in {"lime_low", "lime_medium", "lime_high"}:
        amount = _number(lime["value"])
        description = {"lime_high": "بالاست و خاک آهکی محسوب می‌شود",
                       "lime_medium": "در حد متوسط است", "lime_low": "کم است"}
        parts.append(f"آهک معادل خاک با مقدار {amount} درصد {description[lime['status']]}.")
    if texture:
        parts.append(f"بافت خاک {texture} است.")
        if texture_code in {"sand", "loamy_sand", "sandy_loam"}:
            parts.append("به دلیل سهم بالای شن، ظرفیت نگهداری آب در این خاک محدود است.")
    for row in rows:
        key = row["key"]
        if key in {"sand", "silt", "clay"} and texture:
            continue
        if key not in (*names, "EC", "pH", "TNV") or row["status"] in {"unknown", "measured", "possible_toxicity"}:
            parts.append(f"{row['name_fa']} با مقدار {_number(row['value'])} {row['unit']} گزارش شده است. "
                         + row["status_fa"] + ".")
    if any(row["method_assumed"] for row in rows):
        parts.append("برای موارد فاقد روش آزمایش، این تفسیر مشروط به تطابق روش با مرجع است.")
    return " ".join(parts)


def describe_parameter(row):
    """Use only the limits carried by the applied rule, not a crop-specific prescription."""
    key = row["key"]
    bands = row["bands"]
    if not bands or row["status"] in {"unknown", "measured"}:
        return None
    limits = [_number(b["upper"]) for b in bands if b["upper"] is not None]
    unit = {"%": "درصد", "mg/kg_dry_soil": "میلی‌گرم در کیلوگرم خاک خشک",
            "dS/m": "دسی‌زیمنس بر متر", "pH": ""}.get(row["unit"], row["unit"])
    reading = f"{_number(row['value'])} {unit}".strip()
    if key == "EC" and bands[0]["status"] == "non_saline" and len(limits) == 1:
        meaning = ("هدایت الکتریکی عصارهٔ خاک با غلظت نمک‌های محلول ارتباط مستقیم دارد. "
                   f"در این گزارش، مقادیر کمتر از {limits[0]} {unit} در محدودهٔ غیرشور قرار می‌گیرند. "
                   "تحمل گیاه به شوری با نوع محصول و مرحلهٔ رشد تغییر می‌کند.")
    elif key == "pH" and len(limits) == 3:
        meaning = (f"دامنهٔ مطلوب واکنش خاک در این مرجع از {limits[0]} تا {limits[-1]} است. "
                   "قلیایی شدن محیط ریشه خطر محدودیت جذب آهن، روی و منگنز را افزایش می‌دهد؛ مقدار این عناصر در خاک، میزان جذب ریشه را به تنهایی تعیین نمی‌کند.")
    elif key == "OC" and len(limits) == 3:
        meaning = (f"مقدار کربن آلی کمتر از {limits[1]} درصد کم است. دامنهٔ {limits[1]} تا {limits[2]} درصد "
                   "برای حفظ حاصلخیزی خاک مطلوب است. مواد آلی به نگهداری آب و عناصر غذایی در خاک شنی، "
                   "بهبود تهویه در خاک رسی و فعالیت میکروبی خاک کمک می‌کنند.")
    elif key == "N_total" and len(limits) == 3:
        meaning = (f"دامنهٔ مرجع نیتروژن کل خاک {limits[1]} تا {limits[2]} درصد است. بخش عمدهٔ این ذخیره "
                   "به شکل آلی است و به‌تدریج آزاد می‌شود. از نیتروژن کل به‌تنهایی نمی‌توان مقدار نیتروژن "
                   "قابل جذب فعلی یا نیاز کودی فصل را تعیین کرد.")
    elif key in {"P", "K", "Zn", "Fe", "Cu", "Mn"} and [b["status"] for b in bands] == ["low", "adequate", "high"]:
        meaning = (f"محدودهٔ کفایت {row['name_fa']} قابل جذب در خاک، {limits[0]} تا {limits[1]} {unit} است. "
                   f"مقادیر کمتر از {limits[0]} نشان‌دهندهٔ کمبود و مقادیر بیشتر از {limits[1]} نشان‌دهندهٔ بیش‌بود است.")
        if key == "K" and row["status"] == "low":
            meaning += " در کشت‌های پرنیاز به پتاسیم مانند گوجه‌فرنگی، سیب‌زمینی و هندوانه، تأمین این عنصر بررسی شود."
    elif key == "TNV" and len(limits) == 2:
        meaning = (f"آهک معادل کمتر از {limits[0]} درصد کم، از {limits[0]} تا {limits[1]} درصد متوسط "
                   f"و بیشتر از {limits[1]} درصد زیاد است. در خاک‌های آهکی افزایش کربنات خطر محدودیت دسترسی ریشه به ریزمغذی‌ها، "
                   "به‌ویژه آهن را افزایش می‌دهد.")
    else:
        return None
    if key in {"EC", "pH"}:
        result = f"خاک آزمایش‌شده با {key} برابر {reading}، {row['status_fa']} است."
    else:
        result = f"مقدار {row['name_fa']} در خاک آزمایش‌شده {reading} و وضعیت آن «{row['status_fa']}» است."
    if row["method_assumed"]:
        result += " این ارزیابی به تأیید روش آزمایش وابسته است."
    return meaning + " " + result
