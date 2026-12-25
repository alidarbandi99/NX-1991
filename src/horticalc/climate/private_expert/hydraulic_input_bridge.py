"""Leaf-area basis only; explicit inputs take precedence over model estimates."""
from math import isfinite


def prepare(data, solution):
    out = dict(data)
    extra = dict(data.get("hydraulic_stomatal_inputs") or {})
    provenance = {k: "explicit_input" for k,v in extra.items() if v is not None}
    def put(key, value, source):
        if extra.get(key) is None and isinstance(value, (int,float)) and not isinstance(value,bool) and isfinite(value):
            extra[key] = value
            provenance[key] = source
    for dest, src in (("atmospheric_pressure_kpa","air_pressure_kpa"), ("boundary_water_conductance_mol_m2_s","boundary_conductance_water_mol_m2_s"), ("root_water_potential_mpa","root_water_potential_mpa"), ("hydraulic_conductance_mmol_m2_s_mpa","hydraulic_conductance_mmol_m2_s_mpa")):
        put(dest, data.get(src), "existing_leaf_model_input:" + src)
    if isinstance(solution,dict) and solution.get("status") == "converged" and solution.get("scope") == "steady_state_C3_leaf" and solution.get("parameter_reference"):
        for dest,src in (("stomatal_water_conductance_mol_m2_s","gs_water_mol_m2_s"),("net_assimilation_umol_m2_s","assimilation_umol_m2_s")):
            put(dest,solution.get(src),"conditional_model_estimate:"+src)
        # Do not use the model-implied leaf potential as independent evidence of water balance.
    out["hydraulic_stomatal_inputs"] = extra
    return out, provenance
