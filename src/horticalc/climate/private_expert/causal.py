
def paths(facts, edges):
    active = []
    seen = set()

    for edge in edges:
        start = edge["from"]
        end = edge["to"]
        required = edge.get("requires", [])

        if start == end:
            continue

        if facts.get(start) is not True:
            continue

        if facts.get(end) is False:
            continue

        if not all(
            facts.get(k) is True for k in required
        ):
            continue

        source = edge["source"]
        key = (start, end, tuple(required), source)

        if key in seen:
            continue

        seen.add(key)
        active.append(edge)

    result = []
    emitted = set()

    def emit(nodes, sources, required):
        key = (
            tuple(nodes),
            tuple(sources),
            tuple(required)
        )

        if key in emitted:
            return

        emitted.add(key)

        result.append({
            "path": nodes,
            "source": "; ".join(dict.fromkeys(sources)),
            "sources": list(dict.fromkeys(sources)),
            "required_evidence": list(
                dict.fromkeys(required)
            ),
            "causality_confirmed": False
        })

    def walk(nodes, sources, required):
        emit(nodes, sources, required)

        if len(nodes) >= 8:
            return

        for edge in active:
            if edge["from"] != nodes[-1]:
                continue

            if edge["to"] in nodes:
                continue

            walk(
                nodes + [edge["to"]],
                sources + [edge["source"]],
                required + edge.get("requires", [])
            )

    for edge in active:
        walk(
            [edge["from"], edge["to"]],
            [edge["source"]],
            list(edge.get("requires", []))
        )

    return result


def _es(t):
    from math import exp
    return 0.6108*exp(17.27*t/(t+237.3))


def _drivers(data):
    """Stated test steps applied to the energy solver inputs. Not setpoints."""
    drivers = {
        "light": ("نور ۱۰٪ بیشتر", lambda d: d.update(ppfd_umol_m2_s=d["ppfd_umol_m2_s"]*1.1,
                  absorbed_shortwave_w_m2=d["absorbed_shortwave_w_m2"]*1.1)),
        "co2": ("CO₂ ده درصد بیشتر", lambda d: d.update(co2_ppm=d["co2_ppm"]*1.1)),
        "humidity": ("ده درصد کسری اشباع کمتر", lambda d: d.update(rh_percent=d["rh_percent"]+.1*(100-d["rh_percent"]))),
        "boundary": ("هدایت لایه مرزی ۱۰٪ بیشتر", lambda d: d.update(
                  boundary_conductance_water_mol_m2_s=d["boundary_conductance_water_mol_m2_s"]*1.1,
                  boundary_conductance_co2_mol_m2_s=d["boundary_conductance_co2_mol_m2_s"]*1.1,
                  heat_transfer_resistance_s_m=d["heat_transfer_resistance_s_m"]/1.1)),
        "cooling": ("هوا یک درجه خنک‌تر با فشار بخار ثابت", lambda d: d.update(air_temp_c=d["air_temp_c"]-1,
                  rh_percent=min(100.,d["rh_percent"]*_es(d["air_temp_c"])/_es(d["air_temp_c"]-1)))),
    }
    if data.get("root_water_potential_mpa") is not None:
        drivers["root_water"] = ("تنش آب ریشه ۱۰٪ کمتر", lambda d: d.update(
            root_water_potential_mpa=d["root_water_potential_mpa"]*.9))
    return drivers


def interventions(data, pair_limit=4):
    """Factorial do-interventions on the coupled energy solver.

    Main effects, pairwise interactions and mediated paths are properties of the
    model at this operating point; they are not proof of a field cause.
    """
    from itertools import combinations
    from .coupled_energy import solve_energy
    KEYS = ("assimilation_umol_m2_s","transpiration_mmol_m2_s","gs_water_mol_m2_s","ci_umol_mol")
    failures = {}

    def run(names):
        case = dict(data)
        try:
            for name in names:
                drivers[name][1](case)
            out = solve_energy(case)
        except (ArithmeticError,ValueError,TypeError,KeyError) as exc:
            failures["+".join(names) or "baseline"] = str(exc)
            return None
        if out.get("status") != "converged":
            failures["+".join(names) or "baseline"] = out.get("status")
            return None
        state = {k:out["physiology"][k] for k in KEYS}
        state["leaf_temp_c"] = out["leaf_temp_c"]
        return state

    drivers = _drivers(data)
    base = run(())
    if base is None:
        return {"status":"baseline_unavailable","failures":failures}
    effects = {}
    for name,(label,_) in drivers.items():
        state = run((name,))
        if state is not None:
            effects[name] = dict(label_fa=label,delta={k:state[k]-base[k] for k in base})
    gain = lambda k: effects[k]["delta"]["assimilation_umol_m2_s"]
    threshold = max(1e-3,.002*abs(base["assimilation_umol_m2_s"]))
    ranked = sorted((k for k in effects if gain(k) > threshold),key=gain,reverse=True)
    interactions = []
    for a,b in combinations(ranked[:pair_limit],2):
        state = run((a,b))
        if state is None:
            continue
        extra = state["assimilation_umol_m2_s"]-base["assimilation_umol_m2_s"]-gain(a)-gain(b)
        if abs(extra) > .05*max(gain(a),gain(b)):
            interactions.append(dict(drivers=[a,b],interaction_umol_m2_s=extra,
                kind="synergistic" if extra > 0 else "substituting"))
    mediators = {}
    for k in ranked:
        d = effects[k]["delta"]
        mediators[k] = [m for m,limit in (("gs_water_mol_m2_s",1e-3),("ci_umol_mol",1.),("leaf_temp_c",.05))
                        if abs(d[m]) > limit]
    competing = ranked[:2] if len(ranked) > 1 and gain(ranked[1]) >= .8*gain(ranked[0]) else []
    return dict(status="evaluated",baseline=base,effects=effects,primary=ranked[0] if ranked else None,
                secondary=ranked[1:],competing=competing,interactions=interactions,mediators=mediators,
                water_cost={k:effects[k]["delta"]["transpiration_mmol_m2_s"] for k in ranked},
                failures=failures,causality_scope="model_intervention",field_causality_confirmed=False)


def intervention_lines(result):
    if result.get("status") != "evaluated":
        return []
    effects = result["effects"]
    name = lambda k: effects[k]["label_fa"]
    if not result["primary"]:
        return ["در این نقطه، هیچ‌یک از تغییرهای آزمایشی مدل جذب کربن را به‌طور معنادار بالا نمی‌برد."]
    lines = []
    for k in [result["primary"],*result["secondary"]]:
        d = effects[k]["delta"]
        role = "پاسخ اصلی" if k == result["primary"] else "پاسخ بعدی"
        lines.append(f"{role}: {name(k)}؛ جذب {d['assimilation_umol_m2_s']:+.3g}، تعرق {d['transpiration_mmol_m2_s']:+.3g}، "
                     f"هدایت روزنه {d['gs_water_mol_m2_s']:+.3g}، دمای برگ {d['leaf_temp_c']:+.2f} °C.")
    if result["competing"]:
        lines.append("دو عامل نخست پاسخ نزدیک دارند و علت یگانه تفکیک نمی‌شود: "+" / ".join(map(name,result["competing"])))
    for item in result["interactions"]:
        kind = "هم‌افزا" if item["kind"] == "synergistic" else "هم‌پوشان"
        lines.append(f"برهم‌کنش {kind}: {name(item['drivers'][0])} و {name(item['drivers'][1])}، {item['interaction_umol_m2_s']:+.3g} µmol/m²/s.")
    lines.append("رتبه بر اساس اندازه گام‌های اعلام‌شده در مدل است و علت میدانی را اثبات نمی‌کند.")
    return lines
