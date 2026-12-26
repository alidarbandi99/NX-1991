"""Explicit evidence routes across private climate models; no implicit unit conversion."""
from math import isfinite
from .evidence_network import W, A, C, P, LAI, F


def get(tree, path):
    for key in path.split('.'):
        if not isinstance(tree, dict):
            return None
        tree = tree.get(key)
    return tree


def numeric(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and isfinite(value)


BASE = 'transpiration_science.gas_exchange.coupled_physiology'
DYNAMIC = BASE+'.coupled_dynamic'
LIGHT = DYNAMIC+'.canopy_light_layers'
BUDGET = DYNAMIC+'.canopy_carbon_budget'
MORPH = DYNAMIC+'.plant_morphology'
ROUTES = {
    'modeled_leaf_temperature': (BASE+'.coupled_energy.solution.leaf_temp_c','degC'),
    'modeled_leaf_assimilation': (BASE+'.coupled_energy.solution.physiology.assimilation_umol_m2_s',A),
    'modeled_leaf_transpiration': (BASE+'.coupled_energy.solution.physiology.transpiration_mmol_m2_s',W),
    'modeled_leaf_water_potential': (BASE+'.coupled_energy.solution.physiology.leaf_water_potential_mpa','MPa'),
    'morphology_lai': (MORPH+'.lai', LAI),
    'capacity_lai': (DYNAMIC+'.carbon_capacity.lai', LAI),
    'canopy_lai': (LIGHT+'.model_result.lai', LAI),
    'fruit_density': (MORPH+'.fruits_per_m2', F),
    'incident_light': (LIGHT+'.model_result.incident_ppfd', P),
    'transmitted_light': (LIGHT+'.model_result.transmitted_ppfd', P),
    'intercepted_light': (LIGHT+'.model_result.intercepted_ppfd', P),
    'canopy_assimilation': (LIGHT+'.model_result.net_canopy_co2_umol_m2_s', 'umol CO2/m2 ground/s'),
    'carbon_supply': (BUDGET+'.supply.net_leaf_carbon_g_m2_day', C),
    'carbon_demand': (BUDGET+'.demand.total_demand_g_c_m2_day', C),
    'water_deficit': (BASE+'.hydraulic_decision.water_deficit_mmol_m2_s', 'mmol H2O/m2 leaf/s'),
    'carbon_balance': (BASE+'.coupled_dynamic.canopy_carbon_budget.balance.balance_g_c_m2_day', 'g C/m2 ground/day'),
    'assimilation': (BASE+'.hydraulic_stomatal_coupling.computed.net_assimilation_umol_m2_s', 'umol CO2/m2 leaf/s'),
    'supply': (BASE+'.hydraulic_stomatal_coupling.computed.hydraulic_supply_mmol_m2_s', 'mmol H2O/m2 leaf/s'),
    'transpiration': (BASE+'.hydraulic_stomatal_coupling.computed.transpiration_mmol_m2_s', 'mmol H2O/m2 leaf/s'),
}


def analyze(report):
    evidence = {}
    for key, (path, unit) in ROUTES.items():
        value = get(report, path)
        if numeric(value):
            evidence[key] = dict(value=value, unit=unit, source=path, conditional=True)
    # Report provenance for modeled fluxes without relabeling them as observations.
    hydraulic = get(report, BASE+'.hydraulic_stomatal_coupling.input_provenance') or {}
    for key in ('water_deficit','supply','transpiration','assimilation'):
        if key in evidence:
            evidence[key]['input_provenance'] = dict(hydraulic)
            evidence[key]['time_basis'] = 'instantaneous_snapshot'
    for key in ('carbon_supply','carbon_demand','carbon_balance'):
        if key in evidence:
            evidence[key]['time_basis'] = 'complete_local_day'
            evidence[key]['history_local_date'] = get(report,BUDGET+'.history_local_date')
            evidence[key]['calibration_reference'] = get(report,BUDGET+'.photosynthesis_reference')
            evidence[key]['history_reference'] = get(report,BUDGET+'.history_reference')
    # A converged historical trajectory has its own time and surface basis.
    # It is never substituted for measurements or merged with instantaneous fluxes.
    trajectory = get(report,DYNAMIC) or {}
    if trajectory.get("status") == "converged":
        state=trajectory.get("endpoint") or {}
        for key,unit in {
            "leaf_temp_c":"degC","leaf_vpd_kpa":"kPa",
            "assimilation_umol_m2_s":A,"respiration_umol_m2_s":A,
            "gs_mol_m2_s":"mol H2O/m2 leaf/s","leaf_psi_mpa":"MPa",
            "transpiration_mmol_m2_s":W,"effective_ppfd":"umol photons/m2 leaf/s",
            "effective_jmax25":A,"effective_tpu":A,"effective_lai":LAI,
            "soil_psi_mpa":"MPa","rootzone_temp_c":"degC",
            "damage":"1","stress_memory":"1","starch_g_c":"g C/plant",
            "sugar_g_c":"g C/plant","growth_g_c":"g C/plant",
            "leaf_area_m2_plant":"m2 leaf/plant","sink_feedback_factor":"1"
        }.items():
            if numeric(state.get(key)):
                evidence["dynamic_"+key]=dict(value=state[key],unit=unit,
                    source=DYNAMIC+".endpoint."+key,conditional=True,
                    time_basis="history_end",trajectory_time_s=state["time_s"])
        for key,unit in {"net_carbon_g_plant":"g C/plant","transpiration_g_plant":"g H2O/plant",
                        "incident_light_integral_mol_m2":"mol photons/m2 incident surface",
                        "effective_leaf_light_integral_mol_m2":"mol photons/m2 leaf"}.items():
            value=(trajectory.get("summary") or {}).get(key)
            if numeric(value):
                evidence["dynamic_"+key]=dict(value=value,unit=unit,
                    source=DYNAMIC+".summary."+key,conditional=True,
                    time_basis="history_integral",duration_s=trajectory["summary"]["duration_s"])
    from .evidence_network import analyze as network_analyze
    network = network_analyze(evidence)
    for conflict in (report.get('physiology_input_audit') or {}).get('conflicts',[]):
        network['conflicts_fa'].append('تعارض ورودی و مقدار مشتق‌شده: '+conflict)
    w = network['evidence'].get('derived_water_deficit',evidence.get('water_deficit',{})).get('value')
    c = evidence.get('carbon_balance', {}).get('value')
    lines = []
    if network['conflicts_fa']:
        lines.append('تعارض شواهد مدل‌ها حل نشده است؛ نتیجه مشترک مدیریتی تا رفع ناسازگاری متوقف می‌شود.')
    elif w is not None and c is not None:
        if w > 0 and c < 0:
            lines.append('مدل‌ها در دو بازه متفاوت، کسری هیدرولیکی لحظه‌ای و کسری بودجه روزانه کربن را نشان می‌دهند. افزایش نور یا بار میوه بدون بررسی ظرفیت انتقال آب ممکن است تعارض ایجاد کند. هم‌وجودی این دو محدودیت اثبات رابطه علّی یا هم‌زمانی زمانی نیست.')
        elif w > 0:
            lines.append('کسری لحظه‌ای آب حتی با بودجه روزانه غیرمنفی کربن نیازمند بررسی مستقل است؛ مازاد کربن دلیل رفع محدودیت آب نیست.')
        elif c < 0:
            lines.append('کسری روزانه کربن با نبود کسری هیدرولیکی در این لحظه قابل مشاهده است؛ تاریخچه نور، تنفس و بار میوه بررسی شود.')
        else:
            lines.append('در دو مدل مشروط کسری ثبت نشده است؛ این نتیجه سلامت گیاه را اثبات نمی‌کند.')
    else:
        lines.append('برای تحلیل مشترک آب و کربن، خروجی معتبر هر دو مدل لازم است؛ داده مفقود صفر فرض نمی‌شود.')
    lines.append('مبنای سطح برگ و سطح زمین و بازه لحظه‌ای و روزانه متفاوت‌اند؛ این مقادیر مستقیماً جمع یا مقایسه عددی نمی‌شوند.')
    lines.extend(network['conflicts_fa'])
    for key, label in [('deficit_mass_flux','کسری شار جرمی آب برگ'),('derived_wue','کارایی لحظه‌ای مصرف آب'),('derived_supply_ratio','نسبت عرضه به تقاضای آب'),('carbon_shortfall','کسری روزانه کربن'),('carbon_coverage','نسبت پوشش تقاضای کربن'),('light_intercepted_fraction','سهم نور حذف‌شده از مسیر عبور'),('fruit_load_per_leaf_area','بار میوه بر سطح برگ')]:
        item = network['evidence'].get(key)
        if item is not None:
            lines.append(f"{label}: {item['value']:.4g} {item['unit']}؛ محاسبه مشروط از شواهد مدل‌ها.")
    history_date = get(report,BUDGET+'.history_local_date')
    if history_date and c is not None:
        lines.append('تاریخ بودجه کربن: '+history_date+'؛ کسری آب به قرائت لحظه‌ای مربوط است.')
    readiness = {
        'water': 'derived_water_deficit' in network['evidence'],
        'carbon': 'reconstructed_carbon_balance' in network['evidence'],
        'light': 'light_residual' in network['evidence'],
        'morphology': 'morphology_lai' in evidence and 'canopy_lai' in evidence,
    }
    return dict(readiness=readiness, joint_evidence_consistent=all(readiness.values()) and not network['conflicts_fa'], network=network, evidence=evidence, missing=[k for k in ROUTES if k not in evidence], findings_fa=lines, status=('conflicting_joint_evidence' if network['conflicts_fa'] else 'conditional_joint_analysis' if w is not None and c is not None else 'insufficient_joint_evidence'), automatic_control=False)
