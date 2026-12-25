
import math

REFERENCES = (
    "Jones HG. Plants and Microclimate. "
    "3rd edition. Cambridge University Press.",
    "Nobel PS. Physicochemical and Environmental "
    "Plant Physiology. Academic Press.",
    "Buckley TN. How do stomata respond to water "
    "status? New Phytologist, 2019.",
)

def number(x):
    if isinstance(x,bool):
        return None

    if not isinstance(x,(int,float)):
        return None

    x = float(x)

    return x if math.isfinite(x) else None

def saturation_pressure(t):
    return 0.6108*math.exp(
        17.27*t/(t+237.3)
    )

def vapor_gradient(air,rh,leaf):
    return (
        saturation_pressure(leaf)
        -saturation_pressure(air)*rh/100
    )

def total_conductance(gs,gb):
    if gs<0 or gb<=0:
        raise ValueError("Invalid conductance")

    if gs==0:
        return 0.0

    return 1/(1/gs+1/gb)

def transpiration(gs,gb,vpd,pressure):
    if pressure<=0:
        raise ValueError("Invalid pressure")

    if vpd<=0:
        return 0.0

    return (
        total_conductance(gs,gb)
        *vpd/pressure*1000
    )

def hydraulic_supply(k,root,leaf):
    if k<0:
        raise ValueError("Invalid conductance")

    return k*max(0,root-leaf)

def required_leaf_potential(
    demand,k,root
):
    if k<=0:
        return None

    return root-demand/k

def maximum_stomatal_conductance(
    supply,gb,vpd,pressure
):
    if supply<0 or gb<=0 or pressure<=0:
        raise ValueError("Invalid input")

    if vpd<=0:
        return None

    gt = supply*pressure/(1000*vpd)

    if gt>=gb:
        return None

    if gt<=0:
        return 0.0

    return gt*gb/(gb-gt)

def analyze(data):
    result = {
        "status":"insufficient_evidence",
        "measurements":{},
        "computed":{},
        "missing":[],
        "invalid":[],
        "hypotheses":[],
        "findings_fa":[],
        "verification_fa":[],
        "references":list(REFERENCES),
        "automatic_control":False,
        "causality_proven":False,
    }

    out = result["computed"]
    lines = result["findings_fa"]
    missing = result["missing"]
    invalid = result["invalid"]

    if not isinstance(data,dict):
        return result

    extra = data.get(
        "hydraulic_stomatal_inputs"
    )

    if not isinstance(extra,dict):
        extra = {}

    def read(key,low,high,advanced=False):
        source = extra if advanced else data
        raw = source.get(key)
        value = number(raw)

        if raw is None:
            missing.append(key)
            return None

        if value is None or not low<=value<=high:
            invalid.append(key)
            return None

        result["measurements"][key] = value

        return value

    air = read("air_temp_c",-10,60)
    rh = read("rh_percent",0,100)
    leaf = read("leaf_temp_c",-10,70)

    pressure = read(
        "atmospheric_pressure_kpa",
        30,120,True
    )

    gs = read(
        "stomatal_water_conductance_mol_m2_s",
        0,10,True
    )

    gb = read(
        "boundary_water_conductance_mol_m2_s",
        1e-8,100,True
    )

    k = read(
        "hydraulic_conductance_mmol_m2_s_mpa",
        0,10000,True
    )

    root = read(
        "root_water_potential_mpa",
        -20,2,True
    )

    psi = read(
        "leaf_water_potential_mpa",
        -20,2,True
    )

    psi_limit = read(
        "minimum_leaf_water_potential_mpa",
        -20,2,True
    )

    assimilation = read(
        "net_assimilation_umol_m2_s",
        -200,200,True
    )

    vpd = None
    demand = None
    supply = None

    if None not in (air,rh,leaf):
        vpd = vapor_gradient(air,rh,leaf)

        out["leaf_vpd_kpa"] = vpd

        result["status"] = "physical_analysis"

        lines.append(
            f"اختلاف فشار بخار برگ و هوا: "
            f"{vpd:.3f} کیلوپاسکال."
        )

        if vpd<=0:
            result["hypotheses"].append({
                "id":"condensation_possible",
                "type":"physical_condition",
            })

            lines.append(
                "گرادیان فشار بخار مثبت نیست؛ "
                "احتمال میعان روی سطح برگ بررسی شود."
            )

    if None not in (gs,gb,vpd,pressure):
        out["total_water_conductance_mol_m2_s"] = (
            total_conductance(gs,gb)
        )

        demand = transpiration(
            gs,gb,vpd,pressure
        )

        out["transpiration_mmol_m2_s"] = demand

        lines.append(
            f"تعرق برآوردشده برگ: {demand:.3f} "
            "میلی مول آب بر متر مربع برگ بر ثانیه."
        )

    if None not in (k,root,psi):
        supply = hydraulic_supply(k,root,psi)

        out["hydraulic_supply_mmol_m2_s"] = supply

        lines.append(
            f"شار هیدرولیکی برآوردشده: {supply:.3f} "
            "میلی مول آب بر متر مربع برگ بر ثانیه."
        )

        if root<psi:
            lines.append(
                "گرادیان پتانسیل آب برای انتقال "
                "رو به برگ مناسب نیست؛ "
                "شرایط گذرا و صحت اندازه گیری بررسی شود."
            )

    if demand is not None and supply is not None:
        residual = supply-demand

        out["water_flux_residual_mmol_m2_s"] = residual

        result["status"] = (
            "conditional_hydraulic_analysis"
        )

        if demand>0:
            out["supply_demand_ratio"] = (
                supply/demand
            )

        if residual<0:
            result["hypotheses"].append({
                "id":"hydraulic_supply_shortfall",
                "type":"conditional_hypothesis",
                "alternatives":[
                    "transient_water_storage",
                    "conductance_measurement_error",
                    "root_zone_water_limitation",
                    "hydraulic_resistance",
                ],
            })

            lines.append(
                "در مدل، تقاضای تعرق بیشتر از شار "
                "هیدرولیکی برآوردشده است. "
                "محدودیت انتقال آب یا استفاده موقت "
                "از ذخایر آب گیاه محتمل است."
            )

            result["verification_fa"].append(
                "پتانسیل آب برگ، هدایت روزنه ای، "
                "دمای برگ و تعرق همزمان اندازه گیری شوند."
            )

        else:
            lines.append(
                "در این محاسبه کسری شار هیدرولیکی "
                "مشاهده نشد؛ این نتیجه سلامت کامل "
                "ریشه یا نبود تنش را اثبات نمی کند."
            )

        out["required_leaf_water_potential_mpa"] = (
            required_leaf_potential(
                demand,k,root
            )
        )

    if None not in (
        k,root,psi_limit,gb,vpd,pressure
    ):
        capacity = hydraulic_supply(
            k,root,psi_limit
        )

        out["conditional_hydraulic_capacity"] = (
            capacity
        )

        out["conditional_stomatal_upper_bound"] = (
            maximum_stomatal_conductance(
                capacity,gb,vpd,pressure
            )
        )

        lines.append(
            "حد شرطی هدایت روزنه ای بر اساس "
            "پتانسیل آب مرجع واردشده محاسبه شد؛ "
            "این حد فرمان کنترلی نیست."
        )

    if assimilation is not None:
        out["net_assimilation_umol_m2_s"] = (
            assimilation
        )

        if demand is not None and demand>0:
            out["instantaneous_wue_umol_co2_per_mmol_h2o"] = (
                assimilation/demand
            )

        if gs is not None and gs>0:
            out["intrinsic_wue_umol_co2_per_mol_h2o"] = (
                assimilation/gs
            )

        if demand is not None and assimilation<=0:
            lines.append(
                "تبادل خالص کربن مثبت نیست؛ "
                "نور، CO2، تنفس و محدودیت روزنه ای "
                "باید به صورت همزمان بررسی شوند."
            )

    if missing:
        lines.append(
            "داده های تکمیلی هیدرولیکی ناقص هستند؛ "
            "پارامترهای اندازه گیری نشده تخمین "
            "قطعی زده نشدند."
        )

    if invalid:
        lines.append(
            "برخی ورودی ها خارج از دامنه "
            "محاسباتی هستند و استفاده نشدند."
        )

    return result

def report_lines(result):
    return (
        list(result.get("findings_fa",[]))
        +list(result.get("verification_fa",[]))
    )

def answer(question,result):
    q = str(question).lower()

    terms = (
        "هیدرولیک","روزنه","تعرق",
        "پتانسیل آب","انتقال آب",
        "کارایی مصرف آب",
        "hydraulic","stomatal",
        "transpiration","wue",
    )

    if not any(t in q for t in terms):
        return None

    return chr(10).join(
        report_lines(result)
    ) or None
