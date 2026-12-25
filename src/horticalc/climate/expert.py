"""Deterministic local expert system: measured inputs, numerical constraints, ranked actions."""
from .climate import _inverse_svp, _svp, actual_vapor_pressure_kpa
from .reference_bank import classify, reference_bank
from .joint_reasoning import joint_findings
from .specialist import specialist_analysis
from .hybrid_reasoning import analyze_hybrid

def _row(metric, value, limits, unit):
    nearest = min(max(value, limits["min"]), limits["max"])
    return {"metric":metric,"value":value,"min":limits["min"],"max":limits["max"],
            "unit":unit,"status":classify(value,limits),"target":nearest,
            "adjustment":nearest-value}


def _combined_analysis(reading, physics, rows, light=None):
    findings = []
    t = reading.air_temp_c
    rh = reading.rh_percent
    dew = physics.get("dewpoint_c")
    leaf = reading.leaf_temp_c
    root = reading.rootzone_temp_c

    if t is not None and rh is not None:
        if -40 <= t <= 70 and 0 <= rh <= 100:
            vpd = physics["air_vpd_kpa"]
            findings.append({
                "code": "air_vpd",
                "value": round(vpd, 3),
                "unit": "kPa",
                "interpretation_fa":
                    f"کسری فشار بخار هوا {vpd:.2f} کیلوپاسکال است."
            })

    if leaf is not None and dew is not None:
        margin = leaf - dew
        findings.append({
            "code": "condensation_margin",
            "value": round(margin, 2),
            "unit": "C",
            "interpretation_fa":
                f"اختلاف دمای برگ و نقطه شبنم {margin:.2f} درجه است.",
            "recommendation_fa":
                "شرایط مستعد تشکیل شبنم روی برگ است."
                if margin <= 0 else
                "دمای برگ بالاتر از نقطه شبنم است."
        })

    if root is not None:
        for row in rows:
            if row.get("metric") != "rootzone_temp_c":
                continue
            low = row.get("min")
            if isinstance(low, (int, float)) and root < low:
                findings.append({
                    "code": "cold_root_physiology",
                    "priority": 2,
                    "interpretation_fa":
                        "دمای پایین ریشه میتواند جذب آب و عناصر را محدود کند.",
                    "recommendation_fa":
                        f"دمای ریشه به تدریج به {low} درجه نزدیک شود.",
                    "adjustment_c": round(low-root, 2)
                })


    # EXPERT PHYSIOLOGY V2
    import math

    def valid(x):
        return isinstance(x,(int,float)) and math.isfinite(x)

    svp = _svp

    if valid(t) and valid(rh) and -40<=t<=70 and 0<=rh<=100:
        ea=svp(t)*rh/100

        if valid(leaf) and -40<=leaf<=70:
            lvpd=svp(leaf)-ea
            findings.append({
                "code":"leaf_vpd",
                "value":round(lvpd,3),
                "unit":"kPa",
                "interpretation_fa":
                    f"کسری فشار بخار برگ {lvpd:.2f} کیلوپاسکال است.",
                "recommendation_fa":
                    "شرایط سطح برگ مستعد چگالش است؛ گردش هوا و دمای برگ مدیریت شود."
                    if lvpd<=0 else
                    "این شاخص بیانگر نیروی محرک تبخیر آب از برگ است."
            })

        ot=getattr(reading,"outside_temp_c",None)
        oh=getattr(reading,"outside_rh_percent",None)

        if valid(ot) and valid(oh) and -40<=ot<=70 and 0<=oh<=100:
            diff=ea-svp(ot)*oh/100
            if diff>0:
                findings.append({
                    "code":"ventilation_drying",
                    "value":round(diff,3),
                    "unit":"kPa",
                    "interpretation_fa":
                        "فشار بخار آب بیرون کمتر از داخل است؛ تهویه موجب خروج رطوبت میشود.",
                    "recommendation_fa":
                        "تهویه تدریجی همراه با حفظ دمای مطلوب محصول انجام شود."
                        if ot<t else
                        "تهویه متناسب با دما و نیاز رطوبتی محصول تنظیم شود."
                })

    li=getattr(reading,"illuminance_lux",None)
    lo=getattr(reading,"outside_illuminance_lux",None)

    if valid(li) and valid(lo) and lo>0 and li>=0:
        ratio=100*li/lo
        findings.append({
            "code":"light_ratio",
            "value":round(ratio,2),
            "unit":"percent",
            "interpretation_fa":
                f"نسبت روشنایی داخل به بیرون {ratio:.1f} درصد است.",
            "recommendation_fa":
                "وضعیت پوشش، پرده سایه انداز و محل حسگرهای نور در ارزیابی این نسبت لحاظ شود."
        })


    # EXPERT DECISION V3
    indexed = {
        item["code"]: item for item in findings
    }

    air = indexed.get("air_vpd")
    leaf_item = indexed.get("leaf_vpd")
    cold = indexed.get("cold_root_physiology")
    margin = indexed.get("condensation_margin")

    if air and cold and physics.get("leaf_vpd_kpa") is not None and physics["leaf_vpd_kpa"] > 0:
        findings.append({
            "code":"root_air_interaction",
            "priority":2,
            "interpretation_fa":
                "دمای پایین ریشه در کنار تبخیر آب از برگ میتواند تعادل جذب و تعرق را مختل کند.",
            "recommendation_fa":
                "ابتدا شرایط حرارتی ریشه اصلاح شود. افزایش آبیاری صرفا بر اساس VPD انجام نشود."
        })

    if physics.get("leaf_condensation_possible") is True:
        findings.append({
            "code":"condensation_management",
            "priority":1,
            "interpretation_fa":
                "دمای برگ به نقطه شبنم رسیده یا از آن کمتر شده است؛ شرایط برای خیس شدن برگ فراهم است.",
            "recommendation_fa":
                "گردش هوا و گرمایش ملایم برای افزایش دمای سطح برگ تنظیم شود. رطوبت زنی متوقف شود."
        })

    if air and leaf_item:
        difference=air["value"]-leaf_item["value"]
        findings.append({
            "code":"leaf_air_interaction",
            "priority":3,
            "value":round(difference,3),
            "interpretation_fa":
                f"اختلاف VPD هوا و برگ {difference:.2f} کیلوپاسکال است.",
            "recommendation_fa":
                "برای مدیریت تعرق، VPD برگ در کنار VPD هوا ارزیابی شود."
        })

    for item in findings:
        if item["code"]=="ventilation_drying":
            item["recommendation_fa"]=(
                "تهویه در صورت نیاز به کاهش رطوبت انجام شود؛ "
                "در هوای سرد، حفظ دمای محصول و جلوگیری از "
                "افزایش بیش از حد کسری فشار بخار ضروری است."
            )

    findings.sort(key=lambda item:item.get("priority",4))


    # EXPERT TARGET RH V4
    if valid(t) and valid(rh) and -40<=t<=70 and 0<=rh<=100:
        for row in rows:
            metric=str(row.get("metric","")).lower()
            if metric not in ("vpd","vpd_kpa","air_vpd","air_vpd_kpa"):
                continue

            low=row.get("min")
            high=row.get("max")

            if not (valid(low) and valid(high)):
                continue
            if not 0<=low<=high:
                continue

            es=svp(t)
            current=es*(1-rh/100)
            target=min(max(current,low),high)
            target_rh=100*(1-target/es)

            if not 0<=target_rh<=100:
                continue

            if valid(leaf) and -40<=leaf<=70:
                if es*target_rh/100>=svp(leaf):
                    continue

            delta=target_rh-rh

            if abs(delta)>0.1:
                action="افزایش" if delta>0 else "کاهش"
                findings.append({
                    "code":"vpd_humidity_adjustment",
                    "priority":2,
                    "value":round(target_rh,2),
                    "unit":"percent",
                    "interpretation_fa":
                        f"VPD هوا {current:.2f} و محدوده مرجع {low:.2f} تا {high:.2f} کیلوپاسکال است.",
                    "recommendation_fa":
                        f"در دمای ثابت، رطوبت نسبی به تدریج {action} یابد و به {target_rh:.1f} درصد نزدیک شود."
                })
            else:
                findings.append({
                    "code":"vpd_optimal",
                    "priority":4,
                    "interpretation_fa":
                        "VPD هوا در محدوده مرجع انتخاب شده قرار دارد."
                })
            break

    # Joint root water supply and atmospheric demand, using existing references.
    by_metric = {row["metric"]: row for row in rows}
    moisture = by_metric.get("rootzone_vwc_percent")
    leaf_range = by_metric.get("leaf_vpd_kpa")
    if leaf_range and leaf_range.get("screening_only"):
        leaf_range = None
    if moisture and leaf_range and moisture["status"] == "below" and leaf_range["status"] == "above":
        findings.append({"code": "root_water_demand", "priority": 1,
            "interpretation_fa": "رطوبت بستر کمتر از مرجع و VPD برگ بالاتر از هدف است؛ عرضه آب با تقاضای تعرق متناسب نیست.",
            "recommendation_fa": f"رطوبت بستر به تدریج به حداقل {moisture['min']:.1f} درصد نزدیک شود و همزمان VPD برگ اصلاح شود."})
    if moisture and moisture["status"] == "above" and cold:
        findings.append({"code": "cold_wet_root", "priority": 1,
            "interpretation_fa": "بستر سرد و بیش از محدوده مرجع مرطوب است؛ خطر محدودیت اکسیژن و جذب ریشه افزایش می‌یابد.",
            "recommendation_fa": f"زهکشی و فاصله آبیاری اصلاح شود تا رطوبت به حداکثر {moisture['max']:.1f} درصد نزدیک شود؛ دمای ریشه نیز اصلاح شود."})
    if leaf_range and leaf_range["status"] == "above" and cold:
        findings.append({"code": "cold_root_high_leaf_demand", "priority": 1,
            "interpretation_fa": "VPD برگ بالاتر از هدف و دمای ریشه پایین‌تر از مرجع است؛ احتمال محدودیت تامین آب برگ افزایش می‌یابد.",
            "recommendation_fa": "اصلاح دمای ریشه و کاهش تقاضای تعرق بر افزایش غلظت کود اولویت دارد."})
    ppfd = (light or {}).get("inside", {}).get("ppfd_umol_m2_s", reading.ppfd_umol_m2_s)
    if ppfd is not None and ppfd == 0:
        findings.append({"code": "dark_physiology", "priority": 3,
            "interpretation_fa": "نور فتوسنتزی لحظه‌ای صفر است؛ فتوسنتز نوری برقرار نیست.",
            "recommendation_fa": "غنی‌سازی CO₂ برای فتوسنتز در تاریکی انجام نشود؛ دمای برگ و خطر شبنم پایش شود."})
    if reading.period == "night" and ppfd is not None and ppfd > 0:
        findings.append({"code": "night_light_review", "priority": 3,
            "interpretation_fa": "در دوره شب انتخابی نور فتوسنتزی ثبت شده است.",
            "recommendation_fa": "برنامه نور مصنوعی و دوره واقعی روشنایی بررسی شود؛ مثبت بودن نور به تنهایی کفایت فتوسنتزی را ثابت نمی‌کند."})
    if physics.get("leaf_condensation_possible") is True and reading.period == "night":
        findings.append({"code": "night_condensation", "priority": 1,
            "interpretation_fa": "در دوره شب دمای برگ به نقطه شبنم رسیده است.",
            "recommendation_fa": "گردش هوا و حفظ دمای سطح برگ بر افزایش رطوبت اولویت دارد؛ اثر پرده حرارتی و تهویه بررسی شود."})
    if ppfd is not None and ppfd > 0 and leaf_range and leaf_range["status"] == "above":
        findings.append({"code": "light_leaf_demand", "priority": 2,
            "interpretation_fa": "همزمان با وجود نور، VPD برگ بالاتر از مرجع است؛ احتمال محدودیت روزنه‌ای وجود دارد.",
            "recommendation_fa": "پیش از افزایش نور یا CO₂، وضعیت آب ریشه و VPD برگ اصلاح و دوباره اندازه‌گیری شود."})
    if moisture and moisture["status"] == "above" and leaf_range and leaf_range["status"] == "above":
        findings.append({"code": "wet_root_high_leaf_demand", "priority": 1,
            "interpretation_fa": "رطوبت بستر و VPD برگ هر دو بالاتر از مرجع هستند؛ افزایش آبیاری بدون بررسی عملکرد ریشه مناسب نیست.",
            "recommendation_fa": "زهکشی، اکسیژن ریشه و صحت حسگر بررسی شود؛ همزمان تقاضای تعرق با مدیریت اقلیم کاهش یابد."})
    if leaf is not None and dew is not None and leaf <= dew and moisture and moisture["status"] == "above":
        findings.append({"code": "wet_root_condensation", "priority": 1,
            "interpretation_fa": "رطوبت بالای بستر با خطر چگالش برگ همراه است.",
            "recommendation_fa": "گردش هوا، دمای برگ و زهکشی بررسی شوند؛ افزایش رطوبت هوا یا آبیاری صرفاً برای اصلاح یک شاخص انجام نشود."})
    if moisture and moisture["status"] == "below" and cold:
        findings.append({"code":"cold_dry_root", "priority":2,
            "interpretation_fa":"بستر سرد و کم‌رطوبت است؛ هر دو عامل ممکن است عرضه آب را محدود کنند.",
            "recommendation_fa":"صحت حسگر، رطوبت بستر و دمای ریشه را بررسی کنید؛ اصلاح تدریجی بدون اشباع بستر انجام شود."})
    if reading.co2_ppm is not None and reading.co2_ppm > 0 and reading.ventilation_on is True:
        findings.append({"code":"co2_ventilation_review", "priority":3,
            "interpretation_fa":"تهویه فعال است و غلظت CO₂ اندازه‌گیری شده است.",
            "recommendation_fa":"پیش از غنی‌سازی، اتلاف CO₂، نور و ایمنی را بررسی کنید؛ از این داده دوز تزریق تعیین نمی‌شود."})
    findings.sort(key=lambda item:item.get("priority",4))
    return findings

def diagnose(reading, physics, target_rh, *, light=None):
    rows = []
    actions = []
    required = []
    conflict = False
    bank = reference_bank()
    co2_enrichment_review = None
    limits = bank["greenhouse_climate_profiles"].get(reading.crop)
    for key, unit, bank_key in (("air_temp_c","°C",(reading.period or "day")+"_air_temp_c"),("rh_percent","%","rh_percent")):
        supplied = (reading.reference_limits or {}).get(key)
        bound = supplied.model_dump() if supplied is not None else (limits or {}).get(bank_key)
        if bound is not None:
            row = _row(key, getattr(reading,key), bound, unit)
            row["reference"] = bound.get("reference") or (limits or {}).get("source")
            row["reference_scope"] = "User calibration or documented range" if supplied is not None else (limits or {}).get("scope")
            rows.append(row)
    if physics["leaf_condensation_possible"]:
        actions.append({"priority":1,"code":"avoid_condensation","metric":"leaf_temp_c",
                        "current":reading.leaf_temp_c,"target":physics["dewpoint_c"],
                        "relation":"greater_than","unit":"°C"})
    if reading.leaf_temp_c is None:
        required.append("leaf_temp_c")
    vpd_limits = None
    general = bank.get("general_greenhouse_leaf_vpd")
    if reading.leaf_vpd_target_min_kpa is None and reading.leaf_temp_c is not None and reading.crop in bank["greenhouse_climate_profiles"] and general:
        screening = _row("leaf_vpd_kpa", physics["leaf_vpd_kpa"], general, "kPa")
        screening.update(reference=general["source"], reference_scope=general["scope"], screening_only=True)
        rows.append(screening)
    if reading.leaf_vpd_target_min_kpa is not None:
        vpd_limits = {"min":reading.leaf_vpd_target_min_kpa,"max":reading.leaf_vpd_target_max_kpa}
        vpd = _row("leaf_vpd_kpa",physics["leaf_vpd_kpa"],vpd_limits,"kPa")
        vpd["reference"] = reading.leaf_vpd_target_reference
        rows.append(vpd)
        if target_rh is not None:
            lo,hi = target_rh["min_percent"],target_rh["max_percent"]
            rh_bound = next((row for row in rows if row["metric"]=="rh_percent"),None)
            if rh_bound is not None:
                lo=max(lo,rh_bound["min"])
                hi=min(hi,rh_bound["max"])
            if lo<=hi:
                rh_row=_row("rh_percent",reading.rh_percent,{"min":lo,"max":hi},"%")
                if rh_row["adjustment"]:
                    actions.append({"priority":2,"code":"vpd_rh_correction","metric":"rh_percent",
                                    "current":reading.rh_percent,"target":rh_row["target"],
                                    "adjustment":rh_row["adjustment"],"min":lo,"max":hi,"unit":"%",
                                    "holds":"air_and_leaf_temperature"})
            else:
                conflict=True
        else:
            conflict=True
        if conflict or vpd["status"]!="within":
            # Leaf temperature alternative at fixed air temperature and RH; not an air heater setpoint.
            vapor = actual_vapor_pressure_kpa(reading.air_temp_c, reading.rh_percent)
            lo=_inverse_svp(vapor+vpd_limits["min"]) if vapor+vpd_limits["min"]>0 else None
            hi=_inverse_svp(vapor+vpd_limits["max"])
            if lo is not None and -40<=lo<=hi<=70:
                row=_row("leaf_temp_c",reading.leaf_temp_c,{"min":lo,"max":hi},"°C")
                if row["adjustment"]:
                    actions.append({"priority":3,"code":"vpd_leaf_temperature_alternative","metric":"leaf_temp_c",
                                    "current":row["value"],"target":row["target"],"adjustment":row["adjustment"],
                                    "min":lo,"max":hi,"unit":"°C","holds":"air_temperature_and_rh"})
    missing_limits = []
    root_profiles = bank.get("rootzone_temperature_profiles", {})
    for key, unit in (("rootzone_temp_c", "°C"), ("rootzone_vwc_percent", "%"), ("co2_ppm", "ppm")):
        value = getattr(reading, key)
        if value is None:
            continue
        if key == "co2_ppm" and value <= 0:
            co2_enrichment_review = {
                "reason": "invalid_sensor_reading",
                "measured_ppm": value,
                "recommendation_fa": "سنسور دی‌اکسید کربن بررسی و کالیبره شود."
            }
            continue
        supplied = (reading.reference_limits or {}).get(key)
        limits = supplied.model_dump() if supplied is not None else root_profiles.get(reading.crop) if key == "rootzone_temp_c" else None
        if key == "rootzone_vwc_percent" and not reading.rootzone_substrate:
            limits = None
        if limits is None:
            missing_limits.append(key)
            continue
        row = _row(key, value, limits, unit)
        row["reference"] = limits.get("reference", limits.get("source"))
        rows.append(row)
        if key == "co2_ppm" and row["status"] == "below":
            # The reference range is still reported; a low CO2 measurement is not a dosing request.
            ppfd = (light or {}).get("inside", {}).get("ppfd_umol_m2_s", reading.ppfd_umol_m2_s)
            reason = ("light_unknown" if ppfd is None else "no_measured_light" if ppfd == 0
                      else "night_light_review" if reading.period == "night"
                      else "ventilation_active" if reading.ventilation_on is True
                      else "verify_light_ventilation_and_safety")
            co2_enrichment_review = {
                "reason": reason, "ppfd_umol_m2_s": ppfd,
                "ventilation_on": reading.ventilation_on,
                "reference": "https://www.ontario.ca/page/supplemental-carbon-dioxide-greenhouses",
            }
            # Never suggest a numerical increase without confirmed photosynthetic light/ventilation.
            continue
        if row["adjustment"]:
            actions.append({"priority":5,"code":"review_documented_range","metric":key,
                            "current":value,"target":row["target"],"adjustment":row["adjustment"],
                            "min":row["min"],"max":row["max"],"unit":unit,"reference":row["reference"]})
    for row in rows:
        if row["metric"] not in ("air_temp_c", "rh_percent") or not row["adjustment"]:
            continue
        if row["metric"]=="rh_percent" and (vpd_limits is not None or physics.get("leaf_condensation_possible") is True):
            # Do not issue mutually incompatible humidity advice.
            continue
        actions.append({"priority":4,"code":"crop_range_correction","metric":row["metric"],
                        "current":row["value"],"target":row["target"],"adjustment":row["adjustment"],
                        "min":row["min"],"max":row["max"],"unit":row["unit"]})
    required_context = []
    if reading.crop is None:
        required_context.extend(["crop", "period"])
    elif reading.crop not in bank["greenhouse_climate_profiles"] and reading.crop not in bank.get("field_profiles", {}):
        required_context.append("crop")
    if vpd_limits is None:
        required_context.append("leaf_vpd_target")
    # Condensation takes precedence over any recommendation to add humidity.
    if physics.get("leaf_condensation_possible") is True:
        actions = [a for a in actions if not (a.get("metric") == "rh_percent" and a.get("adjustment", 0) > 0)]
    combined = _combined_analysis(reading, physics, rows, light)
    extra, ceiling = joint_findings(reading, physics, rows, light)
    combined.extend(extra)
    if ceiling is not None:
        unsafe = [a for a in actions if a.get("metric") == "rh_percent" and a.get("adjustment", 0) > 0 and a.get("target", 0) >= ceiling]
        if unsafe:
            conflict = True
            actions = [a for a in actions if a not in unsafe]
            combined.append({"code":"humidity_target_conflict", "priority":1, "interpretation_fa":"هدف رطوبت با آستانه میعان برگ ناسازگار است.", "recommendation_fa":"هدف رطوبت بدون اصلاح دمای برگ اجرا نشود."})
    specialist_findings, specialist_evidence = specialist_analysis(reading, physics, rows, light)
    combined.extend(specialist_findings)
    hybrid_findings, actions, hybrid = analyze_hybrid(reading, rows, light, actions)
    combined.extend(hybrid_findings)
    conflict = conflict or bool(hybrid["suppressed_actions"])
    combined.sort(key=lambda x:x.get("priority",4))
    by={x["metric"]:x for x in rows}
    def state(k,s): return None if k not in by else by[k]["status"]==s

    from .private_expert.uncertainty import vpd_sensor_bounds
    errors = reading.sensor_error_bounds or {}
    sensor_bounds = vpd_sensor_bounds(
        reading.air_temp_c,
        reading.rh_percent,
        reading.leaf_temp_c,
        errors.get("air_temp_c"),
        errors.get("rh_percent"),
        errors.get("leaf_temp_c")
    )
    sensor_status = (
        sensor_bounds["condensation_status"]
        if sensor_bounds else "unknown"
    )
    if sensor_status in (
        "uncertain_boundary",
        "within_condensation_domain"
    ):
        before = len(actions)
        actions = [
            a for a in actions
            if not (
                a.get("metric") == "rh_percent"
                and a.get("adjustment", 0) > 0
            )
        ]
        conflict = conflict or len(actions) < before

    effective_ppfd = (light or {}).get(
        "inside", {}
    ).get("ppfd_umol_m2_s")

    if effective_ppfd is None:
        effective_ppfd = reading.ppfd_umol_m2_s

    from .climate import vapor_pressure_deficits

    ot = reading.outside_temp_c
    oh = reading.outside_rh_percent

    outside_drier = None
    outside_not_drier = None

    if ot is not None and oh is not None:
        ei = vapor_pressure_deficits(
            reading.air_temp_c,
            reading.rh_percent
        )[0]

        eo = vapor_pressure_deficits(ot, oh)[0]

        outside_drier = eo < ei
        outside_not_drier = eo >= ei

    outside_colder = (
        None if ot is None else
        ot < reading.air_temp_c
    )

    outside_hotter = (
        None if ot is None else
        ot > reading.air_temp_c
    )

    private=run_private({
        "air_temperature_high":state("air_temp_c","above"),
        "air_temperature_low":state("air_temp_c","below"),
        "humidity_high":state("rh_percent","above"),
        "humidity_low":state("rh_percent","below"),
        "outside_drier":outside_drier,"outside_not_drier":outside_not_drier,"outside_colder":outside_colder,"outside_hotter":outside_hotter,"co2_below_outside":(None if reading.co2_ppm is None or reading.outside_co2_ppm is None else reading.co2_ppm < reading.outside_co2_ppm),"condensation_uncertain":(None if sensor_status=="unknown" else sensor_status=="uncertain_boundary"),"condensation_robust":(None if sensor_status=="unknown" else sensor_status=="within_condensation_domain"),"cold_root":state("rootzone_temp_c","below"),"high_demand":state("leaf_vpd_kpa","above"),"wet_root":state("rootzone_vwc_percent","above"),"dry_root":state("rootzone_vwc_percent","below"),"condensation":physics.get("leaf_condensation_possible"),"light_present":(None if effective_ppfd is None else effective_ppfd > 0)}, {k:v["value"] for k,v in by.items()}, reading.sensor_error_bounds)

    from .private_expert.fuzzy import climate_membership

    fuzzy_metrics = {}

    for row in rows:
        metric = row["metric"]
        value = row.get("value")
        lower = row.get("min")
        upper = row.get("max")

        if None in (value, lower, upper):
            continue

        if upper <= lower:
            continue

        width = (upper-lower)*0.10
        bounds = None

        if metric == "leaf_vpd_kpa" and sensor_bounds:
            bounds = sensor_bounds.get("leaf_vpd_kpa")

        elif metric in errors:
            error = errors[metric]
            bounds = value-error, value+error

            if metric == "rh_percent":
                bounds = max(0,bounds[0]), min(100,bounds[1])

        result = climate_membership(
            value, lower, upper,
            width, width, bounds
        )

        result["metric"] = metric
        result["reference"] = row.get("reference")
        result["transition_width"] = width
        result["transition_fraction"] = 0.10
        result["decision_authority"] = False

        from .private_expert.deviation import climate_deviation
        result["deviation"] = climate_deviation(
            value, lower, upper
        )
        fuzzy_metrics[metric] = result

    from .private_expert.severity import apply_severity
    private['decision'] = apply_severity(private['decision'], fuzzy_metrics, private['facts'])
    return {"private_fuzzy_metrics":fuzzy_metrics,"sensor_vpd_bounds":sensor_bounds,"sensor_condensation_status":sensor_status,"private_expert":private,"kind":"offline_rule_based_expert_system","bank_version":bank["version"],
            "co2_enrichment_review":co2_enrichment_review,
            "combined_analysis":combined,
            "specialist_evidence":specialist_evidence,
            "hybrid_reasoning":hybrid,
            "crop":reading.crop,"period":reading.period,"diagnoses":rows,
            "actions":sorted(actions,key=lambda a:a["priority"]),
            "required_measurements":required,"required_context":required_context,"missing_documented_ranges":missing_limits,"constraint_conflict":conflict,
            "automatic_actuator_commands":[]}

from .private_expert import run as run_private
