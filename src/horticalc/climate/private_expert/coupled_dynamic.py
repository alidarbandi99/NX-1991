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

def _kinetics(t,ppfd,p):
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

    return vc,kc,ko,gamma,j,rd


def biochemistry(ci,t,ppfd,p,kinetics=None):
    vc,kc,ko,gamma,j,rd = kinetics or _kinetics(t,ppfd,p)
    from .photosynthesis_science import fvcb
    bio = fvcb(ci,p["oxygen"],vc,kc,ko,gamma,j,rd,p.get("tpu"))
    if bio is None:
        raise ArithmeticError("invalid FvCB state")
    branch = bio["limiting_branch"]
    return bio["net_assimilation_umol_m2_s"],{"rubisco":"Rubisco","tpu":"TPU"}.get(branch,branch)

def carbon(gs,t,f,p):
    # Stomatal and boundary conductance
    # to CO2, in series.
    gc = 1/(
        1/(gs/1.6)+1/(f["gbw"]/1.37)
    )

    # Solve directly for chloroplastic CO2 with optional mesophyll resistance.
    gm = p.get("gm")
    if gm is not None:
        from .mesophyll_science import series_conductance
        gc = series_conductance(gc,gm)
        if not gc:
            raise ArithmeticError("invalid mesophyll conductance")
    ca = f["co2_ppm"]

    kinetics = _kinetics(t,f["ppfd"],p)
    def residual(ci):
        a,_ = biochemistry(
            ci,t,f["ppfd"],p,kinetics
        )
        return a-gc*(ca-ci)

    # Ci can exceed Ca during net respiration.
    ci = bisect(
        residual,0,
        p["ci_upper_ppm"]
    )

    a,limit = biochemistry(
        ci,t,f["ppfd"],p,kinetics
    )

    return a,ci + (a/gm if gm else 0),limit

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
        # Avoid rejecting a valid warm solution when only the lower
        # bracket lies below the dew point.
        low = p["leaf_temp_min_c"]
        ea = es(f["air_temp_c"])*f["rh_percent"]/100
        if es(low)<=ea:
            from math import log
            z = log(ea/0.6108)
            low = 237.3*z/(17.27-z)+1e-7
            if low>=p["leaf_temp_max_c"]:
                raise ArithmeticError("condensation regime not supported")
        t = bisect(
            lambda t:exchange(t,g,f)[
                "energy_residual_w_m2"
            ],
            low,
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
            dt,
            root_uptake_limit=f.get("_root_uptake_limit_mmol_s")
        )

        psi = h["potentials"][2]

        if not all(
            p["psi_min"]<=v<=p["psi_max"]
            for v in h["potentials"]
        ):
            raise ArithmeticError(
                "hydraulic calibration domain exceeded"
            )

        # Memory is solved for the same hydraulic endpoint as gas exchange,
        # without advancing the stored state during numerical iterations.
        response_parameters = p
        if "_prior_stress" in p:
            from .physiological_memory import advance_stress
            memory = advance_stress(p["_prior_stress"],1-hydraulic_factor(psi,p),dt,
                                    p["memory_tau_s"],p.get("memory_recovery_tau_s"))
            response_parameters = dict(p,g1=p["g1"]*(1-.5*memory))
        target = stomatal_target(
            a,x["leaf_vpd_kpa"],psi,f,response_parameters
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
            "cc_ppm":ci-a/p["gm"] if p.get("gm") else ci,
            "air_vpd_kpa":es(f["air_temp_c"])-ea,
            "respiration_umol_m2_s":arrhenius(p["rd25"],p["ha_rd"],t),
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

    # A non-contracting fixed point can still have an admissible bracketed root.
    # Retain exactly the same residual and never advance water or carbon twice.
    gs = bisect(lambda g: state_at(g)["stomatal_residual"],p["g0"],p["gs_max"],tol=1e-8)
    s = state_at(gs)
    if abs(s["energy_residual_w_m2"])>1e-6 or abs(s["carbon_residual_umol_m2_s"])>1e-6 or abs(s["hydraulic"]["mass_residual_mmol"])>1e-6:
        raise ArithmeticError("dynamic balance residual exceeded")
    s.update(iterations=100,numerical_validation=True,solver_fallback="bracketed_stomata")
    return s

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
    photons_total = 0.0
    absorbed_total = 0.0

    from .plant_feedback import PlantFeedback
    feedback = PlantFeedback(data)
    previous_end = None
    budget = 10000

    from math import ceil

    for index,f in enumerate(history):
        potential_source="explicit_forcing"
        tracked=False
        if isinstance(f,dict) and f.get("soil_psi_mpa") is None:
            from .dynamic_hydraulics import rootzone_potential
            tracked=feedback.start_rootzone(f,p,index)
            potential=rootzone_potential(feedback.vwc if tracked else f.get("rootzone_vwc_percent"),p)
            if potential is not None:
                f=dict(f,soil_psi_mpa=potential)
                potential_source="calibrated_retention_and_osmotic_potential"
        elif isinstance(f,dict):
            # A measured potential takes precedence over the predicted water state.
            feedback.vwc=None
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

        if duration>budget*p["max_step_s"]:
            errors.append({"index":index,"reason":"step_budget_exceeded"})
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
                if tracked:
                    potential=rootzone_potential(feedback.vwc,p)
                    if potential is None:
                        raise ArithmeticError("rootzone water outside retention curve")
                    f=dict(
                        f,
                        soil_psi_mpa=potential,
                        _root_uptake_limit_mmol_s=(
                            feedback.root_supply_limit(f,p,dt)
                        )
                    )
                    potential_source="predicted_rootzone_water_balance"
                s = feedback.solve_step(
                    one_step,old,gs,p,f,dt,
                    track_rootzone=tracked
                )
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
                *s["leaf_area_m2_plant"]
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
            photons_total += f["ppfd"]*dt/1e6
            absorbed_total += s["effective_ppfd"]*dt/1e6

            rows.append({
                **s,
                "soil_psi_mpa":s.get(
                    "soil_psi_midpoint_mpa",f["soil_psi_mpa"]
                ),
                "soil_psi_source":potential_source,
                "time_s":
                    f["start_time_s"]+(j+1)*dt,
                "duration_s":dt,
            })

        if errors:
            break

        previous_end = (
            f["start_time_s"]+duration
        )

    last = rows[-1] if rows else {}
    endpoint = {k:last[k] for k in (
        "time_s","leaf_temp_c","leaf_vpd_kpa","air_vpd_kpa","assimilation_umol_m2_s",
        "respiration_umol_m2_s","gs_mol_m2_s","ci_ppm","cc_ppm","effective_jmax25",
        "effective_tpu","effective_ppfd","effective_lai","soil_psi_mpa","rootzone_temp_c",
        "damage","stress_memory","leaf_area_m2_plant","area_gain_m2","growth_g_c",
        "root_factor","sink_feedback_factor"
    ) if finite(last.get(k))}
    if last:
        for field,active in (("stress_memory","memory_active"),("damage","photoprotection_active"),("sink_feedback_factor","sink_feedback_active")):
            if not last.get(active):endpoint.pop(field,None)
        endpoint.update(leaf_psi_mpa=last["hydraulic"]["potentials"][2],
                        transpiration_mmol_m2_s=1000*last["e_mol_m2_s"])
        for key in ("starch_g_c","sugar_g_c","unmet_demand_g_c"):
            if finite((last.get("reserve") or {}).get(key)):
                endpoint[key]=last["reserve"][key]
    return {
        **base,
        "endpoint":endpoint if rows else None,
        "endpoint_time_basis":"history_end_not_current_measurement",
        "status":(
            "partial_solution" if errors
            else "converged"
        ),
        "rows":rows,
        "errors":errors,
        "summary":{
            "duration_s":duration_total,
            "incident_light_integral_mol_m2": photons_total,
            "effective_leaf_light_integral_mol_m2": absorbed_total,
            "light_integral_is_complete_day": False,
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
            "growth_respiration_mol_plant": sum(r.get("growth_respiration_g_c",0.) for r in rows)/12.0107,
            "plant_net_co2_mol_plant": carbon_total-sum(r.get("growth_respiration_g_c",0.) for r in rows)/12.0107,
            "rootzone_water": dict(feedback.water_log,final_vwc_percent=feedback.vwc) if feedback.water_log["intervals"] else None,
            "xylem_loss": dict(final_segments=rows[-1]["xylem_plc"],
                initial_assumed_intact=p.get("initial_xylem_plc") is None
                    and not (data.get("_continued_state") or {}).get("xylem_plc")) if rows[-1].get("xylem_plc") else None,
            "growth_limitation_memory":(
                rows[-1].get(
                    "growth_limitation_memory"
                )
            ),
            "physiological_state":(
                rows[-1].get("coupled_state")
            ),
            "growth_limitation_budget":(
                rows[-1].get(
                    "growth_limitation_budget"
                )
            ),
            "final_psi_mpa":old,
            "final_gs":gs,
            "carbon_pool_balance_residual_g_c": sum(r["reserve"]["mass_residual_g_c"] for r in rows if r.get("reserve")) if any(r.get("reserve") for r in rows) else None,
            "feedback_max_iterations": max(r.get("feedback_iterations",1) for r in rows),
        } if rows else None,
    }

def _original_report_lines(result):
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

def _original_answer(question,result):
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


def _cl122_report_lines(result):
    lines = _original_report_lines(result)

    if result.get("sensitivity"):
        from .physiological_sensitivity import report_lines as sr
        lines.extend(sr(result["sensitivity"]))

    return list(dict.fromkeys(lines))

def _cl122_answer(question,result):
    original = _original_answer(question,result)

    if not result.get("sensitivity"):
        return original

    from .physiological_sensitivity import answer as sa

    extra = sa(question,result["sensitivity"])

    return "\\n".join(
        x for x in (original,extra) if x
    ) or None


# CL123: crop-specific knowledge and calibration.


def _cl123_report_lines(result):
    from .crop_physiology import report_lines as crop_lines

    lines = _cl122_report_lines(result)

    if result.get("crop_physiology"):
        lines.extend(
            crop_lines(result["crop_physiology"])
        )

    return list(dict.fromkeys(lines))

def _cl123_answer(question,result):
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


def _cl124_report_lines(result):
    from .mesophyll_science import report_lines as ml

    lines = list(_cl123_report_lines(result))

    if result.get("mesophyll"):
        lines.extend(ml(result["mesophyll"]))

    return list(dict.fromkeys(lines))

def _cl124_answer(question,result):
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


def _cl130_previous_report(result):
    from .photoprotection_science import report_lines as pl

    lines = list(_cl124_report_lines(result))

    if result.get("photoprotection"):
        lines.extend(pl(result["photoprotection"]))

    return list(dict.fromkeys(lines))

def _cl130_previous_answer(question,result):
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





def _cl136_previous_report_lines(result):
    from .plant_morphology import report_lines as morphology

    lines = list(_cl130_previous_report(result))

    if result.get("plant_morphology"):
        lines.extend(
            morphology(result["plant_morphology"])
        )

    return list(dict.fromkeys(lines))


def _cl136_previous_answer(question,result):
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


def _cl137_previous_report_lines(result):
    from .carbon_capacity import report_lines as capacity_lines
    lines = list(_cl136_previous_report_lines(result))
    if result.get("carbon_capacity"):
        lines.extend(capacity_lines(result["carbon_capacity"]))
    return list(dict.fromkeys(lines))

def _cl137_previous_answer(question,result):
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


def _cl138_previous_report_lines(result):
    from .canopy_light_layers import report_lines as canopy_lines

    lines = list(_cl137_previous_report_lines(result))

    if result.get("canopy_light_layers"):
        lines.extend(
            canopy_lines(result["canopy_light_layers"])
        )

    return list(dict.fromkeys(lines))

def _cl138_previous_answer(question,result):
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


def _cl139_previous_report_lines(result):
    from .canopy_carbon_budget import report_lines as budget

    lines = list(_cl138_previous_report_lines(result))

    lines.extend(
        budget(result.get("canopy_carbon_budget") or {})
    )

    return list(dict.fromkeys(lines))

def _cl139_previous_answer(question,result):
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


def _cl140_previous_report_lines(result):
    from .physiological_reasoning import report_lines as reason

    lines = list(_cl139_previous_report_lines(result))

    if result.get("physiological_reasoning"):
        lines.extend(
            reason(result["physiological_reasoning"])
        )

    return list(dict.fromkeys(lines))

def _cl140_previous_answer(question,result):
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

def _solve_dynamic_adaptive(data, tolerance=0.01, max_refinements=3):
    """Halve max_step_s until carbon, water and end temperature stop changing.

    Returns the finest solved trajectory. A refinement that cannot be solved
    keeps the last valid trajectory and is reported as not converged.
    """
    result = _solve_dynamic(data)
    if result.get("status") != "converged":
        return result
    params = dict(data["coupled_dynamic_parameters"])
    step = params["max_step_s"]
    # Start from the step actually taken, so halving always changes the grid.
    step = min(step, max(r["duration_s"] for r in result["rows"]))
    check = {"tolerance":tolerance,"converged":False,"accepted_max_step_s":step,"history":[]}
    for _ in range(max_refinements):
        params["max_step_s"] = step/2
        finer = _solve_dynamic(dict(data,coupled_dynamic_parameters=params))
        if finer.get("status") != "converged":
            check["stopped"] = finer.get("status")
            break
        changes = {}
        for key, floor in (("net_co2_mol_plant",1e-6),("transpiration_g_plant",1e-3)):
            x, y = result["summary"][key], finer["summary"][key]
            changes[key] = abs(y-x)/max(abs(y),floor)
        changes["leaf_temp_c"] = abs(finer["rows"][-1]["leaf_temp_c"]-result["rows"][-1]["leaf_temp_c"])/10
        step /= 2
        result = finer
        check["accepted_max_step_s"] = step
        check["history"].append({"max_step_s":step,"relative_change":changes})
        if max(changes.values()) <= tolerance:
            check["converged"] = True
            break
    result["step_convergence"] = check
    return result


def analyze(data, *, numerical=True):
    """Prepare once, integrate, evaluate dependencies, then reason."""
    from . import (crop_physiology, plant_morphology, mesophyll_science,
        photoprotection_science, carbon_capacity, canopy_light_layers,
        canopy_carbon_budget, physiological_reasoning,
        physiological_sensitivity, multivariate_sensitivity)
    crop = crop_physiology.analyze(data)
    prepared = crop_physiology.prepare(data,crop)
    if numerical:
        result = _solve_dynamic_adaptive(prepared)
        accepted = (result.get("step_convergence") or {}).get("accepted_max_step_s")
        if accepted:
            # Sensitivity runs must share the baseline discretisation.
            prepared = dict(prepared,coupled_dynamic_parameters=dict(
                prepared["coupled_dynamic_parameters"],max_step_s=accepted))
    else:
        p = prepared.get("coupled_dynamic_parameters")
        missing = [k for k in PARAMETERS if not finite((p or {}).get(k))]
        status = ("calibration_required" if not isinstance(p,dict) else
                  "history_required" if not prepared.get("coupled_dynamic_history") else
                  "missing_parameters" if missing else "numerical_route_deferred")
        result = {"status":status,"missing":missing,"references":list(REFERENCES),"automatic_control":False}
    result["crop_physiology"] = crop
    if numerical and prepared.get("sensitivity_config") is not None:
        result["sensitivity"] = physiological_sensitivity.analyze(prepared,result,_solve_dynamic)
    # Resolve each registered model only once. The existing model owners retain
    # their own input applicability checks; unavailable inputs do not erase other evidence.
    from graphlib import TopologicalSorter
    models = {
        "mesophyll": ((), lambda: mesophyll_science.analyze(prepared)),
        "photoprotection": ((), lambda: photoprotection_science.analyze(prepared)),
        "plant_morphology": ((), lambda: plant_morphology.analyze(prepared["plant_morphology"]) if isinstance(prepared.get("plant_morphology"),dict) else None),
        "carbon_capacity": (("plant_morphology",), lambda: carbon_capacity.analyze(prepared)),
        "canopy_light_layers": (("plant_morphology",), lambda: canopy_light_layers.analyze(prepared)),
        "canopy_carbon_budget": (("canopy_light_layers","carbon_capacity"), lambda: canopy_carbon_budget.analyze(prepared,result["canopy_light_layers"])),
        "physiological_reasoning": (("mesophyll","photoprotection","carbon_capacity","canopy_carbon_budget"), lambda: physiological_reasoning.analyze(prepared,result)),
        "multivariate_sensitivity": (("physiological_reasoning",), lambda: multivariate_sensitivity.analyze(prepared,result)),
    }
    execution = []
    for name in TopologicalSorter({k:v[0] for k,v in models.items()}).static_order():
        value = models[name][1]()
        if value is not None:
            result[name] = value
        execution.append(dict(model=name,dependencies=list(models[name][0]),
                              status=value.get("status","evaluated") if isinstance(value,dict) else "not_applicable"))
    result["model_execution"] = execution
    result["references"] = list(dict.fromkeys(result["references"] + [
        ref for part in result.values() if isinstance(part,dict)
        for ref in part.get("references",[])]))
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

