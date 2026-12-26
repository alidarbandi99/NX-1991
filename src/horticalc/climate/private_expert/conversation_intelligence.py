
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
    from .model_selection import select_problem
    # Resolve the current problem before a numeric scenario, rather than
    # inheriting the primary route of the original report.
    active_topics = identify_topics(normalize(expanded))
    routing = select_problem(report,active_topics or state.get("previous_model_topics") or [])
    state["_active_model_route"] = routing["primary"]
    research = specialized(text,report,state)
    response = numeric_question(normalize(expanded),report,state) if not research or any(x.isdigit() for x in text) else None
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

    from .model_selection import select_problem,NAMES
    problem=select_problem(report,[*topics,*(response.get("model_topics") or state.get("previous_model_topics") or [])])
    response["problem_model_selection"]=problem
    if problem["topics"]:
        primary=problem["primary"]
        name=NAMES.get(primary,primary)
        response["answer_fa"] += "\nمدل اصلی این پرسش: "+name
        if problem["safety_fallback"]:
            response["answer_fa"] += "؛ تعارض شواهد، توصیه قطعی مشترک را محدود می‌کند."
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

