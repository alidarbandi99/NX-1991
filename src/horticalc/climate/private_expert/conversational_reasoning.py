
"""Dependency-aware reasoning for expert conversations."""

import re
from collections import defaultdict
from .pragmatic_intelligence import canonical


RELATIONS = {
    "cause": (
        "چون", "زیرا", "به دلیل",
        "ناشی از", "در اثر", "علت",
        "عامل اصلی", "عامل محدود",
    ),
    "effect": (
        "بنابراین", "در نتیجه",
        "باعث می شود", "منجر می شود",
        "پیامد", "نتیجه اش",
        "به همین دلیل",
    ),
    "condition": (
        "اگر", "اگه", "به شرط",
        "در صورتی که", "فرض کن",
        "فرض کنیم", "در صورت",
    ),
    "contrast": (
        "اما", "ولی", "با این حال",
        "در مقابل", "برعکس",
        "از طرف دیگر",
    ),
    "sequence": (
        "ابتدا", "اول", "سپس",
        "بعد", "بعد از آن",
        "در مرحله بعد", "در نهایت",
    ),
    "dependency": (
        "بستگی دارد", "وابسته به",
        "تحت تاثیر", "با توجه به",
        "براساس", "بر اساس",
    ),
    "comparison": (
        "نسبت به", "در مقایسه با",
        "بهتر از", "بدتر از",
        "بیشتر از", "کمتر از",
        "تفاوت",
    ),
    "exception": (
        "مگر", "به جز", "غیر از",
        "به استثنای", "جز اینکه",
    ),
    "objective": (
        "برای اینکه", "به منظور",
        "هدفم اینه", "هدف این است",
        "می خواهم", "می خوام",
    ),
    "alternative": (
        "یا اینکه", "راه دیگر",
        "گزینه دیگر", "به جای",
        "در غیر این صورت",
    ),
}


OPERATION_PRIORITY = {
    "verify": 0,
    "calculate": 1,
    "diagnose": 2,
    "explain": 3,
    "compare": 4,
    "predict": 5,
    "recommend": 6,
    "summarize": 7,
}


OPERATION_REQUIREMENTS = {
    "verify": (
        "claim",
        "supporting_evidence",
    ),
    "calculate": (
        "input_values",
        "units",
        "calculation_result",
    ),
    "diagnose": (
        "observed_condition",
        "possible_causes",
        "dominant_factor",
    ),
    "explain": (
        "mechanism",
        "relevant_relationships",
    ),
    "compare": (
        "alternatives",
        "comparison_basis",
        "tradeoffs",
    ),
    "predict": (
        "initial_condition",
        "assumptions",
        "expected_effect",
    ),
    "recommend": (
        "objective",
        "available_actions",
        "preferred_action",
    ),
    "summarize": (
        "main_conclusion",
    ),
}


RESPONSE_STRUCTURES = {
    "verify": [
        "claim_review",
        "evidence",
        "conclusion",
    ],
    "calculate": [
        "inputs",
        "calculation",
        "result",
    ],
    "diagnose": [
        "dominant_cause",
        "mechanism",
        "contributing_factors",
    ],
    "explain": [
        "direct_answer",
        "mechanism",
    ],
    "compare": [
        "comparison_basis",
        "alternatives",
        "tradeoffs",
        "preferred_option",
    ],
    "predict": [
        "assumptions",
        "expected_effect",
        "conclusion",
    ],
    "recommend": [
        "recommended_action",
        "reason",
        "practical_priority",
    ],
    "summarize": [
        "main_conclusion",
    ],
}


def unique(values):
    return list(dict.fromkeys(values))


def string_list(value):
    if not isinstance(value, (tuple, list)):
        return []

    return [
        item for item in value
        if isinstance(item, str)
    ]


def relation_matches(text):
    matches = []

    for relation, phrases in RELATIONS.items():
        for phrase in phrases:
            pattern = (
                r"(?<!\w)"
                + re.escape(canonical(phrase))
                + r"(?!\w)"
            )

            for match in re.finditer(pattern, text):
                matches.append({
                    "relation": relation,
                    "marker": match.group(),
                    "start": match.start(),
                    "end": match.end(),
                })

    return sorted(
        matches,
        key=lambda item: (
            item["start"],
            -(item["end"] - item["start"])
        )
    )


def extract_propositions(question):
    text = canonical(question)

    matches = relation_matches(text)

    boundaries = {0, len(text)}

    for match in re.finditer(
        r"[؛;؟?!\n]+|(?<!\d)\.(?!\d)",
        text
    ):
        boundaries.add(match.start())
        boundaries.add(match.end())

    for match in matches:
        if match["relation"] in (
            "condition", "contrast",
            "effect", "sequence",
            "alternative", "exception"
        ):
            boundaries.add(match["start"])

    boundaries = sorted(boundaries)
    propositions = []

    for left, right in zip(
        boundaries, boundaries[1:]
    ):
        part = text[left:right].strip(
            " ،؛؟?!."
        )

        if not part:
            continue

        markers = [
            item for item in matches
            if left <= item["start"] < right
        ]

        propositions.append({
            "id": len(propositions),
            "text": part,
            "start": left,
            "end": right,
            "relations": markers,
            "conditional": any(
                item["relation"] == "condition"
                for item in markers
            ),
        })

    return propositions


def proposition_edges(propositions):
    edges = []

    for index, proposition in enumerate(
        propositions
    ):
        for marker in proposition["relations"]:
            relation = marker["relation"]

            if relation == "condition":
                if index + 1 < len(propositions):
                    edges.append({
                        "source": index,
                        "target": index + 1,
                        "relation": "conditional_scope",
                        "marker": marker["marker"],
                        "asserted_fact": False,
                    })

            elif index > 0:
                edges.append({
                    "source": index - 1,
                    "target": index,
                    "relation": relation,
                    "marker": marker["marker"],
                    "asserted_fact": False,
                })

    return edges


def request_nodes(plan):
    nodes = []

    for index, request in enumerate(
        plan.get("requests") or []
    ):
        if not isinstance(request, dict):
            continue

        text = str(
            request.get("text")
            or request.get("clause")
            or request.get("question")
            or ""
        )

        operations = string_list(
            request.get("operations")
        )

        topics = string_list(
            request.get("topics")
        )

        nodes.append({
            "id": index,
            "text": text,
            "operations": operations,
            "topics": topics,
            "relations": relation_matches(
                canonical(text)
            ),
        })

    return nodes


def operation_dependencies(operations):
    active = set(operations)

    rules = (
        ("verify", "diagnose"),
        ("verify", "recommend"),
        ("calculate", "diagnose"),
        ("calculate", "compare"),
        ("calculate", "predict"),
        ("calculate", "recommend"),
        ("diagnose", "predict"),
        ("diagnose", "recommend"),
        ("explain", "recommend"),
        ("compare", "recommend"),
        ("predict", "recommend"),
    )

    edges = [
        {
            "source": before,
            "target": after,
            "reason": "reasoning_dependency",
        }
        for before, after in rules
        if before in active
        and after in active
    ]

    if "summarize" in active:
        edges.extend({
            "source": operation,
            "target": "summarize",
            "reason": "conclusion_after_analysis",
        } for operation in operations
        if operation != "summarize")

    return edges


def topological_operations(operations, edges):
    operations = unique(operations)

    incoming = {
        operation: 0
        for operation in operations
    }

    outgoing = defaultdict(list)

    for edge in edges:
        source = edge["source"]
        target = edge["target"]

        if (
            source not in incoming
            or target not in incoming
        ):
            continue

        outgoing[source].append(target)
        incoming[target] += 1

    order = []

    ready = [
        operation
        for operation in operations
        if incoming[operation] == 0
    ]

    while ready:
        ready.sort(
            key=lambda operation: (
                operations.index(operation),
                OPERATION_PRIORITY.get(
                    operation, 99
                )
            )
        )

        current = ready.pop(0)
        order.append(current)

        for target in outgoing[current]:
            incoming[target] -= 1

            if incoming[target] == 0:
                ready.append(target)

    if len(order) != len(operations):
        return operations, True

    return order, False


def quantity_context(semantics):
    deep = semantics.get("deep_semantics") or {}

    quantities = (
        deep.get("quantities")
        or semantics.get("quantities")
        or []
    )

    result = []

    for quantity in quantities:
        if not isinstance(quantity, dict):
            continue

        result.append({
            "value": quantity.get("value"),
            "unit": quantity.get("unit"),
            "left_context": quantity.get(
                "left_context", ""
            ),
            "right_context": quantity.get(
                "right_context", ""
            ),
            "origin": "user_statement",
            "verified_measurement": False,
        })

    return result


def detect_reasoning_modes(
    propositions, operations, pragmatic
):
    relations = {
        marker["relation"]
        for proposition in propositions
        for marker in proposition["relations"]
    }

    modes = []

    if "cause" in relations or "diagnose" in operations:
        modes.append("causal")

    if "condition" in relations:
        modes.append("conditional")

    if "comparison" in relations or "compare" in operations:
        modes.append("comparative")

    if "predict" in operations:
        modes.append("predictive")

    if "calculate" in operations:
        modes.append("quantitative")

    if "recommend" in operations:
        modes.append("decision")

    if "sequence" in relations:
        modes.append("sequential")

    if pragmatic.get("revises_previous"):
        modes.append("revision")

    if pragmatic.get("preserve_context"):
        modes.append("contextual")

    if "alternative" in relations:
        modes.append("alternative_evaluation")

    return modes or ["explanatory"]


def infer_dependencies_between_requests(nodes):
    edges = []

    for index, node in enumerate(nodes):
        if index == 0:
            continue

        previous = nodes[index - 1]

        text = canonical(node["text"])

        references_previous = bool(
            re.search(
                r"نتیجه قبلی|همان|همون|"
                r"براساس آن|بر اساس آن|"
                r"با توجه به آن|"
                r"بعدش|سپس|در نتیجه",
                text
            )
        )

        dependent_relation = any(
            marker["relation"] in (
                "condition", "effect",
                "dependency", "sequence",
            )
            for marker in node["relations"]
        )

        if references_previous or dependent_relation:
            edges.append({
                "source": previous["id"],
                "target": node["id"],
                "relation": "request_dependency",
                "requires_shared_context": True,
            })

    return edges


def reasoning_tasks(order):
    tasks = []

    for index, operation in enumerate(order):
        tasks.append({
            "id": index,
            "operation": operation,
            "required_evidence": list(
                OPERATION_REQUIREMENTS.get(
                    operation, ()
                )
            ),
            "response_structure": list(
                RESPONSE_STRUCTURES.get(
                    operation,
                    ["direct_answer"]
                )
            ),
        })

    return tasks


def build_reasoning_graph(
    question, plan, semantics, reference
):
    pragmatic = (
        plan.get("pragmatic_profile") or {}
    )

    propositions = extract_propositions(
        question
    )

    operations = string_list(
        plan.get("operations")
    )

    if not operations:
        operations = ["explain"]

    nodes = request_nodes(plan)

    operation_edges = operation_dependencies(
        operations
    )

    order, cycle = topological_operations(
        operations, operation_edges
    )

    request_edges = (
        infer_dependencies_between_requests(
            nodes
        )
    )

    modes = detect_reasoning_modes(
        propositions, operations, pragmatic
    )

    conditional = (
        "conditional" in modes
        or semantics.get("is_conditional", False)
    )

    return {
        "method": "structured_dependency_reasoning",
        "propositions": propositions,
        "proposition_edges": proposition_edges(
            propositions
        ),
        "request_nodes": nodes,
        "request_edges": request_edges,
        "operation_edges": operation_edges,
        "operation_order": order,
        "tasks": reasoning_tasks(order),
        "reasoning_modes": modes,
        "quantities": quantity_context(semantics),
        "conditional": bool(conditional),
        "dependency_cycle": cycle,
        "requires_joint_context": bool(
            request_edges or conditional
        ),
        "reference_ambiguity": reference.get(
            "ambiguous_references", []
        ),
        "scientific_results_computed": False,
    }


def integrate_reasoning_plan(
    plan, reasoning
):
    plan = dict(plan)

    original_operations = string_list(
        plan.get("operations")
    )

    plan["reasoning_graph"] = reasoning

    plan["reasoning_operation_order"] = list(
        reasoning["operation_order"]
    )

    plan["reasoning_modes"] = list(
        reasoning["reasoning_modes"]
    )

    # Keep explicit primary intent intact.
    plan["operations"] = original_operations

    structure = []

    for task in reasoning["tasks"]:
        structure.extend(
            task["response_structure"]
        )

    plan["response_structure"] = unique(
        structure
        + string_list(
            plan.get("response_structure")
        )
    )

    if reasoning["requires_joint_context"]:
        plan["requires_context"] = True

    return plan


def reasoning_execution_policy(
    reasoning, reference
):
    reasons = []

    if reasoning.get("conditional"):
        reasons.append("conditional_request")

    if reasoning.get("request_edges"):
        reasons.append("dependent_requests")

    if reasoning.get("dependency_cycle"):
        reasons.append("dependency_cycle")

    if reference.get("correction"):
        reasons.append("context_correction")

    if reference.get("ambiguous_references"):
        reasons.append("ambiguous_reference")

    return {
        "allow_independent_execution": not reasons,
        "reasons": reasons,
        "mode": (
            "joint_context"
            if reasons
            else "independent_when_supported"
        ),
    }
