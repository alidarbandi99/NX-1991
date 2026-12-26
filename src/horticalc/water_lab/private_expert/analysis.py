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


def assess(rows, quantified, quality, analytics, use, errors=None):
    from .. import UNITS
    evidence={}
    statuses={}
    for r in rows:
        k=r['key']
        if type(r.get('value')) not in (int,float) or k=='ECw_iran_historical':
            continue
        statuses[k]=r['status']
        cuts=[b.get("max") for b in (r.get("bands") or [])] or r.get("usual_range",[])
        evidence[k]=item(r["value"],r.get("unit"),r["status"],cuts,r.get("source"),r.get("status_fa") or r["status"])
    for k,v in quantified.items():
        evidence.setdefault(k,item(v,UNITS[k],"measured",[],"laboratory","اندازه‌گیری"))
    if analytics.get('sar') is not None and 'SAR' not in evidence:
        evidence['SAR']=item(analytics['sar'],'SAR','calculated',[],'water_lab.analytics','محاسبه‌شده')
    flags=quality['quality_flags']
    def restricted(k):
        return statuses.get(k) in ("severe","moderate","restriction") if k in statuses else None
    facts=dict(salinity_restriction=restricted("ECw"),infiltration_restriction=restricted("infiltration"),
        specific_ion=any(restricted(k) for k in ("Cl","B","Na")),
        carbonate=statuses.get("RSC") in ("rsc_marginal","rsc_high"),hydroponic=use=="hydroponic",
        quality_issue=any(k in flags for k in ("reported_measurement_conflict","charge_balance_review")))
    missing=list(analytics.get("missing_major_ions") or [])
    if "ECw" not in quantified: missing.insert(0,"ECw")
    models=dict(sar=quality["sar_available"],infiltration="infiltration" in evidence,
        ion_balance=quality["charge_balance"].get("status"),irrigation_scope=use!="hydroponic")
    review=evaluate(facts,quantified,evidence,use,missing,models,errors)
    review["normalized_measurements"]=review["measurements"]
    review["measurements"]=dict(quantified)
    for k,row in evidence.items():
        row["input_unit"]=UNITS.get(k)
    return review
