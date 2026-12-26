"""Private analysis of the owner's normalized, method-qualified evidence."""
from .pipeline import run
from .uncertainty import interval, classify
from .computation import number


def evaluate(facts, measurements, evidence, scope, missing, models, errors=None):
    errors = errors or {}
    memberships = []
    overlap = []
    for key, row in evidence.items():
        cuts = sorted(set(number(x) for x in row["cuts"] if x is not None))
        x = row["value"]
        bounds = interval(x, errors.get(key))
        row["interval"]=bounds
        if not cuts:
            continue
        nearest = min(cuts, key=lambda c:abs(c-x))
        # As in the climate engine, transition width is an engineering display
        # parameter. It never replaces an inclusive/exclusive laboratory limit.
        spans = [abs(c-nearest) for c in cuts if c!=nearest]
        span = min(spans) if spans else abs(nearest)
        row.update(nearest_boundary=nearest, distance=x-nearest,
                   interval=bounds, boundary_status=classify(bounds,nearest))
        if row["boundary_status"]=="overlap":
            overlap.append(key)
        if span>0:
            w=.1*span
            row["transition_width"] = w
            memberships.append(dict(metric=key,key=key,points=(nearest-w,nearest+w)))
    facts.update(boundary_overlap=bool(overlap),incomplete=bool(missing))
    result=run(facts,{**measurements,**{k:r["value"] for k,r in evidence.items()}},errors,memberships)
    decision=result["decision"]
    active=decision["actions"]
    for k,v in result["fuzzy_memberships"].items():
        evidence[k]["upper_side_membership"]=v
    ambiguous = [k for k,r in evidence.items() if 0 < r.get("upper_side_membership",0) < 1]
    alternatives=[]
    for action in active:
        alternatives.append(dict(key=action["key"],review=action["text_fa"],
            condition=action["requires"],consequence=action.get("consequence_fa"),
            sources=action["source_refs"],priority=action["priority"]))
    flags = [k for k,v in facts.items() if v is True]
    lines=[x["review"] for x in alternatives]
    if not lines:
        lines.append("در شواهد قابل تفسیر این نمونه، قاعده‌ای برای اقدام اضافی فعال نشد.")
    if ambiguous:
        lines.append("نزدیک مرز طبقه‌بندی، دقت آزمایش را بررسی کنید — "+"، ".join(ambiguous))
    if missing:
        lines.append("برای تکمیل بررسی، این موارد را تأیید کنید — "+"، ".join(missing))
    result.update(scope=scope,model_selection=models, evidence=evidence, missing=missing,
        observed_flags=flags, boundary_overlap=overlap, near_boundary=ambiguous,
        alternatives=alternatives, report_fa=lines, field_validated=False,
        primary_review=active[0]["key"] if active else None,
        joint_blocked=bool(facts.get("quality_issue") or overlap or decision.get("deferred")),
        automatic_actuator_commands=[])
    return result


def item(value, unit, status, cuts, source, label, method=None):
    return dict(value=number(value), unit=unit, status=status, cuts=cuts,
                source=source, label=label, method=method)


def assess(rows, reference, cultivar, source, dris, cnd, errors=None):
    from ..specialist_evidence import tissue_evidence
    ev=tissue_evidence(rows)
    labels=dict(deficient="کمبود",below="پایین",sufficient="در محدوده",above="بالا",excess="بیشبود",toxicity="عبور از مرز سمیت")
    evidence={}
    excluded=[]
    for r in rows:
        k=r["element"]
        if r["value"] is None:
            continue
        if k in ev["excluded"]:
            excluded.append(k)
            continue
        evidence[k]=item(r["value"],r["unit"],r["status"],r["rule"] or [],source,labels.get(r["status"],r["status"]),reference)
    models={"reference_id":reference,"excluded":excluded}
    missing=[]
    for name,obj in (("DRIS",dris),("CND",cnd)):
        models[name]=dict(available=obj["available"],reason=obj.get("reason"),
            ranking=[k for k in obj.get("ranking",[]) if k in evidence],preliminary=obj.get("preliminary",False))
        missing.extend(k for k in obj.get("required",[]) if k not in evidence)
    a,b=models["DRIS"]["ranking"],models["CND"]["ranking"]
    facts=dict(multiple_low=True if len(ev["low"])>=2 else None,multiple_high=True if len(ev["high"])>=2 else None,
        low_signal=bool(ev["low"]),high_signal=bool(ev["high"]),transport_signal=bool(set(ev["low"])&{"Ca","B"}),
        toxic_signal=any(r["status"]=="toxicity" for r in rows),
        rank_disagreement=a[0]!=b[0] if a and b else None,
        quality_issue=any(r["value"] is not None and r["status"] in ("contamination","methodReview") for r in rows))
    missing=list(dict.fromkeys(excluded+missing))
    result=evaluate(facts,{},evidence,[reference,cultivar],missing,models,errors)
    if a and b and a[0]!=b[0]:
        result["joint_blocked"]=True
    return result
