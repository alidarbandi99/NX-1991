
"""Private climate conversation intelligence."""

import hashlib
import json
from .scientific_dialogue import (
    answer as grounded_answer,
    identify_topics,
    normalize
)

MAX_TURNS = 24

def report_identity(report):
    payload = json.dumps(
        report,
        sort_keys=True,
        ensure_ascii=False,
        default=str
    )
    return hashlib.sha256(
        payload.encode("utf-8")
    ).hexdigest()

def new_session(report, identity=None):
    return {
        "report_identity": identity or report_identity(report),
        "previous_topic": None,
        "previous_topics": [],
        "previous_model_topics": [],
        "turns": [],
        "context_epoch": 0,
        "pending_clarification": None,
        "conversation_crop": None,
        "scenario_active": False,
        "style_preferences": {},
        "automatic_execution": False
    }

def prepare_session(report, session=None):
    identity = report_identity(report)

    if not isinstance(session, dict):
        return new_session(report, identity)

    if session.get("report_identity") != identity:
        # Keep conversational preferences when a reading is changed, but
        # never inherit observations or hypothetical conditions across it.
        from .dialogue_context import current_epoch, sanitize_preferences
        fresh = new_session(report, identity)
        fresh["style_preferences"] = sanitize_preferences(session.get("style_preferences"))
        fresh["context_epoch"] = current_epoch(session) + 1
        fresh["turns"] = [dict(t) for t in (session.get("turns") or [])[-MAX_TURNS:]
                          if isinstance(t, dict)] if isinstance(session.get("turns"), list) else []
        return fresh

    from .dialogue_context import current_epoch, sanitize_pending, sanitize_preferences
    from .scientific_dialogue import CONTEXT_CROPS
    crop = session.get("conversation_crop")
    return {
        "report_identity": identity,
        "context_epoch": current_epoch(session),
        "pending_clarification": sanitize_pending(session.get("pending_clarification")),
        "conversation_crop": crop if isinstance(crop, str) and crop in CONTEXT_CROPS else None,
        "scenario_active": session.get("scenario_active") is True,
        "style_preferences": sanitize_preferences(session.get("style_preferences")),
        "research_keys": [x for x in session["research_keys"][:16] if isinstance(x,str)] if isinstance(session.get("research_keys"),list) else [],
        "study_topic":session.get("study_topic") is True,
        "reason_topic":session.get("reason_topic") is True,
        "conditions": dict(session["conditions"]) if isinstance(session.get("conditions"),dict) else {},
        "previous_physiological_domains": [
            x for x in (
                session.get(
                    "previous_physiological_domains"
                ) or []
            )
            if isinstance(x, str)
        ][:16] if isinstance(
            session.get("previous_physiological_domains"),
            list
        ) else [],
        "scenario_ids": [k for k in session["scenario_ids"][:8] if isinstance(k,str)] if isinstance(session.get("scenario_ids"),list) else [],
        "previous_topic": session.get("previous_topic"),
        "previous_model_topics": [x for x in (session.get("previous_model_topics") or []) if isinstance(x,str)][:16] if isinstance(session.get("previous_model_topics"),list) else [],
        "previous_topics": [x for x in (session.get("previous_topics") or []) if isinstance(x,str)][:16] if isinstance(session.get("previous_topics"),list) else [],
        "turns": [dict(x) for x in session.get("turns", [])[-MAX_TURNS:] if isinstance(x,dict)] if isinstance(session.get("turns"),list) else [],
        "automatic_execution": False
    }

def followup_question(question, session):
    text = normalize(question)
    topics = identify_topics(text)

    if topics:
        return question

    references = (
        "چرا", "چطور", "بعدش",
        "چه تاثیری", "چه اثری",
        "عوارض", "محدودیت",
        "راهکار دوم", "راهکار اول",
        "کدام بهتر", "مقایسه کن"
    )

    if not any(x in text for x in references):
        return question

    from .scientific_dialogue import LABELS

    previous = session.get("previous_topics", [])

    if not previous:
        return question

    if "راهکار دوم" in text and len(previous) >= 2:
        previous = [previous[1]]

    elif "راهکار اول" in text:
        previous = previous[:1]

    labels = [
        LABELS[x] for x in previous
        if x in LABELS
    ]

    if not labels:
        return question

    return question + " درباره " + " و ".join(labels)

def review_answer(response):
    issues = []

    if not isinstance(response, dict):
        return {
            "valid": False,
            "issues": ["invalid_response"],
            "scientific_accuracy_verified": False
        }

    text = response.get("answer_fa")

    if not isinstance(text, str) or not text.strip():
        issues.append("empty_answer")

    if response.get("actuator_commands"):
        issues.append("automatic_commands_present")

    if response.get("automatic_execution") is True:
        issues.append("automatic_execution_enabled")

    return {
        "valid": not issues,
        "issues": issues,
        "evidence_source": response.get(
            "evidence_source"
        ),
        "scientific_accuracy_verified": False,
        "review_semantics": "structural_and_safety_review"
    }

def insufficient_answer():
    return {
        "answer_fa": (
            "برای این پرسش نتیجه عددی مشخصی ندارم. "
            "می‌توانیم با شرح مسئله، دانش عمومی یا یک سناریوی فرضی ادامه بدهیم."
        ),
        "intent": "insufficient_evidence",
        "topic": None,
        "topics": [],
        "automatic_execution": False,
        "actuator_commands": [],
        "field_validation_required": False
    }



PHYSIOLOGICAL_QUERY_DOMAINS = {
    "hydraulic": (
        "آب", "تعرق", "روزنه", "آبیاری",
        "پتانسیل آب", "vpd", "hydraulic",
        "water", "transpiration", "stomatal"
    ),
    "carbon": (
        "فتوسنتز", "کربن", "قند", "نشاسته",
        "تنفس", "co2", "co₂", "carbon",
        "assimilation", "photosynthesis"
    ),
    "thermal": (
        "دما", "گرما", "سرما", "انرژی",
        "تابش", "temperature", "energy",
        "thermal", "heating", "cooling"
    ),
    "root": (
        "ریشه", "بستر", "زهکشی", "آبیاری",
        "رطوبت خاک", "root", "soil", "vwc"
    ),
    "light": (
        "نور", "سایه", "تابش", "ppfd",
        "dli", "lai", "light", "radiation"
    ),
    "humidity": (
        "رطوبت", "شبنم", "میعان", "تهویه",
        "humidity", "condensation",
        "ventilation", "dewpoint"
    ),
    "growth": (
        "رشد", "میوه", "باردهی", "گلدهی",
        "تولید", "growth", "fruit",
        "source", "sink", "yield"
    ),
    "stress": (
        "تنش", "آسیب", "ریکاوری", "پژمردگی",
        "stress", "damage", "recovery"
    )
}

PHYSIOLOGICAL_DOMAIN_LINKS = {
    "hydraulic": (
        "root", "thermal", "carbon", "humidity"
    ),
    "carbon": (
        "light", "hydraulic", "thermal", "growth"
    ),
    "thermal": (
        "hydraulic", "humidity", "light", "carbon"
    ),
    "root": (
        "hydraulic", "thermal", "growth"
    ),
    "light": (
        "carbon", "thermal", "hydraulic", "stress"
    ),
    "humidity": (
        "hydraulic", "thermal", "root"
    ),
    "growth": (
        "carbon", "root", "light", "hydraulic"
    ),
    "stress": (
        "hydraulic", "thermal", "carbon", "root"
    )
}


def physiological_query_domains(text):
    text = normalize(text)
    return [
        domain
        for domain, terms
        in PHYSIOLOGICAL_QUERY_DOMAINS.items()
        if any(normalize(term) in text for term in terms)
    ]



def physiological_reasoning_paths(domains, max_depth=None):
    from collections import deque

    max_depth = min(5, max(2, 6-len(domains))) if max_depth is None else max(0,min(7,int(max_depth)))
    paths = {}
    queue = deque(
        (domain,) for domain in domains
    )

    while queue:
        path = queue.popleft()
        depth = len(path) - 1

        if depth:
            target = path[-1]

            paths.setdefault(target, []).append({
                "path": list(path),
                "depth": depth,
                "relevance": 1.0 / (2 ** depth),
                "causal_evidence": False,
            })

        if depth >= max_depth:
            continue

        for target in PHYSIOLOGICAL_DOMAIN_LINKS.get(
            path[-1], ()
        ):
            if target not in path:
                queue.append(path + (target,))

    for target, entries in paths.items():
        entries.sort(
            key=lambda x: (
                x["depth"], x["path"]
            )
        )
        paths[target] = entries[:12]

    return paths


def rank_physiological_evidence(question, items, state):
    direct = physiological_query_domains(question)

    followup = any(
        x in normalize(question)
        for x in (
            "چرا", "چطور", "بعدش",
            "چه اثری", "بیشتر", "ادامه"
        )
    )

    if not direct and followup:
        direct = state.get(
            "previous_physiological_domains", []
        )

    direct = [
        x for x in direct
        if x in PHYSIOLOGICAL_QUERY_DOMAINS
    ]

    related = set()

    for domain in direct:
        related.update(
            PHYSIOLOGICAL_DOMAIN_LINKS.get(domain, ())
        )

    related.difference_update(direct)

    reasoning_paths = physiological_reasoning_paths(
        direct
    )

    indirect = (
        set(reasoning_paths)
        - set(direct)
        - related
    )

    ranked = []

    for index, item in enumerate(items):
        if not isinstance(item, dict):
            continue

        content = normalize(
            json.dumps(
                item,
                ensure_ascii=False,
                default=str
            )
        )

        domains = physiological_query_domains(content)

        direct_hits = set(domains).intersection(direct)
        related_hits = set(domains).intersection(related)

        indirect_hits = (
            set(domains).intersection(indirect)
        )

        supporting_paths = []

        for domain in sorted(
            related_hits | indirect_hits
        ):
            supporting_paths.extend(
                reasoning_paths.get(domain, [])
            )

        indirect_score = sum(
            max(
                (
                    x["relevance"]
                    for x in reasoning_paths.get(
                        domain, []
                    )
                ),
                default=0.
            )
            for domain in indirect_hits
        )

        score = (
            12 * len(direct_hits)
            + 3 * len(related_hits)
            + indirect_score
        )

        ranked.append({
            "index": index,
            "score": score,
            "direct_domains": sorted(direct_hits),
            "related_domains": sorted(related_hits),
            "indirect_domains": sorted(indirect_hits),
            "reasoning_paths": supporting_paths,
            "causal_evidence": False,
            "item": item
        })

    ranked.sort(
        key=lambda x: (-x["score"], x["index"])
    )

    if direct:
        selected = [
            x for x in ranked if x["score"] > 0
        ]
    else:
        selected = ranked

    fallback = bool(ranked and not selected)

    if fallback:
        selected = ranked

    return {
        "direct_domains": direct,
        "related_domains": sorted(related),
        "indirect_domains": sorted(indirect),
        "reasoning_paths": reasoning_paths,
        "maximum_reasoning_depth": max((p["depth"] for entries in reasoning_paths.values() for p in entries), default=0),
        "ranked": ranked,
        "selected": selected,
        "fallback": fallback,
        "selection_basis": "semantic_domain_relevance"
    }


def integrated_expert_answer(question, report, response, state):
    synthesis = report.get(
        "integrated_physiological_decision"
    ) or {}

    if not synthesis:
        return response

    q = normalize(question)
    cues = (
        "اولویت", "راهکار", "بهتر", "مدیریت",
        "عامل محدود", "علت", "چرا", "چطور",
        "تداخل", "ارتباط", "تعارض", "مدل",
        "تنش", "تعرق", "فتوسنتز", "روزنه",
        "ریشه", "آبیاری", "تهویه", "دما",
        "رطوبت", "نور", "کربن", "vpd", "co2"
    )

    if not any(x in q for x in cues) and not physiological_query_domains(q):
        return response

    response = dict(response or {})
    lines = response.get("answer_fa", "").splitlines()

    routes = synthesis.get("active_constraints") or []
    interactions = synthesis.get(
        "cross_domain_interactions"
    ) or []


    route_ranking = rank_physiological_evidence(
        question, routes, state
    )

    interaction_ranking = rank_physiological_evidence(
        question, interactions, state
    )

    selected_routes = [
        x["item"] for x in route_ranking["selected"]
    ]

    selected_interactions = [
        x["item"]
        for x in interaction_ranking["selected"]
    ]

    domains = route_ranking["direct_domains"]

    if domains:
        state["previous_physiological_domains"] = domains

    primary = synthesis.get("primary_constraint")
    preferred = synthesis.get(
        "conditional_preferred_option"
    )

    broad = any(word in q for word in ("وضعیت کلی","همه عوامل","عامل محدود","اولویت","تحلیل کامل","گزارش کامل"))
    management = any(word in q for word in ("راهکار","چه کار","بهتر","مدیریت","اولویت"))
    lines.append("تحلیل عوامل مرتبط با پرسش:")

    if primary and broad:
        lines.append(
            "عامل محدودکننده اصلی: " + str(primary)
        )

    for item in selected_routes:
        if not isinstance(item, dict):
            continue
        for key in (
            "mechanism_fa",
            "reason_fa",
            "recommendation_fa"
        ):
            value = item.get(key)
            if isinstance(value, str) and value:
                lines.append(value)

    for item in selected_interactions:
        if not isinstance(item, dict):
            continue
        for key in (
            "mechanism_fa",
            "explanation_fa",
            "recommendation_fa"
        ):
            value = item.get(key)
            if isinstance(value, str) and value:
                lines.append(value)

    if preferred and (broad or management):
        lines.append(
            "راهکار مدیریتی مشروط گزارش: " + str(preferred)
        )

    sensitivity = synthesis.get(
        "sensitivity_decision"
    ) or {}

    groups = sensitivity.get("sensitivity_groups") or {}

    sensitivity_cues = (
        "حساسیت", "اثر", "تاثیر", "تأثیر",
        "اولویت", "راهکار", "بهتر", "مدیریت",
        "محدود", "تداخل", "ارتباط", "مدل",
        "فتوسنتز", "تعرق", "تنش", "چرا"
    )

    if broad or any(cue in q for cue in ("حساسیت","مقایسه","راهکار","اولویت","اثر تغییر")):

        option = sensitivity.get(
            "preferred_conditional_option"
        )

        if isinstance(option, dict):
            lines.append(
                "اولویت تحلیل چندهدفه: "
                + str(option.get("label") or option.get("option"))
            )

            if option.get("tradeoff"):
                lines.append(
                    "این راهکار همزمان آثار مثبت و منفی دارد."
                )

            for metric, effect in (
                option.get("effects") or {}
            ).items():
                lines.append(
                    f"تغییر مشروط {metric}: {effect}"
                )

        for model, metrics in groups.items():
            for metric, item in metrics.items():
                lines.append(
                    f"حساسیت {model} / {metric}: "
                    f"{item.get('dominant_group')}"
                )

    # Retrieve actual numerical evidence, rather than treating graph links as causal findings.
    network = (report.get("cross_model_reasoning") or {}).get("network") or {}
    evidence = network.get("evidence") or {}
    from .evidence_retrieval import retrieve
    retrieved = retrieve(question, domains, evidence)
    if retrieved:
        lines.append("شواهد عددی مرتبط با پرسش:")
        for item in retrieved:
            lines.append(f"{item['key']}: {item['value']:.5g} {item['unit']}؛ {item['time_basis']} (مدل/محاسبه)")
    conflicts = synthesis.get("evidence_conflicts") or []

    for conflict in conflicts:
        if isinstance(conflict, str):
            lines.append("تعارض شواهد: " + conflict)

    if synthesis.get("decision_blocked"):
        lines.append(
            "راهکارهای کارشناسی قابل استفاده برای بررسی "
            "هستند؛ انتخاب قطعی به شرایط واقعی وابسته است."
        )

    response["answer_fa"] = "\n".join(
        dict.fromkeys(x for x in lines if x)
    )

    response["integrated_physiological_reasoning"] = {
        "version": "CL169.2",
        "sensitivity_decision": sensitivity,
        "sensitivity_groups": groups,
        "sensitivity_ranked_options": sensitivity.get(
            "ranked_options", []
        ),

        "numerical_evidence": retrieved,
        "primary_constraint": primary,
        "query_domains": domains,
        "related_domains": route_ranking["related_domains"],
        "indirect_domains": route_ranking["indirect_domains"],
        "physiological_reasoning_paths": (
            route_ranking["reasoning_paths"]
        ),
        "reasoning_depth": route_ranking["maximum_reasoning_depth"],
        "route_ranking": route_ranking,
        "interaction_ranking": interaction_ranking,
        "selected_constraints": selected_routes,
        "selected_interactions": selected_interactions,
        "active_constraints": routes,
        "cross_domain_interactions": interactions,
        "physiological_route": synthesis.get(
            "physiological_route"
        ),
        "primary_model": synthesis.get("primary_model"),
        "complementary_models": synthesis.get(
            "complementary_models", []
        ),
        "fallback_chain": synthesis.get(
            "fallback_chain", []
        ),
        "ranked_management_options": synthesis.get(
            "ranked_management_options", []
        ),
        "preferred_option": preferred,
        "decision_blocked": synthesis.get(
            "decision_blocked", False
        ),
        "automatic_control": False
    }

    return response


def respond(
    question, report, session=None, *,
    _single_request=False,
    _repair_pass=False
):
    if not isinstance(report, dict):
        raise TypeError("report must be a dictionary")

    if not isinstance(question, str) or not question.strip() or len(question)>12000:
        raise TypeError("question must be a string")

    from .scientific_dialogue import (
        language_profile, contextual_semantic_profile, context_reference_profile,
        build_conversation_plan, conversation_answer_coverage,
    )
    from .dialogue_context import (
        effective_text, apply_resolution, control_response, update_session,
        clear_context, current_epoch,
    )
    from .dialogue_focus import focused_answer, answer_without_reading, select_visible_answer
    from .dialogue_finalization import finalize_delivery
    from .dialogue_layers import prepare_utterance, dialogue_control

    original_question = question
    # Retain message punctuation and line breaks through the discourse parser.
    question, utterance = prepare_utterance(question)
    language = language_profile(question)
    language["utterance"] = utterance
    state = prepare_session(report, session)
    semantics = contextual_semantic_profile(question, state)
    question = semantics["normalized"]

    # Social dialogue must not reset or accidentally rerun a scientific model.
    if not (_single_request or _repair_pass):
        social_reference = {"resolved": question, "entities": [], "followup": False}
        social_plan = build_conversation_plan(original_question, semantics, social_reference)
        social = dialogue_control(question, state, social_plan, social_reference,
                                  original=original_question)
        if social is not None:
            return finalize_delivery(original_question, social)

    resolution = effective_text(original_question, question, state, report)
    if resolution["resolved"] != question:
        semantics = contextual_semantic_profile(resolution["resolved"], state)
    reference = apply_resolution(
        context_reference_profile(semantics["normalized"], state, semantics),
        semantics, resolution
    )
    control = control_response(resolution)
    if control is not None:
        plan = build_conversation_plan(original_question, semantics, reference)
        control.update(conversation_plan=plan, language_profile=language,
                       reference_profile=reference, semantic_profile=semantics,
                       utterance_profile=utterance, recommendations_fa=[])
        update_session(state, resolution, control, original_question, append=True)
        return finalize_delivery(original_question, {
            "response": control, "session": state,
            "automatic_execution": False, "actuator_commands": [],
        })

    if report.get("conversation_only"):
        plan = build_conversation_plan(original_question, semantics, reference)
        from .adaptive_dialogue_style import build_style_profile, apply_style_to_plan
        plan = apply_style_to_plan(plan, build_style_profile(original_question, plan, state))
        response = answer_without_reading(resolution, report, plan, state)
        response = select_visible_answer(response, plan)
        response.update(conversation_plan=plan, language_profile=language,
                        reference_profile=reference, semantic_profile=semantics,
                        utterance_profile=utterance)
        update_session(state, resolution, response, original_question, append=True)
        return finalize_delivery(original_question, {
            "response": response, "session": state,
            "automatic_execution": False, "actuator_commands": [],
        })

    # The resolver's explicit decision has precedence over all legacy
    # retrieval layers. They remain useful for longer, non-explicit queries.
    authoritative_context = bool(
        resolution["reference_resolved"] or resolution["new_context"] or
        resolution["correction"] or resolution["focus"] or resolution["current_only"]
    )
    if resolution["scope"]["mismatch"]:
        plan = build_conversation_plan(original_question, semantics, reference)
        response = focused_answer(resolution, report, plan)
        response.update(conversation_plan=plan, language_profile=language,
                        reference_profile=reference, semantic_profile=semantics,
                        utterance_profile=utterance)
        update_session(state, resolution, response, original_question, append=True)
        return finalize_delivery(original_question, {
            "response": response, "session": state,
            "automatic_execution": False, "actuator_commands": [],
        })

    from .conversation_navigation import (
        resolve_navigation,
        apply_navigation_context,
        apply_navigation_plan
    )

    navigation = resolve_navigation(
        original_question,
        reference,
        semantics,
        state
    )

    reference["navigation"] = navigation

    if not authoritative_context:
        state = apply_navigation_context(state, reference, navigation)


    from .semantic_memory import resolve_memory

    memory = resolve_memory(
        original_question, state, reference
    )

    if authoritative_context or navigation["clear_context"] or (
        navigation["mode"] == "resume"
        and navigation["selected_thread"]
    ):
        memory["resolution"] = (
            "navigation_context_precedence"
        )
        memory["inherited_topics"] = []


    reference["semantic_memory"] = memory

    if not authoritative_context and memory["resolution"] == "retrieved_context":
        state["previous_topics"] = list(
            memory["inherited_topics"]
        )

        state["previous_topic"] = (
            memory["inherited_topics"][0]
            if len(memory["inherited_topics"]) == 1
            else None
        )


    question = semantics["normalized"]


    from .ambiguity_intelligence import (
        interpret_ambiguity,
        adapt_ambiguity_context,
        adapt_ambiguity_plan,
        annotate_ambiguity_response,
    )

    ambiguity = interpret_ambiguity(
        semantics["normalized"],
        reference,
        semantics,
        state
    )

    # A user-confirmed reference is not ambiguous merely because an older
    # topic had a similar score. Quantity ambiguity remains independent.
    if resolution["reference_resolved"]:
        ambiguity["issues"] = [
            issue for issue in ambiguity["issues"]
            if issue.get("kind") not in {"competing_context", "existing_reference_ambiguity"}
        ]
        ambiguity["material_ambiguity"] = any(
            issue.get("material") for issue in ambiguity["issues"]
        )
    reference["ambiguity_intelligence"] = ambiguity

    if not authoritative_context:
        state = adapt_ambiguity_context(state, reference, ambiguity)

    if authoritative_context:
        expanded = resolution["resolved"]

        # Explicit topic/crop corrections cannot accidentally re-use the
        # model route of a different question.
        if resolution["new_context"] or resolution["correction"]:
            state.update(previous_topic=None, previous_topics=[],
                         previous_model_topics=[], previous_physiological_domains=[],
                         scenario_ids=[], research_keys=[], study_topic=False,
                         reason_topic=False)
    elif reference["crop_changed"]:
        state.update(
            previous_topic=None,
            previous_topics=[],
            previous_model_topics=[],
            previous_physiological_domains=[],
            scenario_ids=[],
            research_keys=[],
            study_topic=False,
            reason_topic=False
        )
        expanded = reference["resolved"]

    elif reference["correction"]:
        expanded = reference["resolved"]

        if reference["explicit_topic"]:
            state.update(
                previous_topic=None,
                previous_topics=[],
                previous_model_topics=[]
            )

    elif reference["ambiguous_references"]:
        expanded = question
        state.update(
            previous_topic=None,
            previous_topics=[],
            previous_model_topics=[]
        )

    elif reference["inherited_entities"]:
        expanded = reference["resolved"]

    elif reference["explicit_topic"]:
        expanded = question

    else:
        expanded = followup_question(
            semantics["resolved"], state
        )

    from .scientific_dialogue import (
        build_conversation_plan,
        conversation_answer_coverage
    )

    reference["resolved"] = expanded
    conversation_plan = build_conversation_plan(
        original_question, semantics, reference
    )

    from .adaptive_dialogue_style import (
        build_style_profile,
        apply_style_to_plan
    )

    adaptive_style = build_style_profile(
        original_question,
        conversation_plan,
        state
    )

    conversation_plan = apply_style_to_plan(
        conversation_plan,
        adaptive_style
    )

    from .dialogue_coordination import (
        coordinate_dialogue,
        coordinate_execution_requests
    )

    from .pragmatic_intelligence import (
        interpret_pragmatics,
        adapt_conversation_plan
    )

    pragmatic = interpret_pragmatics(
        original_question,
        semantics,
        reference,
        state
    )

    reference["pragmatic_profile"] = pragmatic

    conversation_plan = adapt_conversation_plan(
        conversation_plan,
        pragmatic
    )

    conversation_plan = apply_navigation_plan(
        conversation_plan,
        navigation
    )

    conversation_plan = adapt_ambiguity_plan(
        conversation_plan, ambiguity
    )
    conversation_plan = coordinate_dialogue(
        original_question, semantics, reference, conversation_plan, state
    )
    # Style is controlled by the explicit instruction after all coordination.
    conversation_plan = apply_style_to_plan(conversation_plan, adaptive_style)
    from .adaptive_dialogue_style import persistent_style
    state["style_preferences"] = persistent_style({
        **state, "turns": [*state["turns"], {"question": original_question}]
    })



    from .conversational_reasoning import (
        build_reasoning_graph,
        integrate_reasoning_plan,
        reasoning_execution_policy
    )

    reasoning = build_reasoning_graph(
        original_question,
        conversation_plan,
        semantics,
        reference
    )

    conversation_plan = integrate_reasoning_plan(
        conversation_plan,
        reasoning
    )

    reasoning_policy = reasoning_execution_policy(
        reasoning, reference
    )

    conversation_plan["reasoning_execution_policy"] = (
        reasoning_policy
    )


    from .scientific_dialogue import (
        executable_conversation_requests
    )

    execution = executable_conversation_requests(
        conversation_plan, semantics, reference
    )

    execution = coordinate_execution_requests(
        execution, conversation_plan
    )

    if not reasoning_policy["allow_independent_execution"]:
        execution = {**execution, "mode": "integrated", "requests": [],
                     "reason": "reasoning_dependency"}
    if _single_request or _repair_pass:
        execution = {**execution, "mode": "integrated", "requests": [],
                     "reason": "child_request"}

    if (
        not _single_request
        and execution["mode"] == "multi_request"
    ):
        outcome = execute_conversation_requests(
            original_question, report, state, language, semantics,
            reference, conversation_plan, execution
        )
        update_session(outcome["session"], resolution, outcome["response"],
                       original_question)
        return finalize_delivery(original_question, outcome)

    from .scenario_review import numeric_question
    from .research_context import specialized
    from .model_selection import select_problem
    from .evidence_dialogue import GROUPS, MODEL_TOPICS

    text = normalize(expanded)
    # The same explicitly resolved topics drive both the numeric request
    # and final reply. Management-only topic names are not model contracts.
    active_topics = list(dict.fromkeys([
        *reference.get("topics", []), *identify_topics(text),
        *(name for name, words in GROUPS.items()
          if any(normalize(word) in text for word in words)),
        *(name for name, words in MODEL_TOPICS.items()
          if any(normalize(word) in text for word in words)),
    ]))
    if not active_topics and not authoritative_context and reference.get("followup"):
        active_topics = state.get("previous_model_topics") or []
    routing = select_problem(report, active_topics)
    state["_active_model_route"] = routing["primary"]
    response = focused_answer(resolution, report, conversation_plan)
    direct_answer = response is not None
    if not direct_answer:
        research = specialized(text, report, state)
        quantity_trace = {}
        # A calculation uses only this utterance's values and explicitly
        # requested hypothetical conditions, not unrelated old turns.
        response = numeric_question(
            text, report, state,
            use_previous=resolution["allow_previous_conditions"],
            quantity_trace=quantity_trace,
        ) if not research or any(x.isdigit() for x in text) else None
        if response is not None:
            response["scenario_quantity_review"] = quantity_trace
        is_scenario = bool(response and response.get("intent") == "numeric_scenario")
        if response is None:
            response = evidence_response(question, expanded, report, state)
        if research and not is_scenario:
            if response and (response.get("scenario_ids") or response.get("numeric_scenario") or response.get("model_topics")):
                response = dict(response)
                response["answer_fa"] = "\n".join(dict.fromkeys((research["answer_fa"]+"\n"+response["answer_fa"]).splitlines()))
                response["sources"] = research["sources"]
            else:
                response = research
        elif not research:
            state.update(research_keys=[], study_topic=False, reason_topic=False)
        # A hypothetical result is never blended with the original snapshot's
        # physiological diagnosis. General questions still get full analysis.
        if not is_scenario:
            response = integrated_expert_answer(expanded, report, response, state)
    else:
        state.update(research_keys=[], study_topic=False, reason_topic=False)
    quality = review_answer(response)

    if not quality["valid"]:
        response = insufficient_answer()

    response = dict(response)

    response["automatic_execution"] = False
    response["actuator_commands"] = []

    topics = response.get("topics") or identify_topics(
        normalize(expanded)
    )

    if active_topics:
        state["previous_model_topics"] = list(dict.fromkeys(active_topics))
    if topics:
        state["previous_topics"] = list(topics)
        state["previous_topic"] = (
            topics[0] if len(topics) == 1 else None
        )

    from .model_selection import select_problem,NAMES
    problem=select_problem(report,[*active_topics,*topics,*(response.get("model_topics") or [])])
    response["problem_model_selection"]=problem
    # Use the same joint report for a question, not a second solver or cached
    # answer. Hypothetical calculations and direct measurements stay focused.
    if not direct_answer and response.get("intent") not in {"numeric_scenario","clarification","dialogue_control"}:
        from .coordinated_assessment import query as joint_query
        joint_topics = list(dict.fromkeys([*problem["topics"], *active_topics]))
        if conversation_plan.get("requires_management"):
            joint_topics.append("options")
        joint = joint_query(report.get("coordinated_assessment"),joint_topics)
        response["coordinated_assessment"] = joint
        if conversation_plan.get("response_depth") == "detailed" or conversation_plan.get("requires_management"):
            response["answer_fa"] = "\n".join(dict.fromkeys([
                *response["answer_fa"].splitlines(), *joint["findings_fa"]
            ]))
    if problem["topics"] and not direct_answer and response.get("intent") != "numeric_scenario":
        primary=problem["primary"]
        name=NAMES.get(primary,primary)
        response["answer_fa"] += "\nمدل اصلی این پرسش: "+name
        if problem["safety_fallback"]:
            response["answer_fa"] += "؛ تعارض شواهد، توصیه قطعی مشترک را محدود می‌کند."
    causal=(report.get("model_selection") or {}).get("causal") or {}
    if (not direct_answer and response.get("intent") != "numeric_scenario"
            and any(word in text for word in ("علت","چرا","عامل محدود","why","cause"))):
        from .causal import intervention_lines
        extra=intervention_lines(causal)
        if extra:
            response["answer_fa"]="\n".join(dict.fromkeys([*response.get("answer_fa","").splitlines(),*extra]))
    from .scientific_dialogue import (
        natural_persian_response
    )

    response = refine_conversation_response(
        original_question,
        report,
        state,
        response,
        conversation_plan,
        reference,
        allow_repair=not (
            _repair_pass or _single_request or direct_answer
            or response.get("intent") == "numeric_scenario"
        )
    )

    response = natural_persian_response(
        response, conversation_plan
    )

    coverage = conversation_answer_coverage(
        response.get("answer_fa", ""),
        conversation_plan
    )

    state["turns"].append({
        "conversation_operations": (
            conversation_plan["operations"]
        ),
        "conversation_depth": (
            conversation_plan["response_depth"]
        ),
        "semantic_entities": (
            reference["entities"]
            or reference["inherited_entities"]
        ),
        "semantic_crops": reference["crops"],
        "question": original_question,
        "normalized_question": question,
        "language_intents": language["intents"],
        "resolved_question": expanded,
        "model_topics": response.get("model_topics") or active_topics,
        "intent": response.get("intent"),
        "topics": list(topics),
        "answer_fa": response.get("answer_fa")
    })

    state["turns"] = state["turns"][-MAX_TURNS:]
    update_session(state, resolution, response, original_question)

    response["conversation_execution"] = {
        "mode": "integrated",
        "reason": execution["reason"],
        "executed_count": 1,
        "automatic_execution": False
    }
    response["conversation_plan"] = conversation_plan
    response["utterance_profile"] = utterance
    response["conversation_coverage"] = coverage
    response["reference_profile"] = reference
    response["semantic_profile"] = semantics
    response["language_profile"] = language
    response["answer_review"] = review_answer(response)


    response = annotate_ambiguity_response(
        response, ambiguity
    )
    # An ambiguity warning is meaningful when it concerns the current
    # question, not an already-resolved reference from conversation history.
    if response.get("requires_clarification"):
        response.setdefault("clarification_fa", response["answer_fa"])

    from .dialogue_coherence import finalize_dialogue_coherence
    response = finalize_dialogue_coherence(
        original_question, response, conversation_plan
    )
    response = select_visible_answer(response, conversation_plan)
    from .dialogue_finalization import finalize_delivery
    return finalize_delivery(
        original_question,
        ({
        "response": response,
        "session": state,
        "automatic_execution": False,
        "actuator_commands": []
    })
    )

def conversation_summary(session):
    turns = session.get("turns", [])

    topics = sorted({
        topic
        for turn in turns
        for topic in turn.get("topics", []) if isinstance(topic,str)
    })

    return {
        "turn_count": len(turns),
        "discussed_topics": topics,
        "last_topic": session.get("previous_topic"),
        "report_identity": session.get("report_identity"),
        "automatic_execution": False
    }


def evidence_response(question,expanded,report,state):
    response = grounded_answer(
        expanded,
        report,
        previous_topic=state["previous_topic"]
    )

    if response is None:
        from .evidence_dialogue import answer
        response = answer(expanded, report, state)

    observed = report.get("observed_light_history")
    if observed and any(term in normalize(expanded) for term in ("dli", "انتگرال نور", "نور روزانه")):
        response = dict(response or insufficient_answer())
        response["answer_fa"] = (response.get("answer_fa") or "") + "\n" + observed["interpretation_fa"]

    cross = report.get("cross_model_reasoning")
    if cross and any(term in normalize(expanded) for term in ("ارتباط", "همزمان", "هم‌زمان", "تداخل", "تعارض")):
        response = dict(response or insufficient_answer())
        response["answer_fa"] = (response.get("answer_fa") or "") + "\n" + "\n".join(cross["findings_fa"])
    from .evidence_dialogue import model_answer
    model=model_answer(expanded,report,state)
    if model is not None and model["answer_fa"]:
        response=dict(response or insufficient_answer())
        response["answer_fa"]= "\n".join(dict.fromkeys((response.get("answer_fa","")+"\n"+model["answer_fa"]).splitlines()))
        response["model_topics"]=model["model_topics"]
        response["evidence_ids"]=list(dict.fromkeys(response.get("evidence_ids",[])+model["evidence_ids"]))
        response["evidence_trace"]=model["evidence_trace"]
        response["missing_model_evidence"]=model["missing_model_evidence"]
        state["previous_model_topics"]=model["model_topics"]
    from .scenario_review import conversation
    extra = conversation(normalize(question),report,state)
    if extra and extra[0]:
        lines,ids = extra
        response = dict(response or {})
        response["answer_fa"] = "\n".join(dict.fromkeys((response.get("answer_fa") or "").splitlines()+lines))
        response["scenario_ids"] = ids
        response.setdefault("intent","conditional_comparison")
        response.setdefault("evidence_source","scenario_review")
        if ids:
            state["scenario_ids"]=ids
    return response

# Translate only topic cues into the existing domain vocabulary; numeric values
# and user text remain intact. This is query routing, not a translation model.
QUERY_CUES = {
    "دما": ("temperature","temperatur","temperatura","温度"),
    "رطوبت": ("humidity","feuchtigkeit","humedad","vochtigheid","湿度"),
    "نور": ("light","licht","luz","光照"),
    "ریشه": ("root","wurzel","raíz","wortel","根"),
    "فتوسنتز": ("photosynthesis","fotosynthese","fotosíntesis","光合作用"),
    "تعرق": ("transpiration","transpiración","verdamping","蒸腾"),
    "روزنه": ("stomata","spaltöffnung","estoma","huidmond","气孔"),
    "راهکار": ("recommend","empfehlung","recomendación","advies","建议"),
    "تاریخچه": ("history","verlauf","historial","geschiedenis","历史"),
    "مقایسه": ("compare","vergleich","comparar","vergelijken","比较"),
    "عدم قطعیت": ("uncertainty","unsicherheit","incertidumbre","onzekerheid","不确定"),
    "چرا": ("why","warum","por qué","waarom","为什么"),
}

def normalize_question(question, locale):
    if locale == "fa":
        return question
    normalized = normalize(question)
    cues = [topic for topic,words in QUERY_CUES.items() if any(word in normalized for word in words)]
    return (question[:max(1,12000-1-len(" ".join(cues)))]+" "+" ".join(cues)).strip() if cues else question

# Localized presentation of the actual engine evidence. The Persian expert
# narrative remains available verbatim; this is not an ungrounded translation.
CHAT_LOCALES = {
    "en": ("Selected model","Measured / derived evidence","Conditional model evidence","Historical endpoint (not current reading)","Scenario change","Evidence conflict: no definitive combined recommendation.","Insufficient evidence for this question.","Recheck the limiting observation at the same time and location.","Follow-up: verify the current crop, stage and measurement context."),
    "de": ("Ausgewähltes Modell","Messwerte / abgeleitete Werte","Bedingte Modellergebnisse","Historischer Endpunkt (kein aktueller Messwert)","Szenarioänderung","Widersprüchliche Daten: keine eindeutige kombinierte Empfehlung.","Unzureichende Daten für diese Frage.","Prüfen Sie die begrenzende Messgröße erneut am selben Ort und zur selben Zeit.","Rückfrage: Kultur, Entwicklungsstadium und Messkontext prüfen."),
    "es": ("Modelo seleccionado","Datos medidos / derivados","Evidencia condicional del modelo","Punto histórico (no es la lectura actual)","Cambio del escenario","Conflicto de evidencia: no hay recomendación combinada definitiva.","Datos insuficientes para esta pregunta.","Verifique la observación limitante en el mismo lugar y momento.","Confirme el cultivo, la etapa y el contexto de medición."),
    "nl": ("Geselecteerd model","Gemeten / afgeleide gegevens","Voorwaardelijke modelgegevens","Historisch eindpunt (geen huidige meting)","Scenariowijziging","Tegenstrijdig bewijs: geen definitief gecombineerd advies.","Onvoldoende bewijs voor deze vraag.","Controleer de beperkende meting opnieuw op dezelfde plaats en tijd.","Controleer gewas, groeifase en meetcontext."),
    "zh": ("所选模型","实测／推导数据","条件模型证据","历史终点（非当前读数）","情景变化","证据冲突：不能给出确定的综合建议。","此问题的证据不足。","在相同位置和时间重新检查限制因素。","请确认作物、生育阶段与测量条件。"),
}

# Localized explanations are tied to the model that actually generated the
# evidence; no free translation of unsupported conclusions.
MODEL_EXPLANATIONS = {
 "en":{"energy":"Leaf temperature follows the balance of radiation, sensible and latent heat; stomatal closure can reduce evaporative cooling.",
       "leaf":"The gas-exchange calculation uses the specified leaf temperature and is not a prediction of leaf temperature.",
       "dynamic":"Water storage, stomatal response and carbon pools evolve through the recorded forcing sequence.",
       "physics":"Air and leaf vapour-pressure deficits follow temperature and actual vapour pressure; they do not alone determine transpiration.",
       "canopy_physiology":"Canopy layers receive different light and exchange water and carbon at different rates."},
 "de":{"energy":"Die Blatttemperatur folgt der Strahlungs-, fühlbaren und latenten Wärmebilanz; Stomataschluss kann die Verdunstungskühlung verringern.",
       "leaf":"Der Gasaustausch wird bei der vorgegebenen Blatttemperatur berechnet; er prognostiziert diese Temperatur nicht.",
       "dynamic":"Wasserspeicher, Stomata und Kohlenstoffpools entwickeln sich entlang der aufgezeichneten Zeitreihe.",
       "physics":"Dampfdruckdefizite hängen von Temperatur und tatsächlichem Dampfdruck ab; sie bestimmen die Transpiration nicht allein.",
       "canopy_physiology":"Die Schichten des Bestandes erhalten unterschiedlich viel Licht und tauschen Wasser und Kohlenstoff unterschiedlich aus."},
 "es":{"energy":"La temperatura foliar resulta del balance de radiación y calor sensible y latente; el cierre estomático puede reducir el enfriamiento evaporativo.",
       "leaf":"El intercambio gaseoso usa la temperatura foliar indicada; no predice esa temperatura.",
       "dynamic":"El agua almacenada, los estomas y las reservas de carbono evolucionan con la secuencia registrada.",
       "physics":"El déficit de presión de vapor depende de la temperatura y la presión real; no determina por sí solo la transpiración.",
       "canopy_physiology":"Las capas del dosel reciben luz distinta e intercambian agua y carbono a ritmos diferentes."},
 "nl":{"energy":"De bladtemperatuur volgt uit straling en voelbare en latente warmte; sluitende huidmondjes kunnen verdampingskoeling verminderen.",
       "leaf":"De gasuitwisseling gebruikt de opgegeven bladtemperatuur; die temperatuur wordt niet voorspeld.",
       "dynamic":"Wateropslag, huidmondjes en koolstofvoorraden veranderen gedurende de geregistreerde reeks.",
       "physics":"Dampdruktekorten hangen af van temperatuur en werkelijke dampdruk en bepalen transpiratie niet alleen.",
       "canopy_physiology":"De gewaslagen ontvangen verschillend licht en wisselen water en koolstof met verschillende snelheden uit."},
 "zh":{"energy":"叶温由辐射、显热和潜热平衡决定；气孔关闭可能减少蒸发冷却。",
       "leaf":"气体交换计算采用给定叶温，不预测叶温。",
       "dynamic":"储水、气孔响应与碳库随记录的环境驱动序列变化。",
       "physics":"水汽压亏缺取决于温度和实际水汽压，不能单独决定蒸腾。",
       "canopy_physiology":"冠层各层接收的光照不同，水和碳交换速率也不同。"},
}

def localized_evidence(response, report, locale):
    if locale not in CHAT_LOCALES:
        return None
    language=CHAT_LOCALES[locale]
    problem=response.get("problem_model_selection") or {}
    selection=report.get("model_selection") or {}
    primary=problem.get("primary",selection.get("selected","physics"))
    lines=[language[0]+": "+primary.replace("_"," ")]
    explanations=MODEL_EXPLANATIONS[locale]
    for key in dict.fromkeys([primary,*problem.get("selected_models",[])][:3]):
        if key in explanations:lines.append(explanations[key])
    ids=set(response.get("evidence_ids") or [])
    from .evidence_dialogue import KEYS,MODEL_EVIDENCE
    topics=set(problem.get("topics") or [])
    for topic in topics:
        ids.update(KEYS.get(topic,()))
        ids.update(MODEL_EVIDENCE.get(topic,()))
    measured=[r for r in report.get("numeric_interpretation",[]) if r.get("metric") in ids]
    if measured:
        lines.append(language[1])
        for r in measured:
            line=f"{r['metric'].replace('_',' ')}: {r['value']:.4g} {r['unit']}"
            if r.get("minimum") is not None and r.get("maximum") is not None:
                line+=f" [{r['minimum']:.4g}–{r['maximum']:.4g}]"
            lines.append(line)
    evidence=(report.get("cross_model_reasoning") or {}).get("evidence") or {}
    from .cross_model_reasoning import numeric
    current=[(k,v) for k,v in evidence.items() if k in ids and numeric(v.get("value")) and not str(v.get("time_basis","")).startswith("history")]
    historical=[(k,v) for k,v in evidence.items() if k in ids and numeric(v.get("value")) and str(v.get("time_basis","")).startswith("history")]
    for rows,heading in ((current,language[2]),(historical,language[3])):
        if rows:
            lines.append(heading)
            lines.extend(f"{k.removeprefix('dynamic_').replace('_',' ')}: {v['value']:.4g} {v['unit']}" for k,v in rows)
    scenario=response.get("numeric_scenario") or {}
    delta=scenario.get("delta") or {}
    if scenario.get("solver_status"):
        lines.append("Solver: "+str(scenario["solver_status"]))
    if delta:
        lines.append(language[4])
        lines.extend(f"Δ {k.replace('_',' ')}: {v:+.4g}" for k,v in delta.items() if numeric(v))
    if problem.get("conflicts_block_recommendation"):
        lines.append(language[5])
    if not (measured or current or historical or delta):
        lines.append(language[6])
    priority=(report.get("scenario_review") or {}).get("priority")
    checks=[language[7]+(" ("+priority["id"].replace("_"," ")+")" if priority and priority.get("id") else "")]
    if selection.get("question_fa"):
        checks.append(language[8])
    return {"answer":"\n".join(lines),"recommendations":checks}



# CL171.5 Execute independent conversational requests

def execute_conversation_requests(
    question, report, state, language,
    semantics, reference, plan, execution
):
    from copy import deepcopy

    from .scientific_dialogue import (
        compose_conversation_answers,
        conversation_execution_review,
        conversation_answer_coverage
    )

    results = []
    all_topics = []
    all_models = []
    all_scenarios = []

    for request in execution["requests"]:
        local_state = deepcopy(state)

        output = respond(
            request["text"],
            report,
            local_state,
            _single_request=True
        )

        response = output["response"]

        results.append({
            "request": request,
            "response": response
        })

        all_topics.extend(
            response.get("topics") or
            request.get("topics") or []
        )

        all_models.extend(
            response.get("model_topics") or []
        )

        all_scenarios.extend(
            response.get("scenario_ids") or []
        )

    topics = list(dict.fromkeys(all_topics))
    models = list(dict.fromkeys(all_models))
    scenarios = list(dict.fromkeys(all_scenarios))

    answer = compose_conversation_answers(results)

    execution_review = (
        conversation_execution_review(results)
    )

    response = {
        "answer_fa": answer,
        "intent": "multi_request",
        "topics": topics,
        "model_topics": models,
        "scenario_ids": scenarios,
        "automatic_execution": False,
        "actuator_commands": [],
        "conversation_plan": plan,
        "semantic_profile": semantics,
        "reference_profile": reference,
        "language_profile": language,
        "conversation_execution": {
            "mode": "multi_request",
            "reason": execution["reason"],
            "executed_count": len(results),
            "request_results": results,
            "review": execution_review,
            "automatic_execution": False
        },
        "conversation_coverage": (
            conversation_answer_coverage(
                answer, plan
            )
        )
    }

    from .scientific_dialogue import (
        natural_persian_response
    )

    response = refine_conversation_response(
        question,
        report,
        state,
        response,
        plan,
        reference,
        allow_repair=True
    )

    response = natural_persian_response(
        response, plan
    )

    answer = response["answer_fa"]

    response["conversation_coverage"] = (
        conversation_answer_coverage(
            answer, plan
        )
    )

    response["answer_review"] = review_answer(
        response
    )

    state["previous_topics"] = topics
    state["previous_topic"] = (
        topics[0] if len(topics) == 1 else None
    )

    state["previous_model_topics"] = models
    state["scenario_ids"] = scenarios

    state["turns"].append({
        "question": question,
        "normalized_question": semantics["normalized"],
        "resolved_question": reference["resolved"],
        "language_intents": language["intents"],
        "conversation_operations": plan["operations"],
        "conversation_depth": plan["response_depth"],
        "semantic_entities": (
            reference["entities"]
            or reference["inherited_entities"]
        ),
        "semantic_crops": reference["crops"],
        "intent": "multi_request",
        "topics": topics,
        "answer_fa": answer
    })

    state["turns"] = state["turns"][-MAX_TURNS:]

    return {
        "response": response,
        "session": state,
        "automatic_execution": False,
        "actuator_commands": []
    }



# CL171.7 Response self-review and repair orchestration

def refine_conversation_response(
    question, report, state, response,
    plan, reference, *, allow_repair=True
):
    from copy import deepcopy

    from .scientific_dialogue import (
        adaptive_response_review,
        build_response_repair_requests,
        merge_response_repair,
        finalize_response_review
    )

    response = dict(response)

    before = adaptive_response_review(
        question, response, plan, reference
    )

    attempts = []

    requests = (
        build_response_repair_requests(
            question, plan, reference, before
        )
        if allow_repair else []
    )

    for request in requests:
        attempt = {
            "operation": request["operation"],
            "question": request["question"],
            "accepted": False
        }

        try:
            local_state = deepcopy(state)

            output = respond(
                request["question"],
                report,
                local_state,
                _single_request=True,
                _repair_pass=True
            )

            candidate = output["response"]

            quality = review_answer(candidate)

            if not quality.get("valid"):
                attempt["reason"] = (
                    "invalid_candidate"
                )
                attempts.append(attempt)
                continue

            trial = dict(response)

            merged = merge_response_repair(
                trial,
                candidate,
                request["operation"]
            )

            if not merged:
                attempt["reason"] = (
                    "no_additional_content"
                )
                attempts.append(attempt)
                continue

            current = adaptive_response_review(
                question, response,
                plan, reference
            )

            trial_review = adaptive_response_review(
                question, trial,
                plan, reference
            )

            old_missing = set(
                current["missing_operations"]
            )

            new_missing = set(
                trial_review["missing_operations"]
            )

            old_entities = set(
                current["relevance"][
                    "missing_entities"
                ]
            )

            new_entities = set(
                trial_review["relevance"][
                    "missing_entities"
                ]
            )

            improved = (
                new_missing <= old_missing
                and new_entities <= old_entities
                and (new_missing < old_missing or new_entities < old_entities)
            )

            old_numbers = current[
                "integrity"
            ]["numeric_tokens"]

            new_numbers = trial_review[
                "integrity"
            ]["numeric_tokens"]

            preserved = (
                new_numbers[:len(old_numbers)]
                == old_numbers
            )

            if (
                improved
                and preserved
                and not trial_review[
                    "integrity"
                ]["placeholder_lines"]
                and review_answer(trial).get("valid")
            ):
                response = trial

                response.setdefault(
                    "supplementary_responses", []
                )

                response[
                    "supplementary_responses"
                ] = [
                    *response[
                        "supplementary_responses"
                    ],
                    {
                        "request": request,
                        "response": candidate
                    }
                ]

                attempt["accepted"] = True
                attempt["reason"] = (
                    "improved_coverage"
                )

            else:
                attempt["reason"] = (
                    "no_confirmed_improvement"
                )

        except (
            TypeError, ValueError,
            KeyError, AttributeError,
            ArithmeticError
        ) as exc:
            attempt["reason"] = (
                "repair_failed"
            )

            attempt["error_type"] = (
                type(exc).__name__
            )

        attempts.append(attempt)

    after = adaptive_response_review(
        question, response, plan, reference
    )

    response["adaptive_quality_review"] = (
        finalize_response_review(
            before, after, attempts
        )
    )

    return response

