"""Coupled leaf energy, carbon and water balance.

Steady-state C3 leaf.
All fluxes use the same leaf area basis.
No universal crop calibration.
"""

from math import isfinite, exp
from .photosynthesis_science import arrhenius

REFERENCES = [
    "Monteith and Unsworth. Principles of Environmental Physics.",
    "Jones. Plants and Microclimate.",
    "von Caemmerer. Biochemical Models of Leaf Photosynthesis.",
    "Kim and Lieth (2003). Annals of Botany 91:447-460.",
]

SIGMA = 5.670374419e-8
CP_AIR = 1004.0
MOLAR_MASS_WATER = 0.01801528

def num(x):
    return (
        isinstance(x,(int,float))
        and not isinstance(x,bool)
        and isfinite(x)
    )

def latent_heat(t):
    return (2.501-0.002361*t)*1e6

def sensible_heat(tl,ta,rho,rh):
    return rho*CP_AIR*(tl-ta)/rh

def longwave_net(tl,incident,emissivity):
    return emissivity*(
        incident-SIGMA*(tl+273.15)**4
    )

def peaked_arrhenius(p25,ha,hd,entropy,t):
    values = (p25,ha,hd,entropy,t)

    if not all(num(x) for x in values):
        return None

    if p25<0 or ha<0 or hd<=0:
        return None

    if not -40<=t<=70:
        return None

    r = 8.314462618
    tk = t+273.15
    tr = 298.15

    try:
        value = p25*exp(
            ha/r*(1/tr-1/tk)
        )*(
            1+exp((entropy*tr-hd)/(r*tr))
        )/(
            1+exp((entropy*tk-hd)/(r*tk))
        )

        return value if isfinite(value) else None

    except OverflowError:
        return None

PARAMETERS = {
    "vcmax":"vcmax_at_leaf_temp_umol_m2_s",
    "jmax":"jmax_at_leaf_temp_umol_m2_s",
    "kc":"kc_at_leaf_temp_umol_mol",
    "ko":"ko_at_leaf_temp_mmol_mol",
    "gamma_star":"gamma_star_at_leaf_temp_umol_mol",
    "rd":"rd_at_leaf_temp_umol_m2_s",
    "tpu":"tpu_at_leaf_temp_umol_m2_s",
}

def temperature_parameters(data,t):
    bank = data.get("temperature_parameter_bank")

    if not isinstance(bank,dict):
        return None

    output = dict(data)

    for name,key in PARAMETERS.items():
        spec = bank.get(name)

        if name=="tpu" and spec is None:
            output.pop(key,None)
            continue

        if not isinstance(spec,dict):
            return None

        if not spec.get("reference"):
            return None

        lo = spec.get("valid_min_c")
        hi = spec.get("valid_max_c")

        if not num(lo) or not num(hi):
            return None

        if not lo<=t<=hi:
            return None

        mode = spec.get("model")

        if mode=="arrhenius":
            value = arrhenius(
                spec.get("value_25c"),
                spec.get("activation_energy_j_mol"),
                t
            )

        elif mode=="peaked_arrhenius":
            value = peaked_arrhenius(
                spec.get("value_25c"),
                spec.get("activation_energy_j_mol"),
                spec.get("deactivation_energy_j_mol"),
                spec.get("entropy_j_mol_k"),
                t
            )

        else:
            return None

        if not num(value):
            return None

        output[key] = value

    output["leaf_temp_c"] = t
    return output

FIELDS = (
    "air_temp_c",
    "air_density_kg_m3",
    "heat_transfer_resistance_s_m",
    "absorbed_shortwave_w_m2",
    "incident_longwave_w_m2",
    "leaf_emissivity",
    "energy_storage_w_m2",
    "leaf_solver_min_c",
    "leaf_solver_max_c",
)

def _solve_energy147(data):
    from .coupled_physiology import solve

    missing = [
        k for k in FIELDS
        if not num(data.get(k))
    ]

    if not isinstance(
        data.get("temperature_parameter_bank"),dict
    ):
        missing.append("temperature_parameter_bank")

    if missing:
        return {
            "status":"insufficient_data",
            "missing":missing
        }

    if data.get("energy_area_basis")!="one_sided_leaf":
        return {"status":"area_basis_required"}

    ta = data["air_temp_c"]
    rho = data["air_density_kg_m3"]
    resistance = data["heat_transfer_resistance_s_m"]
    sw = data["absorbed_shortwave_w_m2"]
    lw = data["incident_longwave_w_m2"]
    emissivity = data["leaf_emissivity"]
    storage = data["energy_storage_w_m2"]
    lo = data["leaf_solver_min_c"]
    hi = data["leaf_solver_max_c"]

    if not (
        -40<=ta<=70
        and rho>0
        and resistance>0
        and sw>=0 and lw>=0
        and 0<emissivity<=1
        and -40<=lo<hi<=70
    ):
        return {"status":"invalid_energy_inputs"}

    from functools import lru_cache

    @lru_cache(maxsize=384)
    def evaluate(t):
        adjusted = temperature_parameters(data,t)

        if adjusted is None:
            return None

        physiology = solve(adjusted)

        if physiology.get("status")!="converged":
            return None

        e = physiology["transpiration_mmol_m2_s"]

        le = (
            e/1000
            *MOLAR_MASS_WATER
            *latent_heat(t)
        )

        h = sensible_heat(
            t,ta,rho,resistance
        )

        # Effective longwave exchange for both
        # leaf faces, per one-sided leaf area.
        # Incident input is the mean of both faces.
        ln = 2*longwave_net(
            t,lw,emissivity
        )

        rn = sw+ln
        residual = rn-h-le-storage

        return {
            "leaf_temp_c":t,
            "net_radiation_w_m2":rn,
            "net_longwave_w_m2":ln,
            "sensible_heat_w_m2":h,
            "latent_heat_w_m2":le,
            "storage_w_m2":storage,
            "energy_residual_w_m2":residual,
            "physiology":physiology,
        }

    tolerance = 0.01

    # Coarse scan first. Only when no root is visible (a narrow sign change, or
    # a gap left by a failed inner solve) refine the same interval. Several
    # roots are never resolved by picking one.
    for intervals in (32,128):
        brackets = []
        previous = None
        for i in range(intervals+1):
            t = lo+(hi-lo)*i/intervals
            state = evaluate(t)
            if state is None:
                previous = None
                continue
            r = state["energy_residual_w_m2"]
            if abs(r)<=tolerance:
                brackets.append((t,t))
                previous = None
                continue
            if previous is not None and previous[1]*r<0:
                brackets.append((previous[0],t))
            previous = (t,r)
        if brackets:
            break

    if len(brackets)!=1:
        return {
            "status":"no_unique_energy_bracket",
            "bracket_count":len(brackets)
        }

    left,right = brackets[0]
    state = evaluate(left)

    if left!=right:
        for _ in range(60):
            mid = (left+right)/2
            state = evaluate(mid)

            if state is None:
                return {"status":"invalid_inner_solution"}

            r = state["energy_residual_w_m2"]

            if abs(r)<=tolerance:
                break

            first = evaluate(left)

            if first is None:
                return {"status":"invalid_bracket"}

            if first["energy_residual_w_m2"]*r<=0:
                right = mid
            else:
                left = mid

        else:
            return {"status":"energy_not_converged"}

    if state is None:
        return {"status":"energy_not_converged"}

    if abs(state["energy_residual_w_m2"])>tolerance:
        return {"status":"energy_balance_failed"}

    measured = data.get("leaf_temp_c")

    return {
        "status":"converged",
        **state,
        "bracket_scan_intervals":intervals,
        "measured_leaf_temp_c":
            measured if num(measured) else None,
        "temperature_prediction_error_c":
            state["leaf_temp_c"]-measured
            if num(measured) else None,
        "scope":"steady_state_C3_leaf_energy",
        "automatic_control":False,
        "biological_validation":False,
    }

def analyze(data):
    result = solve_energy(data)

    findings = [
        "دمای برگ نتیجه تعادل انرژی است و نباید همیشه برابر دمای هوا فرض شود.",
        "افزایش VPD ممکن است همزمان با کاهش هدایت روزنه‌ای رخ دهد.",
        "کاهش تعرق می‌تواند خنک‌کنندگی تبخیری را محدود کند.",
        "گرم شدن برگ ممکن است VPD برگ را افزایش دهد و بازخورد جدیدی ایجاد کند.",
        "اثر خالص CO2 بر دمای برگ به پاسخ روزنه‌ای، تابش و انتقال حرارت وابسته است.",
        "همگرایی معادلات اثبات صحت زیستی پارامترها نیست.",
    ]

    return {
        "solution":result,
        "findings":findings,
        "references":REFERENCES,
        "automatic_control":False,
    }

def report_lines(result):
    s = result["solution"]
    lines = ["حل مشترک انرژی و فیزیولوژی برگ"]

    if s["status"]!="converged":
        lines.append(
            "حل معتبر در دسترس نیست: "+s["status"]
        )

        if s.get("missing"):
            lines.append(
                "ورودی‌های لازم: "+", ".join(s["missing"])
            )

        return lines

    labels = {
        "leaf_temp_c":("دمای محاسباتی برگ","°C"),
        "net_radiation_w_m2":("تابش خالص","W/m²"),
        "sensible_heat_w_m2":("گرمای محسوس","W/m²"),
        "latent_heat_w_m2":("گرمای نهان","W/m²"),
        "energy_residual_w_m2":("باقیمانده انرژی","W/m²"),
        "temperature_prediction_error_c":
            ("اختلاف مدل با دمای اندازه‌گیری‌شده","°C"),
    }

    for key,(label,unit) in labels.items():
        value = s.get(key)

        if num(value):
            lines.append(
                f"{label}: {value:.4f} {unit}"
            )

    p = s["physiology"]

    lines.extend([
        f"جذب خالص CO2: {p['assimilation_umol_m2_s']:.4f} µmol/m²/s",
        f"تعرق: {p['transpiration_mmol_m2_s']:.4f} mmol/m²/s",
        f"هدایت روزنه‌ای: {p['gs_water_mol_m2_s']:.4f} mol/m²/s",
        f"VPD برگ: {p['leaf_vpd_kpa']:.4f} kPa",
    ])

    psi = p.get("leaf_water_potential_mpa")

    if num(psi):
        lines.append(
            f"پتانسیل آب برگ: {psi:.4f} MPa"
        )

    lines.extend(result["findings"])

    return lines

def answer(question,result):
    q = question.lower().translate(
        str.maketrans("يك","یک")
    )

    terms = (
        "دمای برگ","انرژی","تابش",
        "گرمای نهان","گرمای محسوس",
        "خنک","تعرق","روزنه",
        "فتوسنتز","vpd","co2","co₂"
    )

    if not any(term in q for term in terms):
        return None

    return "\n".join(
        dict.fromkeys(
            report_lines(result)+result["findings"]
        )
    )


# CL147_NUMERICAL_VALIDATION

from math import isfinite as _finite147

def _validate_energy147(result):
    if not isinstance(result, dict):
        return {
            "valid": False,
            "reason": "invalid_result"
        }

    checks = {}
    residual = result.get("energy_residual_w_m2")

    def numeric(x):
        return (
            isinstance(x, (int, float))
            and not isinstance(x, bool)
            and _finite147(x)
        )

    keys = (
        "net_radiation_w_m2",
        "sensible_heat_w_m2",
        "latent_heat_w_m2",
        "storage_w_m2",
    )

    checks["finite_energy_fluxes"] = all(
        numeric(result.get(k)) for k in keys
    )

    checks["reported_residual"] = (
        numeric(residual)
        and abs(residual) <= 0.01
    )

    reconstructed = None

    if checks["finite_energy_fluxes"]:
        reconstructed = (
            result[keys[0]]
            - result[keys[1]]
            - result[keys[2]]
            - result[keys[3]]
        )

    checks["independent_energy_balance"] = (
        numeric(reconstructed)
        and abs(reconstructed) <= 0.01
    )

    checks["residual_consistency"] = (
        numeric(reconstructed)
        and numeric(residual)
        and abs(reconstructed-residual) <= 1e-8
    )

    p = result.get("physiology")

    checks["physiology_converged"] = (
        isinstance(p, dict)
        and p.get("status") == "converged"
    )

    t = result.get("leaf_temp_c")

    checks["finite_leaf_temperature"] = (
        numeric(t) and -40 <= t <= 70
    )

    return {
        "valid": all(checks.values()),
        "checks": checks,
        "reconstructed_residual_w_m2": reconstructed,
        "energy_tolerance_w_m2": 0.01,
        "automatic_actuation": False,
    }


# CL147_PRODUCTION_VALIDATION


def validate_coupled_solution(result):
    review = _validate_energy147(result)

    if not isinstance(result, dict):
        return review

    checks = review.setdefault("checks", {})
    p = result.get("physiology")

    if not isinstance(p, dict):
        p = {}

    required = (
        "assimilation_umol_m2_s",
        "transpiration_mmol_m2_s",
        "gs_water_mol_m2_s",
        "leaf_vpd_kpa",
        "ci_umol_mol",
        "surface_co2_umol_mol",
    )

    checks["finite_physiological_state"] = all(
        num(p.get(k)) for k in required
    )

    tolerances = {
        "carbon_residual_umol_m2_s": 1e-6,
        "stomatal_residual_mol_m2_s": 1e-6,
    }

    for key, tolerance in tolerances.items():
        value = p.get(key)
        checks[key] = (
            num(value)
            and abs(value) <= tolerance
        )

    gs = p.get("gs_water_mol_m2_s")
    e = p.get("transpiration_mmol_m2_s")
    t = result.get("leaf_temp_c")
    le = result.get("latent_heat_w_m2")

    checks["positive_stomatal_conductance"] = (
        num(gs) and gs > 0
    )

    checks["nonnegative_transpiration"] = (
        num(e) and e >= 0
    )

    expected_le = None

    if num(e) and num(t):
        expected_le = (
            e / 1000
            * MOLAR_MASS_WATER
            * latent_heat(t)
        )

    checks["latent_heat_consistency"] = (
        num(expected_le)
        and num(le)
        and abs(expected_le - le) <= 1e-6
    )

    if p.get("hydraulic_coupling"):
        checks["hydraulic_state_available"] = (
            num(p.get("leaf_water_potential_mpa"))
        )

    review["valid"] = all(checks.values())

    review["failed_checks"] = [
        k for k, v in checks.items() if not v
    ]

    review["biological_validation"] = False
    review["automatic_control"] = False

    return review



def solve_energy(data):
    result = _solve_energy147(data)

    if result.get("status") != "converged":
        return result

    review = validate_coupled_solution(result)
    from .coupled_physiology import series, es, hydraulic_factor
    from .gas_exchange_science import medlyn
    from math import isclose
    p = result["physiology"]; t = result["leaf_temp_c"]
    gs = p["gs_water_mol_m2_s"]; a = p["assimilation_umol_m2_s"]
    gw = series(gs,data["boundary_conductance_water_mol_m2_s"])
    e = 1000*gw*(es(t)-es(data["air_temp_c"])*data["rh_percent"]/100)/data["air_pressure_kpa"]
    gc = series(gs/1.6,data["boundary_conductance_co2_mol_m2_s"])
    target = medlyn(a,p["surface_co2_umol_mol"],p["surface_vpd_kpa"],data["medlyn_g0"],data["medlyn_g1"])
    checks = review["checks"]
    from .mesophyll_science import documented_gm
    gm = documented_gm(data)
    if gm:
        checks["mesophyll_flux"] = isclose(a,gm*(p["ci_umol_mol"]-p["cc_umol_mol"]),abs_tol=1e-6)
    checks["water_vapor_flux"] = isclose(e,p["transpiration_mmol_m2_s"],rel_tol=1e-8,abs_tol=1e-7)
    checks["carbon_diffusion_flux"] = isclose(a,gc*(data["co2_ppm"]-p["ci_umol_mol"]),rel_tol=1e-8,abs_tol=1e-6)
    if p["hydraulic_coupling"]:
        psi = data["root_water_potential_mpa"]-e/data["hydraulic_conductance_mmol_m2_s_mpa"]
        checks["hydraulic_balance"] = isclose(psi,p["leaf_water_potential_mpa"],rel_tol=1e-8,abs_tol=1e-7)
        target = data["medlyn_g0"]+(target-data["medlyn_g0"])*hydraulic_factor(psi,data["stomatal_psi50_mpa"],data["stomatal_psi_slope_per_mpa"])
    checks["stomatal_target"] = target is not None and abs(gs-target)<=1e-6
    checks["sensible_flux"] = isclose(result["sensible_heat_w_m2"],sensible_heat(t,data["air_temp_c"],data["air_density_kg_m3"],data["heat_transfer_resistance_s_m"]),rel_tol=1e-8,abs_tol=1e-6)
    checks["radiative_flux"] = isclose(result["net_radiation_w_m2"],data["absorbed_shortwave_w_m2"]+2*longwave_net(t,data["incident_longwave_w_m2"],data["leaf_emissivity"]),rel_tol=1e-8,abs_tol=1e-6)
    review["valid"] = all(checks.values())
    review["failed_checks"] = [k for k,v in checks.items() if not v]
    review["hydraulic_constraint_solved"] = bool(p["hydraulic_coupling"])

    if not review["valid"]:
        return {
            "status": "coupled_validation_failed",
            "numerical_validation": review,
            "automatic_control": False,
            "biological_validation": False,
        }

    return {
        **result,
        "numerical_validation": review,
        "automatic_control": False,
    }
