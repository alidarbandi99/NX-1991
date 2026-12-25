"""Coupled dynamic carbon-water-energy model.

Leaf fluxes: per m2 leaf area.
Hydraulic fluxes: per whole plant.
Temperature: Celsius.
Water potential: MPa.
Gas conductance: mol/m2/s.
Carbon flux: umol/m2/s.
"""

from math import exp, sqrt, isfinite
from .dynamic_hydraulics import step
from .stomatal_dynamics import advance
from .photosynthesis_science import electron_transport

SIGMA = 5.670374419e-8
R = 8.314462618

REFERENCES = [
    "Farquhar et al. (1980), Planta 149:78-90.",
    "Medlyn et al. (2011), Global Change Biology 17:2134-2144.",
    "Lawson and Blatt (2014), Plant Physiology 164:1556-1570.",
    "Buckley (2017), Plant Physiology 174:572-582.",
    "Jones (2014), Plants and Microclimate.",
]

def finite(x):
    return (
        isinstance(x,(float,int))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def es(t):
    return 0.6108*exp(
        17.27*t/(t+237.3)
    )

def arrhenius(p25,ha,t):
    tk = t+273.15
    return p25*exp(
        ha/R*(1/298.15-1/tk)
    )

def bisect(fn,lo,hi,tol=1e-7):
    fl,fh = fn(lo),fn(hi)

    if not finite(fl) or not finite(fh):
        raise ArithmeticError("nonfinite residual")

    if fl==0:
        return lo
    if fh==0:
        return hi
    if fl*fh>0:
        raise ArithmeticError("unbracketed root")

    for _ in range(100):
        mid = (lo+hi)/2
        fm = fn(mid)

        if not finite(fm):
            raise ArithmeticError("nonfinite residual")

        if abs(fm)<=tol:
            return mid

        if fl*fm<=0:
            hi = mid
        else:
            lo,fl = mid,fm

    raise ArithmeticError("root not converged")

def biochemistry(ci,t,ppfd,p):
    vc = arrhenius(
        p["vcmax25"],p["ha_vcmax"],t
    )
    jm = arrhenius(
        p["jmax25"],p["ha_jmax"],t
    )
    kc = arrhenius(
        p["kc25"],p["ha_kc"],t
    )
    ko = arrhenius(
        p["ko25"],p["ha_ko"],t
    )
    gamma = arrhenius(
        p["gamma25"],p["ha_gamma"],t
    )
    rd = arrhenius(
        p["rd25"],p["ha_rd"],t
    )

    j = electron_transport(
        ppfd,jm,p["alpha"],p["theta"]
    )

    if not finite(j) or j<0:
        raise ArithmeticError(
            "invalid electron transport"
        )

    ac = vc*(ci-gamma)/(
        ci+kc*(1+p["oxygen"]/ko)
    )

    aj = j*(ci-gamma)/(
        4*ci+8*gamma
    )

    rates = {
        "Rubisco":ac,
        "electron_transport":aj,
    }

    if "tpu" in p:
        rates["TPU"] = 3*p["tpu"]

    limit = min(rates,key=rates.get)

    return rates[limit]-rd,limit

def carbon(gs,t,f,p):
    # Stomatal and boundary conductance
    # to CO2, in series.
    gc = 1/(
        1/(gs/1.6)+1/(f["gbw"]/1.37)
    )

    ca = f["co2_ppm"]

    def residual(ci):
        a,_ = biochemistry(
            ci,t,f["ppfd"],p
        )
        return a-gc*(ca-ci)

    # Ci can exceed Ca during net respiration.
    ci = bisect(
        residual,0,
        p["ci_upper_ppm"]
    )

    a,limit = biochemistry(
        ci,t,f["ppfd"],p
    )

    return a,ci,limit

def hydraulic_factor(psi,p):
    # Empirical calibrated stomatal response.
    # This is not a xylem embolism curve.
    z = p["psi_slope"]*(
        psi-p["psi50_stomata"]
    )

    if z>=0:
        return 1/(1+exp(-z))

    ez = exp(z)
    return ez/(1+ez)

def stomatal_target(a,d,psi,f,p):
    if d<=0:
        raise ArithmeticError(
            "Medlyn outside positive VPD domain"
        )

    demand = (
        1.6*(1+p["g1"]/sqrt(d))
        *max(0,a)/f["co2_ppm"]
    )

    target = (
        p["g0"]+
        hydraulic_factor(psi,p)*demand
    )

    return min(
        p["gs_max"],
        max(p["g0"],target)
    )

def exchange(t,gs,f):
    d = es(t)-(
        es(f["air_temp_c"])
        *f["rh_percent"]/100
    )

    if d<=0:
        raise ArithmeticError(
            "condensation regime not supported"
        )

    gw = 1/(1/gs+1/f["gbw"])

    e = gw*d/f["pressure_kpa"]

    # W/m2 leaf
    latent = e*0.01801528*(
        2501000-2361*t
    )

    sensible = f["heat_transfer_w_m2_k"]*(
        t-f["air_temp_c"]
    )

    longwave = f["emissivity"]*(
        f["incident_longwave_w_m2"]
        -SIGMA*(t+273.15)**4
    )

    energy = (
        f["absorbed_shortwave_w_m2"]
        +longwave-sensible-latent
    )

    return {
        "leaf_vpd_kpa":d,
        "e_mol_m2_s":e,
        "latent_w_m2":latent,
        "sensible_w_m2":sensible,
        "longwave_net_w_m2":longwave,
        "energy_residual_w_m2":energy,
    }

def one_step(old,gs_old,f,p,dt):
    gs = gs_old

    def state_at(g):
        # Leaf energy is quasi-steady
        # within each hydraulic time step.
        t = bisect(
            lambda t:exchange(t,g,f)[
                "energy_residual_w_m2"
            ],
            p["leaf_temp_min_c"],
            p["leaf_temp_max_c"]
        )

        x = exchange(t,g,f)

        a,ci,limit = carbon(g,t,f,p)

        eplant = (
            x["e_mol_m2_s"]
            *p["leaf_area_m2_plant"]
            *1000
        )

        h = step(
            old,
            f["soil_psi_mpa"],
            eplant,
            p["hydraulic_k"],
            p["hydraulic_c"],
            p["heights_m"],
            dt
        )

        psi = h["potentials"][2]

        if not all(
            p["psi_min"]<=v<=p["psi_max"]
            for v in h["potentials"]
        ):
            raise ArithmeticError(
                "hydraulic calibration domain exceeded"
            )

        target = stomatal_target(
            a,x["leaf_vpd_kpa"],psi,f,p
        )

        gnext = advance(
            gs_old,target,dt,
            p["tau_open_s"],
            p["tau_close_s"]
        )["end"]

        return {
            **x,
            "leaf_temp_c":t,
            "assimilation_umol_m2_s":a,
            "ci_ppm":ci,
            "photosynthesis_limitation":limit,
            "gs_mol_m2_s":g,
            "gs_target":target,
            "gs_next":gnext,
            "hydraulic":h,
            "hydraulic_factor":
                hydraulic_factor(psi,p),
            "stomatal_residual":gnext-g,
            "carbon_residual_umol_m2_s":
                a-(ca_flux(g,ci,f)),
        }

    # Damped fixed-point iteration.
    # Never advance old physiological state
    # during internal nonlinear iterations.
    for i in range(100):
        s = state_at(gs)

        if abs(s["stomatal_residual"])<1e-7:
            if abs(s["energy_residual_w_m2"])>1e-6 or abs(s["carbon_residual_umol_m2_s"])>1e-6 or abs(s["hydraulic"]["mass_residual_mmol"])>1e-6:
                raise ArithmeticError("dynamic balance residual exceeded")
            s["iterations"] = i+1
            s["numerical_validation"]=True
            return s

        gs = 0.5*gs+0.5*s["gs_next"]

        if not finite(gs) or gs<=0:
            raise ArithmeticError(
                "invalid stomatal iteration"
            )

    raise ArithmeticError(
        "coupled nonlinear solver not converged"
    )

def ca_flux(gs,ci,f):
    gc = 1/(
        1/(gs/1.6)+1/(f["gbw"]/1.37)
    )
    return gc*(f["co2_ppm"]-ci)

PARAMETERS = (
    "vcmax25","jmax25","kc25","ko25",
    "gamma25","rd25","ha_vcmax","ha_jmax",
    "ha_kc","ha_ko","ha_gamma","ha_rd",
    "oxygen","alpha","theta","g0","g1",
    "gs_max","psi50_stomata","psi_slope",
    "tau_open_s","tau_close_s",
    "leaf_area_m2_plant",
    "leaf_temp_min_c","leaf_temp_max_c",
    "psi_min","psi_max","ci_upper_ppm",
    "max_step_s","max_interval_s",
)

FORCING = (
    "start_time_s","duration_s",
    "air_temp_c","rh_percent","co2_ppm",
    "ppfd","pressure_kpa","gbw",
    "soil_psi_mpa","emissivity",
    "heat_transfer_w_m2_k",
    "absorbed_shortwave_w_m2",
    "incident_longwave_w_m2",
)

def _solve_dynamic(data):
    base = {
        "references":REFERENCES,
        "automatic_control":False,
        "model":"dynamic_coupled_CWE",
    }

    p = data.get("coupled_dynamic_parameters")
    history = data.get("coupled_dynamic_history")

    if not isinstance(p,dict):
        return {
            **base,
            "status":"calibration_required",
            "required":list(PARAMETERS),
        }

    if not isinstance(history,list) or not history:
        return {
            **base,
            "status":"history_required",
        }

    missing = [
        k for k in PARAMETERS
        if not finite(p.get(k))
    ]

    if missing:
        return {
            **base,
            "status":"missing_parameters",
            "missing":missing,
        }

    if not p.get("parameter_reference"):
        return {
            **base,
            "status":"provenance_required",
        }

    positive = (
        "vcmax25","jmax25","kc25","ko25",
        "gamma25","oxygen","alpha","theta",
        "g0","gs_max","psi_slope",
        "tau_open_s","tau_close_s",
        "leaf_area_m2_plant","ci_upper_ppm",
        "max_step_s","max_interval_s",
    )

    if not (
        all(p[k]>0 for k in positive)
        and p["rd25"]>=0
        and p["g1"]>=0
        and p["theta"]<=1
        and p["gs_max"]>=p["g0"]
        and p["psi50_stomata"]<0
        and p["psi_min"]<p["psi_max"]
        and -40<=p["leaf_temp_min_c"]
        <p["leaf_temp_max_c"]<=80
    ):
        return {
            **base,
            "status":"invalid_parameters",
        }

    for key in (
        "hydraulic_k","hydraulic_c",
        "heights_m","initial_psi"
    ):
        v = p.get(key)

        if not (
            isinstance(v,(list,tuple))
            and len(v)==3
            and all(finite(x) for x in v)
        ):
            return {
                **base,
                "status":"invalid_vector",
                "field":key,
            }

    if not (
        all(x>0 for x in p["hydraulic_k"])
        and all(x>0 for x in p["hydraulic_c"])
        and list(p["heights_m"])==
            sorted(p["heights_m"])
        and all(
            p["psi_min"]<=x<=p["psi_max"]
            for x in p["initial_psi"]
        )
    ):
        return {
            **base,
            "status":"invalid_hydraulic_parameters",
        }

    gs = p.get("initial_gs")

    if not (
        finite(gs)
        and p["g0"]<=gs<=p["gs_max"]
    ):
        return {
            **base,
            "status":"initial_gs_required",
        }

    old = list(p["initial_psi"])

    rows = []
    errors = []

    carbon_total = 0.0
    water_total = 0.0
    uptake_total = 0.0
    storage_total = 0.0
    duration_total = 0.0

    previous_end = None
    budget = 10000

    from math import ceil

    for index,f in enumerate(history):
        if not isinstance(f,dict) or not all(
            finite(f.get(k)) for k in FORCING
        ):
            errors.append({
                "index":index,
                "reason":"missing_forcing"
            })
            break

        duration = f["duration_s"]

        if not (
            f.get("forcing_reference")
            and 0<duration<=p["max_interval_s"]
            and -40<=f["air_temp_c"]<=70
            and 0<=f["rh_percent"]<=100
            and f["co2_ppm"]>0
            and f["ppfd"]>=0
            and f["pressure_kpa"]>0
            and f["gbw"]>0
            and 0<f["emissivity"]<=1
            and f["heat_transfer_w_m2_k"]>0
            and f["absorbed_shortwave_w_m2"]>=0
            and f["incident_longwave_w_m2"]>=0
        ):
            errors.append({
                "index":index,
                "reason":"invalid_forcing"
            })
            break

        if previous_end is not None and abs(
            f["start_time_s"]-previous_end
        )>1e-6:
            errors.append({
                "index":index,
                "reason":"history_gap"
            })
            break

        n = ceil(duration/p["max_step_s"])

        if n>budget:
            errors.append({
                "index":index,
                "reason":"step_budget_exceeded"
            })
            break

        budget -= n
        dt = duration/n

        for j in range(n):
            try:
                s = one_step(old,gs,f,p,dt)
            except (
                ArithmeticError,
                ValueError,
                TypeError,
                KeyError
            ) as exc:
                errors.append({
                    "index":index,
                    "substep":j,
                    "reason":str(exc)
                })
                break

            h = s["hydraulic"]
            old = h["potentials"]
            gs = s["gs_mol_m2_s"]

            carbon_total += (
                s["assimilation_umol_m2_s"]
                *p["leaf_area_m2_plant"]
                *dt*1e-6
            )

            water_total += (
                h["transpiration_mmol_s"]*dt
            )

            uptake_total += (
                h["root_uptake_mmol_s"]*dt
            )

            storage_total += sum(
                h["storage_change_mmol"]
            )

            duration_total += dt

            rows.append({
                **s,
                "time_s":
                    f["start_time_s"]+(j+1)*dt,
                "duration_s":dt,
            })

        if errors:
            break

        previous_end = (
            f["start_time_s"]+duration
        )

    return {
        **base,
        "status":(
            "partial_solution" if errors
            else "converged"
        ),
        "rows":rows,
        "errors":errors,
        "summary":{
            "duration_s":duration_total,
            "net_co2_mol_plant":carbon_total,
            "net_carbon_g_plant":
                carbon_total*12.0107,
            "transpiration_g_plant":
                water_total*0.01801528,
            "root_uptake_g_plant":
                uptake_total*0.01801528,
            "storage_change_g_plant":
                storage_total*0.01801528,
            "water_balance_residual_mmol":
                storage_total-
                (uptake_total-water_total),
            "final_psi_mpa":old,
            "final_gs":gs,
        } if rows else None,
    }

def report_lines(result):
    lines = [
        "حل پویای هم بسته کربن، آب و انرژی",
        "وضعیت: "+result["status"],
    ]

    s = result.get("summary")

    if not s:
        lines.append(
            "داده یا پارامتر معتبر برای حل "
            "عددی کامل در دسترس نیست."
        )
        return lines

    last = result["rows"][-1]

    lines.extend([
        f"دمای برگ مدل: "
        f"{last['leaf_temp_c']:.3f} C",

        f"VPD برگ: "
        f"{last['leaf_vpd_kpa']:.3f} kPa",

        f"جذب خالص CO2: "
        f"{last['assimilation_umol_m2_s']:.3f} "
        "umol/m2/s",

        f"CO2 داخلی برگ: "
        f"{last['ci_ppm']:.2f} ppm",

        f"محدودیت بیوشیمیایی: "
        f"{last['photosynthesis_limitation']}",

        f"هدایت روزنه ای: "
        f"{last['gs_mol_m2_s']:.5f} mol/m2/s",

        f"پتانسیل آب برگ: "
        f"{s['final_psi_mpa'][2]:.4f} MPa",

        f"تعرق تجمعی: "
        f"{s['transpiration_g_plant']:.4f} g/plant",

        f"جذب خالص کربن: "
        f"{s['net_carbon_g_plant']:.4f} g/plant",

        f"تغییر ذخیره آب: "
        f"{s['storage_change_g_plant']:.4f} g/plant",

        f"باقیمانده انرژی: "
        f"{last['energy_residual_w_m2']:.6g} W/m2",

        f"باقیمانده موازنه آب: "
        f"{s['water_balance_residual_mmol']:.6g} mmol",
    ])

    if result.get("errors"):
        lines.append(
            "حل کامل نشده است؛ نتایج فقط "
            "به بازه پردازش شده تعلق دارند."
        )

    lines.extend([
        "مدل از بازخورد تجربی کالیبره شده "
        "پتانسیل آب بر روزنه استفاده می کند.",
        "دمای برگ در هر گام شبه پایا فرض شده است.",
        "هدایت مزوفیل و آسیب حرارتی مستقل "
        "در این مرحله مدل نشده اند.",
        "جذب خالص کربن معادل رشد یا عملکرد "
        "قابل برداشت نیست.",
    ])

    return lines

def answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    terms = (
        "فتوسنتز","تعرق","روزنه","هیدرولیک",
        "کربن","انرژی","دمای برگ","پتانسیل",
        "vpd","co2","بازخورد","همزمان",
    )

    if not any(t in q for t in terms):
        return None

    return "\n".join(
        report_lines(result)+[
            "افزایش VPD ممکن است ابتدا تعرق "
            "را افزایش دهد، اما پاسخ بعدی "
            "به تامین آب و سینتیک روزنه وابسته است.",
            "افزایش نور بدون تامین آب و CO2 "
            "الزاماً جذب کربن را افزایش نمی دهد.",
            "بسته شدن روزنه می تواند همزمان "
            "جذب کربن و سرمایش تبخیری را محدود کند.",
        ]
    )


# CL122: reuse the existing numerical solver.
_original_report_lines = report_lines
_original_answer = answer

def analyze(data):
    result = _solve_dynamic(data)

    from .physiological_sensitivity import analyze as sensitivity

    if data.get("sensitivity_config") is not None:
        result["sensitivity"] = sensitivity(
            data,result,_solve_dynamic
        )

        result["references"] = list(dict.fromkeys(
            result["references"]+
            result["sensitivity"]["references"]
        ))

    return result

def report_lines(result):
    lines = _original_report_lines(result)

    if result.get("sensitivity"):
        from .physiological_sensitivity import report_lines as sr
        lines.extend(sr(result["sensitivity"]))

    return list(dict.fromkeys(lines))

def answer(question,result):
    original = _original_answer(question,result)

    if not result.get("sensitivity"):
        return original

    from .physiological_sensitivity import answer as sa

    extra = sa(question,result["sensitivity"])

    return "\\n".join(
        x for x in (original,extra) if x
    ) or None


# CL123: crop-specific knowledge and calibration.
_cl122_analyze = analyze
_cl122_report_lines = report_lines
_cl122_answer = answer

def analyze(data):
    from .crop_physiology import analyze as crop_analyze
    from .crop_physiology import prepare

    crop = crop_analyze(data)
    prepared = prepare(data,crop)

    result = _cl122_analyze(prepared)
    result["crop_physiology"] = crop

    result["references"] = list(dict.fromkeys(
        result["references"] + crop["references"]
    ))

    return result

def report_lines(result):
    from .crop_physiology import report_lines as crop_lines

    lines = _cl122_report_lines(result)

    if result.get("crop_physiology"):
        lines.extend(
            crop_lines(result["crop_physiology"])
        )

    return list(dict.fromkeys(lines))

def answer(question,result):
    from .crop_physiology import answer as crop_answer

    original = _cl122_answer(question,result)

    crop = result.get("crop_physiology")
    extra = crop_answer(question,crop) if crop else None

    lines = []

    for text in (original,extra):
        if text:
            lines.extend(text.splitlines())

    return chr(10).join(
        dict.fromkeys(lines)
    ) or None


# CL124: private mesophyll physiology.
_cl123_analyze = analyze
_cl123_report_lines = report_lines
_cl123_answer = answer

def analyze(data):
    from .mesophyll_science import analyze as mesophyll_analyze

    result = _cl123_analyze(data)
    mesophyll = mesophyll_analyze(data)

    result["mesophyll"] = mesophyll

    result["references"] = list(dict.fromkeys(
        list(result.get("references", []))
        + mesophyll["references"]
    ))

    return result

def report_lines(result):
    from .mesophyll_science import report_lines as ml

    lines = list(_cl123_report_lines(result))

    if result.get("mesophyll"):
        lines.extend(ml(result["mesophyll"]))

    return list(dict.fromkeys(lines))

def answer(question,result):
    from .mesophyll_science import answer as ma

    original = _cl123_answer(question,result)
    mesophyll = result.get("mesophyll")

    extra = ma(question,mesophyll) if mesophyll else None

    lines = []

    for text in (original,extra):
        if text:
            lines.extend(text.splitlines())

    return chr(10).join(
        dict.fromkeys(lines)
    ) or None


# CL125: private photoprotection science.
_cl124_analyze = analyze
_cl124_report_lines = report_lines
_cl124_answer = answer

def analyze(data):
    from .photoprotection_science import analyze as pa

    result = _cl124_analyze(data)
    photo = pa(data)
    result["photoprotection"] = photo

    result["references"] = list(dict.fromkeys(
        list(result.get("references", []))
        + photo["references"]
    ))

    return result

def report_lines(result):
    from .photoprotection_science import report_lines as pl

    lines = list(_cl124_report_lines(result))

    if result.get("photoprotection"):
        lines.extend(pl(result["photoprotection"]))

    return list(dict.fromkeys(lines))

def answer(question,result):
    from .photoprotection_science import answer as pa

    original = _cl124_answer(question,result)
    photo = result.get("photoprotection")

    extra = pa(question,photo) if photo else None

    lines = []

    for text in (original,extra):
        if text:
            lines.extend(text.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None


# CL130: private morphology integration

_cl130_previous_analyze = analyze
_cl130_previous_report = report_lines
_cl130_previous_answer = answer


def analyze(data):
    from .plant_morphology import analyze as morphology

    result = _cl130_previous_analyze(data)

    if isinstance(result,dict) and isinstance(data,dict):
        inputs = data.get("plant_morphology")

        if isinstance(inputs,dict):
            result["plant_morphology"] = morphology(inputs)

    return result


def report_lines(result):
    from .plant_morphology import report_lines as morphology

    lines = list(_cl130_previous_report(result))

    if result.get("plant_morphology"):
        lines.extend(
            morphology(result["plant_morphology"])
        )

    return list(dict.fromkeys(lines))


def answer(question,result):
    from .plant_morphology import answer as morphology

    original = _cl130_previous_answer(question,result)
    extra = None

    if result.get("plant_morphology"):
        extra = morphology(
            question,result["plant_morphology"]
        )

    lines = []

    for text in (original,extra):
        if text:
            lines.extend(text.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None


# CL136: Carbon capacity and growth demand.
_cl136_previous_analyze = analyze
_cl136_previous_report_lines = report_lines
_cl136_previous_answer = answer

def analyze(data):
    from .carbon_capacity import analyze as capacity
    result = _cl136_previous_analyze(data)
    result["carbon_capacity"] = capacity(data)
    return result

def report_lines(result):
    from .carbon_capacity import report_lines as capacity_lines
    lines = list(_cl136_previous_report_lines(result))
    if result.get("carbon_capacity"):
        lines.extend(capacity_lines(result["carbon_capacity"]))
    return list(dict.fromkeys(lines))

def answer(question,result):
    from .carbon_capacity import answer as capacity_answer
    original = _cl136_previous_answer(question,result)
    extra = capacity_answer(
        question,result.get("carbon_capacity",{})
    )
    lines = []
    for item in (original,extra):
        if item:
            lines.extend(item.splitlines())
    return chr(10).join(dict.fromkeys(lines)) or None


# CL137: Multilayer canopy light reasoning.
_cl137_previous_analyze = analyze
_cl137_previous_report_lines = report_lines
_cl137_previous_answer = answer

def analyze(data):
    from .canopy_light_layers import analyze as canopy
    result = _cl137_previous_analyze(data)
    result["canopy_light_layers"] = canopy(data)
    return result

def report_lines(result):
    from .canopy_light_layers import report_lines as canopy_lines

    lines = list(_cl137_previous_report_lines(result))

    if result.get("canopy_light_layers"):
        lines.extend(
            canopy_lines(result["canopy_light_layers"])
        )

    return list(dict.fromkeys(lines))

def answer(question,result):
    from .canopy_light_layers import answer as canopy_answer

    original = _cl137_previous_answer(question,result)

    extra = canopy_answer(
        question,result.get("canopy_light_layers",{})
    )

    lines = []

    for item in (original,extra):
        if item:
            lines.extend(item.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None


# CL138: Conditional daily canopy carbon budget.
_cl138_previous_analyze = analyze
_cl138_previous_report_lines = report_lines
_cl138_previous_answer = answer

def analyze(data):
    from .canopy_carbon_budget import analyze as budget

    result = _cl138_previous_analyze(data)

    result["canopy_carbon_budget"] = budget(
        data,result.get("canopy_light_layers") or {}
    )

    return result

def report_lines(result):
    from .canopy_carbon_budget import report_lines as budget

    lines = list(_cl138_previous_report_lines(result))

    lines.extend(
        budget(result.get("canopy_carbon_budget") or {})
    )

    return list(dict.fromkeys(lines))

def answer(question,result):
    from .canopy_carbon_budget import answer as budget

    original = _cl138_previous_answer(question,result)

    extra = budget(
        question,result.get("canopy_carbon_budget") or {}
    )

    lines = []

    for item in (original,extra):
        if item:
            lines.extend(item.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None


# CL139: Integrated physiological reasoning.
_cl139_previous_analyze = analyze
_cl139_previous_report_lines = report_lines
_cl139_previous_answer = answer

def analyze(data):
    from .physiological_reasoning import analyze as reason

    result = _cl139_previous_analyze(data)

    result["physiological_reasoning"] = reason(
        data,result
    )

    return result

def report_lines(result):
    from .physiological_reasoning import report_lines as reason

    lines = list(_cl139_previous_report_lines(result))

    if result.get("physiological_reasoning"):
        lines.extend(
            reason(result["physiological_reasoning"])
        )

    return list(dict.fromkeys(lines))

def answer(question,result):
    from .physiological_reasoning import answer as reason

    original = _cl139_previous_answer(question,result)

    extra = reason(
        question,
        result.get("physiological_reasoning") or {}
    )

    lines = []

    for text in (original,extra):
        if text:
            lines.extend(text.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None


# CL140: Multivariate physiological sensitivity.
_cl140_previous_analyze = analyze
_cl140_previous_report_lines = report_lines
_cl140_previous_answer = answer

def analyze(data):
    from .multivariate_sensitivity import analyze as sensitivity

    result = _cl140_previous_analyze(data)

    result["multivariate_sensitivity"] = sensitivity(
        data,result
    )

    return result

def report_lines(result):
    from .multivariate_sensitivity import report_lines as sensitivity

    lines = list(_cl140_previous_report_lines(result))

    lines.extend(
        sensitivity(
            result.get("multivariate_sensitivity") or {}
        )
    )

    return list(dict.fromkeys(lines))

def answer(question,result):
    from .multivariate_sensitivity import answer as sensitivity

    original = _cl140_previous_answer(question,result)

    extra = sensitivity(
        question,
        result.get("multivariate_sensitivity") or {}
    )

    lines = []

    for text in (original,extra):
        if text:
            lines.extend(text.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None
