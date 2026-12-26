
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
