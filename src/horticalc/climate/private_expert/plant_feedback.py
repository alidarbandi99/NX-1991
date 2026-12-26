"""Per-trajectory state. All pools in grams carbon per plant, time in seconds."""
from math import exp
from .canopy_physiology import absorbed_flux
from .mesophyll_science import documented_gm
from .physiological_memory import advance
from .photoprotection_science import advance_damage
from .source_sink_science import allocate
from .phloem_reserve_science import reserve_step


class PlantFeedback:
    def __init__(self, data):
        self.data = data
        self.stress = self.damage = self.growth = 0.
        self.starch = data.get("initial_starch_g_c") or 0.
        self.sugar = data.get("initial_sugar_g_c") or 0.
        previous = data.get("_continued_state") or {}
        self.area_gain = previous.get("area_gain_m2",0.)
        if previous:
            self.started = True
            self.damage = previous["damage"]
            self.stress = previous["stress_memory"]
            self.growth = previous.get("growth_g_c",0.)
            pool = previous.get("reserve",{})
            self.starch = pool.get("starch_g_c",self.starch)
            self.sugar = pool.get("sugar_g_c",self.sugar)

    def before(self, p, f, dt):
        q, forcing = dict(p), dict(f)
        gm = documented_gm(self.data)
        if isinstance(gm,(float,int)) and not isinstance(gm,bool) and gm>0:
            q.setdefault("gm",gm)
        photo = self.data.get("photoprotection_parameters") or {}
        if not str(photo.get("parameter_reference") or "").strip():
            photo = {}
        kd = p.get("damage_rate_s",photo.get("damage_rate_s"))
        kr = p.get("repair_rate_s",photo.get("repair_rate_s"))
        damage = self.damage
        if kd is not None and kr is not None:
            initial = photo.get("initial_damage") if not hasattr(self,"started") else damage
            if not all(isinstance(v,(float,int)) and not isinstance(v,bool) for v in (kd,kr)):
                raise ValueError("invalid damage or repair rate")
            excess = max(0.,f["ppfd"]/p["light_threshold"]-1) if p.get("light_threshold") else 1.
            damage = advance_damage(initial or 0.,kd*excess,kr,dt)
            if damage is None:
                raise ValueError("invalid photoprotection kinetics")
        q["jmax25"] *= max(.001,1-damage)
        q["leaf_area_m2_plant"] += self.area_gain
        root = self.data.get("rootzone_temp_c")
        root_factor = 1.
        if root is not None and p.get("root_width_c"):
            root_factor = max(.1,exp(-((root-p.get("root_optimum_c",24))/p["root_width_c"])**2))
            q["hydraulic_k"] = [v*root_factor for v in p["hydraulic_k"]]
        if p.get("memory_tau_s"):
            q["g1"] *= 1-.5*self.stress
        lai = self.data.get("leaf_area_index")
        if lai and p.get("extinction_k") and self.data.get("radiation_basis")=="above_canopy":
            lai *= q["leaf_area_m2_plant"]/p["leaf_area_m2_plant"]
            if not 0<lai<=30:
                raise ValueError("invalid canopy leaf area index")
            intercepted = absorbed_flux(1.,p["extinction_k"],0,lai)
            for key in ("ppfd","absorbed_shortwave_w_m2"):
                forcing[key] *= intercepted/lai
        forcing["heat_transfer_w_m2_k"] *= p.get("heat_scale",1)
        forcing["gbw"] *= p.get("boundary_scale",1)
        q["hydraulic_k"] = [v*p.get("conductivity_scale",1) for v in q["hydraulic_k"]]
        return q,forcing,dict(damage=damage,root_factor=root_factor,
                              effective_ppfd=forcing["ppfd"],prior_stress=self.stress)

    def commit(self,row,p,state,dt):
        self.started = True
        self.damage = state["damage"]
        if p.get("memory_tau_s"):
            self.stress = advance(self.stress,1-row["hydraulic_factor"],dt,p["memory_tau_s"])
        row.update(state,stress_memory=self.stress,leaf_area_m2_plant=p["leaf_area_m2_plant"])
        if not p.get("vegetative_demand"):
            return
        net = row["assimilation_umol_m2_s"]*p["leaf_area_m2_plant"]*12.0107e-6
        fruit = (self.data.get("fruit_count") or 0)*p.get("fruit_demand",0)
        veg = p["vegetative_demand"]
        flux = min(veg+fruit,p.get("transport_g_c_day",veg+fruit))/86400
        # Respiratory losses are paid before growth. Never consume a negative pool.
        reserve = reserve_step(self.starch,self.sugar,max(net,0),flux+max(0,-net),
                               p.get("storage_g_c_day",0)/86400,p.get("release_g_c_day",0)/86400,
                               p.get("capacity_g_c",self.starch),dt)
        self.starch,self.sugar = reserve["starch_g_c"],reserve["sugar_g_c"]
        growth = max(0,reserve["consumed_g_c"]+min(0,net)*dt)
        split = allocate(growth*86400/dt,[
            dict(organ="vegetative",potential_g_c_plant_day=veg),
            dict(organ="fruit",potential_g_c_plant_day=fruit)])
        self.growth += growth
        self.area_gain += growth*veg/(veg+fruit)*p.get("leaf_expansion_m2_g_c",0)
        row.update(area_gain_m2=self.area_gain,reserve=reserve,allocation=split,growth_g_c=self.growth,
                   unpaid_respiration_g_c=max(0,-net*dt-reserve["consumed_g_c"]),
                   fruit_growth_g_c=growth*fruit/(veg+fruit))
