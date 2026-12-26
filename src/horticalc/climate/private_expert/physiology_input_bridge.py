"""Explicit, provenance-preserving private physiology input adapter."""
from copy import deepcopy
from math import isclose, isfinite
from .plant_morphology import analyze

def prepare(reading, light=None):
    data = deepcopy(reading)
    audit = {"derived": {}, "conflicts": [], "assumptions": [], "reconciled": [], "conflict_details": []}
    if data.get("field_calibration_campaigns"):
        from .field_calibration import prepare as calibrate_fields
        data,results,conflicts,derived=calibrate_fields(data)
        audit["field_calibration"]=results
        audit["conflicts"].extend(conflicts)
        audit["derived"].update(derived)
    def compare(key, kept, other, source):
        """Rounding and declared sensor error are agreement, not contradiction."""
        if kept == other:
            return
        numbers = all(isinstance(v,(int,float)) and not isinstance(v,bool) and isfinite(v) for v in (kept,other))
        bound = (data.get("sensor_error_bounds") or {}).get(key)
        item = dict(field=key,kept=kept,other=other,other_source=source)
        if numbers and isclose(kept,other,rel_tol=1e-9,abs_tol=1e-12):
            return
        if numbers and isinstance(bound,(int,float)) and not isinstance(bound,bool) and abs(kept-other) <= bound:
            audit["reconciled"].append(dict(item,basis="within_declared_sensor_error"))
            return
        audit["conflicts"].append(key)
        audit["conflict_details"].append(item)
    def put(key, value, source):
        if value is None:
            return
        if data.get(key) is not None:
            compare(key, data[key], value, source)
            return
        data[key] = value
        audit["derived"][key] = source
    for key,value in (data.get("advanced_model_inputs") or {}).items():
        put(key,value,"explicit_advanced_model_input")
    leaf = data.get("leaf_coupling_inputs") or {}
    for key,value in leaf.items():
        put(key,value,"explicit_leaf_coupling_input")
    hydraulic = data.get("hydraulic_stomatal_inputs") or {}
    # Only import documented same-basis values, never convert implicitly.
    for target,source in (
        ("air_pressure_kpa","atmospheric_pressure_kpa"),
        ("boundary_conductance_water_mol_m2_s","boundary_water_conductance_mol_m2_s"),
        ("root_water_potential_mpa","root_water_potential_mpa"),
        ("hydraulic_conductance_mmol_m2_s_mpa","hydraulic_conductance_mmol_m2_s_mpa"),
    ):
        put(target,hydraulic.get(source),"explicit_hydraulic_input:"+source)
    for target,source in (
        ("stomatal_conductance_water_mol_m2_s","stomatal_water_conductance_mol_m2_s"),
        ("leaf_water_potential_mpa","leaf_water_potential_mpa"),
        ("net_assimilation_umol_m2_s","net_assimilation_umol_m2_s"),
    ):
        put(target,hydraulic.get(source),"explicit_hydraulic_input:"+source)
    params = data.get("coupled_dynamic_parameters")
    if isinstance(params, dict):
        data["coupled_dynamic_parameters"] = {k:v for k,v in params.items() if v is not None}
    morphology = data.get("plant_morphology")
    if morphology:
        m = analyze(morphology)
        put("fruit_count",morphology.get("fruits_per_plant"),"plant_morphology")
        put("leaf_area_index", m["lai"], m["leaf_area_method"])
        put("leaf_area_m2_plant", m["leaf_area_m2_per_plant"], m["leaf_area_method"])
        params = data.get("coupled_dynamic_parameters")
        if isinstance(params, dict) and m["leaf_area_m2_per_plant"] is not None:
            if params.get("leaf_area_m2_plant") is None:
                params["leaf_area_m2_plant"] = m["leaf_area_m2_per_plant"]
                audit["derived"]["coupled_dynamic_parameters.leaf_area_m2_plant"] = m["leaf_area_method"]
            else:
                compare("coupled_dynamic_parameters.leaf_area_m2_plant",params["leaf_area_m2_plant"],
                        m["leaf_area_m2_per_plant"],m["leaf_area_method"])
    params = data.get("coupled_dynamic_parameters")
    if isinstance(params,dict):
        canopy = data.get("canopy_light_inputs") or {}
        if canopy.get("extinction_reference") and canopy.get("extinction_coefficient"):
            params.setdefault("extinction_k",canopy["extinction_coefficient"])
        budget = data.get("canopy_carbon_inputs") or {}
        if budget.get("demand_reference"):
            for organ in ("fruit","vegetative"):
                growth = budget.get("fruit_dry_growth_g_per_fruit_day" if organ=="fruit" else "vegetative_dry_growth_g_per_plant_day")
                fraction = budget.get(organ+"_carbon_fraction")
                if growth and fraction:
                    params.setdefault(organ+"_demand",growth*fraction)
        from .phloem_reserve_science import phloem_transport
        transport = (data.get("phloem_reserve_inputs") or {}).get("transport")
        if isinstance(transport,dict) and transport.get("basis")=="whole_plant":
            flow = phloem_transport(transport)
            if flow["status"]=="conditional_estimate":
                params.setdefault("transport_g_c_day",24*max(0,flow["carbon_flux_g_c_h"]))
                audit["derived"]["transport_g_c_day"]="whole_plant_phloem_flux"
        from .physiological_memory import analyze as acclimation
        for state in acclimation(data)["acclimation"]:
            name = state.get("parameter")
            if name in ("vcmax25","jmax25","rd25","gm","g1") and state.get("final_value",0)>0 and name not in params:
                params[name]=state["final_value"]
                audit["derived"][name]="documented_acclimation"
    if light:
        inside = light.get("inside", {})
        put("ppfd_umol_m2_s", inside.get("ppfd_umol_m2_s"), inside.get("method"))
    if data.get("crop_calibration") is not None:
        from .crop_physiology import analyze as crop_analyze,prepare as crop_prepare
        calibration=crop_analyze(data)
        data=crop_prepare(data,calibration)
        audit["crop_calibration_status"]=calibration["status"]
        audit["crop_calibration_rejected"]=calibration["rejected"]
        audit["conflicts"].extend(calibration.get("conflicts",[]))
        if calibration["status"] in ("crop_mismatch","context_mismatch","context_required"):
            audit["conflicts"].append("crop_calibration_scope")
    if isinstance(data.get("temperature_parameter_bank"),dict) and data.get("leaf_temp_c") is not None:
        from .coupled_energy import temperature_parameters
        adjusted = temperature_parameters(data,data["leaf_temp_c"])
        if adjusted is not None:
            from .coupled_energy import PARAMETERS
            for key in PARAMETERS.values():
                put(key,adjusted.get(key),"temperature_calibration_at_measured_leaf")
        else:
            audit["assumptions"].append("leaf_temperature_outside_calibration_or_incomplete_bank")
    return data, audit
