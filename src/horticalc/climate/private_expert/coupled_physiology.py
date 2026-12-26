"""Private coupled C3 leaf physiology.
No fabricated crop coefficients.
Fixed measured leaf temperature.
Steady-state carbon and hydraulic coupling.
"""

from math import isfinite, exp, sqrt
from .photosynthesis_science import fvcb, electron_transport
from .gas_exchange_science import medlyn

REFERENCES = [
    "Tuzet et al. (2003). DOI:10.1046/j.1365-3040.2003.01035.x",
    "Kim and Lieth (2003). DOI:10.1093/aob/mcg080",
    "Farquhar et al. (1980). DOI:10.1007/BF00386231",
    "Medlyn et al. (2011). DOI:10.1111/j.1365-2486.2010.02375.x",
    "Kennedy et al. (2019). DOI:10.1029/2018MS001500",
]

def num(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def es(t):
    return 0.6108*exp(17.27*t/(t+237.3))

def bisect(fn,lo,hi,tol=1e-7,steps=100):
    a,b = fn(lo),fn(hi)

    if not num(a) or not num(b):
        return None

    if abs(a)<=tol:
        return lo
    if abs(b)<=tol:
        return hi
    if a*b>0:
        return None

    for _ in range(steps):
        mid = (lo+hi)/2
        value = fn(mid)

        if not num(value):
            return None

        if abs(value)<=tol:
            return mid

        if a*value<=0:
            hi,b = mid,value
        else:
            lo,a = mid,value

    return None

def series(g1,g2):
    if g1<=0 or g2<=0:
        return 0.0
    return 1/(1/g1+1/g2)

def hydraulic_factor(psi,psi50,slope):
    # Empirical stomatal response, not xylem PLC.
    z = slope*(psi-psi50)

    if z>=60:
        return 1.0
    if z<=-60:
        return 0.0

    return 1/(1+exp(-z))

BASE_FIELDS = (
    "air_temp_c",
    "leaf_temp_c",
    "rh_percent",
    "air_pressure_kpa",
    "co2_ppm",
    "ppfd_umol_m2_s",
    "vcmax_at_leaf_temp_umol_m2_s",
    "kc_at_leaf_temp_umol_mol",
    "ko_at_leaf_temp_mmol_mol",
    "gamma_star_at_leaf_temp_umol_mol",
    "oxygen_mmol_mol",
    "rd_at_leaf_temp_umol_m2_s",
    "jmax_at_leaf_temp_umol_m2_s",
    "effective_quantum_yield",
    "electron_transport_curvature",
    "medlyn_g0",
    "medlyn_g1",
    "boundary_conductance_water_mol_m2_s",
    "boundary_conductance_co2_mol_m2_s",
)

HYD_FIELDS = (
    "root_water_potential_mpa",
    "hydraulic_conductance_mmol_m2_s_mpa",
    "stomatal_psi50_mpa",
    "stomatal_psi_slope_per_mpa",
)

def solve(data):
    missing = [
        k for k in BASE_FIELDS
        if not num(data.get(k))
    ]

    if missing:
        return {
            "status":"insufficient_data",
            "missing":missing
        }

    if data.get("photosynthetic_pathway")!="C3":
        return {"status":"C3_scope_required"}

    if not data.get("parameter_reference"):
        return {"status":"parameter_provenance_required"}

    t = data["air_temp_c"]
    tl = data["leaf_temp_c"]
    rh = data["rh_percent"]
    p = data["air_pressure_kpa"]
    ca = data["co2_ppm"]
    gbw = data["boundary_conductance_water_mol_m2_s"]
    gbc = data["boundary_conductance_co2_mol_m2_s"]
    g0 = data["medlyn_g0"]
    g1 = data["medlyn_g1"]

    if not (
        -40<=t<=70 and -40<=tl<=70
        and 0<=rh<=100
        and p>0 and ca>0
        and gbw>0 and gbc>0
        and g0>0 and g1>=0
    ):
        return {"status":"invalid_input"}

    ea = es(t)*rh/100
    deficit = es(tl)-ea

    if deficit<=0 or es(tl)>=p or ea>=p:
        return {
            "status":"outside_evaporative_scope",
            "leaf_vpd_kpa":deficit
        }

    j = electron_transport(
        data["ppfd_umol_m2_s"],
        data["jmax_at_leaf_temp_umol_m2_s"],
        data["effective_quantum_yield"],
        data["electron_transport_curvature"]
    )

    if j is None:
        return {"status":"invalid_electron_transport"}

    hydraulic = all(
        num(data.get(k)) for k in HYD_FIELDS
    )

    # A partial hydraulic parameter set is not a calibrated hydraulic solution.
    if any(data.get(k) is not None for k in ("stomatal_psi50_mpa","stomatal_psi_slope_per_mpa")) and not hydraulic:
        return {"status":"incomplete_hydraulic_calibration","missing":[k for k in HYD_FIELDS if not num(data.get(k))]}
    if hydraulic:
        k = data["hydraulic_conductance_mmol_m2_s_mpa"]
        root = data["root_water_potential_mpa"]
        psi50 = data["stomatal_psi50_mpa"]
        slope = data["stomatal_psi_slope_per_mpa"]

        if k<=0 or slope<=0:
            return {"status":"invalid_hydraulic_parameters"}

    def biochemical(ci):
        return fvcb(
            ci,
            data["oxygen_mmol_mol"],
            data["vcmax_at_leaf_temp_umol_m2_s"],
            data["kc_at_leaf_temp_umol_mol"],
            data["ko_at_leaf_temp_mmol_mol"],
            data["gamma_star_at_leaf_temp_umol_mol"],
            j,
            data["rd_at_leaf_temp_umol_m2_s"],
            data.get("tpu_at_leaf_temp_umol_m2_s")
        )

    from .mesophyll_science import documented_gm
    gm = documented_gm(data)
    if gm is not None and (not num(gm) or gm<=0):
        return {"status":"invalid_mesophyll_conductance"}

    def conductance_root(fn, low, high, upper):
        # Safeguarded regula falsi. Preserve bracket, force periodic bisection,
        # and verify the actual residual rather than accepting a narrow interval.
        lower = fn(low)
        if not num(lower) or not num(upper) or lower > 0 or upper < 0:
            return bisect(fn, low, high)
        if abs(lower) <= 1e-9:
            return low
        if abs(upper) <= 1e-9:
            return high
        for step in range(24):
            x = low - (high-low) * (lower/(upper-lower))
            if not low < x < high or step % 5 == 4:
                x = (low+high)/2
            value = fn(x)
            if not num(value):
                return bisect(fn, low, high)
            if abs(value) <= 1e-9:
                return x
            if value < 0:
                low, lower = x, value
            else:
                high, upper = x, value
        return bisect(fn, low, high)

    def state(cc):
        bio = biochemical(cc)

        if bio is None:
            return None

        a = bio["net_assimilation_umol_m2_s"]

        # Daytime positive-assimilation model.
        if a<0:
            return None

        ci = cc+a/gm if gm else cc
        cs = ca-a/gbc

        if not isfinite(a) or not isfinite(cs) or cs<=0:
            return None

        carbon_term = 1.6*a/cs

        def evaluate(gs):
            gw = series(gs,gbw)
            e = gw*deficit/p*1000

            # Algebraically identical surface deficit without subtracting
            # two nearly equal vapour pressures at high conductance.
            ds = deficit * (gbw/(gbw+gs))
            if ds <= 0 or not isfinite(ds):
                return None
            # Medlyn inputs already checked at solve/state entry.
            target = g0 + carbon_term*(1+g1/sqrt(ds))
            if not isfinite(target):
                return None

            psi = None
            factor = None

            if hydraulic:
                psi = root-e/k
                factor = hydraulic_factor(
                    psi,psi50,slope
                )
                target = g0+(target-g0)*factor

            return {
                "gs":gs,
                "target":target,
                "e":e,
                "psi":psi,
                "factor":factor,
                "ds":ds,
            }

        def gs_residual(gs):
            v = evaluate(gs)
            return (
                gs-v["target"]
                if v is not None else None
            )

        hi = max(1.0,g0*2)

        for _ in range(20):
            r = gs_residual(hi)
            if r is not None and r>=0:
                break
            hi *= 2
        else:
            return None

        gs = conductance_root(gs_residual,g0,hi,r)

        if gs is None:
            return None

        v = evaluate(gs)

        if v is None:
            return None

        gc = series(gs/1.6,gbc)
        diffusion = gc*(ca-ci)

        return {
            **v,
            "a":a,
            "ci":ci,
            "cc":cc,
            "cs":cs,
            "diffusion":diffusion,
            "carbon_residual":a-diffusion,
            "bio":bio,
        }

    def residual(ci):
        s = state(ci)
        return s["carbon_residual"] if s else None

    # Find valid sign-changing intervals.
    brackets = []
    previous = None

    for i in range(129):
        ci = ca*i/128
        r = residual(ci)

        if not num(r):
            previous = None
            continue

        if abs(r)<=1e-7:
            brackets.append((ci,ci))
            previous = None
            continue

        if previous is not None:
            old_ci,old_r = previous

            if old_r*r<0:
                brackets.append((old_ci,ci))

        previous = (ci,r)

    if len(brackets)!=1:
        return {
            "status":"no_unique_bracket",
            "bracket_count":len(brackets)
        }

    lo,hi = brackets[0]
    ci = lo if lo==hi else bisect(residual,lo,hi)

    if ci is None:
        return {"status":"not_converged"}

    s = state(ci)

    if s is None:
        return {"status":"not_converged"}

    if abs(s["carbon_residual"])>1e-6:
        return {"status":"carbon_balance_failed"}

    if abs(s["gs"]-s["target"])>1e-6:
        return {"status":"stomatal_balance_failed"}

    return {
        "status":"converged",
        "scope":"steady_state_C3_leaf",
        "leaf_temperature_fixed":True,
        "hydraulic_coupling":hydraulic,
        "parameter_reference":data["parameter_reference"],
        "assimilation_umol_m2_s":s["a"],
        "ci_umol_mol":s["ci"],
        "cc_umol_mol":s["cc"],
        "surface_co2_umol_mol":s["cs"],
        "gs_water_mol_m2_s":s["gs"],
        "transpiration_mmol_m2_s":s["e"],
        "leaf_water_potential_mpa":s["psi"],
        "hydraulic_stomatal_factor":s["factor"],
        "leaf_vpd_kpa":deficit,
        "surface_vpd_kpa":s["ds"],
        "limiting_branch":s["bio"]["limiting_branch"],
        "carbon_residual_umol_m2_s":s["carbon_residual"],
        "stomatal_residual_mol_m2_s":s["gs"]-s["target"],
        "iwue_umol_mol":s["a"]/s["gs"],
        "wue_umol_mmol":
            s["a"]/s["e"] if s["e"]>0 else None,
        "automatic_control":False,
    }

def integrate_carbon(history,max_gap_seconds):
    """Trapezoidal integration of signed net leaf flux."""
    if not num(max_gap_seconds) or max_gap_seconds<=0:
        return None

    if not isinstance(history,list) or len(history)<2:
        return None

    total = 0.0
    covered = 0.0
    skipped = 0.0

    for left,right in zip(history,history[1:]):
        if not isinstance(left,dict) or not isinstance(right,dict):
            return None

        t0 = left.get("timestamp_epoch_s")
        t1 = right.get("timestamp_epoch_s")

        if not num(t0) or not num(t1) or t1<=t0:
            return None

        dt = t1-t0
        a0 = left.get("net_assimilation_umol_m2_s")
        a1 = right.get("net_assimilation_umol_m2_s")

        if dt>max_gap_seconds or not num(a0) or not num(a1):
            skipped += dt
            continue

        total += (a0+a1)*0.5*dt
        covered += dt

    if covered==0:
        return None

    return {
        "net_carbon_mol_m2":total/1e6,
        "net_carbon_g_m2":total/1e6*12.011,
        "covered_seconds":covered,
        "skipped_seconds":skipped,
        "coverage_fraction":covered/(covered+skipped),
        "scope":"leaf_area_not_whole_plant",
        "complete_record":skipped==0,
    }

def scenarios(data,baseline):
    if baseline.get("status")!="converged":
        return []

    requested = data.get("physiology_scenarios")

    if not isinstance(requested,list):
        return []

    output = []

    # Leaf temperature fixed; no energy balance prediction.
    allowed = {
        "co2_ppm",
        "rh_percent",
        "ppfd_umol_m2_s",
        "root_water_potential_mpa"
    }

    for scenario in requested[:24]:
        if not isinstance(scenario,dict):
            continue

        if not scenario or not set(scenario)<=allowed:
            continue

        if not all(num(v) for v in scenario.values()):
            continue

        if (
            "root_water_potential_mpa" in scenario
            and not baseline["hydraulic_coupling"]
        ):
            continue

        result = solve({**data,**scenario})

        item = {
            "changes":scenario,
            "result":result,
            "conditional_prediction":True,
        }

        if result.get("status")=="converged":
            item["delta_assimilation"] = (
                result["assimilation_umol_m2_s"]
                - baseline["assimilation_umol_m2_s"]
            )

            item["delta_transpiration"] = (
                result["transpiration_mmol_m2_s"]
                - baseline["transpiration_mmol_m2_s"]
            )

        output.append(item)

    return output

CROP_KNOWLEDGE = {
    "pepper":{
        "pathway":"C3",
        "context_fa":
            "فلفل دلمه‌ای: بار میوه، وضعیت آبی و توزیع تعرق بین برگ و میوه در تفسیر اهمیت دارند."
    },
    "tomato":{
        "pathway":"C3",
        "context_fa":
            "گوجه‌فرنگی: بار خوشه‌ها، سن برگ و تفاوت ظرفیت برگ‌های تاج گیاه بررسی شود."
    },
    "cucumber":{
        "pathway":"C3",
        "context_fa":
            "خیار: رشد سریع سطح برگ و تغییرات آب‌رسانی در طول روز بررسی شود."
    },
    "eggplant":{
        "pathway":"C3",
        "context_fa":
            "بادمجان: مرحله رشد، بار میوه و ناهمگنی تابش در تاج گیاه بررسی شود."
    },
    "lettuce":{
        "pathway":"C3",
        "context_fa":
            "کاهو: اقلیم برگ‌های جوان داخلی ممکن است با اقلیم اندازه‌گیری‌شده بالای تاج متفاوت باشد."
    },
}

def _cl141_previous_analyze(data):
    from . import coupled_energy, canopy_physiology, stomatal_dynamics, dynamic_hydraulics
    from . import coupled_dynamic, greenhouse_mass_balance, greenhouse_thermodynamics
    from .model_selection import execution_request, execute_request
    request = execution_request(
        data, topics=data.get("analysis_topics") or ()
    )
    from math import isfinite

    def valid_flux(value):
        return (
            isinstance(value, (int, float))
            and not isinstance(value, bool)
            and isfinite(value)
        )

    flux_sources = {
        key: "measured"
        for key in (
            "crop_net_co2_uptake_mol_s",
            "crop_transpiration_kg_h",
        )
        if valid_flux(data.get(key))
    }
    greenhouse_cache = {}
    flux_reconciliation = {}
    def greenhouse(upstream):
        if not greenhouse_cache:
            canopy = upstream.get("canopy") or {}
            dynamic = upstream.get("dynamic") or {}
            greenhouse_data = dict(data)
            canopy_data = canopy_physiology.greenhouse_inputs(data,canopy)
            count = data.get("represented_plants")
            if count and data.get("cultivation_environment")=="greenhouse" and dynamic.get("status")=="converged":
                summary = dynamic["summary"]
                duration = summary["duration_s"]
                if duration>0:
                    for key,value in (
                        ("crop_net_co2_uptake_mol_s", summary["plant_net_co2_mol_plant"]*count/duration),
                        ("crop_transpiration_kg_h", summary["transpiration_g_plant"]*count*3.6/duration)):
                        if not valid_flux(greenhouse_data.get(key)) and valid_flux(value):
                            greenhouse_data[key] = value
                            flux_sources[key] = "dynamic_mean_per_plant_times_count"
                            if canopy_data.get(key) is not None:
                                flux_reconciliation[key] = {"dynamic_history_mean":value,
                                    "canopy_snapshot":canopy_data[key],"time_basis_equal":False,
                                    "combined_by_averaging":False}
            for key in ("crop_net_co2_uptake_mol_s","crop_transpiration_kg_h","canopy_flux_layers"):
                candidate = canopy_data.get(key)
                if key == "canopy_flux_layers":
                    if greenhouse_data.get(key) is None and candidate is not None:
                        greenhouse_data[key] = candidate
                elif not valid_flux(greenhouse_data.get(key)) and valid_flux(candidate):
                    greenhouse_data[key] = candidate
                    flux_sources[key] = "canopy_snapshot"
            greenhouse_cache.update(greenhouse_data)
        return greenhouse_cache
    def feedback_run(upstream):
        dynamic = upstream.get("dynamic") or {}
        thermal = (upstream.get("thermal") or {}).get("solution") or {}
        feedback = greenhouse_thermodynamics.plant_air_projection(greenhouse_cache or data,dynamic,thermal,flux_sources)
        feedback["exchange_trials"] = greenhouse_thermodynamics.paired_exchange(greenhouse_cache or data,dynamic,flux_sources,feedback)
        return feedback
    handlers = {
        "leaf":lambda _:solve(data),
        "energy":lambda _:coupled_energy.analyze(data),
        "dynamic":lambda _:coupled_dynamic.analyze(data),
        "canopy":lambda _:canopy_physiology.analyze(data),
        "stomatal":lambda _:stomatal_dynamics.analyze(data),
        "hydraulic":lambda _:dynamic_hydraulics.analyze(data),
        "mass":lambda u:greenhouse_mass_balance.analyze(greenhouse(u)),
        "thermal":lambda u:greenhouse_thermodynamics.analyze(greenhouse(u)),
        "feedback":feedback_run,
    }
    def deferred(name,node):
        # The dynamic owner also produces independent morphology, light and
        # biochemical knowledge; retain that evidence without attempting C3
        # integration when its numerical prerequisites are absent.
        if name=="dynamic":
            if node.get("not_requested"):
                return {
                    "status": "not_requested",
                    "missing": [],
                    "summary": {},
                    "references": [],
                    "findings": [],
                    "automatic_control": False,
                }
            value = coupled_dynamic.analyze(data, numerical=False)
            if not node["applicable"]:
                value["status"] = "photosynthetic_pathway_not_applicable"
            return value
        status = "insufficient_data" if node["applicable"] else "not_applicable"
        item={"status":status,"missing":node["missing"],"automatic_control":False}
        if name=="leaf":
            return item
        if name=="feedback":
            return dict(item,forecast_valid=False,exchange_trials=[])
        return {"solution":item,"references":[],"findings":[],"scenarios":[],
                "layer_summary":[],"automatic_control":False}
    values,execution = execute_request(request,handlers,deferred)
    result,energy,canopy,stomatal,hydraulic,dynamic,mass,thermal,feedback = (
        values[k] for k in ("leaf","energy","canopy","stomatal","hydraulic","dynamic","mass","thermal","feedback"))
    carbon = integrate_carbon(
        data.get("leaf_carbon_history"),
        data.get("max_history_gap_seconds")
    )

    crop = CROP_KNOWLEDGE.get(
        str(data.get("crop","")).lower()
    )

    return {
        "coupled_solution":result,
        "preexecution":{**request,"trace":execution},
        "coupled_energy":energy,
        "dynamic_flux_sources":flux_sources,
        "flux_reconciliation":flux_reconciliation,
        "plant_air_projection":feedback,
        "greenhouse_mass_balance":mass,
        "greenhouse_thermodynamics":thermal,
        "canopy_physiology":canopy,
        "stomatal_dynamics":stomatal,
        "dynamic_hydraulics":hydraulic,
        "coupled_dynamic":dynamic,
        "carbon_integral":carbon,
        "scenario_comparison":(
            scenarios(data,result)
            if request.get("execution_mode") == "comprehensive"
            or data.get("include_scenarios") is True
            or bool(data.get("physiology_scenarios"))
            or "leaf" in request["requested"]
            else []
        ),
        "crop_knowledge":crop,
        "references":list(dict.fromkeys(REFERENCES + energy["references"] + mass["references"] + thermal["references"] + canopy["references"] + stomatal["references"] + hydraulic["references"] + dynamic["references"])),
        "automatic_control":False,
    }

def _cl141_previous_report_lines(result):
    s = result["coupled_solution"]
    lines = ["تحلیل یکپارچه کربن، آب و روزنه"]

    crop = result.get("crop_knowledge")

    if crop:
        lines.append(crop["context_fa"])

    if s["status"]!="converged":
        lines.append(
            "حل مشترک مدل معتبر در دسترس نیست: "
            +s["status"]
        )

        if s.get("missing"):
            lines.append(
                "داده‌های لازم: "+", ".join(s["missing"])
            )

    else:
        labels = {
            "assimilation_umol_m2_s":"جذب خالص CO2",
            "ci_umol_mol":"CO2 بین سلولی",
            "gs_water_mol_m2_s":"هدایت روزنه‌ای",
            "transpiration_mmol_m2_s":"شار تعرق",
            "leaf_water_potential_mpa":"پتانسیل آب برگ",
            "iwue_umol_mol":"کارایی ذاتی مصرف آب",
        }

        for key,label in labels.items():
            value = s.get(key)

            if num(value):
                lines.append(
                    f"{label}: {value:.4f} [{key}]"
                )

        lines.append(
            "شاخه محدودکننده مدل: "+s["limiting_branch"]
        )

        if not s["hydraulic_coupling"]:
            lines.append(
                "بازخورد هیدرولیکی به دلیل نبود پارامتر کامل فعال نیست."
            )

        lines.append(
            "همگرایی عددی به معنی اعتبار زیستی قطعی مدل نیست."
        )

    carbon = result.get("carbon_integral")

    if carbon:
        lines.append(
            f"موازنه کربن برگ در بازه پوشش داده‌شده: "
            f"{carbon['net_carbon_g_m2']:.3f} g C/m²"
        )

        lines.append(
            f"پوشش زمانی: {carbon['coverage_fraction']*100:.1f}%"
        )

    for item in result["scenario_comparison"]:
        if "delta_assimilation" in item:
            lines.append(
                f"سناریوی {item['changes']}: "
                f"تغییر جذب کربن {item['delta_assimilation']:.4f} "
                f"و تغییر تعرق {item['delta_transpiration']:.4f}"
            )

    lines.append(
        "تمام پیش‌بینی‌ها مشروط به پارامترها و دمای ثابت برگ هستند."
    )

    from .coupled_energy import report_lines as energy_lines
    if result.get('coupled_energy'):
        lines.extend(energy_lines(result['coupled_energy']))
    from .greenhouse_mass_balance import report_lines as mass_lines
    if result.get('greenhouse_mass_balance'):
        lines.extend(mass_lines(result['greenhouse_mass_balance']))
    from .greenhouse_thermodynamics import report_lines as thermal_lines
    if result.get('greenhouse_thermodynamics'):
        lines.extend(thermal_lines(result['greenhouse_thermodynamics']))
    from .canopy_physiology import report_lines as canopy_lines
    if result.get('canopy_physiology'):
        lines.extend(canopy_lines(result['canopy_physiology']))
    from .stomatal_dynamics import report_lines as stomatal_lines
    if result.get('stomatal_dynamics'):
        lines.extend(stomatal_lines(result['stomatal_dynamics']))
    from .dynamic_hydraulics import report_lines as hydraulic_lines
    if result.get('dynamic_hydraulics'):
        lines.extend(hydraulic_lines(result['dynamic_hydraulics']))
    from .coupled_dynamic import report_lines as dynamic_lines
    if result.get('coupled_dynamic'):
        lines.extend(dynamic_lines(result['coupled_dynamic']))
    return lines

def _cl141_previous_answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    terms = (
        "فتوسنتز","تعرق","روزنه","کربن",
        "co2","co₂","vpd","هیدرولیک",
        "سناریو","کارایی","موازنه"
    )

    from .greenhouse_mass_balance import answer as mass_answer
    mass = result.get('greenhouse_mass_balance')
    mt = mass_answer(question,mass) if mass else None
    from .greenhouse_thermodynamics import answer as thermal_answer
    thermal = result.get('greenhouse_thermodynamics')
    tt = thermal_answer(question,thermal) if thermal else None
    mt = '\n'.join(x for x in (mt,tt) if x) or None
    from .canopy_physiology import answer as canopy_answer
    canopy = result.get('canopy_physiology')
    ct = canopy_answer(question,canopy) if canopy else None
    mt = '\n'.join(x for x in (mt,ct) if x) or None
    from .stomatal_dynamics import answer as stomatal_answer
    stomatal = result.get('stomatal_dynamics')
    st = stomatal_answer(question,stomatal) if stomatal else None
    mt = '\n'.join(x for x in (mt,st) if x) or None
    from .dynamic_hydraulics import answer as hydraulic_answer
    hydraulic = result.get('dynamic_hydraulics')
    ht = hydraulic_answer(question,hydraulic) if hydraulic else None
    mt = '\n'.join(x for x in (mt,ht) if x) or None
    from .coupled_dynamic import answer as dynamic_answer
    dynamic = result.get('coupled_dynamic')
    dy = dynamic_answer(question,dynamic) if dynamic else None
    mt = '\n'.join(x for x in (mt,dy) if x) or None
    if not any(term in q for term in terms):
        return mt

    lines = report_lines(result)

    s = result["coupled_solution"]

    if s["status"]!="converged":
        lines.append(
            "برای پیش‌بینی عددی باید پارامترهای معتبر محصول و داده‌های لازم تکمیل شوند؛ از ضرایب حدسی استفاده نمی‌شود."
        )
    else:
        lines.append(
            "تغییر یک عامل باید همراه با پاسخ جذب کربن، تعرق و وضعیت آبی بررسی شود."
        )

    if mt:
        lines.extend(mt.splitlines())
    return "\n".join(dict.fromkeys(lines))


# CL141: Conditional gas exchange sensitivity.

def _cl142_previous_analyze(data):
    from .gas_exchange_sensitivity import analyze as gas_sensitivity

    result = _cl141_previous_analyze(data)

    result["gas_exchange_sensitivity"] = gas_sensitivity(
        data,solve
    )

    return result

def _cl142_previous_report_lines(result):
    from .gas_exchange_sensitivity import report_lines as gas_lines

    lines = list(_cl141_previous_report_lines(result))

    lines.extend(
        gas_lines(
            result.get("gas_exchange_sensitivity") or {}
        )
    )

    return list(dict.fromkeys(lines))

def _cl142_previous_answer(question,result):
    from .gas_exchange_sensitivity import answer as gas_answer

    original = _cl141_previous_answer(question,result)

    extra = gas_answer(
        question,
        result.get("gas_exchange_sensitivity") or {}
    )

    lines = []

    for text in (original,extra):
        if text:
            lines.extend(text.splitlines())

    return chr(10).join(dict.fromkeys(lines)) or None


# CL142: Hydraulic-stomatal coupling.

def _cl144_previous_analyze(data):
    from .hydraulic_stomatal_coupling import (
        analyze as hydraulic_coupling
    )

    result = _cl142_previous_analyze(data)

    from .hydraulic_input_bridge import prepare
    hydraulic_data, provenance = prepare(data, result.get("coupled_solution"))
    result["hydraulic_stomatal_coupling"] = hydraulic_coupling(hydraulic_data)
    result["hydraulic_stomatal_coupling"]["input_provenance"] = provenance

    return result

def _cl144_previous_report(result):
    from .hydraulic_stomatal_coupling import (
        report_lines as hydraulic_lines
    )

    lines = list(
        _cl142_previous_report_lines(result)
    )

    lines.extend(
        hydraulic_lines(
            result.get(
                "hydraulic_stomatal_coupling"
            ) or {}
        )
    )

    return list(dict.fromkeys(lines))

def _cl144_previous_answer(question,result):
    from .hydraulic_stomatal_coupling import (
        answer as hydraulic_answer
    )

    original = _cl142_previous_answer(
        question,result
    )

    extra = hydraulic_answer(
        question,
        result.get(
            "hydraulic_stomatal_coupling"
        ) or {}
    )

    lines = []

    for text in (original,extra):
        if text:
            lines.extend(text.splitlines())

    return chr(10).join(
        dict.fromkeys(lines)
    ) or None


# CL144: Hydraulic decision intelligence

from .hydraulic_decision import (
    analyze as _hydraulic_decision_analyze,
    report_lines as _hydraulic_decision_report,
    answer as _hydraulic_decision_answer,
)



def _cl144_find(obj):
    if isinstance(obj, dict):
        if "hydraulic_stomatal_coupling" in obj:
            return obj["hydraulic_stomatal_coupling"]

        for value in obj.values():
            found = _cl144_find(value)
            if found is not None:
                return found

    elif isinstance(obj, list):
        for value in obj:
            found = _cl144_find(value)
            if found is not None:
                return found

    return None


def analyze(data):
    result = _cl144_previous_analyze(data)

    result["hydraulic_decision"] = (
        _hydraulic_decision_analyze(
            _cl144_find(result)
        )
    )

    return result


def report_lines(result):
    lines = list(_cl144_previous_report(result))

    lines.extend(
        _hydraulic_decision_report(
            result.get("hydraulic_decision")
        )
    )

    return list(dict.fromkeys(lines))


def answer(question, result):
    if result.get("hydraulic_decision"):
        response = _hydraulic_decision_answer(
            question,
            result["hydraulic_decision"],
        )

        if response:
            return response

    return _cl144_previous_answer(
        question, result
    )

