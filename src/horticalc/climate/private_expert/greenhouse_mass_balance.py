"""Private greenhouse carbon and vapor mass balance.

Well-mixed fixed-volume compartment.
Fixed temperature during prediction.
No automatic equipment control.
"""

from math import exp, expm1, isfinite

R = 8.314462618
MW = 0.01801528
MCO2 = 0.0440095

REFERENCES = [
    "Bot (1983). Greenhouse climate: from physical processes to a dynamic model.",
    "Stanghellini (1987). Transpiration of greenhouse crops: an aid to climate management.",
    "Monteith and Unsworth. Principles of Environmental Physics.",
    "Jones. Plants and Microclimate.",
]

def num(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def es(t):
    return 0.6108*exp(17.27*t/(t+237.3))

def vapor_density(t,rh):
    if not all(num(x) for x in (t,rh)):
        return None

    if not -40<=t<=70 or not 0<=rh<=100:
        return None

    return (
        es(t)*1000*rh/100
        *MW/(R*(t+273.15))
    )

def co2_density(ppm,t,p):
    if not all(num(x) for x in (ppm,t,p)):
        return None

    if not (
        0<=ppm<=1000000
        and -40<=t<=70 and p>0
    ):
        return None

    return ppm*1e-6*p*1000/(R*(t+273.15))

def co2_ppm(c,t,p):
    return c*R*(t+273.15)/(p*1000)*1e6

def rh_from_density(c,t):
    sat = vapor_density(t,100)
    return 100*c/sat

def advance(c,external,source,q,v,dt):
    # Exact solution with constant coefficients.
    if q==0:
        return c+source*dt/v

    z = q*dt/v
    fraction = -expm1(-z)

    return (
        c*exp(-z)
        +external*fraction
        +source*dt/v*fraction/z
    ) if z>0 else c+source*dt/v

FIELDS = (
    "greenhouse_volume_m3",
    "greenhouse_air_exchange_m3_s",
    "air_temp_c",
    "outside_temp_c",
    "rh_percent",
    "outside_rh_percent",
    "co2_ppm",
    "outside_co2_ppm",
    "air_pressure_kpa",
    "crop_net_co2_uptake_mol_s",
    "co2_injection_kg_h",
    "crop_transpiration_kg_h",
    "substrate_evaporation_kg_h",
    "fog_evaporation_kg_h",
    "condensation_kg_h",
    "dehumidification_kg_h",
    "prediction_seconds",
)

def solve(d):
    missing = [
        k for k in FIELDS
        if not num(d.get(k))
    ]

    if missing:
        return {
            "status":"insufficient_data",
            "missing":missing
        }

    if d.get("air_exchange_basis") != "indoor_equivalent":
        return {"status":"air_exchange_basis_required"}

    v = d["greenhouse_volume_m3"]
    q = d["greenhouse_air_exchange_m3_s"]
    dt = d["prediction_seconds"]
    t = d["air_temp_c"]
    to = d["outside_temp_c"]
    p = d["air_pressure_kpa"]

    nonnegative = (
        "co2_injection_kg_h",
        "crop_transpiration_kg_h",
        "substrate_evaporation_kg_h",
        "fog_evaporation_kg_h",
        "condensation_kg_h",
        "dehumidification_kg_h",
    )

    if (
        v<=0 or q<0 or dt<=0 or p<=0
        or any(d[k]<0 for k in nonnegative)
    ):
        return {"status":"invalid_input"}

    wi = vapor_density(t,d["rh_percent"])
    wo = vapor_density(to,d["outside_rh_percent"])

    ci = co2_density(d["co2_ppm"],t,p)
    co = co2_density(d["outside_co2_ppm"],to,p)

    if any(x is None for x in (wi,wo,ci,co)):
        return {"status":"invalid_air_state"}

    if es(t)*d["rh_percent"]/100>=p:
        return {"status":"invalid_indoor_pressure"}

    if es(to)*d["outside_rh_percent"]/100>=p:
        return {"status":"invalid_outdoor_pressure"}

    # Convert outside concentrations to the
    # indoor-equivalent volume flow basis.
    scale = (to+273.15)/(t+273.15)
    co *= scale
    wo *= scale

    uptake = d["crop_net_co2_uptake_mol_s"]

    injection = (
        d["co2_injection_kg_h"]/3600/MCO2
    )

    carbon_source = injection-uptake

    vapor_source = (
        d["crop_transpiration_kg_h"]
        +d["substrate_evaporation_kg_h"]
        +d["fog_evaporation_kg_h"]
        -d["condensation_kg_h"]
        -d["dehumidification_kg_h"]
    )/3600

    carbon_vent = q*(co-ci)
    vapor_vent = q*(wo-wi)

    carbon_rate = (
        carbon_source+carbon_vent
    )/v

    vapor_rate = (
        vapor_source+vapor_vent
    )/v

    cf = advance(
        ci,co,carbon_source,q,v,dt
    )

    wf = advance(
        wi,wo,vapor_source,q,v,dt
    )

    result = {
        "status":"converged",
        "scope":"well_mixed_fixed_temperature",
        "automatic_control":False,
        "forecast_seconds":dt,
        "air_changes_per_hour":q*3600/v,
        "indoor_vapor_g_m3":wi*1000,
        "outside_vapor_g_m3":
            vapor_density(to,d["outside_rh_percent"])*1000,
        "outside_equivalent_vapor_g_m3":wo*1000,
        "ventilation_water_removal_kg_h":
            -vapor_vent*3600,
        "ventilation_co2_loss_kg_h":
            -carbon_vent*MCO2*3600,
        "net_co2_rate_ppm_min":
            co2_ppm(carbon_rate,t,p)*60,
        "net_water_accumulation_kg_h":
            vapor_rate*v*3600,
        "forecast_co2_ppm":None,
        "forecast_rh_percent":None,
        "forecast_valid":False,
        "limitations":[],
    }

    if cf<0 or wf<0:
        result["limitations"].append(
            "فرض شار ثابت موجب غلظت منفی شده است؛ مدل باید در بازه کوتاه‌تر و با بازخورد گیاه حل شود."
        )

    else:
        future_co2 = co2_ppm(cf,t,p)
        future_rh = rh_from_density(wf,t)

        if future_rh>100 or future_co2>1000000:
            result["limitations"].append(
                "پیش‌بینی از دامنه فیزیکی مدل خارج شده است؛ میعان یا تغییر شارها باید مجدداً حل شود."
            )
        else:
            result["forecast_co2_ppm"] = future_co2
            result["forecast_rh_percent"] = future_rh
            result["forecast_valid"] = True

    target_co2 = d.get("target_co2_ppm")

    if num(target_co2):
        ct = co2_density(target_co2,t,p)

        if ct is not None:
            required = (
                uptake+q*(ct-co)
            )*MCO2*3600

            result["steady_target_co2"] = {
                "target_ppm":target_co2,
                "signed_injection_kg_h":required,
                "injection_kg_h":max(0,required),
                "additional_removal_kg_h":
                    max(0,-required),
                "conditional":True,
            }

    target_rh = d.get("target_rh_percent")

    if num(target_rh):
        wt = vapor_density(t,target_rh)

        if wt is not None:
            required = (
                d["crop_transpiration_kg_h"]
                +d["substrate_evaporation_kg_h"]
                +d["fog_evaporation_kg_h"]
                -d["condensation_kg_h"]
                +q*(wo-wt)*3600
            )

            result["steady_target_humidity"] = {
                "target_rh_percent":target_rh,
                "signed_dehumidification_kg_h":
                    required,
                "dehumidification_kg_h":
                    max(0,required),
                "additional_humidification_kg_h":
                    max(0,-required),
                "conditional":True,
            }

    if q>0:
        result["air_exchange_time_constant_s"] = v/q

    return result

def canopy_flux(layers):
    """Integrate representative leaf fluxes by area."""

    if not isinstance(layers,list) or not layers:
        return None

    carbon = 0.0
    water = 0.0
    area = 0.0

    for layer in layers:
        if not isinstance(layer,dict):
            return None

        a = layer.get("leaf_area_m2")
        c = layer.get("net_assimilation_umol_m2_s")
        e = layer.get("transpiration_mmol_m2_s")

        if not all(num(x) for x in (a,c,e)):
            return None

        if a<=0 or e<0:
            return None

        carbon += a*c/1e6
        water += a*e/1000*MW*3600
        area += a

    return {
        "crop_net_co2_uptake_mol_s":carbon,
        "crop_transpiration_kg_h":water,
        "represented_leaf_area_m2":area,
        "scope":"provided_representative_layers",
    }

def compare_scenarios(d,base):
    if base.get("status")!="converged":
        return []

    requested = d.get("mass_balance_scenarios")

    if not isinstance(requested,list):
        return []

    allowed = {
        "greenhouse_air_exchange_m3_s",
        "co2_injection_kg_h",
        "fog_evaporation_kg_h",
        "dehumidification_kg_h",
    }

    output = []

    for changes in requested[:24]:
        if not isinstance(changes,dict):
            continue

        if not changes or not set(changes)<=allowed:
            continue

        if not all(
            num(x) and x>=0
            for x in changes.values()
        ):
            continue

        candidate = solve({**d,**changes})

        output.append({
            "changes":changes,
            "result":candidate,
            "crop_flux_held_constant":True,
            "temperature_held_constant":True,
        })

    return output

RULES = [
    ("MASS01","تهویه و رطوبت",
     "اثر تهویه بر رطوبت تابع اختلاف محتوای بخار آب و مقدار تبادل هوا است."),

    ("MASS02","رطوبت نسبی",
     "مقایسه مستقیم درصد رطوبت نسبی داخل و خارج برای تعیین جهت انتقال بخار کافی نیست."),

    ("MASS03","تخلیه CO2",
     "تهویه در صورت بالاتر بودن غلظت CO2 داخل، می‌تواند باعث اتلاف CO2 تزریقی شود."),

    ("MASS04","مصرف کربن",
     "مصرف CO2 تاج گیاه با نور، سطح برگ، دما و ظرفیت فتوسنتزی تغییر می‌کند."),

    ("MASS05","تنفس شبانه",
     "شار خالص کربن گیاه در شب ممکن است منفی باشد و به تجمع CO2 کمک کند."),

    ("MASS06","میعان",
     "میعان بخار آب را از هوا خارج می‌کند و گرمای نهان آزاد می‌کند."),

    ("MASS07","مه پاشی",
     "فقط بخش تبخیرشده آب مه پاش در موازنه بخار هوا وارد می‌شود."),

    ("MASS08","تبخیر بستر",
     "تبخیر سطح بستر باید از تعرق گیاه تفکیک شود."),

    ("MASS09","رطوبت گیری",
     "رطوبت گیری فعال ممکن است همزمان بار حرارتی گلخانه را تغییر دهد."),

    ("MASS10","نرخ تعویض هوا",
     "باز بودن دریچه به تنهایی نرخ واقعی تعویض هوا را تعیین نمی‌کند."),

    ("MASS11","گردش داخلی",
     "فن سیرکوله الزاماً موجب تبادل هوا با محیط خارج نمی‌شود."),

    ("MASS12","ناهمگنی",
     "غلظت CO2 و بخار آب در نقاط مختلف تاج ممکن است متفاوت باشد."),

    ("MASS13","حجم گلخانه",
     "حجم هوای موثر بر سرعت تغییر غلظت اثر دارد."),

    ("MASS14","بازخورد گیاه",
     "تغییر CO2 و رطوبت ممکن است شار فتوسنتز و تعرق را تغییر دهد."),

    ("MASS15","گرمایش",
     "گرمایش به تنهایی جرم بخار آب را از گلخانه خارج نمی‌کند."),

    ("MASS16","تعادل پویا",
     "ثابت بودن لحظه ای غلظت می‌تواند نتیجه برابری شارهای ورودی و خروجی باشد."),

    ("MASS17","ظرفیت تجهیزات",
     "نیاز محاسباتی تزریق یا رطوبت گیری الزاماً در ظرفیت تجهیزات موجود قابل تامین نیست."),

    ("MASS18","عدم قطعیت",
     "خطای نرخ تهویه و شار تاج گیاه می‌تواند پیش بینی غلظت را به شدت تغییر دهد."),
]

def analyze(data):
    d = dict(data)

    flux = canopy_flux(
        d.get("canopy_flux_layers")
    )

    if flux is not None:
        for key in (
            "crop_net_co2_uptake_mol_s",
            "crop_transpiration_kg_h"
        ):
            if d.get(key) is None:
                d[key] = flux[key]

    result = solve(d)
    findings = []

    t = d.get("air_temp_c")
    to = d.get("outside_temp_c")

    wi = vapor_density(t,d.get("rh_percent"))
    wo = vapor_density(to,d.get("outside_rh_percent"))

    if wi is not None and wo is not None:
        wo_equivalent = wo*(to+273.15)/(t+273.15)

        if wo_equivalent<wi:
            findings.append(
                "هوای بیرون پس از هم دما شدن با داخل، ظرفیت رطوبت زدایی از طریق تهویه دارد؛ مقدار واقعی به نرخ تبادل هوا وابسته است."
            )

        elif wo_equivalent>wi:
            findings.append(
                "تهویه می تواند بخار آب وارد گلخانه کند؛ کاهش رطوبت با تهویه تضمین نمی شود."
            )

    if result.get("status")=="converged":
        if result["net_co2_rate_ppm_min"]<0:
            findings.append(
                "با شارهای فعلی، غلظت CO2 در حال کاهش برآورد می شود."
            )

        if result["net_water_accumulation_kg_h"]>0:
            findings.append(
                "تولید خالص بخار آب از ظرفیت فعلی خروج آن بیشتر است."
            )

    return {
        "solution":result,
        "canopy_flux":flux,
        "scenarios":compare_scenarios(d,result),
        "findings":findings,
        "references":REFERENCES,
        "automatic_control":False,
    }

def report_lines(result):
    s = result["solution"]

    lines = ["موازنه جرم CO2 و بخار آب گلخانه"]
    lines.extend(result["findings"])

    if s["status"]!="converged":
        lines.append(
            "حل کامل موازنه جرم در دسترس نیست: "
            +s["status"]
        )

        if s.get("missing"):
            lines.append(
                "داده های لازم: "+", ".join(s["missing"])
            )

        return lines

    labels = {
        "air_changes_per_hour":
            ("تعویض هوا","h⁻¹"),
        "indoor_vapor_g_m3":
            ("بخار آب داخل","g/m³"),
        "outside_vapor_g_m3":
            ("بخار آب خارج","g/m³"),
        "ventilation_water_removal_kg_h":
            ("خروج خالص آب با تهویه","kg/h"),
        "ventilation_co2_loss_kg_h":
            ("اتلاف خالص CO2 با تهویه","kg/h"),
        "net_co2_rate_ppm_min":
            ("نرخ تغییر CO2","ppm/min"),
        "net_water_accumulation_kg_h":
            ("انباشت خالص بخار آب","kg/h"),
        "forecast_co2_ppm":
            ("CO2 پیش بینی شده","ppm"),
        "forecast_rh_percent":
            ("رطوبت نسبی پیش بینی شده","%"),
    }

    for key,(label,unit) in labels.items():
        value = s.get(key)

        if num(value):
            lines.append(
                f"{label}: {value:.3f} {unit}"
            )

    target = s.get("steady_target_co2")

    if target:
        lines.append(
            f"نیاز مشروط تزریق CO2 در تعادل: "
            f"{target['injection_kg_h']:.3f} kg/h"
        )

    target = s.get("steady_target_humidity")

    if target:
        lines.append(
            f"نیاز مشروط رطوبت گیری در تعادل: "
            f"{target['dehumidification_kg_h']:.3f} kg/h"
        )

    for scenario in result["scenarios"]:
        candidate = scenario["result"]

        if candidate.get("forecast_valid"):
            lines.append(
                f"سناریوی {scenario['changes']}: "
                f"CO2={candidate['forecast_co2_ppm']:.2f} ppm، "
                f"RH={candidate['forecast_rh_percent']:.2f}%"
            )

    lines.extend(s["limitations"])

    lines.append(
        "پیش بینی با فرض دما، نرخ تهویه و شار ثابت گیاه انجام شده است؛ فرمان اجرایی تجهیزات نیست."
    )

    return lines

def answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    terms = (
        "تهویه","رطوبت","co2","co₂",
        "کربن","تزریق","بخار","میعان",
        "مه پاش","مه‌پاش","فوگر",
        "فن","دریچه","موازنه"
    )

    if not any(term in q for term in terms):
        return None

    lines = report_lines(result)

    groups = [
        (("تهویه","فن","دریچه"),
         ("MASS01","MASS03","MASS10","MASS11")),
        (("رطوبت","بخار","میعان"),
         ("MASS02","MASS06","MASS09","MASS15")),
        (("co2","co₂","کربن","تزریق"),
         ("MASS03","MASS04","MASS05","MASS14")),
        (("مه پاش","مه‌پاش","فوگر"),
         ("MASS07","MASS08")),
        (("پیش بینی","پیش‌بینی","موازنه"),
         ("MASS12","MASS13","MASS16","MASS18")),
    ]

    ids = set()

    for keys,codes in groups:
        if any(key in q for key in keys):
            ids.update(codes)

    for code,title,text in RULES:
        if code in ids:
            lines.append(title+": "+text)

    return "\n".join(dict.fromkeys(lines))
