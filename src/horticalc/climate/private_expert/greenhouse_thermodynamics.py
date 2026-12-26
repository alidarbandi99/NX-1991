"""Private greenhouse thermodynamics.

Lumped effective thermal capacitance.
Dry-air mass balance approximation.
Prescribed crop and equipment fluxes.
No automatic equipment control.
"""

from math import exp, isfinite, ceil

R_DA = 287.05
CP_DA = 1006.0
CP_V = 1860.0
EPS = 0.621945
SIGMA = 5.670374419e-8
MCO2 = 0.0440095
MDA = 0.028965

REFERENCES = [
    "ASHRAE Handbook - Fundamentals, Psychrometrics.",
    "Bot (1983). Greenhouse climate: from physical processes to a dynamic model.",
    "Stanghellini (1987). Transpiration of greenhouse crops.",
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

def latent_heat(t):
    return (2.501-0.002361*t)*1e6

def humidity_ratio(t,rh,p):
    if not all(num(x) for x in (t,rh,p)):
        return None

    if not -40<=t<=70 or not 0<=rh<=100:
        return None

    pv = es(t)*rh/100

    if p<=pv or p<=0:
        return None

    return EPS*pv/(p-pv)

def vapor_pressure(w,p):
    return p*w/(EPS+w)

def relative_humidity(t,w,p):
    return 100*vapor_pressure(w,p)/es(t)

def enthalpy(t,w):
    # J per kg dry air.
    return CP_DA*t+w*(2501000+CP_V*t)

def dewpoint(w,p):
    pv = vapor_pressure(w,p)

    if pv<=0:
        return None

    lo,hi = -40.0,70.0

    if not es(lo)<=pv<=es(hi):
        return None

    for _ in range(60):
        mid = (lo+hi)/2

        if es(mid)<pv:
            lo = mid
        else:
            hi = mid

    return (lo+hi)/2

FIELDS = (
    "greenhouse_volume_m3",
    "greenhouse_air_exchange_m3_s",
    "air_temp_c",
    "outside_temp_c",
    "rh_percent",
    "outside_rh_percent",
    "air_pressure_kpa",
    "co2_ppm",
    "outside_co2_ppm",
    "crop_net_co2_uptake_mol_s",
    "co2_injection_kg_h",
    "crop_transpiration_kg_h",
    "substrate_evaporation_kg_h",
    "fog_evaporation_kg_h",
    "condensation_kg_h",
    "dehumidification_kg_h",
    "greenhouse_thermal_capacity_j_k",
    "cover_heat_transfer_w_k",
    "floor_heat_transfer_w_k",
    "floor_temp_c",
    "net_absorbed_solar_w",
    "net_longwave_loss_w",
    "heating_delivered_w",
    "sensible_cooling_w",
    "dehumidifier_sensible_heat_w",
    "condensation_heat_return_fraction",
    "prediction_seconds",
)

NONNEGATIVE = (
    "greenhouse_air_exchange_m3_s",
    "co2_injection_kg_h",
    "crop_transpiration_kg_h",
    "substrate_evaporation_kg_h",
    "fog_evaporation_kg_h",
    "condensation_kg_h",
    "dehumidification_kg_h",
    "cover_heat_transfer_w_k",
    "floor_heat_transfer_w_k",
    "net_absorbed_solar_w",
    "heating_delivered_w",
    "sensible_cooling_w",
    "dehumidifier_sensible_heat_w",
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

    if d.get("air_exchange_basis")!="indoor_equivalent":
        return {"status":"air_exchange_basis_required"}

    if d.get("thermal_accounting_basis")!="explicit_fluxes":
        return {"status":"thermal_accounting_basis_required"}

    if d.get("co2_measurement_basis")!="dry_air":
        return {"status":"co2_dry_air_basis_required"}

    v = d["greenhouse_volume_m3"]
    q = d["greenhouse_air_exchange_m3_s"]
    p = d["air_pressure_kpa"]
    t = d["air_temp_c"]
    to = d["outside_temp_c"]
    tf = d["floor_temp_c"]
    capacity = d["greenhouse_thermal_capacity_j_k"]
    duration = d["prediction_seconds"]
    return_fraction = d["condensation_heat_return_fraction"]

    if not (
        v>0 and p>0 and capacity>0
        and 0<duration<=86400
        and -40<=tf<=70
        and 0<=return_fraction<=1
        and all(d[k]>=0 for k in NONNEGATIVE)
        and 0<=d["co2_ppm"]<=1000000
        and 0<=d["outside_co2_ppm"]<=1000000
    ):
        return {"status":"invalid_input"}

    w = humidity_ratio(t,d["rh_percent"],p)
    wo = humidity_ratio(to,d["outside_rh_percent"],p)

    if w is None or wo is None:
        return {"status":"invalid_air_state"}

    pv = vapor_pressure(w,p)

    rho_da = (
        (p-pv)*1000
        /(R_DA*(t+273.15))
    )

    mda = rho_da*v
    flow = rho_da*q

    if capacity<mda*(CP_DA+w*CP_V):
        return {
            "status":"thermal_capacity_below_air_capacity"
        }

    # CO2 mol per kg dry air.
    c = d["co2_ppm"]*1e-6/MDA
    co = d["outside_co2_ppm"]*1e-6/MDA

    carbon_source = (
        d["co2_injection_kg_h"]/3600/MCO2
        -d["crop_net_co2_uptake_mol_s"]
    )

    evaporation = (
        d["crop_transpiration_kg_h"]
        +d["substrate_evaporation_kg_h"]
        +d["fog_evaporation_kg_h"]
    )/3600

    condensation = d["condensation_kg_h"]/3600
    dehumidification = d["dehumidification_kg_h"]/3600

    water_source = (
        evaporation-condensation-dehumidification
    )

    cover = d["cover_heat_transfer_w_k"]
    floor = d["floor_heat_transfer_w_k"]

    def rates(temp,humidity,carbon):
        # Sensible ventilation term.
        # Latent ventilation is reported separately.
        vent_sensible = (
            flow*(CP_DA+wo*CP_V)*(to-temp)
        )

        cover_heat = cover*(to-temp)
        floor_heat = floor*(tf-temp)

        evaporation_heat = (
            -evaporation*latent_heat(temp)
        )

        condensation_heat = (
            condensation*latent_heat(temp)
            *return_fraction
        )

        flux = {
            "solar_w":d["net_absorbed_solar_w"],
            "heating_w":d["heating_delivered_w"],
            "longwave_w":-d["net_longwave_loss_w"],
            "cover_w":cover_heat,
            "floor_w":floor_heat,
            "ventilation_sensible_w":vent_sensible,
            "evaporative_cooling_w":evaporation_heat,
            "condensation_heat_w":condensation_heat,
            "dehumidifier_heat_w":
                d["dehumidifier_sensible_heat_w"],
            "active_cooling_w":-d["sensible_cooling_w"],
        }

        net = sum(flux.values())

        dw = (
            flow*(wo-humidity)+water_source
        )/mda

        dc = (
            flow*(co-carbon)+carbon_source
        )/mda

        return (
            net/capacity,dw,dc,flux
        )

    def state(temp,humidity,carbon):
        rh = relative_humidity(temp,humidity,p)
        vp = vapor_pressure(humidity,p)

        return {
            "air_temp_c":temp,
            "rh_percent":rh,
            "humidity_ratio_g_kg_dry_air":
                humidity*1000,
            "vapor_pressure_kpa":vp,
            "air_vpd_kpa":es(temp)-vp,
            "dewpoint_c":dewpoint(humidity,p),
            "co2_ppm":carbon*MDA*1e6,
            "enthalpy_kj_kg_dry_air":
                enthalpy(temp,humidity)/1000,
        }

    def valid(temp,humidity,carbon):
        if not all(
            num(x) for x in (temp,humidity,carbon)
        ):
            return False

        if not (
            -40<=temp<=70
            and humidity>=0
            and 0<=carbon*MDA<=1
        ):
            return False

        return (
            relative_humidity(temp,humidity,p)
            <=100.000001
        )

    initial = state(t,w,c)
    first = rates(t,w,c)

    # Time step limited by heat and air exchange
    # time scales. Midpoint integration.
    thermal_k = (
        cover+floor
        +flow*(CP_DA+wo*CP_V)
    )

    tau_heat = (
        capacity/thermal_k
        if thermal_k>0 else duration
    )

    tau_air = (
        mda/flow if flow>0 else duration
    )

    step_limit = min(
        10.0,
        tau_heat/20,
        tau_air/20
    )

    if step_limit<=0:
        return {"status":"invalid_time_scale"}

    steps = max(1,ceil(duration/step_limit))

    if steps>20000:
        return {
            "status":"integration_budget_exceeded"
        }

    dt = duration/steps

    integrated = {
        key:0.0 for key in first[3]
    }

    water_integral = 0.0
    carbon_integral = 0.0
    completed = 0.0

    status = "converged"

    for _ in range(steps):
        a,b,z,_ = rates(t,w,c)

        tm = t+a*dt/2
        wm = w+b*dt/2
        cm = c+z*dt/2

        if not valid(tm,wm,cm):
            status = "physical_boundary_reached"
            break

        a,b,z,flux = rates(tm,wm,cm)

        tn = t+a*dt
        wn = w+b*dt
        cn = c+z*dt

        if not valid(tn,wn,cn):
            status = "physical_boundary_reached"
            break

        for key,value in flux.items():
            integrated[key] += value*dt

        water_integral += b*mda*dt
        carbon_integral += z*mda*dt

        t,w,c = tn,wn,cn
        completed += dt

    final = state(t,w,c)

    energy_residual = (
        capacity*(t-initial["air_temp_c"])
        -sum(integrated.values())
    )

    water_residual = (
        mda*(w-initial[
            "humidity_ratio_g_kg_dry_air"
        ]/1000)-water_integral
    )

    carbon_residual = (
        mda*(c-initial["co2_ppm"]*1e-6/MDA)
        -carbon_integral
    )

    # Instantaneous heating required for a
    # prescribed temperature at initial humidity.
    target = d.get("target_air_temp_c")
    target_load = None

    if num(target) and -40<=target<=70:
        if valid(
            target,
            initial["humidity_ratio_g_kg_dry_air"]/1000,
            d["co2_ppm"]*1e-6/MDA
        ):
            _,_,_,f = rates(
                target,
                initial["humidity_ratio_g_kg_dry_air"]/1000,
                d["co2_ppm"]*1e-6/MDA
            )

            passive = (
                sum(f.values())
                -f["heating_w"]
                -f["active_cooling_w"]
            )

            target_load = {
                "target_temp_c":target,
                "heating_w":max(0,-passive),
                "sensible_cooling_w":max(0,passive),
                "conditional":True,
            }

    return {
        "status":status,
        "forecast_valid":status=="converged",
        "scope":"lumped_greenhouse_thermodynamics",
        "initial":initial,
        "final":final,
        "completed_seconds":completed,
        "requested_seconds":duration,
        "initial_heat_flux_w":first[3],
        "integrated_heat_flux_kwh":{
            key:value/3600000
            for key,value in integrated.items()
        },
        "initial_net_heat_w":sum(first[3].values()),
        "initial_temperature_rate_c_h":
            first[0]*3600,
        "initial_ventilation_enthalpy_w":
            flow*(
                enthalpy(to,wo)
                -enthalpy(
                    initial["air_temp_c"],
                    initial[
                        "humidity_ratio_g_kg_dry_air"
                    ]/1000
                )
            ),
        "energy_residual_j":energy_residual,
        "water_residual_kg":water_residual,
        "carbon_residual_mol":carbon_residual,
        "target_thermal_load":target_load,
        "dry_air_mass_kg":mda,
        "fixed_dry_air_mass_approximation":True,
        "automatic_control":False,
    }

def scenarios(d,base):
    requested = d.get("thermal_scenarios")

    if (
        not isinstance(requested,list)
        or not base.get("forecast_valid")
    ):
        return []

    allowed = {
        "greenhouse_air_exchange_m3_s",
        "heating_delivered_w",
        "sensible_cooling_w",
        "co2_injection_kg_h",
        "fog_evaporation_kg_h",
        "dehumidification_kg_h",
        "dehumidifier_sensible_heat_w",
    }

    output = []

    for changes in requested[:12]:
        if not isinstance(changes,dict):
            continue

        if not changes or not set(changes)<=allowed:
            continue

        if not all(
            num(x) and x>=0
            for x in changes.values()
        ):
            continue

        # Dehumidifier thermal behavior must
        # be specified when its removal changes.
        if (
            "dehumidification_kg_h" in changes
            and "dehumidifier_sensible_heat_w"
            not in changes
        ):
            continue

        result = solve({**d,**changes})

        item = {
            "changes":changes,
            "result":result,
        }

        if result.get("forecast_valid"):
            item["delta"] = {
                key:result["final"][key]
                -base["final"][key]
                for key in (
                    "air_temp_c",
                    "rh_percent",
                    "air_vpd_kpa",
                    "co2_ppm"
                )
            }

        output.append(item)

    return output

RULES = [
    ("THERM01","گرمایش",
     "گرمایش بدون خروج بخار، جرم آب موجود در هوا را کاهش نمی دهد."),

    ("THERM02","آنتالپی",
     "انرژی هوای مرطوب شامل سهم محسوس و سهم وابسته به بخار آب است."),

    ("THERM03","تهویه زمستانی",
     "تهویه می تواند رطوبت را کاهش دهد و همزمان بار گرمایش را افزایش دهد."),

    ("THERM04","تهویه تابستانی",
     "اگر هوای خارج گرم تر باشد، تهویه ممکن است گرمای محسوس وارد گلخانه کند."),

    ("THERM05","سرمایش تبخیری",
     "تبخیر آب انرژی مصرف می کند و همزمان بخار آب هوا را افزایش می دهد."),

    ("THERM06","میعان",
     "میعان گرمای نهان آزاد می کند؛ محل میعان تعیین می کند چه سهمی به هوا بازگردد."),

    ("THERM07","تعرق",
     "سرمایش ناشی از تعرق به شار واقعی آب وابسته است، نه صرفاً VPD."),

    ("THERM08","اینرسی حرارتی",
     "ظرفیت حرارتی سازه و بستر می تواند سرعت تغییر دمای هوا را کاهش دهد."),

    ("THERM09","پوشش",
     "ضریب انتقال حرارت موثر پوشش به جنس، لایه ها، باد و وضعیت پرده وابسته است."),

    ("THERM10","تابش شبانه",
     "سطح پوشش یا برگ ممکن است در اثر اتلاف تابشی از هوای محیط سردتر شود."),

    ("THERM11","پرده حرارتی",
     "پرده می تواند اتلاف انرژی را محدود کند ولی ممکن است توزیع رطوبت را تغییر دهد."),

    ("THERM12","رطوبت گیر",
     "اثر حرارتی رطوبت گیر تابع نوع دستگاه و محل دفع یا بازیافت گرما است."),

    ("THERM13","نقطه شبنم",
     "ریسک میعان باید با دمای واقعی سطح مقایسه شود، نه فقط دمای هوا."),

    ("THERM14","گردش هوا",
     "سیرکولاسیون داخلی توزیع حرارت را تغییر می دهد اما معادل تهویه خارجی نیست."),

    ("THERM15","تبادل کربن",
     "کاهش تهویه برای حفظ گرما ممکن است حفظ CO2 را بهبود دهد ولی رطوبت را افزایش دهد."),

    ("THERM16","گرمای محسوس",
     "گرمای محسوس و آنتالپی کل تهویه نباید همزمان به عنوان دو اتلاف مستقل جمع شوند."),

    ("THERM17","حسابداری انرژی",
     "تابش جذب شده و شار تبخیری باید بر مبنای یک مرز انرژی سازگار تعریف شوند."),

    ("THERM18","اعتبار مدل",
     "بسته شدن موازنه عددی به تنهایی صحت ظرفیت حرارتی یا شارهای ورودی را اثبات نمی کند."),

    ("THERM19","دینامیک گیاه",
     "تغییر دما و رطوبت می تواند هدایت روزنه ای و شار تعرق را تغییر دهد."),

    ("THERM20","کنترل چندهدفه",
     "بهینه سازی انرژی باید همراه با وضعیت فیزیولوژیک گیاه، رطوبت و CO2 بررسی شود."),
]

def analyze(data):
    d = dict(data)

    from .greenhouse_mass_balance import canopy_flux

    flux = canopy_flux(
        d.get("canopy_flux_layers")
    )

    if flux:
        for key in (
            "crop_net_co2_uptake_mol_s",
            "crop_transpiration_kg_h"
        ):
            if d.get(key) is None:
                d[key] = flux[key]

    solution = solve(d)
    findings = []

    if "initial" in solution:
        initial = solution["initial"]
        final = solution["final"]
        heat = solution["initial_heat_flux_w"]

        if heat["ventilation_sensible_w"]<0:
            findings.append(
                "تهویه در شرایط اولیه موجب خروج گرمای محسوس می شود."
            )

        elif heat["ventilation_sensible_w"]>0:
            findings.append(
                "تهویه در شرایط اولیه گرمای محسوس وارد گلخانه می کند."
            )

        if (
            final["rh_percent"]<initial["rh_percent"]
            and final["humidity_ratio_g_kg_dry_air"]
            >=initial["humidity_ratio_g_kg_dry_air"]
        ):
            findings.append(
                "کاهش RH همراه با کاهش محتوای واقعی رطوبت نبوده است."
            )

        if (
            final["air_temp_c"]>initial["air_temp_c"]
            and final["air_vpd_kpa"]>initial["air_vpd_kpa"]
        ):
            findings.append(
                "افزایش دما با افزایش کسری فشار بخار هوا همراه شده است؛ پاسخ واقعی روزنه باید جداگانه بررسی شود."
            )

        if solution["status"]=="physical_boundary_reached":
            findings.append(
                "حل به مرز فیزیکی رسیده است؛ ادامه پیش بینی بدون مدل میعان یا بازخورد شارها معتبر نیست."
            )

    return {
        "solution":solution,
        "scenarios":scenarios(d,solution),
        "findings":findings,
        "references":REFERENCES,
        "automatic_control":False,
    }

def report_lines(result):
    s = result["solution"]
    lines = ["ترمودینامیک و موازنه انرژی گلخانه"]

    lines.extend(result["findings"])

    if "initial" not in s:
        lines.append(
            "حل کامل انرژی در دسترس نیست: "
            +s["status"]
        )

        if s.get("missing"):
            lines.append(
                "ورودی های لازم: "+", ".join(s["missing"])
            )

        return lines

    lines.append(
        f"بازه حل معتبر: {s['completed_seconds']:.1f} ثانیه"
    )

    labels = {
        "air_temp_c":("دمای هوا","°C"),
        "rh_percent":("رطوبت نسبی","%"),
        "humidity_ratio_g_kg_dry_air":
            ("نسبت اختلاط بخار","g/kg"),
        "air_vpd_kpa":("VPD هوا","kPa"),
        "dewpoint_c":("نقطه شبنم","°C"),
        "co2_ppm":("غلظت CO2","ppm"),
        "enthalpy_kj_kg_dry_air":
            ("آنتالپی هوا","kJ/kg"),
    }

    for key,(label,unit) in labels.items():
        a = s["initial"].get(key)
        b = s["final"].get(key)

        if num(a) and num(b):
            lines.append(
                f"{label}: {a:.3f} ← {b:.3f} {unit}"
            )

    heat_labels = {
        "solar_w":"تابش جذب شده",
        "heating_w":"گرمایش",
        "longwave_w":"تبادل تابش حرارتی",
        "cover_w":"تبادل حرارت پوشش",
        "floor_w":"تبادل حرارت کف",
        "ventilation_sensible_w":"تهویه محسوس",
        "evaporative_cooling_w":"سرمایش تبخیری",
        "condensation_heat_w":"گرمای میعان",
        "dehumidifier_heat_w":"گرمای رطوبت گیر",
        "active_cooling_w":"سرمایش فعال",
    }

    for key,value in s["initial_heat_flux_w"].items():
        lines.append(
            f"{heat_labels[key]}: {value/1000:.3f} kW"
        )

    lines.append(
        f"تراز خالص اولیه انرژی: "
        f"{s['initial_net_heat_w']/1000:.3f} kW"
    )

    target = s.get("target_thermal_load")

    if target:
        lines.append(
            f"بار گرمایشی مشروط: "
            f"{target['heating_w']/1000:.3f} kW"
        )

        lines.append(
            f"بار سرمایشی مشروط: "
            f"{target['sensible_cooling_w']/1000:.3f} kW"
        )

    for item in result["scenarios"]:
        if "delta" in item:
            x = item["delta"]

            lines.append(
                f"سناریوی {item['changes']}: "
                f"تغییر دما {x['air_temp_c']:.3f} °C، "
                f"تغییر RH {x['rh_percent']:.3f} واحد درصد، "
                f"تغییر VPD {x['air_vpd_kpa']:.3f} kPa، "
                f"تغییر CO2 {x['co2_ppm']:.3f} ppm"
            )

    lines.extend([
        "شارهای گیاه و تجهیزات در بازه پیش بینی ثابت فرض شده اند.",
        "جرم هوای خشک و ظرفیت حرارتی موثر ثابت فرض شده اند.",
        "نتیجه فرمان اجرایی تجهیزات نیست.",
    ])

    return lines

def answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    groups = [
        (("گرما","گرمایش","سوخت","انرژی"),
         ("THERM01","THERM03","THERM08","THERM09")),

        (("تهویه","دریچه","فن"),
         ("THERM03","THERM04","THERM14","THERM15")),

        (("تعرق","تبخیر","فوگر","مه‌پاش"),
         ("THERM05","THERM07","THERM19")),

        (("رطوبت","میعان","شبنم"),
         ("THERM01","THERM06","THERM12","THERM13")),

        (("تابش","پرده","شب"),
         ("THERM09","THERM10","THERM11")),

        (("آنتالپی","موازنه","ترمودینامیک"),
         ("THERM02","THERM16","THERM17","THERM18")),

        (("co2","co₂","کربن","بهینه"),
         ("THERM15","THERM19","THERM20")),
    ]

    ids = set()

    for terms,codes in groups:
        if any(term in q for term in terms):
            ids.update(codes)

    if not ids:
        return None

    lines = report_lines(result)

    for code,title,text in RULES:
        if code in ids:
            lines.append(title+": "+text)

    return "\n".join(dict.fromkeys(lines))


def plant_air_projection(data, dynamic, thermal, sources):
    """Implicit midpoint feedback. Each trial restarts from the same plant state."""
    from .coupled_dynamic import _solve_dynamic
    base=dict(automatic_control=False,field_validated=False,forecast_valid=False)
    if data.get("cultivation_environment")!="greenhouse" or not data.get("represented_plants"):
        return dict(base,status="greenhouse_population_required")
    if len(sources)!=2:
        return dict(base,status="preserve_independent_fluxes")
    if not thermal.get("forecast_valid") or dynamic.get("status")!="converged":
        return dict(base,status="baseline_required")
    p=dict(data["coupled_dynamic_parameters"])
    horizon=data["prediction_seconds"]
    max_dt=min(60.,p["max_step_s"],p["max_interval_s"])
    if horizon>max_dt*60:
        return dict(base,status="feedback_horizon_exceeded",max_seconds=max_dt*60)
    fields=("air_temp_c","rh_percent","co2_ppm")
    air={k:data[k] for k in fields}
    last=dynamic["rows"][-1]
    count=data["represented_plants"]
    steps=ceil(horizon/max_dt)
    dt=horizon/steps
    history=[]
    net=water=0.
    for index in range(steps):
        p.update(initial_gs=last["gs_mol_m2_s"],initial_psi=last["hydraulic"]["potentials"])
        forcing=dict(data["coupled_dynamic_history"][-1],duration_s=dt,start_time_s=last["time_s"],
                     pressure_kpa=data["air_pressure_kpa"])
        guess=dict(air)
        previous_norm=None
        damping=1.
        for iteration in range(1,25):
            mid={k:(air[k]+guess[k])/2 for k in fields}
            plant=_solve_dynamic(dict(data,coupled_dynamic_parameters=p,
                _continued_state=last,coupled_dynamic_history=[{**forcing,**mid}]))
            if plant["status"]!="converged":
                return dict(base,status="plant_outside_domain",step=index,errors=plant.get("errors",[]))
            summary=plant["summary"]
            flux=dict(crop_net_co2_uptake_mol_s=summary["net_co2_mol_plant"]*count/dt,
                      crop_transpiration_kg_h=summary["transpiration_g_plant"]*count*3.6/dt)
            compartment=solve({**data,**air,**flux,"prediction_seconds":dt})
            if not compartment.get("forecast_valid"):
                return dict(base,status=compartment["status"],step=index)
            end=compartment["final"]
            residual={k:abs(end[k]-guess[k]) for k in fields}
            if all(residual[k]<=tol for k,tol in zip(fields,(1e-4,1e-3,.01))):
                break
            norm=max(residual[k]/tol for k,tol in zip(fields,(1e-4,1e-3,.01)))
            if previous_norm is not None and norm >= previous_norm:
                damping=max(.125,damping/2)
            elif previous_norm is not None and norm < previous_norm*.5:
                damping=min(1.,damping*1.25)
            guess={k:guess[k]+damping*(end[k]-guess[k]) for k in fields}
            previous_norm=norm
        else:
            return dict(base,status="feedback_not_converged",step=index,residual=residual)
        air={k:end[k] for k in fields}
        last=plant["rows"][-1]
        net+=summary["net_co2_mol_plant"]*count
        water+=summary["transpiration_g_plant"]*count/1000
        history.append(dict(elapsed_s=(index+1)*dt,air=air,iterations=iteration,
            residual=residual,damping=damping,flux=flux,leaf_temp_c=last["leaf_temp_c"],
            assimilation_umol_m2_s=last["assimilation_umol_m2_s"],leaf_psi_mpa=last["hydraulic"]["potentials"][2]))
    return dict(base,status="converged",forecast_valid=True,trajectory=history,final=air,
        assumptions="fixed external forcing, optical inputs, soil potential and equipment; representative plant",
        duration_s=horizon,net_co2_mol=net,transpiration_kg=water,
        change_from_fixed_flux={k:air[k]-thermal["final"][k] for k in fields})


def paired_exchange(data, dynamic, sources, baseline):
    """Same initial state and horizon. Change ventilation alone, resolve both partners."""
    if not baseline.get("forecast_valid") or len(sources) != 2:
        return []
    flow = data["greenhouse_air_exchange_m3_s"]
    if not flow:
        return []
    rows = []
    for factor in (.9, 1.1):
        case = dict(data, greenhouse_air_exchange_m3_s=flow*factor)
        fixed = solve(case)
        trial = plant_air_projection(case, dynamic, fixed, sources)
        item = dict(relative_flow=factor, status=trial["status"], duration_s=baseline["duration_s"])
        if trial.get("forecast_valid"):
            item["delta"] = {k:trial["final"][k]-baseline["final"][k] for k in baseline["final"]}
            for k in ("net_co2_mol","transpiration_kg"):
                item["delta"][k] = trial[k]-baseline[k]
            for k in ("leaf_temp_c","leaf_psi_mpa","assimilation_umol_m2_s"):
                item["delta"][k] = trial["trajectory"][-1][k]-baseline["trajectory"][-1][k]
            item["fixed_flux_bias"] = trial["change_from_fixed_flux"]
        rows.append(item)
    return rows

