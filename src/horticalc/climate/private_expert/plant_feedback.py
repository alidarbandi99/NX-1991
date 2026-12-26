"""Per-trajectory state. All pools in grams carbon per plant, time in seconds."""
from math import exp, isfinite
from copy import copy
from .dynamic_hydraulics import rootzone_potential
from .canopy_physiology import absorbed_flux
from .mesophyll_science import documented_gm
from .physiological_memory import advance, advance_stress, vulnerability
from .photoprotection_science import advance_damage
from .source_sink_science import allocate
from .phloem_reserve_science import reserve_step


def _num(x):
    return isinstance(x,(int,float)) and not isinstance(x,bool) and isfinite(x)


def _growth_factor(p, organ, row):
    psi50 = p.get(organ+"_growth_psi50_mpa")
    slope = p.get(organ+"_growth_psi_slope_per_mpa")
    if psi50 is None and slope is None:
        return 1.
    if not (_num(psi50) and _num(slope) and psi50 < 0 and slope > 0):
        raise ValueError("invalid growth water response calibration")
    z = max(-700.,min(700.,slope*(row["hydraulic"]["potentials"][2]-psi50)))
    return 1/(1+exp(-z))


class PlantFeedback:
    def __init__(self, data):
        self.data = data
        self.stress = self.damage = self.growth = 0.
        self.starch = data.get("initial_starch_g_c") or 0.
        self.sugar = data.get("initial_sugar_g_c") or 0.
        previous = data.get("_continued_state") or {}

        from copy import deepcopy

        previous_memory = previous.get(
            "growth_limitation_memory"
        )

        self.growth_limitation_memory = (
            deepcopy(previous_memory)
            if isinstance(previous_memory,dict)
            else {}
        )
        self.area_gain = previous.get("area_gain_m2",0.)
        # Root-zone water content is a state only while it can be conserved.
        self.vwc = previous.get("rootzone_vwc_state")
        self.water_log = dict(irrigation_l=0.,uptake_l=0.,drainage_l=0.,evaporation_l=0.,
                              intervals=0,evaporation_missing=0,discrepancies=[])
        # Hydraulic history: conductance already lost, per root/stem/leaf segment.
        self.plc = previous.get("xylem_plc")
        if previous:
            self.started = True
            self.damage = previous["damage"]
            self.stress = previous["stress_memory"]
            self.growth = previous.get("growth_g_c",0.)
            pool = previous.get("reserve",{})
            self.starch = pool.get("starch_g_c",self.starch)
            self.sugar = pool.get("sugar_g_c",self.sugar)

    def start_rootzone(self, f, p, index):
        """Carry substrate water across intervals when volume and irrigation are explicit.

        A measured water content replaces the predicted state and the mismatch is
        kept as evidence. Without irrigation the balance cannot be closed, so
        no state is carried.
        """
        volume, irrigation = p.get("rootzone_volume_l_plant"), f.get("irrigation_l_plant")
        measured = f.get("rootzone_vwc_percent")
        if not (_num(volume) and volume > 0 and _num(irrigation) and irrigation >= 0):
            self.vwc = None
            return False
        if _num(measured):
            if not 0 <= measured <= 100:
                raise ValueError("Invalid measured substrate water content")
            if self.vwc is not None:
                self.water_log["discrepancies"].append(dict(index=index,predicted_vwc_percent=self.vwc,
                    measured_vwc_percent=measured,difference=measured-self.vwc))
            self.vwc = measured
        if self.vwc is None:
            return False
        self.water_log["intervals"] += 1
        if not _num(f.get("substrate_evaporation_l_plant")):
            self.water_log["evaporation_missing"] += 1
        return True

    def root_supply_limit(self, f, p, dt):
        """Conservative water availability in mmol/s per plant.

        The calibrated residual water content, when present,
        is excluded from extractable storage.
        """
        volume = p["rootzone_volume_l_plant"]
        fraction = dt/f["duration_s"]
        irrigation = f["irrigation_l_plant"]*fraction
        evaporation = f.get("substrate_evaporation_l_plant")
        evaporation = evaporation*fraction if _num(evaporation) else 0.

        if evaporation < 0:
            raise ValueError("Invalid substrate evaporation")

        residual = p.get("retention_theta_residual",0.)
        if not _num(residual) or not 0 <= residual < 1:
            raise ValueError("Invalid residual water content")

        extractable = (
            volume*(self.vwc/100-residual)
            + irrigation-evaporation
        )
        return max(0.,extractable)/(dt*18.01528e-6)

    def update_rootzone(self, row, f, p, dt):
        """Substrate mass balance: irrigation - root uptake - evaporation - drainage."""
        fraction = dt/f["duration_s"]
        volume = p["rootzone_volume_l_plant"]
        irrigation = f["irrigation_l_plant"]*fraction
        evaporation = f.get("substrate_evaporation_l_plant")
        evaporation = evaporation*fraction if _num(evaporation) else 0.
        if evaporation < 0:
            raise ValueError("invalid substrate evaporation")
        uptake = row["hydraulic"]["root_uptake_mmol_s"]*dt*18.01528e-6
        initial_storage = self.vwc*volume/100
        available_storage = initial_storage+irrigation-uptake-evaporation
        if not isfinite(available_storage):
            raise ArithmeticError("Nonfinite substrate water balance")
        if available_storage < -1e-9*max(1.,volume):
            raise ArithmeticError("Root water demand exceeds available storage")
        available_storage = max(0.,available_storage)
        saturated = p["retention_theta_saturated"]*100
        limit = p.get("rootzone_field_capacity_percent")
        limit = min(limit,saturated) if _num(limit) else saturated
        if not 0 < limit <= saturated <= 100:
            raise ValueError("Invalid substrate storage capacity")

        # Equilibrium bucket drainage. This is not a calibrated
        # transient drainage-rate model.
        drainage = max(0.,available_storage-limit*volume/100)
        final_storage = available_storage-drainage
        self.vwc = 100*final_storage/volume

        residual = (
            initial_storage+irrigation-uptake
            -evaporation-drainage-final_storage
        )

        if abs(residual) > 1e-9*max(1.,volume):
            raise ArithmeticError("Substrate water conservation failure")

        row["rootzone_water_balance"] = {
            "initial_storage_l": initial_storage,
            "final_storage_l": final_storage,
            "irrigation_l": irrigation,
            "root_uptake_l": uptake,
            "evaporation_l": evaporation,
            "drainage_l": drainage,
            "residual_l": residual,
            "evaporation_observed": _num(
                f.get("substrate_evaporation_l_plant")
            ),
            "drainage_model": "equilibrium_bucket",
            "complete_observations": _num(
                f.get("substrate_evaporation_l_plant")
            ),
            "evaporation_assumed_zero": not _num(
                f.get("substrate_evaporation_l_plant")
            ),
            "root_water_supply_limited": row["hydraulic"].get(
                "root_water_supply_limited",False
            ),
            "root_uptake_limit_mmol_s": row["hydraulic"].get(
                "root_uptake_limit_mmol_s"
            ),
        }
        for key, value in (("irrigation_l",irrigation),("uptake_l",uptake),
                           ("drainage_l",drainage),("evaporation_l",evaporation)):
            self.water_log[key] += value
        row["rootzone_vwc_state"] = self.vwc
        row["drainage_l_plant"] = drainage

    def before(self, p, f, dt, *, sugar=None, area_gain=None):
        q, forcing = dict(p), dict(f)
        gm = documented_gm(self.data)
        if isinstance(gm,(float,int)) and not isinstance(gm,bool) and gm>0:
            q.setdefault("gm",gm)
        # Resolve changing leaf area and radiation basis before damage kinetics.
        q["leaf_area_m2_plant"] += self.area_gain if area_gain is None else area_gain
        lai = self.data.get("leaf_area_index")
        if lai and p.get("extinction_k") and self.data.get("radiation_basis")=="above_canopy":
            lai *= q["leaf_area_m2_plant"]/p["leaf_area_m2_plant"]
            if not 0<lai<=30:
                raise ValueError("invalid canopy leaf area index")
            intercepted = absorbed_flux(1.,p["extinction_k"],0,lai)
            for key in ("ppfd","absorbed_shortwave_w_m2"):
                forcing[key] *= intercepted/lai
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
            threshold = p.get("light_threshold")
            excess = max(0.,forcing["ppfd"]/threshold-1) if threshold else float(forcing["ppfd"]>0)
            damage = advance_damage(initial or 0.,kd*excess,kr,dt)
            if damage is None:
                raise ValueError("invalid photoprotection kinetics")
        q["jmax25"] *= max(.001,1-damage)
        root = f.get("rootzone_temp_c")
        if root is None:
            root = self.data.get("rootzone_temp_c")
        root_factor = 1.
        if root is not None and p.get("root_width_c") and p.get("root_optimum_c") is not None:
            root_factor = exp(-((root-p["root_optimum_c"])/p["root_width_c"])**2)
            q["hydraulic_k"] = [v*root_factor for v in p["hydraulic_k"]]
        if p.get("memory_tau_s"):
            q["_prior_stress"] = self.stress
        # A calibrated sink feedback curve limits TPU as soluble sugars accumulate.
        # No invented default coefficient and no change to the original calibration.
        sink_factor = 1.
        half = p.get("sink_feedback_half_saturation_g_c")
        floor = p.get("sink_feedback_min_fraction")
        if half is not None and floor is not None and p.get("tpu") is not None:
            if not (half>0 and 0<floor<=1):
                raise ValueError("invalid sink feedback calibration")
            sink_factor = floor+(1-floor)*half/(half+(self.sugar if sugar is None else sugar))
            q["tpu"] *= sink_factor
        forcing["heat_transfer_w_m2_k"] *= p.get("heat_scale",1)
        forcing["gbw"] *= p.get("boundary_scale",1)
        q["hydraulic_k"] = [v*p.get("conductivity_scale",1) for v in q["hydraulic_k"]]
        plc = None
        if p.get("xylem_psi50_mpa") is not None or p.get("xylem_slope_per_mpa") is not None:
            plc = self.plc
            if plc is None:
                initial = p.get("initial_xylem_plc")
                plc = [0.,0.,0.] if initial is None else list(initial)
                if len(plc) != 3 or not all(_num(v) and 0 <= v < 1 for v in plc):
                    raise ValueError("invalid initial xylem loss")
            # Explicit in the step: loss accumulated before it limits this step.
            q["hydraulic_k"] = [v*max(.01,1-x) for v,x in zip(q["hydraulic_k"],plc)]
        return q,forcing,dict(damage=damage,root_factor=root_factor,
                              effective_ppfd=forcing["ppfd"],prior_stress=self.stress,
                              xylem_plc=plc,effective_lai=lai,rootzone_temp_c=root,sink_feedback_factor=sink_factor,
                              effective_jmax25=q["jmax25"],effective_tpu=q.get("tpu"),
                              memory_active=bool(p.get("memory_tau_s")),
                              photoprotection_active=kd is not None and kr is not None,
                              sink_feedback_active=half is not None and floor is not None and p.get("tpu") is not None)

    def commit(self,row,p,state,dt):
        self.started = True
        self.damage = state["damage"]
        if p.get("memory_tau_s"):
            self.stress = advance_stress(self.stress,1-row["hydraulic_factor"],dt,
                                         p["memory_tau_s"],p.get("memory_recovery_tau_s"))
        row.update(state,stress_memory=self.stress,leaf_area_m2_plant=p["leaf_area_m2_plant"])
        if state.get("xylem_plc") is not None:
            repair = p.get("xylem_repair_tau_s")
            updated = []
            for lost, psi in zip(state["xylem_plc"],row["hydraulic"]["potentials"]):
                target = vulnerability(psi,p.get("xylem_psi50_mpa"),p.get("xylem_slope_per_mpa"))
                if target < lost:
                    # Without calibrated repair, lost conductance does not return.
                    target = advance_stress(lost,target,dt,repair) if repair is not None else lost
                updated.append(target)
            self.plc = updated
            row["xylem_plc"] = updated
        veg = p.get("vegetative_demand")
        fruit = (self.data.get("fruit_count") or 0)*p.get("fruit_demand",0)
        if veg is None and not fruit:
            return
        veg = veg or 0.
        # Calibrated water-status limitation of expanding sinks. Unsold assimilate
        # stays in the sugar pool and feeds back on TPU, stomata and water use.
        veg_factor = _growth_factor(p,"vegetative",row)
        fruit_factor = _growth_factor(p,"fruit",row)
        potential_veg = veg
        potential_fruit = fruit

        veg *= veg_factor
        fruit *= fruit_factor

        potential_demand = (
            potential_veg+potential_fruit
        )*dt/86400

        water_adjusted_demand = (
            veg+fruit
        )*dt/86400
        net = row["assimilation_umol_m2_s"]*p["leaf_area_m2_plant"]*12.0107e-6
        flux = min(veg+fruit,p.get("transport_g_c_day",veg+fruit))/86400
        # Respiratory losses are paid before growth. Never consume a negative pool.
        initial_carbon = self.starch+self.sugar
        reserve = reserve_step(self.starch,self.sugar,max(net,0),flux+max(0,-net),
                               p.get("storage_g_c_day",0)/86400,p.get("release_g_c_day",0)/86400,
                               p.get("capacity_g_c",self.starch),dt)
        self.starch,self.sugar = reserve["starch_g_c"],reserve["sugar_g_c"]
        growth = max(0,reserve["consumed_g_c"]+min(0,net)*dt)
        # Construction respiration is returned to the air only with a calibrated yield.
        yield_c = p.get("growth_carbon_yield")
        if yield_c is not None and not (_num(yield_c) and 0 < yield_c <= 1):
            raise ValueError("invalid growth carbon yield")
        respired = growth*(1-yield_c) if yield_c is not None else 0.
        growth -= respired

        transport_demand = flux*dt
        carbon_delivered = growth+respired

        water_loss = max(
            0.,potential_demand-water_adjusted_demand
        )

        transport_loss = max(
            0.,water_adjusted_demand-transport_demand
        )

        source_loss = max(
            0.,transport_demand-carbon_delivered
        )

        limitations = {
            "water_limited_growth_g_c":water_loss,
            "transport_limited_growth_g_c":transport_loss,
            "source_limited_growth_g_c":source_loss,
            "construction_respiration_g_c":respired,
        }

        ranked = sorted(
            limitations,
            key=limitations.get,
            reverse=True
        )

        row["growth_limitation_budget"] = {
            "potential_demand_g_c":potential_demand,
            "water_adjusted_demand_g_c":water_adjusted_demand,
            "transport_capacity_g_c":transport_demand,
            "carbon_delivered_g_c":carbon_delivered,
            "structural_growth_g_c":growth,
            "limitations":limitations,
            "ranked_constraints":[
                key for key in ranked
                if limitations[key] > 0
            ],
            "primary_constraint":(
                ranked[0]
                if limitations[ranked[0]] > 0
                else None
            ),
            "growth_realization_fraction":(
                growth/potential_demand
                if potential_demand > 0 else None
            ),
            "fruit_demand_fraction":(
                fruit/(veg+fruit)
                if veg+fruit > 0 else None
            ),
            "potential_fruit_demand_g_c":(
                potential_fruit*dt/86400
            ),
            "potential_vegetative_demand_g_c":(
                potential_veg*dt/86400
            ),
            "water_adjusted_fruit_demand_g_c":(
                fruit*dt/86400
            ),
            "realized_fruit_growth_g_c":(
                growth*fruit/(veg+fruit)
                if veg+fruit > 0 else 0.
            ),
            "attribution_method":"sequential_carbon_budget",
            "independent_causal_effects":False,
        }

        row["growth_limitation_budget"][
            "interval_duration_s"
        ] = dt

        row["growth_limitation_budget"][
            "realized_vegetative_growth_g_c"
        ] = (
            growth*veg/(veg+fruit)
            if veg+fruit > 0 else 0.
        )

        row["growth_limitation_budget"][
            "unrealized_growth_g_c"
        ] = max(0.,potential_demand-growth)

        row["growth_limitation_budget"][
            "carbon_attribution_residual_g_c"
        ] = (
            potential_demand-growth
            -sum(limitations.values())
        )

        row["growth_limitation_budget"][
            "allocation_basis"
        ] = "proportional_adjusted_sink_demand"

        row["growth_limitation_budget"][
            "fruit_growth_fraction"
        ] = (
            fruit/(veg+fruit)
            if veg+fruit > 0 and growth > 0
            else None
        )


        final_carbon = self.starch+self.sugar
        assimilation = max(0.,net)*dt
        maintenance = min(
            max(0.,-net)*dt,
            reserve["consumed_g_c"]
        )
        carbon_residual = (
            initial_carbon+assimilation-final_carbon
            -maintenance-growth-respired
        )

        row["plant_carbon_balance"] = {
            "initial_reserves_g_c":initial_carbon,
            "final_reserves_g_c":final_carbon,
            "net_assimilated_g_c":assimilation,
            "negative_net_exchange_paid_g_c":maintenance,
            "structural_growth_g_c":growth,
            "construction_respiration_g_c":respired,
            "unpaid_negative_exchange_g_c":max(
                0.,-net*dt-maintenance
            ),
            "residual_g_c":carbon_residual,
            "construction_yield_documented":yield_c is not None,
        }

        if not isfinite(carbon_residual):
            raise ArithmeticError("Nonfinite carbon balance")

        if abs(carbon_residual) > 1e-8*max(
            1.,initial_carbon+assimilation
        ):
            raise ArithmeticError("Plant carbon conservation failure")

        split = allocate(growth*86400/dt,[
            dict(organ="vegetative",potential_g_c_plant_day=veg),
            dict(organ="fruit",potential_g_c_plant_day=fruit)])
        self.growth += growth
        self.area_gain += (growth*veg/(veg+fruit) if veg+fruit else 0)*p.get("leaf_expansion_m2_g_c",0)
        row.update(area_gain_m2=self.area_gain,reserve=reserve,allocation=split,growth_g_c=self.growth,
                   growth_respiration_g_c=respired,
                   vegetative_water_factor=veg_factor,fruit_water_factor=fruit_factor,
                   unpaid_respiration_g_c=max(0,-net*dt-reserve["consumed_g_c"]),
                   fruit_growth_g_c=growth*fruit/(veg+fruit) if veg+fruit else 0)


    def solve_step(self, solver, old, gs, p, f, dt,
                   *, track_rootzone=False):
        """Implicit midpoint of carbon pools and growing leaf area.

        Each iteration is a new candidate from the unchanged prior state.
        Only an accepted candidate advances the trajectory.
        """
        sugar, area = self.sugar, self.area_gain
        water = self.vwc
        if track_rootzone and not _num(water):
            raise ValueError("Missing initial rootzone state")
        coupled = bool(p.get("leaf_expansion_m2_g_c") or (
            p.get("sink_feedback_half_saturation_g_c") and
            p.get("sink_feedback_min_fraction") is not None and p.get("tpu") is not None))
        coupled = coupled or track_rootzone
        residual = {}
        for iteration in range(1, 33):
            q, forcing, state = self.before(p, f, dt, sugar=sugar, area_gain=area)
            if track_rootzone:
                potential = rootzone_potential(water, p)
                if potential is None:
                    raise ArithmeticError(
                        "Rootzone midpoint outside retention curve"
                    )
                forcing["soil_psi_mpa"] = potential
                forcing["_root_uptake_limit_mmol_s"] = (
                    self.root_supply_limit(f,p,dt)
                )

            row = solver(old, gs, forcing, q, dt)

            # Isolate all mutable state until acceptance.
            from copy import deepcopy

            candidate = copy(self)

            candidate.growth_limitation_memory = (
                deepcopy(self.growth_limitation_memory)
            )

            candidate.plc = deepcopy(self.plc)
            # Scalar accumulators are isolated per candidate.
            # Observation history is read-only during a substep.
            candidate.water_log = deepcopy(
                self.water_log
            )
            candidate.commit(row, q, state, dt)

            if track_rootzone:
                candidate.update_rootzone(row,f,p,dt)
                row["soil_psi_midpoint_mpa"] = potential
            reserve = row.get("reserve")
            if reserve and (not isfinite(reserve["mass_residual_g_c"]) or
                            abs(reserve["mass_residual_g_c"]) > 1e-8 * max(1., self.sugar+self.starch+reserve["produced_g_c"])):
                raise ArithmeticError("carbon pool conservation failure")
            target_sugar = (self.sugar + candidate.sugar)/2
            target_area = (self.area_gain + candidate.area_gain)/2
            residual = {"sugar_g_c": target_sugar-sugar, "leaf_area_m2": target_area-area}
            water_converged = True
            if track_rootzone:
                target_water = (self.vwc + candidate.vwc)/2
                residual["rootzone_vwc_percent"] = (
                    target_water-water
                )
                water_converged = (
                    abs(residual["rootzone_vwc_percent"])
                    <= 1e-7*max(1.,abs(target_water))
                )

            if not coupled or (water_converged and abs(residual["sugar_g_c"]) <= 1e-7*max(1.,abs(target_sugar)) and
                               abs(residual["leaf_area_m2"]) <= 1e-8*max(1.,abs(target_area))):
                self.__dict__.update(candidate.__dict__)

                prior_memory = getattr(
                    self,"growth_limitation_memory",{}
                )

                memory = dict(prior_memory)
                totals = dict(memory.get("totals",{}))
                constraints = dict(memory.get("constraints",{}))

                budget = row.get("growth_limitation_budget")

                memory["accepted_steps"] = (
                    memory.get("accepted_steps",0)+1
                )

                memory["elapsed_s"] = (
                    memory.get("elapsed_s",0.)+dt
                )

                if isinstance(budget,dict):
                    memory["covered_duration_s"] = (
                        memory.get("covered_duration_s",0.)+dt
                    )

                    for key in (
                        "potential_demand_g_c",
                        "water_adjusted_demand_g_c",
                        "carbon_delivered_g_c",
                        "structural_growth_g_c",
                        "realized_fruit_growth_g_c",
                        "realized_vegetative_growth_g_c",
                        "unrealized_growth_g_c",
                        "carbon_attribution_residual_g_c",
                    ):
                        value = budget.get(key)
                        if _num(value):
                            totals[key] = totals.get(key,0.)+value

                    for key,value in budget.get(
                        "limitations",{}
                    ).items():
                        if _num(value):
                            constraints[key] = (
                                constraints.get(key,0.)+value
                            )

                memory["totals"] = totals
                memory["constraints"] = constraints

                memory["ranked_constraints"] = sorted(
                    (k for k in constraints if constraints[k]>0),
                    key=constraints.get,
                    reverse=True
                )

                memory["dominant_constraint"] = (
                    memory["ranked_constraints"][0]
                    if memory["ranked_constraints"] else None
                )

                demand = totals.get("potential_demand_g_c",0.)
                realized = totals.get("structural_growth_g_c",0.)

                memory["growth_realization_fraction"] = (
                    realized/demand if demand>0 else None
                )

                memory["fruit_growth_fraction"] = (
                    totals.get("realized_fruit_growth_g_c",0.)
                    /realized if realized>0 else None
                )

                memory["coverage_fraction"] = (
                    memory.get("covered_duration_s",0.)
                    /memory["elapsed_s"]
                    if memory["elapsed_s"]>0 else None
                )

                memory["current_state"] = {
                    "sugar_g_c":self.sugar,
                    "starch_g_c":self.starch,
                    "stress_memory":self.stress,
                    "photoinhibition_state":self.damage,
                    "rootzone_vwc_percent":self.vwc,
                }

                memory["independent_causal_effects"] = False

                diagnostic = dict(
                    memory.get("constraint_dynamics",{})
                )

                if isinstance(budget,dict):
                    current = {
                        k:v for k,v in
                        budget.get("limitations",{}).items()
                        if k != "construction_respiration_g_c"
                    }

                    diagnostic.pop(
                        "construction_respiration_g_c",None
                    )

                    memory["current_active_constraints"] = []

                    memory["construction_cost_g_c"] = (
                        constraints.get(
                            "construction_respiration_g_c",0.
                        )
                    )
                    demand = budget.get(
                        "potential_demand_g_c",0.
                    )

                    if _num(demand) and demand > 0:
                        observed = memory.get(
                            "diagnostic_duration_s",0.
                        )+dt

                        memory["diagnostic_duration_s"] = observed

                        active = []

                        for key,value in current.items():
                            if not _num(value):
                                continue

                            item = dict(
                                diagnostic.get(key,{})
                            )

                            severity = max(0.,value)/demand

                            item["peak_fraction"] = max(
                                item.get("peak_fraction",0.),
                                severity
                            )

                            item["current_fraction"] = severity

                            item["severity_time_integral"] = (
                                item.get(
                                    "severity_time_integral",0.
                                )+severity*dt
                            )

                            item["observed_duration_s"] = (
                                item.get(
                                    "observed_duration_s",0.
                                )+dt
                            )

                            if severity > 0.01:
                                active.append(key)

                                item["active_duration_s"] = (
                                    item.get(
                                        "active_duration_s",0.
                                    )+dt
                                )

                                item["continuous_duration_s"] = (
                                    item.get(
                                        "continuous_duration_s",0.
                                    )+dt
                                )
                            else:
                                item["continuous_duration_s"] = 0.

                            duration = item["observed_duration_s"]

                            item["persistence_fraction"] = (
                                item.get(
                                    "active_duration_s",0.
                                )/duration
                            )

                            item["mean_severity_fraction"] = (
                                item["severity_time_integral"]
                                /duration
                            )

                            persistence = item[
                                "persistence_fraction"
                            ]

                            item["pattern"] = (
                                "inactive"
                                if item.get(
                                    "active_duration_s",0.
                                ) == 0
                                else "persistent"
                                if persistence >= 0.75
                                else "recurrent"
                                if persistence >= 0.25
                                else "transient"
                            )

                            diagnostic[key] = item

                        memory["current_active_constraints"] = active

                        memory["simultaneous_constraint_duration_s"] = (
                            memory.get(
                                "simultaneous_constraint_duration_s",0.
                            )+(dt if len(active)>1 else 0.)
                        )

                        memory["simultaneous_constraint_fraction"] = (
                            memory[
                                "simultaneous_constraint_duration_s"
                            ]/observed
                        )

                physiological_constraints = {
                    k:v for k,v in constraints.items()
                    if k != "construction_respiration_g_c"
                    and _num(v) and v > 0
                }

                ranked_physiological = sorted(
                    physiological_constraints,
                    key=physiological_constraints.get,
                    reverse=True
                )

                memory["physiological_constraints"] = (
                    physiological_constraints
                )

                memory["dominant_physiological_constraint"] = (
                    ranked_physiological[0]
                    if ranked_physiological else None
                )

                total_loss = sum(
                    physiological_constraints.values()
                )

                memory["physiological_loss_g_c"] = total_loss

                memory["constraint_relative_contributions"] = {
                    k:v/total_loss
                    for k,v in physiological_constraints.items()
                } if total_loss > 0 else {}

                current_demand = (
                    budget.get("potential_demand_g_c")
                    if isinstance(budget,dict)
                    else None
                )

                memory["current_diagnostic_available"] = (
                    _num(current_demand)
                    and current_demand > 0
                )

                if not memory["current_diagnostic_available"]:
                    memory["current_active_constraints"] = None

                    diagnostic = {
                        k:dict(
                            v,
                            current_fraction=None,
                            continuous_duration_s=0.
                        )
                        for k,v in diagnostic.items()
                    }

                memory["constraint_dynamics"] = diagnostic

                memory["diagnostic_thresholds"] = {
                    "active_severity_fraction":0.01,
                    "persistent_fraction":0.75,
                    "recurrent_fraction":0.25,
                    "basis":"heuristic_temporal_classification",
                }

                signals = {
                    "air_vpd":row.get("air_vpd_kpa"),
                    "leaf_vpd":row.get("leaf_vpd_kpa"),
                    "leaf_temperature":row.get("leaf_temp_c"),
                    "root_temperature":row.get("rootzone_temp_c"),
                    "radiation":row.get("effective_ppfd"),
                    "photosynthesis":row.get(
                        "assimilation_umol_m2_s"
                    ),
                    "respiration":row.get(
                        "respiration_umol_m2_s"
                    ),
                    "stomatal_conductance":row.get(
                        "gs_mol_m2_s"
                    ),
                    "internal_co2":row.get("ci_ppm"),
                    "chloroplast_co2":row.get("cc_ppm"),
                    "hydraulic_factor":row.get(
                        "hydraulic_factor"
                    ),
                    "rootzone_water":self.vwc,
                    "sugar_reserve":self.sugar,
                    "starch_reserve":self.starch,
                    "stress_memory":self.stress,
                    "photoinhibition":self.damage,
                }

                hydraulic = row.get("hydraulic") or {}

                signals.update({
                    "transpiration":hydraulic.get(
                        "transpiration_mmol_s"
                    ),
                    "root_uptake":hydraulic.get(
                        "root_uptake_mmol_s"
                    ),
                })

                if isinstance(budget,dict):
                    for key in (
                        "structural_growth_g_c",
                        "realized_fruit_growth_g_c",
                        "realized_vegetative_growth_g_c",
                    ):
                        value = budget.get(key)

                        if _num(value) and dt > 0:
                            signals[key+"_per_s"] = value/dt

                    if _num(current_demand) and current_demand > 0:
                        for key,value in budget.get(
                            "limitations",{}
                        ).items():
                            if (
                                _num(value)
                                and key != "construction_respiration_g_c"
                            ):
                                signals[key+"_fraction"] = (
                                    value/current_demand
                                )

                signals = {
                    k:float(v) for k,v in signals.items()
                    if _num(v) and isfinite(v)
                }

                network = dict(
                    memory.get("interaction_network",{})
                )

                names = sorted(signals)

                for i,x in enumerate(names):
                    for y in names[i+1:]:
                        key = x+"__"+y

                        a,b = signals[x],signals[y]

                        edge = dict(network.get(key,{}))

                        weight = edge.get("weight_s",0.)
                        total = weight+dt

                        if total <= 0:
                            continue

                        mx = edge.get("mean_x",0.)
                        my = edge.get("mean_y",0.)

                        dx = a-mx
                        dy = b-my

                        nx = mx+dt*dx/total
                        ny = my+dt*dy/total

                        vx = edge.get("m2_x",0.)+dt*dx*(a-nx)
                        vy = edge.get("m2_y",0.)+dt*dy*(b-ny)
                        cov = edge.get("covariance_sum",0.)+dt*dx*(b-ny)

                        count = edge.get("samples",0)+1

                        correlation = None

                        if count >= 3 and vx > 0 and vy > 0:
                            correlation = max(
                                -1.,min(
                                    1.,cov/(vx**0.5*vy**0.5)
                                )
                            )

                        edge.update(
                            source=x,
                            target=y,
                            weight_s=total,
                            samples=count,
                            mean_x=nx,
                            mean_y=ny,
                            m2_x=vx,
                            m2_y=vy,
                            covariance_sum=cov,
                            correlation=correlation,
                        )

                        network[key] = edge

                ranked_edges = sorted(
                    (
                        {
                            "source":e["source"],
                            "target":e["target"],
                            "correlation":e["correlation"],
                            "samples":e["samples"],
                            "duration_s":e["weight_s"],
                        }
                        for e in network.values()
                        if e.get("correlation") is not None
                    ),
                    key=lambda e:abs(e["correlation"]),
                    reverse=True
                )

                memory["interaction_network"] = network

                memory["interaction_summary"] = {
                    "available_signals":len(signals),
                    "tracked_relationships":len(network),
                    "estimated_relationships":len(ranked_edges),
                    "strongest_relationships":ranked_edges[:20],
                    "current_signals":signals,
                    "method":"online_time_weighted_covariance",
                    "causal_inference":False,
                }

                route_definitions = {
                    "hydraulic_water": {
                        "constraint":"water_limited_growth_g_c",
                        "signals":(
                            "air_vpd","leaf_vpd",
                            "rootzone_water","root_uptake",
                            "transpiration","hydraulic_factor",
                            "stomatal_conductance",
                        ),
                    },
                    "carbon_source": {
                        "constraint":"source_limited_growth_g_c",
                        "signals":(
                            "radiation","photosynthesis",
                            "respiration","internal_co2",
                            "chloroplast_co2","sugar_reserve",
                            "starch_reserve","photoinhibition",
                        ),
                    },
                    "carbon_transport": {
                        "constraint":"transport_limited_growth_g_c",
                        "signals":(
                            "sugar_reserve","starch_reserve",
                            "hydraulic_factor","root_temperature",
                            "leaf_temperature","stress_memory",
                        ),
                    },
                }

                routes = {}

                for name,definition in route_definitions.items():
                    constraint = definition["constraint"]

                    state = diagnostic.get(constraint,{})

                    severity = state.get("current_fraction")
                    persistence = state.get("persistence_fraction",0.)
                    historical = state.get("mean_severity_fraction",0.)

                    available = [
                        k for k in definition["signals"]
                        if k in signals
                    ]

                    coverage = (
                        len(available)/len(definition["signals"])
                    )

                    target = constraint+"_fraction"

                    supporting = []

                    for edge in network.values():
                        x = edge.get("source")
                        y = edge.get("target")

                        if target not in (x,y):
                            continue

                        other = y if x == target else x

                        if other not in available:
                            continue

                        correlation = edge.get("correlation")

                        if correlation is None:
                            continue

                        supporting.append({
                            "signal":other,
                            "correlation":correlation,
                            "samples":edge.get("samples",0),
                            "duration_s":edge.get("weight_s",0.),
                        })

                    supporting.sort(
                        key=lambda e:abs(e["correlation"]),
                        reverse=True
                    )

                    priority = None

                    if _num(severity):
                        priority = (
                            0.60*severity
                            +0.25*historical
                            +0.15*persistence*historical
                        )

                    routes[name] = {
                        "constraint":constraint,
                        "priority":priority,
                        "current_severity":severity,
                        "historical_severity":historical,
                        "persistence":persistence,
                        "signal_coverage":coverage,
                        "available_signals":available,
                        "supporting_relationships":supporting,
                        "eligible":(
                            priority is not None
                            and priority > 0
                            and coverage > 0
                        ),
                    }

                ranked_routes = sorted(
                    (
                        k for k,v in routes.items()
                        if v["eligible"]
                    ),
                    key=lambda k:routes[k]["priority"],
                    reverse=True
                )

                selected = (
                    ranked_routes[0]
                    if ranked_routes else None
                )

                simultaneous = [
                    k for k in ranked_routes
                    if (
                        routes[k]["current_severity"] > 0.01
                    )
                ]

                memory["intelligent_route_selection"] = {
                    "mode":"automatic",
                    "primary_route":selected,
                    "ranked_routes":ranked_routes,
                    "simultaneous_routes":simultaneous,
                    "routes":routes,
                    "selection_status":(
                        "selected"
                        if selected is not None
                        else "no_supported_active_route"
                    ),
                    "multi_domain_analysis":(
                        len(simultaneous)>1
                    ),
                    "selection_basis":(
                        "current_and_historical_growth_constraints"
                    ),
                    "correlation_used_as_causal_evidence":False,
                    "physical_solver_override":False,
                    "priority_weights":{
                        "current":0.60,
                        "historical":0.25,
                        "persistent_historical":0.15,
                    },
                }

                self.growth_limitation_memory = memory
                row["growth_limitation_memory"] = (
                    deepcopy(memory)
                )
                row["feedback_iterations"] = iteration
                row["coupled_state"] = {
                    "sugar_g_c":self.sugar,
                    "starch_g_c":self.starch,
                    "rootzone_vwc_percent":self.vwc,
                    "leaf_area_gain_m2":self.area_gain,
                    "structural_growth_g_c":self.growth,
                    "stress_memory":self.stress,
                    "photoinhibition_state":self.damage,
                    "xylem_plc":(
                        list(self.plc)
                        if self.plc is not None else None
                    ),
                }
                row["feedback_residual"] = residual
                row["feedback_solver"] = "implicit_midpoint" if coupled else "sequential"
                return row
            sugar += residual["sugar_g_c"]*.5
            area += residual["leaf_area_m2"]*.5
            if track_rootzone:
                water += residual["rootzone_vwc_percent"]*.5

        raise ArithmeticError(
            "Coupled water-carbon-growth feedback did not converge"
        )
