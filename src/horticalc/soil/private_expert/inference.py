
def infer(facts, rules):
    states = dict(facts)
    trace = []
    fired = set()
    ids = set()

    for key, value in states.items():
        if value is not None and type(value) is not bool:
            raise ValueError("Invalid fact: " + str(key))

    rules = list(rules)

    for r in rules:
        key = r["key"]
        if key in ids:
            raise ValueError("Duplicate rule: " + key)
        ids.add(key)

        if not r["requires"] or not r["conclusion"]:
            raise ValueError("Invalid rule: " + key)

    for _ in range(len(rules) + 1):
        changed = False

        for r in rules:
            rid = r["key"]

            if rid in fired:
                continue

            if not all(
                states.get(k) is True
                for k in r["requires"]
            ):
                continue

            fired.add(rid)
            key = r["conclusion"]
            previous = states.get(key)
            conflict = previous is False

            trace.append({
                "rule": rid,
                "requires": r["requires"],
                "conclusion": key,
                "source": r["source"],
                "conflict": conflict,
                "previous_state": previous,
                "accepted": not conflict
            })

            if not conflict and previous is not True:
                states[key] = True
                changed = True

        if not changed:
            return states, trace

    raise RuntimeError("Inference convergence failure")
