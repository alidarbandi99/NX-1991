
"""Unified coordination of existing conversational intelligence."""

import re
from collections import Counter


OPERATIONS = {
    "explain",
    "diagnose",
    "recommend",
    "calculate",
    "compare",
    "predict",
    "verify",
    "summarize",
    "elaborate",
    "continue",
}


SECTION_MAP = {
    "explain": (
        "direct_answer",
        "mechanism",
    ),
    "diagnose": (
        "diagnosis",
        "evidence",
        "mechanism",
    ),
    "recommend": (
        "management",
        "rationale",
    ),
    "calculate": (
        "numeric_result",
        "calculation_method",
    ),
    "compare": (
        "comparison",
        "tradeoffs",
    ),
    "predict": (
        "prediction",
        "conditions",
    ),
    "verify": (
        "evidence",
        "verification",
    ),
}


def mapping(value):
    return value if isinstance(value, dict) else {}


def sequence(value):
    return (
        list(value)
        if isinstance(value, (list, tuple))
        else []
    )


def unique_strings(value):
    return list(dict.fromkeys(
        x for x in sequence(value)
        if isinstance(x, str) and x
    ))


def ordered_union(*values):
    return list(dict.fromkeys(
        item
        for value in values
        for item in unique_strings(value)
    ))


def canonical(value):
    return re.sub(
        r"\s+",
        " ",
        str(value or "")
        .replace("ي", "ی")
        .replace("ك", "ک")
        .replace("\u200c", " ")
    ).strip()


def operation_evidence(semantics, plan):
    deep = mapping(
        semantics.get("deep_semantics")
    )

    evidence = []

    for index, frame in enumerate(
        sequence(deep.get("frames"))
    ):
        frame = mapping(frame)

        for marker in sequence(
            frame.get("operation_evidence")
        ):
            marker = mapping(marker)

            operation = marker.get(
                "category"
            )

            if operation not in OPERATIONS:
                continue

            evidence.append({
                "operation": operation,
                "clause_index": index,
                "phrase": marker.get("phrase"),
                "source": "current_utterance",
                "negation_present": bool(
                    frame.get(
                        "contains_negation"
                    )
                ),
                "conditional": bool(
                    frame.get(
                        "contains_condition"
                    )
                ),
            })

    for operation in unique_strings(
        plan.get("operations")
    ):
        evidence.append({
            "operation": operation,
            "source": "existing_request_plan",
        })

    return evidence


def context_priority(reference, state):
    explicit = unique_strings(
        reference.get("entities")
    )

    inherited = unique_strings(
        reference.get("inherited_entities")
    )

    crops = unique_strings(
        reference.get("crops")
    )

    memory = mapping(
        reference.get("semantic_memory")
    )

    ambiguous = sequence(
        reference.get(
            "ambiguous_references"
        )
    )

    changed = bool(
        reference.get("crop_changed")
    )

    corrected = bool(
        reference.get("correction")
    )

    historical_topics = unique_strings(
        state.get("previous_topics")
    )

    if changed:
        inherited = []
        historical_topics = []
        mode = "new_crop_context"

    elif corrected:
        inherited = []
        historical_topics = []
        mode = "explicit_correction"

    elif ambiguous:
        inherited = []
        historical_topics = []
        mode = "unresolved_reference"

    elif reference.get("explicit_topic"):
        historical_topics = []
        mode = "explicit_current_topic"

    elif explicit:
        mode = "explicit_current_entities"

    elif inherited:
        mode = "resolved_reference"

    elif (
        memory.get("resolution")
        == "retrieved_context"
    ):
        historical_topics = unique_strings(
            memory.get("inherited_topics")
        )
        mode = "retrieved_memory"

    elif reference.get("followup"):
        mode = "continuation"

    else:
        historical_topics = []
        mode = "independent_question"

    return {
        "mode": mode,
        "explicit_entities": explicit,
        "inherited_entities": inherited,
        "active_entities": ordered_union(
            explicit, inherited
        ),
        "crops": crops,
        "historical_topics": (
            historical_topics
        ),
        "ambiguities": ambiguous,
        "crop_changed": changed,
        "correction": corrected,
        "historical_values_are_current": False,
    }


def discourse_dependencies(semantics):
    deep = mapping(
        semantics.get("deep_semantics")
    )

    frames = sequence(
        deep.get("frames")
    )

    result = []

    for edge in sequence(
        deep.get("discourse_edges")
    ):
        edge = mapping(edge)

        source = edge.get("source")
        target = edge.get("target")

        if not (
            isinstance(source, int)
            and isinstance(target, int)
            and 0 <= source < len(frames)
            and 0 <= target < len(frames)
        ):
            continue

        relation = edge.get("relation")

        result.append({
            "source_clause": source,
            "target_clause": target,
            "relation": relation,
            "marker": edge.get("marker"),
            "scope": edge.get("scope"),
            "following_text": edge.get(
                "following_text"
            ),
            "requires_joint_interpretation": (
                relation in (
                    "condition",
                    "exception",
                    "correction",
                    "restriction",
                    "comparison",
                    "contrast",
                    "cause",
                    "consequence",
                )
            ),
        })

    return result


def detect_instruction_conflicts(
    semantics, plan, context
):
    result = []

    constraints = mapping(
        plan.get("constraints")
    )

    style = mapping(
        plan.get("adaptive_style")
    )

    if (
        constraints.get("concise")
        and constraints.get("detailed")
    ):
        result.append({
            "kind": "depth_conflict",
            "resolution": style.get(
                "depth",
                plan.get("response_depth")
            ),
        })

    if (
        context["crop_changed"]
        and context["historical_topics"]
    ):
        result.append({
            "kind": "stale_crop_context",
            "resolution": "current_crop",
        })

    if context["ambiguities"]:
        result.append({
            "kind": "reference_ambiguity",
            "resolution": (
                "existing_ambiguity_handler"
            ),
            "details": context["ambiguities"],
        })

    deep = mapping(
        semantics.get("deep_semantics")
    )

    for index, frame in enumerate(
        sequence(deep.get("frames"))
    ):
        frame = mapping(frame)

        directions = {
            mapping(item).get("category")
            for item in sequence(
                frame.get("directions")
            )
        }

        if {
            "increase", "decrease"
        }.issubset(directions):
            result.append({
                "kind": "mixed_directions",
                "clause_index": index,
                "resolution": (
                    "preserve_separate_targets"
                ),
            })

    return result


def operation_priorities(plan, evidence):
    operations = unique_strings(
        plan.get("operations")
    )

    counts = Counter()

    for item in evidence:
        if (
            item.get("source")
            == "current_utterance"
            and not item.get(
                "negation_present"
            )
        ):
            counts[item["operation"]] += 1

    primary = plan.get(
        "primary_operation"
    )

    return [
        {
            "operation": operation,
            "original_position": index,
            "primary": operation == primary,
            "explicit_evidence_count": (
                counts[operation]
            ),
            "required_sections": list(
                SECTION_MAP.get(
                    operation,
                    ("direct_answer",)
                )
            ),
        }
        for index, operation
        in enumerate(operations)
    ]


def numeric_context(semantics):
    deep = mapping(
        semantics.get("deep_semantics")
    )

    result = []

    for index, frame in enumerate(
        sequence(deep.get("frames"))
    ):
        frame = mapping(frame)

        for quantity in sequence(
            frame.get("quantities")
        ):
            quantity = mapping(quantity)

            if quantity.get("value") is None:
                continue

            result.append({
                "clause_index": index,
                "value": quantity.get("value"),
                "unit": quantity.get("unit"),
                "left_context": quantity.get(
                    "left_context"
                ),
                "right_context": quantity.get(
                    "right_context"
                ),
                "conditional": bool(
                    frame.get(
                        "contains_condition"
                    )
                ),
                "source": "current_utterance",
                "is_verified_measurement": False,
            })

    return result


def build_response_contract(
    plan, context, dependencies
):
    operations = unique_strings(
        plan.get("operations")
    )

    sections = unique_strings(
        plan.get("response_structure")
    )

    for operation in operations:
        sections = ordered_union(
            sections,
            SECTION_MAP.get(operation, ())
        )

    style = mapping(
        plan.get("adaptive_style")
    )

    joint = any(
        item[
            "requires_joint_interpretation"
        ]
        for item in dependencies
    )

    return {
        "operations": operations,
        "required_sections": sections,
        "preferred_section_order": (
            unique_strings(
                plan.get(
                    "preferred_section_order"
                )
            )
        ),
        "depth": style.get(
            "depth",
            plan.get("response_depth")
        ),
        "register": style.get("register"),
        "tone": style.get("tone"),
        "focus": style.get("focus"),
        "joint_interpretation": joint,
        "numeric_required": bool(
            plan.get(
                "requires_numeric_answer"
            )
        ),
        "management_required": bool(
            plan.get(
                "requires_management"
            )
        ),
        "preserve_conditions": True,
        "preserve_numeric_evidence": True,
        "preserve_explicit_corrections": True,
        "context_mode": context["mode"],
    }


def coordinate_dialogue(
    question, semantics,
    reference, plan, state
):
    semantics = mapping(semantics)
    reference = mapping(reference)
    plan = mapping(plan)
    state = mapping(state)

    context = context_priority(
        reference, state
    )

    evidence = operation_evidence(
        semantics, plan
    )

    dependencies = (
        discourse_dependencies(semantics)
    )

    contract = build_response_contract(
        plan, context, dependencies
    )

    conflicts = detect_instruction_conflicts(
        semantics, plan, context
    )

    result = dict(plan)

    result["dialogue_coordination"] = {
        "version": "CL172.10",
        "original_question": question,
        "context": context,
        "operation_evidence": evidence,
        "operation_priorities": (
            operation_priorities(
                plan, evidence
            )
        ),
        "discourse_dependencies": (
            dependencies
        ),
        "numeric_context": numeric_context(
            semantics
        ),
        "instruction_conflicts": conflicts,
        "response_contract": contract,
        "priority_policy": [
            "current_explicit_instruction",
            "current_correction",
            "current_question_context",
            "resolved_reference",
            "persistent_style_preference",
            "historical_context",
            "default_presentation",
        ],
    }

    result["response_structure"] = (
        contract["required_sections"]
    )

    if contract["depth"]:
        result["response_depth"] = (
            contract["depth"]
        )

    if (
        contract["joint_interpretation"]
        or context["ambiguities"]
        or context["correction"]
    ):
        result["joint_interpretation_required"] = True

    return result


def coordinate_execution_requests(
    requests, plan
):
    coordination = mapping(
        plan.get("dialogue_coordination")
    )

    contract = mapping(
        coordination.get("response_contract")
    )

    context = mapping(
        coordination.get("context")
    )

    if (
        contract.get(
            "joint_interpretation"
        )
        or context.get("ambiguities")
        or context.get("correction")
    ):
        # Keep dependent requests together.
        # The existing single-response engine
        # receives the complete utterance.
        return {**mapping(requests), "mode": "integrated",
                "requests": [], "reason": "joint_context_contract"}

    return requests
