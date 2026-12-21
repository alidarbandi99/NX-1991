"""Existing stock assignment, fractional allocation and prepared-stock dose reconstruction."""

from __future__ import annotations

import math

from .assay_v1 import Fertilizer
from .stock_compatibility import CHELATES, _family, _pair_risks, magnesium_phosphate_condition, metal_form
from .stock_models import Assignment
from .stock_solubility import preparation_solubility_screen
from .validation import positive_float


def _reference_capacity(material, quality, tank, liters):
    """Known single-product screen ceiling in delivered recipe grams; not mixture approval."""
    screen = preparation_solubility_screen(material, quality, tank, 0)
    nominal = screen.get("nominal_document_reference", {}).get("screen")
    samples = [screen, *screen.get("temperature_range", {}).get("samples", [])]
    if nominal is not None:
        # A nominal match can steer away from a potentially overloaded tank;
        # final review still requires explicit identity and retains its status.
        samples.extend([nominal, *nominal.get("temperature_range", {}).get("samples", [])])
    limits = [sample["limit_g_per_l"] for sample in samples if sample["limit_g_per_l"] is not None]
    return min(limits) * liters / tank["factor"] if limits else math.inf


def _capped_parts(parts, dose, loads, tanks, capacities):
    """Keep balanced nitrate splits unless they exceed a known reference ceiling."""
    amounts = {key: fraction * dose for key, fraction in parts.items()}
    if all(amount <= capacities[key] for key, amount in amounts.items()):
        return parts
    if math.fsum(capacities.values()) < dose:
        return None
    amounts = {key: min(amounts.get(key, 0), cap) for key, cap in capacities.items()}
    remaining = dose - math.fsum(amounts.values())
    for key in sorted(amounts, key=lambda k: ((loads[k] + amounts[k]) * tanks[k]["factor"], k)):
        extra = min(max(0, remaining), capacities[key] - amounts[key])
        amounts[key] += extra
        remaining -= extra
    if remaining > max(1e-12, dose * 1e-12):
        return None
    return {key: amount / dose for key, amount in amounts.items() if amount > 0}


def _stock_parts(settings, assignments, doses, tanks, fertilizers, liters, suggest, adjusters, qualities):
    """Water-fill compatible nitrate stocks by delivered concentration (Yara 2026 p.32).

    Only reuse occupied tanks, so this cannot silently change the water withdrawal.
    Independently check every resulting concentration with the normal stock screen.
    """
    shares = dict(settings.fractions)
    if shares.keys() - doses.keys():
        raise ValueError("Fractional material missing from recipe")
    for name in shares:
        if fertilizers[name].liquid or name in adjusters:
            raise ValueError("Only solid fertilizers may be split")
    if suggest and settings.fractional_allocation and settings.mode in ("ab", "multi"):
        eligible = {"potassium_nitrate", "ammonium_nitrate"}
        for name in sorted(doses):
            original = assignments[name]
            if (
                original not in tanks
                or settings.assignments.get(name) is not None
                or name in shares
                or name in adjusters
                or fertilizers[name].liquid
                or _family(fertilizers[name]) not in eligible
            ):
                continue
            loads = {}
            for key, tank in tanks.items():
                if (
                    tank.get("role", "fertilizer") != "fertilizer"
                    or tank.get("prepared")
                    or tank["factor"] * tank["liters"] < liters
                ):
                    continue
                occupants = [n for n in doses if n != name and (assignments[n] == key or key in shares.get(n, {}))]
                if not occupants or any(_pair_risks(fertilizers[name], fertilizers[n]) for n in occupants):
                    continue
                loads[key] = math.fsum(
                    doses[n] * shares.get(n, {}).get(key, 1) for n in occupants if not fertilizers[n].liquid
                )
            if original not in loads or len(loads) < 2:
                continue
            active = sorted(loads)
            while active:
                level = (doses[name] + math.fsum(loads[k] for k in active)) / math.fsum(
                    1 / tanks[k]["factor"] for k in active
                )
                valid = [k for k in active if level / tanks[k]["factor"] > loads[k]]
                if valid == active:
                    break
                active = valid
            if len(active) > 1:
                parts = {k: (level / tanks[k]["factor"] - loads[k]) / doses[name] for k in active}
                capacities = {
                    key: _reference_capacity(fertilizers[name], qualities[name], tanks[key], liters) for key in loads
                }
                parts = _capped_parts(parts, doses[name], loads, tanks, capacities)
                if (
                    parts
                    and len(parts) > 1
                    and min(parts.values()) > 0
                    and max(parts.values()) < 1
                    and math.isclose(math.fsum(parts.values()), 1, rel_tol=0, abs_tol=1e-12)
                ):
                    shares[name] = parts
                    assignments[name] = None
    return shares


def _portions(doses, assignments, shares):
    for name, dose in doses.items():
        if name not in shares:
            yield name, dose, assignments[name]
            continue
        keys = sorted(shares[name], key=lambda k: (shares[name][k], k))
        amounts = [dose * shares[name][key] for key in keys[:-1]]
        amounts.append(dose - math.fsum(amounts))
        for key, amount in zip(keys, amounts, strict=True):
            yield name, positive_float(amount, "split dose"), key


def _suggest_assignments(
    assignments: dict[str, Assignment],
    pairs: dict[tuple[str, str], list[str]],
    fertilizers: dict[str, Fertilizer],
    tanks: dict,
    doses: dict[str, float],
    batch_liters: float,
    pinned=None,
    qualities=None,
    prefer_unused=False,
    pretreatment_materials=None,
) -> None:
    pinned = pinned or {}
    qualities = qualities or {}
    pretreatment_materials = pretreatment_materials or {}
    neighbors: dict[str, set[str]] = {name: set() for name in assignments}
    conditional: dict[str, set[str]] = {name: set() for name in assignments}
    for (left, right), risks in pairs.items():
        if any(risk not in {"magnesium_phosphorus", "metal_phosphate"} for risk in risks):
            neighbors[left].add(right)
            neighbors[right].add(left)
        else:
            conditional[left].add(right)
            conditional[right].add(left)
    order = sorted(assignments, key=lambda name: (-len(neighbors[name]), -fertilizers[name].comp.get("CaO", 0), name))
    loads = {tank: sum(doses[name] for name, assignment in assignments.items() if assignment == tank) for tank in tanks}
    for name in order:
        if name in pinned or assignments[name] is not None or fertilizers[name].liquid or not fertilizers[name].comp:
            continue
        occupied = {assignments[other] for other in neighbors[name]}
        occupied.update(key for other in neighbors[name] for key in pinned.get(other, {}))
        available = [
            tank
            for tank in tanks
            if tank not in occupied
            and tanks[tank].get("role", "fertilizer") == "fertilizer"
            and tanks[tank].get("prepared") is None
        ]
        # Yara pp.32,36: avoid a strongly acidic or phosphate-rich location for chelates.
        chelated = metal_form(fertilizers[name]) in CHELATES

        phosphate = fertilizers[name].comp.get("P2O5", 0) > 0

        def placement(key, chelated=chelated, phosphate=phosphate):
            if not (chelated or phosphate):
                return (False, False)
            ph = (tanks[key].get("chemistry_evidence") or {}).get("measured_ph")
            return (
                chelated and ph is not None and ph <= 3.5,
                any(
                    (a == key or key in pinned.get(n, {}))
                    and (
                        (chelated and fertilizers[n].comp.get("P2O5", 0) > 0)
                        or (phosphate and metal_form(fertilizers[n]) in CHELATES)
                    )
                    for n, a in assignments.items()
                ),
            )

        def reference_risk(key, name=name):
            capacity = _reference_capacity(fertilizers[name], qualities.get(name, {}), tanks[key], batch_liters)
            return (doses[name] > capacity, max(0, doses[name] / capacity - 1) if capacity else math.inf)

        def adverse_ph(key, name=name):
            ph = (tanks[key].get("chemistry_evidence") or {}).get("measured_ph")
            return sum(
                magnesium_phosphate_condition(
                    fertilizers[name], fertilizers[other], pairs[tuple(sorted((name, other)))], ph
                )
                == "exceeded"
                for other in conditional[name]
                if assignments[other] == key or key in pinned.get(other, {})
            )

        risks = {key: reference_risk(key) for key in available}
        assignments[name] = min(
            available,
            key=lambda tank: (
                tanks[tank]["liters"] * tanks[tank]["factor"] < batch_liters,
                bool(tank in pretreatment_materials and _pair_risks(fertilizers[name], pretreatment_materials[tank])),
                placement(tank)[0],
                adverse_ph(tank),
                risks[tank],
                sum(assignments[other] == tank or tank in pinned.get(other, {}) for other in conditional[name]),
                placement(tank)[1],
                loads[tank] != 0 if prefer_unused else loads[tank] == 0,
                (loads[tank] + doses[name]) * tanks[tank]["factor"],
                tank,
            ),
            default=None,
        )
        if assignments[name] is not None:
            loads[assignments[name]] += doses[name]


def _apply_prepared_stock(tanks, assignments, doses, liters):
    """Derive effective factors from actual stock without changing the saved recipe."""
    for tank_id, tank in tanks.items():
        names = {name for name, assigned in assignments.items() if assigned == tank_id}
        role = tank.get("role", "fertilizer")
        if role == "inactive" and names:
            raise ValueError(f"Inactive tank {tank_id} has assigned materials")
        if role in {"acid", "organic", "other"} and len(names) > 1:
            raise ValueError(f"Dedicated tank {tank_id} requires a single explicitly assigned product")
        prepared = tank.get("prepared")
        if prepared is None or not names:
            continue
        concentrations = prepared["amounts_per_l"]
        if set(concentrations) != names:
            raise ValueError(f"Prepared stock {tank_id} does not match assigned materials")
        recipe_concentrations = {name: positive_float(doses[name] / liters, "recipe concentration") for name in names}
        factors = [concentrations[name] / recipe_concentrations[name] for name in sorted(names)]
        factor = factors[0]
        if factor <= 1 or not math.isfinite(factor):
            raise ValueError(f"Prepared stock {tank_id} cannot be used as a concentrate for this recipe")
        if any(not math.isclose(value, factor, rel_tol=1e-8) for value in factors):
            raise ValueError(f"Prepared stock {tank_id} cannot deliver this recipe with one withdrawal ratio")
        tank["factor"] = factor
        tank["dose_ml_per_l"] = 1000 / factor
