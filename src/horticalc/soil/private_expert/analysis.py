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


def assess(rows, physical, fertility, sample, errors=None):
    evidence={}
    missing=[]
    for row in rows:
        k=row["key"]
        if type(row.get("value")) not in (float,int):
            continue
        method=row.get("method")
        if not method or method=="unknown":
            missing.append("روش "+k)
            continue
        if not row.get("source") or not row.get("bands") or row.get("status") in (None,"unknown","measured"):
            continue
        evidence[k]=item(row["value"],row.get("unit"),row["status"],
            [b.get("upper") for b in row["bands"]],row["source"],row.get("status_fa") or row["status"],method)
    compact=physical["compaction"]
    if compact!="unknown":
        k="penetration_resistance"
        row=physical["measurements"][k]
        evidence[k]=item(row["value"],row["unit"],compact,[physical["compaction_threshold_mpa"]],
            physical["compaction_source"],"خطر محدودیت" if compact=="high_restriction_risk" else "زیر مرز غربالگری",row["method"])
    bad_depth=physical["root_overlap_cm"]==0
    nutrients={k:r["status"] for k,r in evidence.items() if k not in ("EC","pH","penetration_resistance")}
    unknown_method=bool(missing)
    if physical["sample_depth_cm"] is None: missing.append("عمق نمونه")
    if physical["measured_root_depth_cm"] is None: missing.append("عمق ریشه")
    facts=dict(physical_restriction=True if compact=="high_restriction_risk" else None,
        fertility_restriction=True if fertility["hazard"] else None,
        saline=evidence.get("EC",{}).get("status") in ("saline","slight_salinity","moderate_salinity","strong_salinity","extreme_salinity","moderate","severe"),
        low_element=any(v in ("low","very_low","marginal") for v in nutrients.values()),
        excess_element=any(v in ("high","very_high","excessive","environmental_risk") for v in nutrients.values()),
        outside_root=bad_depth,quality_issue=bad_depth or unknown_method)
    scope=[sample.get(k) for k in ("profile","lab_reference_profile","crop","stage","sample_depth_cm")]
    scope.append((sample.get("sample_metadata") or {}).get("field_id"))
    models=dict(compaction=compact,reference_coverage=fertility["coverage_percent"],root_overlap_cm=physical["root_overlap_cm"])
    return evaluate(facts,{},evidence,scope,missing,models,errors)
