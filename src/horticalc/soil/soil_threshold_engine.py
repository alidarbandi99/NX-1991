"""Soil reference classification and reporting. No fertilizer dosing."""

import json
from pathlib import Path

from .soil_narrative import describe_parameter, describe_sample

BANK = json.loads(Path(__file__).with_name("soil_threshold_bank.json").read_text(encoding="utf-8"))
LABEL = {
    "low": "کمتر از حد بحرانی/مرجع",
    "marginal": "مرزی",
    "medium": "متوسط",
    "adequate": "در بازه کفایت",
    "at_or_above_critical": "در حد یا بالاتر از حد بحرانی کمبود (حد بالای کفایت تعیین نشده)",
    "high": "بالا / بیشبود نسبت به مرجع",
    "excessive": "بیشبود شدید نسبت به مرجع",
    "environmental_risk": "بیشبود و عبور از آستانه خطر زیست‌محیطی",
    "none": "بدون محدودیت در این راهنما",
    "moderate": "محدودیت خفیف تا متوسط",
    "severe": "محدودیت شدید",
    "restriction": "دارای محدودیت",
    "saline": "شور",
    "very_low": "خیلی پایین",
    "response_unlikely": "احتمال پاسخ به کود کم",
    "below_risk_screen": "زیر یا برابر حد هشدار؛ ایمنی قطعی نیست",
    "possible_toxicity": "خطر احتمالی سمیت",
    "above_sufficiency": "بالاتر از دامنه کفایت",
    "above_published_range": "بالاتر از دامنه منتشرشده",
    "very_high": "خیلی زیاد",
    "acidic": "اسیدی",
    "slightly_alkaline": "کمی قلیایی؛ در بازه مطلوب",
    "alkaline": "قلیایی",
    "lime_low": "آهک کم",
    "lime_medium": "آهک متوسط",
    "lime_high": "آهکی",
    "non_saline": "غیرشور",
    "slight_salinity": "اندکی شور",
    "moderate_salinity": "شور متوسط",
    "strong_salinity": "شور شدید",
    "extreme_salinity": "بسیار شور",
}


def classify(value, bands):
    for band in bands:
        limit = band["max"]
        if limit is None or value < limit or (band["inclusive"] and value == limit):
            return band["status"]
    raise ValueError("Invalid bands")


def band_text(bands):
    out = []
    lower = None
    prev_inclusive = False
    for band in bands:
        hi = band["max"]
        lower_label = "" if lower is None else ("بیشتر از " if prev_inclusive else "از ") + f"{lower:g}"
        h = "" if hi is None else ("تا و شامل " if band["inclusive"] else "کمتر از ") + f"{hi:g}"
        out.append(" ".join(x for x in (lower_label, h) if x) + " : " + LABEL[band["status"]])
        lower = hi
        prev_inclusive = band["inclusive"]
    return "؛ ".join(out)


def method_match(given, expected):
    return given == expected or (given == "ammonium_acetate_1n" and expected == "ammonium_acetate")


def soil_thresholds(rows, report):
    output = []
    crop = (report.get("crop") or "").strip().lower()
    cal = rows.get("TNV", {})
    calcareous = cal.get("method") == "back_titration" and cal.get("value", 0) > 0
    prof = report.get("profile")
    from .soil_expert_report import BANK as EXPERT_BANK
    from .soil_expert_report import measured_texture

    crop = EXPERT_BANK["aliases"].get(crop, crop)
    tex = measured_texture(rows)
    group = next((g for g, classes in BANK["texture_groups"].items() if tex in classes), None)
    for key, row in rows.items():
        rules = [r for r in BANK["soil_rules"] if r["key"] == key]
        if not rules:
            continue
        for r in rules:
            source = BANK["sources"][r["source"]]
            if r.get("crops") and crop not in r["crops"]:
                continue
            if r.get("texture_group") and r["texture_group"] != group:
                continue
            method_ok = method_match(row["method"], r["method"]) and row["unit"] == r["unit"]
            scope = r["scope"]
            if scope == "royan_report" and report.get("lab_reference_profile") != "royan_report_examples":
                continue
            # The laboratory baseline is shared by all users; match method and unit, not location.
            if scope in {"iran_lab_report", "royan_report"}:
                applicable = method_ok
            elif scope == "greenhouse_reference":
                applicable = method_ok and prof == "fao_mediterranean_greenhouse"
            elif scope == "greenhouse_texture":
                applicable = method_ok and prof == "fao_mediterranean_greenhouse" and group is not None
            elif scope == "iran_calcareous":
                applicable = method_ok and (calcareous or prof == "iran_calcareous_olsen")
            elif scope == "iran_calcareous_maize":
                applicable = method_ok and calcareous and crop in {"maize", "corn", "ذرت"}
            elif scope == "iran_nw_dryland_wheat":
                applicable = False  # region and rainfed condition not available; comparison only
            elif scope == "regional_screen":
                applicable = method_ok
            else:
                applicable = False
            status = classify(row["value"], r["bands"]) if method_ok else None
            conditional = (
                classify(row["value"], r["bands"]) if row["method"] == "unknown" and row["unit"] == r["unit"] else None
            )
            if not method_ok:
                # Conditional numeric comparison is intentionally not a diagnosis.
                applicability = "method_unconfirmed"
            elif applicable:
                applicability = "regional_screen" if scope == "regional_screen" else "reference_applied"
            else:
                applicability = "comparison_only"
            output.append(
                {
                    "rule_id": r["id"],
                    "key": key,
                    "value": row["value"],
                    "unit": row["unit"],
                    "method_required": r["method"],
                    "method_reported": row["method"],
                    "scope": scope,
                    "applicability": applicability,
                    "status": status,
                    "status_fa": LABEL[status] if status else "روش منطبق نیست؛ طبقه‌بندی انجام نشد",
                    "bands": r["bands"],
                    "ranges_fa": band_text(r["bands"]),
                    "critical": r.get("critical"),
                    "environmental_threshold": r.get("environmental_threshold"),
                    "toxicity_threshold": r["toxicity_threshold"],
                    "possible_toxicity_threshold": r.get("possible_toxicity_threshold"),
                    "potential_problem_above": r.get("potential_problem_above"),
                    "conditional_status": conditional,
                    "conditional_status_fa": LABEL.get(conditional),
                    "interpretation_kind": r.get("interpretation_kind", "nutrient_range"),
                    "toxicity_confirmed": False,
                    "source": source["url"],
                    "source_title": source["title"],
                    "source_location": source["location"],
                    "source_scope": source["scope"],
                }
            )
    if "Na" in rows:
        row = rows["Na"]
        src = BANK["sources"]["fao_gh"]
        output.append(
            {
                "rule_id": "fao_gh_Na_unresolved",
                "key": "Na",
                "value": row["value"],
                "unit": row["unit"],
                "method_required": "acetic_acid",
                "method_reported": row["method"],
                "scope": "greenhouse_reference",
                "applicability": "source_ambiguous",
                "status": None,
                "status_fa": "ردیف منبع مبهم؛ غیرفعال",
                "bands": [],
                "ranges_fa": "علامت چاپ‌شده >500؛ برای تشخیص یا افزودن سدیم استفاده نمی‌شود.",
                "critical": None,
                "environmental_threshold": None,
                "toxicity_threshold": None,
                "toxicity_confirmed": False,
                "source": src["url"],
                "source_title": src["title"],
                "source_location": src["location"],
                "source_scope": src["scope"],
            }
        )
    return output


def sodium_report(rows, metrics):
    rule = BANK["sodicity"]
    ec = rows.get("EC", {})
    e = ec.get("value") if ec.get("method") == "saturated_paste_extract_25c" else None
    sar = metrics.get("SAR_used")
    esp = metrics.get("ESP_used_percent")
    cls = metrics.get("salt_class", "unknown")
    result = {
        "classification": cls,
        "ec": e,
        "sar": sar,
        "esp": esp,
        "limits": {"ECe": rule["ec"], "SAR": rule["sar"], "ESP": rule["esp"]},
        "action_fa": rule["classification"][cls],
        "source": BANK["sources"][rule["source"]]["url"],
        "iran_evidence": [
            {"note": x["note"], "source": BANK["sources"][x["source"]]["url"]} for x in rule["iran_evidence"]
        ],
        "gypsum_dose": None,
    }
    if cls == "unknown":
        result["missing_fa"] = "SAR یا ESP معتبر و EC لازم است؛ از pH یا غلظت کل سدیم به تنهایی طبقه قطعی ساخته نمی‌شود."
    return result


def operational_assessment(rows, results):
    """Practical independent synthesis; never mixes extraction methods into one numeric scale."""
    groups = {
        "very_low": "low",
        "low": "low",
        "marginal": "borderline",
        "medium": "borderline",
        "adequate": "adequate",
        "at_or_above_critical": "adequate_or_higher",
        "response_unlikely": "adequate_or_higher",
        "high": "high",
        "excessive": "high",
        "environmental_risk": "high",
        "above_sufficiency": "high",
        "above_published_range": "high",
    }
    labels = {
        "low": "پایین؛ احتمال نیاز به اصلاح",
        "borderline": "مرزی؛ نیاز وابسته به محصول",
        "adequate": "مطلوب",
        "adequate_or_higher": "حد کمبود رد شده؛ کفایت بالاتر محتمل",
        "high": "بالا؛ افزایش تقویتی توصیه نمی‌شود",
        "unknown": "بدون حد منطبق",
    }
    output = []
    for k, row in rows.items():
        candidates = [
            r
            for r in results
            if r["key"] == k and r.get("interpretation_kind") not in ("relative_rating", "risk_screen")
        ]
        compatible = [r for r in candidates if r.get("status") in groups]
        applied = [r for r in compatible if r["applicability"] == "reference_applied"]
        regional = [r for r in compatible if r["applicability"] == "regional_screen"]
        # Keep all method-matched comparisons visible. Prefer crop-specific evidence to generic comparisons.
        # A critical-level-only source cannot rule out excess. Prefer an explicit
        # upper-range classification when no locally applicable source supplies one.
        upper = [r for r in compatible if groups[r["status"]] == "high"]
        lab = [r for r in applied if r["scope"] == "iran_lab_report"]
        pool = lab if lab else applied if applied else regional if regional else upper if upper else compatible
        ranked = sorted(
            pool,
            key=lambda r: (
                0
                if r in applied
                else 1
                if r["rule_id"].startswith("ucd_") and r.get("interpretation_kind") == "response_probability"
                else 2
                if r in regional
                else 3,
                0 if r["rule_id"].startswith("iran_") else 1,
            ),
        )
        chosen = ranked[0] if ranked else None
        mode = (
            "matched_reference"
            if chosen and chosen in applied
            else "method_matched_screen"
            if chosen
            else "unavailable"
        )
        status = chosen["status"] if chosen else None
        if chosen is None and row["method"] == "unknown":
            chosen = next(
                (r for r in candidates if r["rule_id"] == "fao_gh_" + k and r.get("conditional_status")), None
            )
            if chosen:
                status = chosen["conditional_status"]
                mode = "provisional_assumed_method"
        if chosen is None:
            continue
        normalized = groups.get(status, "unknown")
        comparisons = [
            {"rule_id": r["rule_id"], "status": r["status"], "source": r["source"], "source_title": r["source_title"]}
            for r in compatible
        ]
        contradictory = any(
            {groups[r["status"]], normalized} == {"low", "high"}
            or (groups[r["status"]] == "low" and normalized in {"adequate", "adequate_or_higher"})
            or (normalized == "low" and groups[r["status"]] in {"adequate", "adequate_or_higher"})
            for r in compatible
        )
        risks = [
            {
                "rule_id": r["rule_id"],
                "source": r["source"],
                "threshold": r.get("possible_toxicity_threshold"),
                "label_fa": r["status_fa"],
            }
            for r in results
            if r["key"] == k and r.get("status") == "possible_toxicity"
        ]
        context = (
            "روش نامشخص؛ غربالگری موقت با فرض روش فائو، نه نتیجه قطعی."
            if mode == "provisional_assumed_method"
            else "مرجع منطبق منتخب."
            if mode == "matched_reference"
            else "غربالگری عملیاتی با روش منطبق، خارج از کالیبراسیون محلی."
        )
        action = {
            "low": "نیاز به تأمین عنصر با توجه به محصول، شوری و برنامه تغذیه بررسی شود.",
            "borderline": "مصرف نگهدارنده یا تقویتی پس از بررسی نیاز محصول.",
            "adequate": "مصرف تقویتی بدون دلیل لازم نیست.",
            "adequate_or_higher": "افزایش غیرضروری توصیه نمی‌شود؛ حد بالای کفایت ممکن است مشخص نباشد.",
            "high": "از افزودن تقویتی عنصر خودداری و تداخل عناصر و شوری بررسی شود.",
        }.get(normalized, "مرجع تکمیلی لازم است.")
        output.append(
            {
                "key": k,
                "value": row["value"],
                "unit": row["unit"],
                "mode": mode,
                "status": normalized,
                "status_fa": labels[normalized],
                "context_fa": context,
                "action_fa": action,
                "selected_rule": chosen["rule_id"],
                "ranges_fa": chosen["ranges_fa"],
                "source": chosen["source"],
                "method_required": chosen["method_required"],
                "disagreement": contradictory,
                "comparisons": comparisons,
                "possible_toxicity_screens": risks,
            }
        )
    return output


def report_reference(relevant, row, op, key, royan):
    """Report-only numerical screening; do not certify an unrecorded method."""
    lab = [r for r in relevant if r["scope"] == "iran_lab_report"]
    preferred = [r for r in relevant if r["scope"] == "royan_report"] if royan else []
    if royan:
        preferred += [
            r
            for r in lab
            if r["rule_id"]
            in {
                "iran_lab_pH",
                "iran_lab_OC",
                "iran_lab_N_total",
                "iran_lab_P",
                "iran_lab_K",
                "iran_lab_Zn",
                "iran_lab_Fe",
                "iran_lab_Cu",
                "iran_lab_Mn",
                "iran_lab_TNV",
            }
        ]
    for rule in preferred:
        if rule["status"] is not None and rule["applicability"] == "reference_applied":
            return rule, False
        if row["method"] == "unknown" and rule.get("conditional_status"):
            return dict(rule, status=rule["conditional_status"]), True
    chosen = next((r for r in lab if r["status"] is not None and r["applicability"] == "reference_applied"), None)
    if not chosen and row["method"] != "unknown" and key in op and op[key]["mode"] != "provisional_assumed_method":
        chosen = next(
            (r for r in relevant if r["rule_id"] == op[key]["selected_rule"] and r["status"] is not None), None
        )
    return chosen, False


# One report presentation from the existing numeric classifier. No case-name rules.
def report_recommendations(output, nutrient_keys, royan):
    """Prioritize actual results; a high concentration is not proof of plant toxicity."""
    inactive = {"adequate", "measured", "unknown", "non_saline", "slightly_alkaline", "lime_low"}
    if not royan:
        return list(dict.fromkeys(x["action_fa"] for x in output if x["status"] not in inactive))
    excess = [x for x in output if x["key"] in nutrient_keys and x["status"] in {"high", "very_high"}]
    actions = [x["action_fa"] for x in output if x["key"] in {"EC", "pH", "TNV"} and x["status"] not in inactive]
    if excess:
        actions.append(
            "از مصرف تقویتی "
            + "، ".join(x["name_fa"] for x in excess)
            + " تا بررسی مجدد نیاز محصول خودداری شود؛ بیش‌بود خاک به تنهایی اثبات سمیت گیاه نیست."
        )
    for x in output:
        if x["key"] in {"EC", "pH", "TNV"} or x in excess or x["status"] in inactive:
            continue
        actions.append(x["name_fa"] + "؛ " + x["action_fa"])
    for x in output:
        if x["toxicity_risk"]:
            actions.append(x["name_fa"] + "؛ " + x["action_fa"])
    return list(dict.fromkeys(actions))


def laboratory_report(rows, results, operational, metrics, findings, names, report, metal_assessments):
    fa = {
        "low": "کمبود",
        "very_low": "خیلی کم",
        "adequate": "مطلوب",
        "high": "بیش‌بود",
        "very_high": "خیلی زیاد",
        "medium": "متوسط",
        "unknown": "روش آزمایش مشخص نیست",
        "acidic": "اسیدی",
        "slightly_alkaline": "کمی قلیایی (مطلوب)",
        "alkaline": "قلیایی",
        "lime_low": "آهک کم",
        "lime_medium": "آهک متوسط",
        "lime_high": "آهکی",
        "non_saline": "غیرشور",
        "slight_salinity": "اندکی شور",
        "moderate_salinity": "شور متوسط",
        "strong_salinity": "شور شدید",
        "extreme_salinity": "بسیار شور",
        "possible_toxicity": "خطر سمیت",
        "adequate_or_higher": "بالاتر از حد کمبود",
        "borderline": "مرزی",
        "measured": "ثبت شد",
    }
    en = {
        "low": "Low",
        "very_low": "Very low",
        "adequate": "Adequate",
        "high": "High",
        "very_high": "Very high",
        "medium": "Medium",
        "unknown": "Method not specified",
        "acidic": "Acidic",
        "slightly_alkaline": "Slightly alkaline (target range)",
        "alkaline": "Alkaline",
        "lime_low": "Low lime",
        "lime_medium": "Moderate lime",
        "lime_high": "Calcareous",
        "non_saline": "Non-saline",
        "slight_salinity": "Slightly saline",
        "moderate_salinity": "Moderately saline",
        "strong_salinity": "Strongly saline",
        "extreme_salinity": "Extremely saline",
        "possible_toxicity": "Toxicity risk",
        "adequate_or_higher": "At or above critical level",
        "borderline": "Marginal",
        "measured": "Recorded",
    }
    fa["saline"] = "شور"
    en["saline"] = "Saline"
    royan = report.get("lab_reference_profile") == "royan_report_examples"
    fa.update({"metal_above": "بالاتر از حد آلودگی", "metal_below": "در حد مجاز این شاخص"})
    en.update({"metal_above": "Above contamination limit", "metal_below": "Within this contamination limit"})
    low_advice = {
        "OC": (
            "کمپوست بالغ کم‌نمک و کود سبز برای افزایش ماده آلی؛ فسفر کمپوست کنترل شود.",
            "Build organic matter with mature low-salt compost and cover crops; check compost P.",
        ),
        "N_total": (
            "ذخیره نیتروژن کم است؛ کود نیتروژنی در چند نوبت متناسب با نیاز محصول مصرف شود.",
            "Low nitrogen reserve; split nitrogen applications according to crop demand.",
        ),
        "P": (
            "کود فسفاته متناسب با نیاز محصول در برنامه تغذیه لحاظ شود.",
            "Plan phosphorus fertilization for crop demand.",
        ),
        "K": (
            "تأمین پتاسیم متناسب با محصول و شوری؛ کوددهی تقسیط شود.",
            "Supply potassium according to crop and salinity; split applications.",
        ),
        "Fe": (
            "برای خاک قلیایی از فرم مناسب آهن مانند EDDHA در صورت نیاز گیاه استفاده شود.",
            "For alkaline soil, use suitable iron such as EDDHA when crop demand requires it.",
        ),
        "Zn": ("تأمین روی با فرم مناسب در برنامه تغذیه لحاظ شود.", "Plan suitable zinc supply."),
        "Cu": (
            "تأمین مس با دوز متناسب و کنترل تجمع انجام شود.",
            "Supply copper in appropriate amounts and avoid accumulation.",
        ),
        "Mn": ("تأمین منگنز و مدیریت pH منطقه ریشه انجام شود.", "Address manganese supply and root-zone pH."),
    }
    nutrient_keys = {"P", "K", "Fe", "Zn", "Cu", "Mn", "B", "Mo", "S", "Ca", "Mg", "N", "NO3_N", "NH4_N"}
    output = []
    op = {r["key"]: r for r in operational}
    for key, row in rows.items():
        relevant = [r for r in results if r["key"] == key]
        lab = [r for r in relevant if r["scope"] == "iran_lab_report"]
        chosen, assumed = report_reference(relevant, row, op, key, royan)
        status = (
            chosen["status"]
            if chosen
            else "unknown"
            if lab or key in nutrient_keys or row["method"] == "unknown"
            else "measured"
        )
        if status not in fa:
            status = op.get(key, {}).get("status", "measured")
        if royan and key in {"OC", "N_total"} and status == "very_low":
            status = "low"
        if royan and key in {"sand", "silt", "clay"} and row["method"] == "unknown":
            status = "measured"
        bounds = []
        if chosen:
            previous = None
            for b in chosen["bands"]:
                hi = b["max"]
                label = fa.get(b["status"], LABEL.get(b["status"], b["status"]))
                interval = (
                    f"کمتر از {hi:g}"
                    if previous is None and hi is not None
                    else f"بیشتر از {previous:g}"
                    if hi is None and previous is not None
                    else f"{previous:g}–{hi:g}"
                    if previous is not None
                    else "—"
                )
                bounds.append(
                    {
                        "interval": interval,
                        "status": b["status"],
                        "label_fa": label,
                        "upper": hi,
                        "inclusive": b["inclusive"],
                    }
                )
                previous = hi
        if status in {"low", "very_low"}:
            a = low_advice.get(
                key,
                (
                    "تأمین و نگهداری این شاخص در برنامه اصلاح خاک بررسی شود.",
                    "Review this indicator in the soil improvement plan.",
                ),
            )
        elif status in {"high", "very_high"} and key in nutrient_keys:
            a = (
                "مصرف تقویتی این عنصر متوقف شود؛ تعادل تغذیه و نیاز گیاه بررسی شود.",
                "Avoid supplemental applications of this nutrient; review crop demand and nutrient balance.",
            )
        elif key == "N_total" and status in {"adequate", "high"}:
            a = (
                "ذخیره نیتروژن مناسب یا زیاد است؛ مقدار نیتروژن قابل جذب از نیترات و آمونیوم تعیین شود.",
                "Nitrogen reserve is adequate or high; assess available nitrate and ammonium separately.",
            )
        elif key == "OC" and status in {"adequate", "high"}:
            a = (
                "ماده آلی حفظ شود؛ افزودن غیرضروری کمپوست و کود دامی انجام نشود.",
                "Maintain organic matter; avoid unnecessary compost or manure.",
            )
        elif status in {"saline", "moderate_salinity", "strong_salinity", "extreme_salinity"}:
            a = (
                "اولویت اصلاح شوری است؛ کیفیت آب، زهکشی و سدیم بررسی شود. آبشویی فقط با زهکشی مناسب و نبود خطر آلودگی.",
                "Prioritize salinity management; check irrigation water, drainage and sodium. Leach only with adequate drainage and no contamination risk.",
            )
        elif status == "slight_salinity":
            a = (
                "شوری برای محصول حساس محدودیت ایجاد می‌کند؛ شوری آب و منطقه ریشه کنترل شود.",
                "Monitor irrigation water and root-zone EC for salt-sensitive crops.",
            )
        elif status in {"alkaline", "lime_high", "lime_medium"}:
            a = (
                "قلیائیت آب و آهک بررسی شود؛ فرم مناسب ریزمغذی‌ها و مدیریت pH انتخاب شود.",
                "Check water alkalinity and lime; manage pH and select suitable micronutrient forms.",
            )
        elif status == "unknown":
            a = ("روش استخراج یا نوع آنالیز را وارد کنید.", "Enter the extraction or analysis method.")
        else:
            a = (
                (
                    "وضعیت فعلی حفظ شود؛ مصرف تقویتی بدون نیاز محصول انجام نشود.",
                    "Maintain current conditions; avoid unnecessary supplementation.",
                )
                if status == "adequate"
                else ("در برنامه مدیریت خاک لحاظ شود.", "Include in soil management.")
            )
        risk = [
            r
            for r in relevant
            if r.get("status") == "possible_toxicity" and r.get("possible_toxicity_threshold") is not None
        ]
        if risk:
            a = (
                "خطر سمیت؛ مصرف تقویتی متوقف و حساسیت محصول بررسی شود.",
                "Toxicity risk; stop supplemental application and check crop sensitivity.",
            )
        metal = metal_assessments.get(key)
        if metal:
            status = metal["status"]
            if metal["limit"] is not None:
                bounds = [
                    {
                        "interval": f"تا {metal['limit']:g}",
                        "status": "metal_below",
                        "label_fa": fa["metal_below"],
                        "upper": metal["limit"],
                        "inclusive": True,
                    },
                    {
                        "interval": f"بیشتر از {metal['limit']:g}",
                        "status": "metal_above",
                        "label_fa": fa["metal_above"],
                        "upper": None,
                        "inclusive": False,
                    },
                ]
            if status == "metal_above":
                a = (
                    "ارزیابی آلودگی و ایمنی محصول پیش از عرضه؛ بدون ارزیابی تخصصی آبشویی انجام نشود.",
                    "Assess contamination and food safety before marketing; do not leach without specialist evaluation.",
                )
            elif status == "metal_below":
                a = (
                    "در حد عددی این شاخص؛ سلامت محصول جداگانه ارزیابی شود.",
                    "Within this contamination limit; food safety is a separate assessment.",
                )
            else:
                a = ("pH، روش و گونه شیمیایی فلز را مشخص کنید.", "Specify pH, analytical method and metal species.")
        output.append(
            {
                "key": key,
                "name_fa": names[key],
                "value": row["value"],
                "unit": row["unit"],
                "method": row["method"],
                "status": status,
                "status_fa": fa.get(status, status),
                "status_en": en.get(status, status),
                "bands": bounds,
                "action_fa": a[0],
                "action_en": a[1],
                "toxicity_risk": bool(risk),
                "risk_limits": [r["possible_toxicity_threshold"] for r in risk],
                "toxicity_confirmed": False,
                "source": chosen["source"] if chosen else metal["source"] if metal else None,
                "method_assumed": assumed,
            }
        )
    groups = []
    for states, label in [
        ({"low", "very_low"}, "کمبود"),
        ({"adequate"}, "مطلوب"),
        ({"high", "very_high"}, "بیش‌بود یا مقدار زیاد"),
    ]:
        values = [
            x["name_fa"] for x in output if x["status"] in states and x["key"] in nutrient_keys | {"OC", "N_total"}
        ]
        if values:
            groups.append(label + ": " + "، ".join(values))
    for key in ("EC", "pH", "TNV"):
        item = next((x for x in output if x["key"] == key), None)
        if item:
            groups.insert(0, f"{item['name_fa']} {item['value']:g} {item['unit']}؛ {item['status_fa']}")
    texture_code = metrics.get("texture_usda")
    texture_assumed = False
    if (
        royan
        and not texture_code
        and all(k in rows and rows[k]["method"] in {"unknown", "hydrometer"} for k in ("sand", "silt", "clay"))
    ):
        from .soil_expert_report import texture_class

        texture_code = texture_class(*(rows[k]["value"] for k in ("sand", "silt", "clay")))
        texture_assumed = bool(texture_code)
    tex = {
        "sand": "شنی",
        "loamy_sand": "شنی لومی",
        "sandy_loam": "لوم شنی",
        "loam": "لومی",
        "silt_loam": "لوم سیلتی",
        "silt": "سیلتی",
        "sandy_clay_loam": "لوم رسی شنی",
        "clay_loam": "لوم رسی",
        "silty_clay_loam": "لوم رسی سیلتی",
        "sandy_clay": "رس شنی",
        "silty_clay": "رس سیلتی",
        "clay": "رسی",
    }.get(texture_code)
    if tex:
        groups.append(
            "بافت خاک: "
            + tex
            + (
                "؛ ظرفیت نگهداری آب و عناصر غذایی نسبتاً محدود است"
                if royan and texture_code in {"sand", "loamy_sand", "sandy_loam"}
                else ""
            )
        )
    metals_high = [x["name_fa"] for x in output if x["status"] == "metal_above"]
    if metals_high:
        groups.insert(0, "آلودگی: " + "، ".join(metals_high))
    actions = report_recommendations(output, nutrient_keys, royan)
    if texture_code in {"sand", "loamy_sand", "sandy_loam"}:
        actions.append("آبیاری و کوددهی در چند نوبت کوتاه‌تر برای کاهش آبشویی و حفظ رطوبت ریشه انجام شود.")
    if (
        metrics.get("crop_ece_threshold_ds_m") is not None
        and rows.get("EC", {}).get("method") == "saturated_paste_extract_25c"
        and rows["EC"]["value"] > metrics["crop_ece_threshold_ds_m"]
    ):
        actions.insert(
            0, f"شوری از آستانه محصول ({metrics['crop_ece_threshold_ds_m']:g} dS/m) بیشتر است؛ مدیریت شوری اولویت دارد."
        )
    summary = "؛ ".join(groups) + ("." if groups else "")
    if royan:
        for item in output:
            paragraph = describe_parameter(item)
            if paragraph:
                item["interpretation_fa"] = paragraph
        summary = describe_sample(output, texture_code, tex) or summary
    # Combined interpretation uses existing laboratory classifications only.
    states = {item["key"]: item["status"] for item in output}
    low = {"low", "very_low"}
    high = {"high", "very_high"}
    combined = []
    if states.get("pH") == "alkaline" and states.get("TNV") == "lime_high":
        combined.append("قلیایی بودن همراه با آهک زیاد، دسترسی ریشه به آهن، روی و منگنز را محدود می‌کند.")
        actions.append("در خاک آهکی، مدیریت موضعی محیط ریشه و انتخاب فرم مناسب ریزمغذی‌ها بر اسیدی کردن بی‌هدف کل خاک مقدم است.")
    if states.get("P") in high and states.get("Zn") in low:
        combined.append("بیش‌بود فسفر همراه با کمبود روی می‌تواند محدودیت تغذیه روی را تشدید کند.")
        actions.append("از مصرف تقویتی فسفر خودداری و تأمین روی متناسب با محصول بررسی شود.")
    if states.get("OC") in low and states.get("N_total") in low:
        combined.append("کربن آلی و ذخیره نیتروژن هر دو پایین هستند؛ ظرفیت تأمین تدریجی نیتروژن از ماده آلی محدود است.")
        actions.append("افزایش تدریجی ماده آلی با کمپوست بالغ کم‌نمک و مدیریت تقسیط نیتروژن در اولویت حاصلخیزی قرار گیرد.")
    if states.get("OC") in low and texture_code in {"sand", "loamy_sand", "sandy_loam"}:
        combined.append("بافت سبک همراه با کربن آلی کم، خطر آبشویی عناصر و نوسان رطوبت ریشه را افزایش می‌دهد.")
    if metrics.get("salt_class") in {"sodic", "saline_sodic"}:
        combined.append("سدیمی بودن خاک می‌تواند پراکندگی رس و کاهش نفوذ آب را ایجاد کند؛ کاهش نمک بدون مدیریت سدیم ممکن است ساختمان خاک را تضعیف کند.")
        actions.insert(0, "اصلاح سدیم و تأمین زهکشی مناسب پیش از آبشویی گسترده بررسی شود؛ مقدار اصلاح‌کننده از نیاز واقعی خاک تعیین شود.")
    # R2: interpret classified measurements without introducing new limits.
    if states.get("P") in high and states.get("Fe") in low:
        combined.append("فسفر زیاد همراه با آهن پایین است؛ اختلال تغذیه آهن محتمل است، اما این ترکیب به تنهایی علت کمبود را ثابت نمی‌کند.")
        actions.append("مصرف اضافی فسفر محدود و تأمین آهن متناسب با pH و نیاز محصول بررسی شود.")
    if states.get("K") in high and states.get("Mg") in low:
        combined.append("پتاسیم زیاد همراه با منیزیم پایین می‌تواند رقابت جذب کاتیونی را تشدید کند.")
        actions.append("مصرف تقویتی پتاسیم محدود و تأمین منیزیم متناسب با نیاز محصول اصلاح شود.")
    deficient_micro = [k for k in ("Fe", "Zn", "Mn") if states.get(k) in low]
    if states.get("pH") == "alkaline" and deficient_micro:
        combined.append("قلیائیت خاک همراه با کمبود " + "، ".join(names[k] for k in deficient_micro) + " با محدودیت دسترسی ریشه به ریزمغذی‌ها سازگار است.")
        actions.append("مدیریت pH محیط ریشه و فرم قابل جذب ریزمغذی‌های کمبوددار بر افزایش عمومی کود اولویت دارد.")
    if states.get("EC") in {"saline", "moderate_salinity", "strong_salinity", "extreme_salinity"} and any(states.get(k) in low for k in nutrient_keys):
        combined.append("شوری همراه با کمبود عناصر می‌تواند جذب آب و مواد غذایی را محدود کند؛ افزایش عمومی غلظت کود ممکن است تنش اسمزی را تشدید کند.")
        actions.insert(0, "مدیریت شوری و تأمین هدفمند عناصر کمبوددار با تقسیط مصرف در اولویت باشد.")
    if metrics.get("salt_class") in {"sodic", "saline_sodic"} and states.get("OC") in low:
        combined.append("سدیمی بودن همراه با کربن آلی پایین، بررسی پایداری خاکدانه و نفوذ آب را ضروری می‌کند؛ ماده آلی جایگزین تعیین نیاز اصلاح‌کننده سدیم نیست.")
        actions.append("کمپوست بالغ کم‌نمک و اصلاح سدیم بر اساس آزمون معتبر بررسی شوند؛ مقدار گچ بدون نیاز اصلاحی تعیین نشود.")
    if states.get("pH") == "alkaline" and states.get("P") in low and states.get("TNV") == "lime_high":
        combined.append("فسفر پایین در خاک آهکی قلیایی می‌تواند با تثبیت فسفر مرتبط باشد؛ روش آزمون و محل قرارگیری کود اهمیت دارد.")
        actions.append("تأمین موضعی فسفر متناسب با آزمون و محصول بررسی شود؛ از افزایش بی‌هدف فسفر کل خاک پرهیز شود.")
    if combined:
        summary += " تفسیر ترکیبی: " + " ".join(combined)
    return {
        "rows": output,
        "summary_fa": summary,
        "recommendations_fa": list(dict.fromkeys(actions)),
        "texture_fa": tex,
        "texture_code": texture_code,
        "texture_assumed": texture_assumed,
        "reference_convention": "royan_report_examples" if royan else None,
    }
