"""Stock material identity, preparation order and composition-based compatibility screening."""

from ..nutrition.assay_v1 import Fertilizer, material_family


def _family(material):
    return (material_family(material) or {}).get("id") or ""


def metal_form(material):
    """Use the catalogue identity, never infer complexation from a metal percentage."""
    if not any(material.comp.get(k, 0) > 0 for k in ("Fe", "Mn", "Zn", "Cu")):
        return None
    form = _family(material).rsplit("_", 1)[-1]
    if form in {"edta", "dtpa", "eddha", "hbed", "nitrate", "sulfate", "chloride"}:
        return form
    return "unknown"


CHELATES = {"edta", "dtpa", "eddha", "hbed"}
METAL_SALTS = {"sulfate", "nitrate", "chloride"}


def _preparation_guide(names, fertilizers):
    """Haifa two-tank preparation table. Partial order only, never a compatibility decision."""
    nitrate = ("ammonium_nitrate", "magnesium_nitrate", "calcium_nitrate", "potassium_nitrate")
    phosphate = ("potassium_sulfate", "mkp", "map", "potassium_nitrate", "magnesium_sulfate")
    families = {n: _family(fertilizers[n]) for n in sorted(names)}
    # Greenhouse calcium nitrate double salt, Haifa Cal GG SDS section 1.
    families = {n: "calcium_nitrate" if f == "calcium_ammonium_nitrate" else f for n, f in families.items()}
    present = set(families.values())
    a = bool(present.intersection(nitrate[:-1]))
    b = bool(present.intersection(phosphate) - {"potassium_nitrate"})
    chelates = [n for n in families if metal_form(fertilizers[n]) in CHELATES]
    order = nitrate if a and not b else phosphate if b and not a else ()
    ordered = [n for family in order for n, value in families.items() if value == family]
    # Do not prescribe a pH range for mixed or unidentified bulk products.
    known = all(
        n in ordered or n in chelates or f in {"borax", "boron_acid", "molybdate_sodium"} for n, f in families.items()
    )
    return {
        "source": "https://www.haifa-group.com/how-prepare-fertilizer-solutions-two-tank-system",
        "ordered": ordered if len(ordered) > 1 else [],
        "chelates": chelates,
        "profile": ("nitrate" if a else "phosphate_sulfate") if known and order else None,
    }


def _pair_risks(left: Fertilizer, right: Fertilizer) -> list[str]:
    risks = set()
    for source, partner in ((left, right), (right, left)):
        first, second = source.comp, partner.comp
        if second.get("P2O5", 0) > 0 and metal_form(source) in METAL_SALTS:
            risks.add("metal_phosphate")
        if first.get("CaO", 0) > 0:
            if second.get("P2O5", 0) > 0:
                risks.add("calcium_phosphorus")
            if second.get("SO4", 0) > 0:
                risks.add("calcium_sulfate")
        if first.get("MgO", 0) > 0 and second.get("P2O5", 0) > 0:
            risks.add("magnesium_phosphorus")
        if (first.get("CaO", 0) > 0 or first.get("MgO", 0) > 0) and (
            second.get("CO3", 0) > 0 or second.get("HCO3", 0) > 0
        ):
            risks.add("carbonate")
        if first.get("SiO2", 0) > 0:
            risks.add("silicon")
    return sorted(risks)


def magnesium_phosphate_condition(left, right, risks, ph):
    """Haifa MgSO4 + phosphate condition; not a general mixture approval."""
    if risks == ["magnesium_phosphorus"] and any(_family(m) == "magnesium_sulfate" for m in (left, right)):
        return "unknown" if ph is None else ("met" if ph <= 5 else "exceeded")
    return None


def review_tank_compatibility(tank, fertilizers, pairs, finding):
    """Apply existing pair and measured-pH preparation reviews without changing their evidence gates."""
    names = {i["name"] for i in tank["ingredients"]}
    ph = (tank.get("chemistry_evidence") or {}).get("measured_ph")
    if not tank.get("prepared") and tank.get("role", "fertilizer") == "fertilizer":
        tank["preparation_guide"] = _preparation_guide(names, fertilizers)
    for name in sorted(names):
        if metal_form(fertilizers[name]) in CHELATES and ph is not None and ph <= 3.5:
            finding("chelate_low_ph", [name], tank["id"])["blocks_export"] = True
    for (left, right), risks in pairs.items():
        if left in names and right in names:
            issue = finding("pair_risk", [left, right], tank["id"], risks)
            condition = magnesium_phosphate_condition(fertilizers[left], fertilizers[right], risks, ph)
            if condition is not None:
                issue["measured_stock_ph"] = ph
                issue["ph_condition"] = condition
                issue["evidence"] = "Haifa two-tank MgSO4 + P; pH condition only"
                if condition == "exceeded":
                    issue["blocks_export"] = True
