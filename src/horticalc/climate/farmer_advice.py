"""Persian advisory prose derived from validated observations and expert rules."""


def _n(value):
    return f"{value:.2f}".rstrip("0").rstrip(".")


def farmer_advice_fa(r, physics, light, moisture, expert):
    lines = []
    for finding in expert.get("combined_analysis", []):
        paragraph = " ".join(filter(None, (finding.get("interpretation_fa"), finding.get("recommendation_fa"))))
        if paragraph and paragraph not in lines:
            lines.append(paragraph)
    rows = {row["metric"]: row for row in expert["diagnoses"]}
    air = rows.get("air_temp_c")
    rh = rows.get("rh_percent")
    vpd = rows.get("leaf_vpd_kpa")
    if vpd and vpd.get("screening_only"):
        lines.append("محدوده عمومی VPD برگ فقط برای غربالگری است و هدف اختصاصی محصول یا دوره رشد نیست.")
        vpd = None
    humidity_action = next((a for a in expert["actions"] if a["code"] == "vpd_rh_correction"), None)
    lines.append(f"دمای هوای داخل گلخانه {_n(r.air_temp_c)} درجه سانتی‌گراد و رطوبت نسبی {_n(r.rh_percent)} درصد است.")
    for row, name, unit in ((air, "دمای هوا", "درجه سانتی‌گراد"), (rh, "رطوبت نسبی", "درصد")):
        if row is None:
            lines.append(f"برای تعیین محدوده مطلوب {name}، مرجع مستند محصول و دوره لازم است.")
            continue
        lo, hi = _n(row["min"]), _n(row["max"])
        if row is rh and physics.get("leaf_condensation_possible") is True:
            lines.append(f"محدوده مرجع رطوبت {lo} تا {hi} درصد است؛ به دلیل خطر شبنم، اصلاح رطوبت باید تابع دمای سطح برگ باشد؛ رطوبت‌زنی انجام نشود.")
        elif row is rh and expert.get("constraint_conflict"):
            lines.append("هدف رطوبت با محدودیت دمای برگ ناسازگار است؛ اصلاح آن باید با هدف VPD برگ سازگار باشد و پیش از تغییر رطوبت، شرایط برگ بررسی شود.")
        elif row is rh and vpd is not None and row["status"] != "within":
            direction = "پایین‌تر" if row["status"] == "below" else "بالاتر"
            lines.append(f"{name} {direction} از محدوده مرجع {lo} تا {hi} {unit} است؛ اصلاح آن باید با هدف VPD برگ سازگار باشد.")
        elif row["status"] == "below":
            lines.append(f"{name} پایین‌تر از محدوده مرجع است؛ به‌تدریج آن را حداقل به {lo} {unit} برسانید (محدوده {lo} تا {hi}).")
        elif row["status"] == "above":
            lines.append(f"{name} بالاتر از محدوده مرجع است؛ به‌تدریج آن را به حداکثر {hi} {unit} کاهش دهید (محدوده {lo} تا {hi}).")
        else:
            lines.append(f"{name} در محدوده مرجع {lo} تا {hi} {unit} قرار دارد؛ فعلاً اصلاح اجباری لازم نیست.")
    dew = physics["dewpoint_c"]
    lines.append(f"VPD هوای گلخانه برابر {_n(physics['air_vpd_kpa'])} کیلوپاسکال است.")
    lines.append(f"فشار بخار اشباع {_n(physics['saturation_vapor_pressure_kpa'])} و فشار بخار واقعی {_n(physics['actual_vapor_pressure_kpa'])} کیلوپاسکال است؛ رطوبت مطلق {_n(physics['absolute_humidity_g_m3'])} گرم بر متر مکعب است (FAO-56 و ASHRAE).")
    if physics["humidity_ratio_kg_kg_dry_air"] is None:
        lines.append("نسبت جرمی رطوبت بدون فشار جو معتبر تعیین نمی‌شود.")
    if dew is not None:
        lines.append(f"نقطه شبنم {_n(dew)} درجه سانتی‌گراد است؛ سطوحی که به این دما یا پایین‌تر برسند در معرض میعان هستند.")
    else:
        lines.append("در رطوبت صفر، نقطه شبنم متناهی در این مدل وجود ندارد.")
    if r.leaf_temp_c is None:
        lines.append("دمای برگ را اندازه بگیرید؛ بدون آن VPD برگ و خطر میعان برگ قابل تعیین نیست.")
    else:
        lines.append(f"دمای برگ {_n(r.leaf_temp_c)} درجه و VPD برگ {_n(physics['leaf_vpd_kpa'])} کیلوپاسکال است.")
        if dew is not None and r.leaf_temp_c <= dew:
            lines.append("اولویت فوری جلوگیری از شبنم روی برگ است: گردش هوای ملایم و مدیریت گرمایش و رطوبت را بررسی کنید؛ دمای برگ باید بالاتر از نقطه شبنم قرار گیرد.")
        elif dew is not None:
            lines.append(f"دمای برگ اکنون {_n(r.leaf_temp_c-dew)} درجه بالاتر از نقطه شبنم است؛ افت دمای برگ می‌تواند این حاشیه را کم کند.")
    if vpd is None:
        lines.append("برای VPD برگ محدوده هدف مستند تعیین نشده است؛ این عدد به‌تنهایی نشانه مطلوب یا نامطلوب بودن نیست.")
    else:
        status = {"below": "پایین‌تر از", "above": "بالاتر از", "within": "در"}[vpd["status"]]
        lines.append(f"VPD برگ {status} محدوده هدف مستند {_n(vpd['min'])} تا {_n(vpd['max'])} کیلوپاسکال است.")
    for action in expert["actions"]:
        if action["code"] == "vpd_rh_correction":
            lines.append(f"با ثابت ماندن دمای فعلی هوا و برگ، رطوبت نسبی را به حدود {_n(action['target'])} درصد برسانید تا به هدف مستند VPD نزدیک شوید.")
        elif action["code"] == "vpd_leaf_temperature_alternative":
            lines.append(f"اگر رطوبت و دمای هوا ثابت بمانند، دمای برگ نزدیک {_n(action['target'])} درجه به هدف VPD نزدیک‌تر است؛ این عدد تنظیم مستقیم بخاری نیست.")
    if humidity_action is not None and any(a["code"] == "vpd_leaf_temperature_alternative" for a in expert["actions"]):
        lines.append("تغییر رطوبت و تغییر دمای برگ دو راهکار مشروط و جایگزین‌اند، نه دو دستور مستقل برای اجرای هم‌زمان؛ پس از هر اصلاح، VPD را دوباره محاسبه کنید.")
    if expert["constraint_conflict"]:
        lines.append("هدف VPD و محدوده مرجع رطوبت هم‌زمان قابل دستیابی نیستند؛ پیش از تغییر اقلیم، هدف و اندازه‌گیری‌ها را بازبینی کنید.")
    delta = moisture["inside_minus_outside_kpa"]
    if r.outside_temp_c is not None and r.outside_rh_percent is not None:
        lines.append(f"هوای بیرون {_n(r.outside_temp_c)} درجه و رطوبت نسبی آن {_n(r.outside_rh_percent)} درصد است.")
    if r.wind_m_s is not None:
        lines.append("سرعت باد اندازه‌گیری‌شده صفر است." if r.wind_m_s == 0 else f"سرعت باد بیرون {_n(r.wind_m_s)} متر بر ثانیه است؛ جهت باد و محدودیت سازه را هنگام تنظیم دریچه‌ها در نظر بگیرید.")
    else:
        lines.append("سرعت باد اندازه‌گیری نشده؛ قبل از تغییر دریچه‌ها شرایط باد را بررسی کنید.")
    condensation = physics["leaf_condensation_possible"] is True
    if vpd is None:
        humid_high = (rh is not None and rh["status"] == "above") or condensation
        humid_low = rh is not None and rh["status"] == "below"
    else:
        humid_high = condensation or (humidity_action is not None and humidity_action["adjustment"] < 0)
        humid_low = humidity_action is not None and humidity_action["adjustment"] > 0
    hot = air is not None and air["status"] == "above"
    cold = air is not None and air["status"] == "below"
    if delta is None:
        lines.append("برای توصیه باز یا بسته کردن دریچه‌ها، دما و رطوبت معتبر بیرون را وارد کنید.")
    elif expert["constraint_conflict"] and not condensation:
        lines.append("به دلیل تعارض هدف VPD و رطوبت مرجع، تغییر تهویه را صرفاً بر مبنای رطوبت انجام ندهید؛ ابتدا دمای برگ، هدف و شرایط بیرون را بازبینی کنید.")
    elif delta > 0 and humid_high:
        lines.append("هوای بیرون بخار آب کمتری دارد. در صورت ایمن بودن باد و امکان حفظ دمای محصول، دریچه‌ها را تدریجی باز کنید و رطوبت و دمای برگ را دوباره بسنجید؛ اگر بیرون سرد است، نیاز به گرمایش را هم بررسی کنید.")
    elif delta <= 0 and humid_high:
        lines.append("هوای بیرون خشک‌تر نیست؛ افزایش تهویه به‌تنهایی رطوبت را کاهش نمی‌دهد. رطوبت‌زدایی و گردش هوا را بررسی کنید.")
    elif delta > 0 and humid_low:
        lines.append("هوای بیرون خشک‌تر است؛ از افزایش غیرضروری تهویه که رطوبت داخل را بیشتر کم می‌کند خودداری کنید، مگر برای رفع گرما یا نیاز تبادل هوا.")
    elif hot and r.outside_temp_c is not None and r.outside_temp_c < r.air_temp_c:
        lines.append("هوای بیرون خنک‌تر است؛ در صورت ایمن بودن باد و رطوبت، باز کردن تدریجی دریچه‌ها می‌تواند به کاهش گرما کمک کند.")
    elif cold and r.outside_temp_c is not None and r.outside_temp_c < r.air_temp_c:
        lines.append("هوای بیرون سردتر است؛ از تهویه اضافی که افت دما را تشدید می‌کند پرهیز کنید و گرمایش را بررسی کنید، اما تبادل ضروری هوا را قطع نکنید.")
    else:
        lines.append("برای تغییر دریچه‌ها، هم‌زمان اختلاف دما، بخار آب و باد را بررسی کنید؛ از یک اندازه‌گیری لحظه‌ای نمی‌توان درصد بازشدن دریچه را تعیین کرد.")
    for side, title in (("inside", "داخل"), ("outside", "بیرون")):
        point = light[side]
        value = point["ppfd_umol_m2_s"]
        if value is not None:
            method = "تخمین طیفی از لوکس" if point["method"] == "spectral_estimate" else "اندازه‌گیری مستقیم"
            lines.append(f"نور {title} {_n(value)} میکرومول فوتون بر متر مربع بر ثانیه است ({method}).")
    ratio = light["inside_outside_ppfd_ratio_percent"]
    if ratio is not None:
        lines.append(f"نسبت نور لحظه‌ای داخل به بیرون {_n(ratio)} درصد است؛ این نسبت با سایه، زاویه خورشید و شرایط اندازه‌گیری تغییر می‌کند.")
    if r.outside_radiation_w_m2 is not None:
        lines.append(f"تابش خورشیدی بیرون {_n(r.outside_radiation_w_m2)} وات بر متر مربع است؛ بار گرمایی واقعی به پوشش و سایه‌انداز هم وابسته است.")
    if r.co2_ppm == 0:
        lines.append("قرائت صفر دی‌اکسید کربن معتبر نیست؛ حسگر بررسی و کالیبره شود.")
    elif r.co2_ppm is not None:
        co2 = f"غلظت CO₂ داخل {_n(r.co2_ppm)} ppm است."
        if r.outside_co2_ppm is not None:
            co2 += f" غلظت بیرون {_n(r.outside_co2_ppm)} ppm است."
        lines.append(co2 + " هر تصمیم درباره غنی‌سازی CO₂ به هدف مستند، نور کافی، تهویه و ارزیابی ایمنی نیاز دارد.")
        review = expert.get("co2_enrichment_review")
        if review:
            messages = {
                "light_unknown": "نور فتوسنتزی داخل نامعلوم است؛ کمبود نسبت به هدف، مجوز افزایش CO₂ نیست. PPFD را اندازه بگیرید.",
                "no_measured_light": "PPFD در زمان اندازه‌گیری صفر است؛ غنی‌سازی CO₂ برای فتوسنتز در این وضعیت توصیه نمی‌شود.",
                "night_light_review": "دوره شب انتخاب شده است؛ برنامه نور مصنوعی و کفایت فتوسنتزی پیش از غنی‌سازی بررسی شود.",
                "ventilation_active": "تهویه فعال است؛ پیش از غنی‌سازی، اتلاف CO₂ و ضرورت تبادل هوا را بررسی کنید.",
                "verify_light_ventilation_and_safety": "مثبت بودن PPFD به تنهایی کفایت نور را اثبات نمی‌کند؛ نور، تهویه و ایمنی را پیش از هر اصلاح CO₂ بررسی کنید.",
            }
            message = messages.get(review["reason"])
            if review["reason"] == "invalid_sensor_reading":
                message = "سنسور دی اکسید کربن بررسی و کالیبره شود."
            if message:
                lines.append(message)
        row = rows.get("co2_ppm")
        if row is not None:
            status = {"below": "پایین‌تر از", "above": "بالاتر از", "within": "در"}[row["status"]]
            lines.append(f"غلظت CO₂ {status} محدوده مستند {_n(row['min'])} تا {_n(row['max'])} ppm است؛ این تشخیص فرمان تزریق نیست.")
        else:
            lines.append("بدون محدوده مستند CO₂، مقدار هدف یا دوز تزریق قابل تعیین نیست.")
    for key, title, unit in (("rootzone_temp_c", "دمای ریشه", "درجه سانتی‌گراد"), ("rootzone_vwc_percent", "رطوبت حجمی ریشه", "درصد")):
        value = getattr(r, key)
        if value is None:
            continue
        row = rows.get(key)
        if row:
            lines.append(f"{title} {_n(value)} {unit} است؛ محدوده مرجع {_n(row['min'])} تا {_n(row['max'])} {unit} است. " + ("در محدوده است." if row["status"] == "within" else "شرایط محیط ریشه را به‌تدریج به محدوده مرجع نزدیک کنید."))
        else:
            lines.append(f"{title} {_n(value)} {unit} است؛ بدون مرجع معتبر محصول و بستر، درباره کمبود یا بیش‌بود آن حکم قطعی ندهید.")
    lines.append("نور تجمعی روزانه از داده‌های نور در طول روز محاسبه می‌شود، نه از یک عدد لحظه‌ای. پس از هر تغییر، اندازه‌گیری را تکرار کنید.")
    return lines


