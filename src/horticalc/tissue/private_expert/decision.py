
def _conflict(a, b):
    if (
        b["key"] in a.get("blocks", [])
        or a["key"] in b.get("blocks", [])
    ):
        return "explicit_block"

    if (
        a.get("metric")
        and a.get("metric") == b.get("metric")
        and {a.get("direction"), b.get("direction")}
        == {"increase", "decrease"}
    ):
        return "opposite_direction"

    return None


def _rank(a):
    return (
        0 if a.get("physical_constraint") is True else 1,
        a["priority"]
    )


def _resolve_original(actions, facts=None):
    facts = facts or {}
    kept = []
    suppressed = []
    deferred = []
    trace = []
    candidates = []
    seen = set()

    for a in sorted(
        actions,
        key=lambda a: (_rank(a), a["key"])
    ):
        key = a["key"]

        if key in seen:
            continue

        seen.add(key)

        missing = [
            k for k in a.get("required_evidence", [])
            if facts.get(k) is not True
        ]

        if missing:
            deferred.append(a)
            trace.append({
                "key": key,
                "status": "deferred",
                "reason": "insufficient_evidence",
                "evidence": missing
            })
            continue

        candidates.append(a)

    tied = set()

    for i, a in enumerate(candidates):
        for b in candidates[i+1:]:
            reason = _conflict(a, b)

            if reason and _rank(a) == _rank(b):
                tied.update((a["key"], b["key"]))

    for a in candidates:
        key = a["key"]

        conflicts = [
            (b, _conflict(a, b))
            for b in kept
            if _conflict(a, b)
        ]

        if conflicts:
            suppressed.append(a)
            trace.append({
                "key": key,
                "status": "suppressed",
                "reason": conflicts[0][1],
                "conflicts_with": [
                    b["key"] for b, _ in conflicts
                ]
            })
            continue

        if key in tied:
            deferred.append(a)
            trace.append({
                "key": key,
                "status": "deferred",
                "reason": "equal_rank_conflict"
            })
            continue

        kept.append(a)
        trace.append({
            "key": key,
            "status": "accepted",
            "reason": "no_higher_rank_conflict"
        })

    return {
        "actions": kept,
        "suppressed": suppressed,
        "deferred": deferred,
        "decision_trace": trace,
        "actuator_commands": [],
        "automatic_control": False
    }


def resolve(actions, facts=None):
    facts = {} if facts is None else facts
    candidates = []
    rejected = []
    seen = set()

    ordered = sorted(
        actions,
        key=lambda a: (
            not a.get("physical_constraint", False),
            a.get("priority", 999),
            a["key"]
        )
    )

    for action in ordered:
        key = action["key"]

        if key in seen:
            continue

        seen.add(key)

        required = list(
            action.get("required_evidence", [])
        )

        trigger = action.get("requires")

        if trigger and trigger not in required:
            required.append(trigger)

        contradicted = [
            k for k in required
            if facts.get(k) is False
        ]

        missing = [
            k for k in required
            if facts.get(k) is not True
            and k not in contradicted
        ]

        if contradicted or missing:
            rejected.append({
                "key": key,
                "status": "deferred",
                "reason": (
                    "contradicted_evidence"
                    if contradicted
                    else "missing_evidence"
                ),
                "missing_evidence": missing,
                "contradicted_evidence": contradicted
            })
            continue

        item = dict(action)
        item["automatic_execution"] = False
        candidates.append(item)

    result = _resolve_original(
        candidates, facts=facts
    )

    result["actions"] = sorted(
        result["actions"],
        key=lambda a: (
            not a.get("physical_constraint", False),
            a.get("priority", 999),
            a["key"]
        )
    )

    result.setdefault(
        "decision_trace", []
    ).extend(rejected)

    result["evidence_rejections"] = rejected
    result["actuator_commands"] = []
    result["automatic_control"] = False

    return result
