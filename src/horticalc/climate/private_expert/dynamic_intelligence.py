
"""Climate counterfactual and temporal intelligence."""
from math import exp, log, isfinite
from datetime import datetime

def valid(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and isfinite(x)

def saturation(t):
    return 0.6108 * exp(17.27*t/(t+237.3))

def physical_state(t, rh, leaf):
    if not all(valid(x) for x in (t,rh,leaf)):
        return None
    if not 0 <= rh <= 100:
        return None
    if not all(-50 <= x <= 80 for x in (t,leaf)):
        return None

    es = saturation(t)
    ea = es*rh/100
    dew = None

    if ea > 0:
        g = log(ea/0.6108)
        dew = 237.3*g/(17.27-g)

    return {
        "air_temp_c": t,
        "rh_percent": rh,
        "leaf_temp_c": leaf,
        "air_vpd_kpa": es-ea,
        "leaf_vpd_kpa": saturation(leaf)-ea,
        "actual_vapor_pressure_kpa": ea,
        "dewpoint_c": dew,
        "condensation_margin_c":
            leaf-dew if dew is not None else None,
        "condensation": ea >= saturation(leaf)
    }

def counterfactuals(result):
    r = result.get("reading") or {}
    t = r.get("air_temp_c")
    rh = r.get("rh_percent")
    leaf = r.get("leaf_temp_c")

    current = physical_state(t,rh,leaf)
    if current is None:
        return []

    ea = current["actual_vapor_pressure_kpa"]

    scenarios = [
        ("air_warming", "افزایش دمای هوا", 2,0,0,True),
        ("air_cooling", "کاهش دمای هوا", -2,0,0,True),
        ("humidity_reduction", "کاهش رطوبت نسبی",0,-10,0,False),
        ("humidity_increase", "افزایش رطوبت نسبی",0,10,0,False),
        ("leaf_warming", "افزایش دمای برگ",0,0,1,True),
        ("leaf_cooling", "کاهش دمای برگ",0,0,-1,True),
        ("combined_warming", "افزایش دمای هوا و برگ",2,0,1,True),
        ("combined_cooling", "کاهش دمای هوا و برگ",-2,0,-1,True)
    ]

    out = []

    for key,title,dt,dr,dl,fixed_vapor in scenarios:
        nt = t+dt
        nl = leaf+dl

        nr = 100*ea/saturation(nt) if fixed_vapor else rh+dr

        if not 0 <= nr <= 100:
            continue

        state = physical_state(nt,nr,nl)
        if state is None:
            continue

        delta = {
            k: state[k]-current[k]
            for k in (
                "air_vpd_kpa",
                "leaf_vpd_kpa",
                "dewpoint_c",
                "condensation_margin_c"
            )
            if valid(state[k]) and valid(current[k])
        }

        out.append({
            "key": key,
            "title_fa": title,
            "state": state,
            "change": delta,
            "assumption": (
                "constant_vapor_pressure"
                if fixed_vapor else "specified_relative_humidity"
            ),
            "semantics": "conditional_physical_scenario",
            "equipment_response_predicted": False,
            "plant_response_predicted": False,
            "automatic_execution": False
        })

    return out


def ventilation_analysis(result):
    r = result.get("reading") or {}

    t = r.get("air_temp_c")
    rh = r.get("rh_percent")
    ot = r.get("outside_temp_c")
    oh = r.get("outside_rh_percent")

    if not all(valid(x) for x in (t,rh,ot,oh)):
        return {"available": False}

    if not all(0 <= x <= 100 for x in (rh,oh)):
        return {"available": False}

    if not all(-50 <= x <= 80 for x in (t,ot)):
        return {"available": False}

    inside = saturation(t)*rh/100
    outside = saturation(ot)*oh/100

    return {
        "available": True,
        "inside_vapor_pressure": inside,
        "outside_vapor_pressure": outside,
        "vapor_pressure_difference": inside-outside,
        "temperature_difference": t-ot,
        "drying_potential": outside < inside,
        "cooling_potential": ot < t,
        "air_exchange_rate_known": False,
        "semantics": "directional_potential"
    }


def management_options(result):
    r = result.get("reading") or {}
    v = ventilation_analysis(result)

    options = [
        {
            "key": "ventilation",
            "title_fa": "تهویه",
            "benefits_fa": [],
            "risks_fa": [],
            "requirements_fa": [
                "بررسی باد، تجهیزات و ظرفیت تبادل هوا"
            ]
        },
        {
            "key": "heating",
            "title_fa": "گرمایش هماهنگ",
            "benefits_fa": [
                "امکان افزایش دمای سطوح سرد"
            ],
            "risks_fa": [
                "گرمایش به تنهایی بخار آب را از سالن خارج نمی‌کند",
                "احتمال افزایش تقاضای تبخیر"
            ],
            "requirements_fa": [
                "بررسی ظرفیت گرمایش و دمای برگ"
            ]
        },
        {
            "key": "shading",
            "title_fa": "سایه‌اندازی",
            "benefits_fa": [
                "امکان کاهش بار تابشی"
            ],
            "risks_fa": [
                "کاهش نور فتوسنتزی",
                "احتمال کاهش دمای برگ و حاشیه شبنم"
            ],
            "requirements_fa": [
                "بررسی نور، دمای برگ و نیاز نوری محصول"
            ]
        },
        {
            "key": "evaporative_cooling",
            "title_fa": "سرمایش تبخیری",
            "benefits_fa": [
                "امکان کاهش دمای هوا"
            ],
            "risks_fa": [
                "افزایش رطوبت هوا",
                "محدودیت عملکرد در هوای مرطوب"
            ],
            "requirements_fa": [
                "بررسی ظرفیت تبخیری و تجهیزات"
            ]
        },
        {
            "key": "dehumidification",
            "title_fa": "رطوبت‌زدایی",
            "benefits_fa": [
                "امکان کاهش فشار بخار آب"
            ],
            "risks_fa": [
                "احتمال افزایش VPD و مصرف انرژی"
            ],
            "requirements_fa": [
                "بررسی ظرفیت رطوبت‌زدایی"
            ]
        },
        {
            "key": "root_management",
            "title_fa": "مدیریت محیط ریشه",
            "benefits_fa": [
                "امکان بهبود شرایط جذب آب"
            ],
            "risks_fa": [
                "افزایش آبیاری بدون شناخت بستر ممکن است نامناسب باشد"
            ],
            "requirements_fa": [
                "نوع بستر، دمای ریشه، زهکشی و رطوبت معتبر"
            ]
        },
        {
            "key": "carbon_management",
            "title_fa": "مدیریت دی‌اکسید کربن",
            "benefits_fa": [
                "امکان رفع محدودیت تامین کربن در شرایط مناسب"
            ],
            "risks_fa": [
                "اتلاف CO2 در تهویه",
                "محدودیت ایمنی و سایر عوامل فتوسنتز"
            ],
            "requirements_fa": [
                "هدف مستند محصول، نور، تهویه و تجهیزات ایمنی"
            ]
        }
    ]

    vent = options[0]

    if v["available"]:
        if v["drying_potential"]:
            vent["benefits_fa"].append(
                "هوای بیرون پتانسیل دفع رطوبت دارد"
            )
        else:
            vent["risks_fa"].append(
                "اختلاف فشار بخار از دفع رطوبت حمایت نمی‌کند"
            )

        if v["cooling_potential"]:
            vent["benefits_fa"].append(
                "هوای بیرون پتانسیل سرمایش محسوس دارد"
            )
        else:
            vent["risks_fa"].append(
                "هوای بیرون خنک‌تر نیست"
            )
    else:
        vent["requirements_fa"].append(
            "دما و رطوبت داخل و بیرون"
        )

    for o in options:
        o["execution_authorized"] = False
        o["feasibility_confirmed"] = False
        o["semantics"] = "conditional_management_option"

    return options


def temporal_analysis(history):
    fields = (
        "air_temp_c","rh_percent","leaf_temp_c",
        "rootzone_temp_c","rootzone_vwc_percent",
        "co2_ppm","ppfd_umol_m2_s"
    )

    groups = {}

    for item in history or []:
        if not isinstance(item,dict):
            continue

        r = item.get("reading",item)

        try:
            ts = datetime.fromisoformat(
                r["timestamp"].replace("Z","+00:00")
            )
            if ts.utcoffset() is None:
                continue
        except (KeyError,ValueError,TypeError,AttributeError):
            continue

        zone = r.get("zone_id")
        if not zone:
            continue

        groups.setdefault(zone,{})[ts] = r

    output = []

    for zone, records in groups.items():
        ordered = sorted(records.items())

        for metric in fields:
            values = [
                (ts,r[metric]) for ts,r in ordered
                if valid(r.get(metric))
            ]

            if len(values) < 2:
                continue

            start,a = values[0]
            end,b = values[-1]
            hours = (end-start).total_seconds()/3600

            if hours <= 0:
                continue

            output.append({
                "zone_id": zone,
                "metric": metric,
                "samples": len(values),
                "elapsed_hours": hours,
                "first": a,
                "last": b,
                "minimum": min(v for _,v in values),
                "maximum": max(v for _,v in values),
                "net_change": b-a,
                "average_change_per_hour": (b-a)/hours,
                "direction": (
                    "rising" if b>a else
                    "falling" if b<a else "unchanged"
                ),
                "forecast": None,
                "continuous_exposure_proven": False
            })

    return output


def enrich_dynamic(result,report):
    report["physical_counterfactuals"] = counterfactuals(result)
    report["ventilation_intelligence"] = ventilation_analysis(result)
    report["management_options"] = management_options(result)

    report["observed_temporal_trends"] = list(report.get("temporal_analysis", []))

    report["temporal_status"] = (
        "observed_trends_available"
        if report["observed_temporal_trends"]
        else "insufficient_timestamped_history"
    )

    report["automatic_execution"] = False
    report["actuator_commands"] = []

    from .decision_intelligence import enrich_decisions
    return enrich_decisions(result,report)
