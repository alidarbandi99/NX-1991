
"""Unified final delivery contract for climate dialogue."""

from .dialogue_coherence import (
    review_dialogue_coherence,
    numeric_preservation,
    repair_is_improvement,
)

VERSION = "CL172.12"

LAYERS = (
    "persian_language",
    "semantic_intelligence",
    "semantic_memory",
    "pragmatic_intelligence",
    "conversational_reasoning",
    "conversation_navigation",
    "ambiguity_intelligence",
    "persian_expression",
    "adaptive_dialogue_style",
    "dialogue_coordination",
    "dialogue_coherence",
    "dialogue_finalization",
)


def mapping(value):
    return value if isinstance(value, dict) else {}


def sequence(value):
    return (
        list(value)
        if isinstance(value, (list, tuple))
        else []
    )


def unique_strings(values):
    return list(dict.fromkeys(
        value
        for value in values
        if isinstance(value, str)
        and value.strip()
    ))


def child_responses(response):
    result = []
    visited = set()

    containers = (
        "responses",
        "subresponses",
        "child_responses",
        "request_responses",
        "supplementary_responses",
        "results",
        "requests",
        "conversation_execution",
        "execution_results",
        "adaptive_quality_review",
    )

    def visit(value, depth):
        if depth > 5:
            return

        if isinstance(value, (list, tuple)):
            for item in value:
                visit(item, depth + 1)
            return

        if not isinstance(value, dict):
            return

        identity = id(value)

        if identity in visited:
            return

        visited.add(identity)

        nested = value.get("response")

        if isinstance(nested, dict):
            visit(nested, depth + 1)

        if (
            value is not response
            and isinstance(
                value.get("answer_fa"), str
            )
        ):
            result.append(value)

        for key in containers:
            if key in value:
                visit(value[key], depth + 1)

    visit(response, 0)

    return result


def collect_topics(response, children):
    result = {}

    for field in (
        "topics",
        "model_topics",
        "physiological_domains",
        "scenario_ids",
    ):
        values = sequence(
            response.get(field)
        )

        for child in children:
            values.extend(
                sequence(child.get(field))
            )

        result[field] = unique_strings(values)

    return result


def collect_sources(response, children):
    sources = []
    seen = set()

    for item in [response, *children]:

        values = item.get("sources", [])

        if isinstance(values, dict):
            values = [values]

        if not isinstance(
            values, (list, tuple)
        ):
            continue

        for value in values:

            if not isinstance(
                value, (str, dict)
            ):
                continue

            key = repr(value)

            if key in seen:
                continue

            seen.add(key)
            sources.append(value)

    return sources


def evidence_inventory(response, children):
    evidence = []

    for index, item in enumerate(
        [response, *children]
    ):
        fields = {}

        for key in (
            "numeric_scenario",
            "numeric_evidence",
            "problem_model_selection",
            "integrated_physiological_reasoning",
            "scenario_ids",
            "sources",
        ):
            if key in item:
                fields[key] = item[key]

        if fields:
            evidence.append({
                "response_index": index,
                "origin": (
                    "primary"
                    if index == 0
                    else "child"
                ),
                "evidence": fields,
            })

    return evidence


def operation_inventory(plan):
    requests = sequence(
        plan.get("requests")
    )

    operations = unique_strings(
        sequence(plan.get("operations"))
    )

    details = []

    for index, request in enumerate(
        requests
    ):
        if not isinstance(request, dict):
            continue

        details.append({
            "request_index": index,
            "operations": unique_strings(
                sequence(
                    request.get("operations")
                )
            ),
            "text": request.get(
                "text",
                request.get("clause", "")
            ),
        })

    return {
        "operations": operations,
        "requests": details,
        "request_count": len(requests),
        "response_depth": plan.get(
            "response_depth", "standard"
        ),
    }


def speech_text(answer):
    text = answer

    replacements = (
        ("VPD", "کسری فشار بخار"),
        ("vpd", "کسری فشار بخار"),
        ("CO₂", "دی اکسید کربن"),
        ("CO2", "دی اکسید کربن"),
        ("co2", "دی اکسید کربن"),
        ("VWC", "رطوبت حجمی بستر"),
        ("PPFD", "چگالی شار فوتون فتوسنتزی"),
        ("DLI", "مجموع نور روزانه"),
    )

    for old, new in replacements:
        text = text.replace(old, new)

    return (
        text.replace("**", "")
        .replace("`", "")
        .strip()
    )


def delivery_contract(response, plan):
    answer = response.get("answer_fa")

    review = mapping(
        response.get("dialogue_coherence")
    )

    coverage = mapping(
        review.get("coverage")
    )

    return {
        "version": VERSION,
        "language": "fa",
        "has_answer": bool(
            isinstance(answer, str)
            and answer.strip()
        ),
        "has_speech_text": bool(
            response.get("answer_speech_fa")
        ),
        "request_inventory": (
            operation_inventory(plan)
        ),
        "missing_operations": sequence(
            coverage.get("missing")
        ),
        "possible_conflicts": sequence(
            review.get(
                "possible_contradictions"
            )
        ),
        "warnings": sequence(
            review.get("warnings")
        ),
        "automatic_execution": False,
        "review_method": "heuristic",
    }


def synchronize_session(
    session, response, question
):
    if not isinstance(session, dict):
        return session

    turns = session.get("turns")

    if (
        not isinstance(turns, list)
        or not turns
        or not isinstance(turns[-1], dict)
    ):
        return session

    latest = turns[-1]

    # Never overwrite an unrelated turn.
    if latest.get("question") != question:
        return session

    answer = response.get("answer_fa")

    if isinstance(answer, str):
        latest["answer_fa"] = answer

    latest["delivery_version"] = VERSION

    latest["delivery_warnings"] = sequence(
        mapping(
            response.get(
                "dialogue_delivery"
            )
        ).get("warnings")
    )

    return session


def finalize_delivery(question, outcome):
    if not isinstance(outcome, dict):
        return outcome

    response = outcome.get("response")

    if not isinstance(response, dict):
        return outcome

    result = dict(outcome)
    response = dict(response)

    plan = mapping(
        response.get("conversation_plan")
    )

    answer = response.get("answer_fa")

    children = child_responses(response)

    inventory = collect_topics(
        response, children
    )

    sources = collect_sources(
        response, children
    )

    # Preserve the primary model decision.
    # Child evidence is collected separately.
    response["dialogue_evidence_inventory"] = (
        evidence_inventory(
            response, children
        )
    )

    response["dialogue_topic_inventory"] = (
        inventory
    )

    if sources:
        response["sources"] = sources

    if isinstance(answer, str):

        response["dialogue_coherence"] = (
            review_dialogue_coherence(
                question, response, plan
            )
        )

        if not response.get(
            "answer_speech_fa"
        ):
            response["answer_speech_fa"] = (
                speech_text(answer)
            )

        brief = response.get("answer_brief_fa")
        if isinstance(brief, str) and brief.strip():
            response["answer_speech_brief_fa"] = speech_text(brief)
            response["answer_detail_fa"] = answer
        response["answer_preservation"] = (
            numeric_preservation(
                answer,
                response["answer_fa"]
            )
        )

    response["dialogue_delivery"] = (
        delivery_contract(response, plan)
    )

    response["automatic_execution"] = False
    response["actuator_commands"] = []

    result["response"] = response

    if "session" in result:
        result["session"] = (
            synchronize_session(
                result["session"],
                response,
                question
            )
        )

    result["automatic_execution"] = False
    result["actuator_commands"] = []

    return result
