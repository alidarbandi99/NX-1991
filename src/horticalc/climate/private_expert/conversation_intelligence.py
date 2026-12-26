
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
        "automatic_execution": False
    }

def prepare_session(report, session=None):
    identity = report_identity(report)

    if not isinstance(session, dict):
        return new_session(report, identity)

    if session.get("report_identity") != identity:
        return new_session(report, identity)

    return {
        "report_identity": identity,
        "research_keys": [x for x in session["research_keys"][:16] if isinstance(x,str)] if isinstance(session.get("research_keys"),list) else [],
        "study_topic":session.get("study_topic") is True,
        "reason_topic":session.get("reason_topic") is True,
        "conditions": session.get("conditions",{}),
        "scenario_ids": [k for k in session["scenario_ids"][:8] if isinstance(k,str)] if isinstance(session.get("scenario_ids"),list) else [],
        "previous_topic": session.get("previous_topic"),
        "previous_model_topics": [x for x in (session.get("previous_model_topics") or []) if isinstance(x,str)][:16] if isinstance(session.get("previous_model_topics"),list) else [],
        "previous_topics": [x for x in (session.get("previous_topics") or []) if isinstance(x,str)][:16] if isinstance(session.get("previous_topics"),list) else [],
        "turns": [x for x in session.get("turns", [])[-MAX_TURNS:] if isinstance(x,dict)] if isinstance(session.get("turns"),list) else [],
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
            "اطلاعات یا دانش مستند موجود برای پاسخ "
            "قطعی به این پرسش کافی نیست. "
            "لطفا موضوع یا داده مورد نظر را مشخص کنید."
        ),
        "intent": "insufficient_evidence",
        "topic": None,
        "topics": [],
        "automatic_execution": False,
        "actuator_commands": [],
        "field_validation_required": True
    }

def respond(question, report, session=None):
    if not isinstance(report, dict):
        raise TypeError("report must be a dictionary")

    if not isinstance(question, str) or not question.strip() or len(question)>1000:
        raise TypeError("question must be a string")

    state = prepare_session(report, session)
    expanded = followup_question(question, state)

    from .scenario_review import numeric_question
    from .research_context import specialized
    text = normalize(question)
    research = specialized(text,report,state)
    response = numeric_question(text,report,state) if not research or any(x.isdigit() for x in text) else None
    if response is None:
        response = evidence_response(question,expanded,report,state)
    if research:
        if response and (response.get("scenario_ids") or response.get("numeric_scenario") or response.get("model_topics")):
            response = dict(response)
            response["answer_fa"] = "\n".join(dict.fromkeys((research["answer_fa"]+"\n"+response["answer_fa"]).splitlines()))
            response["sources"]=research["sources"]
        else:
            response = research
    else:
        state.update(research_keys=[],study_topic=False,reason_topic=False)
    quality = review_answer(response)

    if not quality["valid"]:
        response = insufficient_answer()

    response = dict(response)

    response["automatic_execution"] = False
    response["actuator_commands"] = []

    topics = response.get("topics") or identify_topics(
        normalize(expanded)
    )

    if topics:
        state["previous_topics"] = list(topics)
        state["previous_topic"] = (
            topics[0] if len(topics) == 1 else None
        )

    state["turns"].append({
        "question": question,
        "resolved_question": expanded,
        "intent": response.get("intent"),
        "topics": list(topics),
        "answer_fa": response.get("answer_fa")
    })

    state["turns"] = state["turns"][-MAX_TURNS:]

    response["answer_review"] = review_answer(response)

    return {
        "response": response,
        "session": state,
        "automatic_execution": False,
        "actuator_commands": []
    }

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
    return (question[:max(1,1000-1-len(" ".join(cues)))]+" "+" ".join(cues)).strip() if cues else question
