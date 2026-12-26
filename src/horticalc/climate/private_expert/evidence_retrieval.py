"""Query-specific retrieval of actual numerical evidence with provenance."""
from math import isfinite

DOMAIN_TERMS = {
    "hydraulic": ("water", "hydraulic", "transpiration", "psi", "wue", "conductance"),
    "carbon": ("carbon", "assimilation", "respiration", "sugar", "starch", "wue"),
    "thermal": ("temp", "energy", "vpd"),
    "root": ("root", "soil", "hydraulic", "supply"),
    "light": ("light", "photon", "ppfd", "lai"),
    "humidity": ("vpd", "transpiration", "water"),
    "growth": ("growth", "fruit", "lai", "sink", "carbon_pool"),
    "stress": ("stress", "damage", "deficit", "psi", "vpd"),
}

def retrieve(question, domains, evidence, limit=8):
    tokens = question.lower().replace("_", " ").split()
    terms = {t for d in domains for t in DOMAIN_TERMS.get(d, ())}
    ranked = []
    for key, item in evidence.items():
        if not isinstance(item, dict):
            continue
        value = item.get("value")
        if isinstance(value,bool) or not isinstance(value,(int,float)) or not isfinite(value) or not item.get("unit"):
            continue
        score = sum(t in key for t in terms) + 2*sum(t in key for t in tokens if len(t)>2)
        if not score:
            continue
        ranked.append(dict(key=key,value=value,unit=item["unit"],score=score,
            time_basis=item.get("time_basis") or "unspecified",source=item.get("source"),
            dependencies=item.get("dependencies",[]),conditional=True))
    ranked.sort(key=lambda x:(-x["score"],x["key"]))
    return ranked[:limit]
