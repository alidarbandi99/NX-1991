"""Resolve a conversational turn before the expert receives the query.

This module owns discourse context, not plant equations. All numbers remain
either user hypotheses or report evidence. A clarification is an actual
turn with a bounded set of choices rather than an unrelated expert answer.
"""
import re
from math import isfinite

from . import scientific_dialogue as sd

VERSION = "CL173.1"
ENTITY_LABELS = {
    key: aliases[0] for key, aliases in sd.CONTEXT_ENTITIES.items()
}
ENTITY_LABELS.update({
    "air_temperature": "دمای هوا", "root_temperature": "دمای ریشه",
    "outside_temperature": "دمای بیرون", "humidity": "رطوبت نسبی",
    "substrate_water": "رطوبت بستر", "radiation": "شدت نور",
    "carbon_dioxide": "دی اکسید کربن", "leaf_vpd": "vpd برگ",
    "air_vpd": "vpd هوا", "respiration": "تنفس گیاه",
})
SCENARIO_FIELDS = {
    "air_temperature": "air_temp_c", "leaf_temperature": "leaf_temp_c",
    "root_temperature": "rootzone_temp_c", "humidity": "rh_percent",
    "radiation": "ppfd_umol_m2_s", "carbon_dioxide": "co2_ppm",
}
ENTITY_TOPICS = {
    "air_temperature": "temperature", "leaf_temperature": "energy",
    "outside_temperature": "temperature", "root_temperature": "root",
    "humidity": "humidity", "substrate_water": "root", "radiation": "light",
    "daily_light": "light", "photosynthesis": "carbon", "transpiration": "water",
    "stomata": "water", "carbon_dioxide": "carbon", "leaf_vpd": "vpd",
    "air_vpd": "vpd", "dew_point": "condensation", "root": "root",
    "irrigation": "root", "ventilation": "humidity", "heating": "temperature",
    "shading": "light", "respiration": "carbon",
}
CROP_NAMES = {
    "pepper": "فلفل دلمه ای", "tomato": "گوجه فرنگی", "cucumber": "خیار",
    "eggplant": "بادمجان", "lettuce": "کاهو", "strawberry": "توت فرنگی",
    "blueberry": "بلوبری", "broccoli": "کلم بروکلی", "cabbage": "کلم",
    "banana": "موز", "wheat": "گندم", "watermelon": "هندوانه",
    "pineapple": "آناناس", "papaya": "پاپایا",
}
SHORT_REFERENCE = re.compile(
    r"^(?:خب\s+|حالا\s+|پس\s+|و\s+)*(?:"
    r"چرا|چطور|چگونه|یعنی چه|یعنی چی|بعد از آن|بعدش|"
    r"چه تاثیری دارد|چه اثری دارد|نتیجه چیست|ادامه بده|"
    r"بیشتر توضیح بده|دقیق تر بگو|ساده تر بگو|خلاصه بگو|"
    r"فقط نتیجه|مطمئنی|درست است|چه کار کنم|چقدر است|"
    r"اقدام بعدی چیست|راهکار چیست|از کجا بفهمم"
    r")[ ؟?!،.]*$"
)
ANAPHORA = re.compile(
    r"(?<!\w)(?:این موضوع|این مورد|آن مورد|همان|قبلی|"
    r"آن یکی|این یکی|اون یکی|تاثیر آن|اثر آن|نتیجه آن|"
    r"علتش|دلیلش|چقدرش|"
    r"بیشترش|کمترش|تغییرش)(?!\w)"
)
RESTART = re.compile(
    r"^(?:از اول شروع کن|موضوع جدید|بحث جدید|"
    r"موضوع قبلی را کنار بگذار|گفتگوی جدید|"
    r"شرایط اولیه|بازنشانی سناریو|reset scenario)[ ؟?!،.]*$"
)
CURRENT = re.compile(
    r"(?<!\w)(?:اندازه گیری شده|ثبت شده|قرائت فعلی|"
    r"شرایط واقعی|شرایط فعلی|در واقعیت|الان واقعا|"
    r"مقدار فعلی|برگرد به شرایط واقعی)(?!\w)"
)
HISTORICAL = re.compile(
    r"(?<!\w)(?:دیروز|هفته گذشته|تاریخچه|روند|"
    r"قبلا|روز گذشته|ساعت قبل)(?!\w)"
)
CONDITIONAL = re.compile(
    r"(?<!\w)(?:اگر|فرض کنیم|فرض کن|در صورتی که|"
    r"سناریو|چه می شود|چه خواهد شد|بشود|"
    r"افزایش|کاهش|تغییر بدهم|بگذارم|برسانم)(?!\w)"
)
CORRECTION = re.compile(
    r"(?<!\w)(?:نه منظورم|منظورم این است|منظورم این بود|"
    r"منظورم|اشتباه گفتم|اصلاح می کنم|درستش|"
    r"نه بلکه|بلکه)(?!\w)"
)
NUM = r"[+-]?\d+(?:\.\d+)?"
BARE_VALUE = re.compile(
    rf"^(?:نه\s*[،,]?\s*)?(?:منظورم\s+)?(?:حالا\s+|اگر\s+)?"
    rf"(?P<number>{NUM})\s*(?P<unit>درجه(?: سانتیگراد)?|"
    r"درصد|٪|%|ppm|ppfd|میکرومول|کیلوپاسکال|kpa|لوکس)?"
    r"(?:\s+(?P<tail>کمتر|بیشتر|بشود|باشد|چه می شود|"
    r"در نظر بگیر|است|بود))?[ ؟?!،.]*$"
)
ORDINALS = {
    "اول": 0, "اولی": 0, "مورد اول": 0, "گزینه اول": 0,
    "دوم": 1, "دومی": 1, "مورد دوم": 1, "گزینه دوم": 1,
    "سوم": 2, "سومی": 2, "مورد سوم": 2, "گزینه سوم": 2,
    "چهارم": 3, "مورد چهارم": 3, "گزینه چهارم": 3,
}
MAX_CONTEXT_TURNS = 24


def strings(value, allowed=None):
    if not isinstance(value, (tuple, list)):
        return []
    return list(dict.fromkeys(
        x for x in value if isinstance(x, str) and
        (allowed is None or x in allowed)
    ))


def entity_keys(value):
    """Both the legacy string and entity-record schema are supported."""
    if not isinstance(value, (list, tuple)):
        return []
    keys = [x.get("key") if isinstance(x, dict) else x for x in value]
    return strings(keys, ENTITY_LABELS)


def entities(keys):
    return [{"key": k, "label": ENTITY_LABELS[k]} for k in keys
            if k in ENTITY_LABELS]


def normalized_entities(text):
    keys = entity_keys(sd.context_extract_entities(text))
    # Generic references must not override a qualified outside/leaf measurement.
    if not any(k.endswith("_temperature") for k in keys) and re.search(r"(?<!\w)(?:دما|حرارت|temperature)(?!\w)", text):
        keys.append("air_temperature")
    if not any(k in {"humidity", "substrate_water"} for k in keys) and re.search(r"(?<!\w)(?:رطوبت|humidity|rh)(?!\w)", text) and not re.search(r"رطوبت (?:بیرون|خارج|خاک|بستر)", text):
        keys.append("humidity")
    if not any(k.endswith("_vpd") for k in keys) and re.search(r"(?<!\w)(?:vpd|کسری فشار بخار)(?!\w)", text):
        keys.extend(("air_vpd", "leaf_vpd"))
    return list(dict.fromkeys(keys))


def current_epoch(state):
    value = state.get("context_epoch", 0)
    return value if type(value) is int and 0 <= value < 10**9 else 0


def active_turns(state):
    turns = state.get("turns")
    if not isinstance(turns, list):
        return []
    epoch = current_epoch(state)
    return [
        t for t in turns[-MAX_CONTEXT_TURNS:]
        if isinstance(t, dict)
        and t.get("context_epoch", 0) == epoch
        and t.get("intent") not in {
            "dialogue_control", "clarification",
        }
    ]


def last_focus(state):
    # The latest substantive turn replaces the older conversational focus.
    for turn in reversed(active_turns(state)):
        keys = entity_keys(turn.get("focus_entities"))
        if not keys:
            keys = entity_keys(turn.get("semantic_entities"))
        if not keys:
            keys = normalized_entities(str(turn.get("resolved_question") or
                                          turn.get("question") or ""))
        if keys:
            return keys
        # A new topic with no known entity is a barrier, not permission to
        # resurrect a possibly unrelated older crop/variable.
        if turn.get("topic_boundary"):
            break
    return []


def clear_context(state, *, advance=False):
    for key in ("previous_topics", "previous_model_topics",
                "previous_physiological_domains", "scenario_ids", "research_keys"):
        state[key] = []
    state.update(previous_topic=None, conditions={}, scenario_active=False,
                 study_topic=False, reason_topic=False, pending_clarification=None)
    if advance:
        state["context_epoch"] = current_epoch(state) + 1


def sanitize_pending(value):
    if not isinstance(value, dict):
        return None
    options = entity_keys(value.get("options"))
    question = value.get("question")
    kind = value.get("kind")
    if (kind not in {"reference", "value"} or not options or
            not isinstance(question, str) or not 0 < len(question) <= 12000):
        return None
    return {"kind": kind, "options": options[:4], "question": question}


def sanitize_preferences(value):
    if not isinstance(value, dict):
        return {}
    allowed = {
        "depth": {"concise", "standard", "detailed", "direct"},
        "register": {"technical", "accessible", "balanced"},
        "tone": {"formal", "conversational", "professional"},
        "focus": {"practical", "quantitative", "critical", "explanatory"},
    }
    return {k: v for k, v in value.items()
            if k in allowed and isinstance(v, str) and v in allowed[k]}


def report_crop(report):
    scope = (report.get("integrated_science_summary") or {}).get("scope") or {}
    raw = scope.get("crop") or report.get("crop_fa")
    if not isinstance(raw, str):
        return None
    raw = raw.lower().removeprefix("field_").replace("-", "_")
    if raw in CROP_NAMES:
        return CROP_NAMES[raw]
    crops = sd.context_extract_crops(raw)
    return crops[0] if len(crops) == 1 else None


def actual_scope(state, report, mentioned, reset=False):
    registered = report_crop(report)
    previous = None if reset else state.get("conversation_crop")
    requested = mentioned[0] if len(mentioned) == 1 else (
        previous if not mentioned else None
    )
    if requested not in sd.CONTEXT_CROPS:
        requested = None
    mismatch = bool(registered and (
        (requested and requested != registered)
        or (mentioned and any(c != registered for c in mentioned))
    ))
    return {"registered": registered, "requested": requested,
            "mentioned": mentioned, "mismatch": mismatch}


def clarification(options, kind, question):
    options = list(dict.fromkeys(options))[:4]
    labels = [ENTITY_LABELS[k] for k in options]
    if kind == "value":
        answer = "این مقدار را برای کدام متغیر در نظر بگیرم؟ "
    else:
        answer = "منظورت کدام مورد است؟ "
    answer += "، ".join(f"{i+1}) {label}" for i, label in enumerate(labels))
    return {"kind": kind, "options": options, "question": question[:12000],
            "answer_fa": answer}


def choice_for(text, pending, explicit):
    cleaned = text.strip(" .؟?!،")
    if cleaned in ORDINALS:
        index = ORDINALS[cleaned]
        return pending["options"][index] if index < len(pending["options"]) else None
    numbered = re.fullmatch(r"(?:گزینه|مورد)\s+([1-4])", cleaned)
    if numbered or (re.fullmatch(r"[1-4]", cleaned) and pending["kind"] == "reference"):
        index = int(numbered.group(1) if numbered else cleaned) - 1
        return pending["options"][index] if index < len(pending["options"]) else None
    matched = [x for x in explicit if x in pending["options"]]
    if pending["kind"] == "value" and not matched and len(explicit) == 1:
        value = BARE_VALUE.fullmatch(pending["question"])
        if value and compatible_numeric(explicit, value.group("unit")):
            matched = explicit
    if len(matched) == 1 and len(cleaned.split()) <= 8:
        return matched[0]
    # Users commonly answer فقط «برگ» / «هوا» instead of full labels.
    aliases = {"برگ": {"leaf_temperature", "leaf_vpd"},
               "هوا": {"air_temperature", "air_vpd"},
               "ریشه": {"root", "root_temperature"},
               "بستر": {"root_temperature", "substrate_water"},
               "رطوبت": {"humidity", "substrate_water"}}
    allowed = aliases.get(cleaned, set())
    chosen = [k for k in pending["options"] if k in allowed]
    return chosen[0] if len(chosen) == 1 else None


def compatible_numeric(keys, unit):
    keys = [k for k in keys if k in SCENARIO_FIELDS]
    if unit in ("درجه", "درجه سانتیگراد"):
        return [k for k in keys if k.endswith("_temperature")]
    if unit in ("درصد", "٪", "%"):
        # A percent without a named variable is ambiguous when the prior
        # topic was not relative humidity. Relative change requires direction.
        return keys
    if unit == "ppm":
        return [k for k in keys if k == "carbon_dioxide"]
    if unit in ("ppfd", "میکرومول", "لوکس"):
        return [k for k in keys if k == "radiation"]
    if unit in ("kpa", "کیلوپاسکال"):
        return []
    return keys


def bare_query(text, key, match):
    label = ENTITY_LABELS[key]
    number = match.group("number")
    unit = match.group("unit") or ""
    if unit == "ppfd":
        unit = "میکرومول"
    tail = match.group("tail") or ""
    return " ".join(x for x in (label, number, unit, tail) if x)


def latest_correction(text):
    matches = list(CORRECTION.finditer(text))
    if not matches:
        # "دمای هوا ۳۰ نه ۲۶" is not silently rewritten here; the numeric
        # parser handles an explicit pair of competing values conservatively.
        return text
    tail = text[matches[-1].end():].strip(" ،:؛")
    return tail or text


def effective_text(original, text, state, report):
    """A single authoritative decision about what enters scientific routing."""
    explicit = normalized_entities(text)
    prior = last_focus(state)
    pending = sanitize_pending(state.get("pending_clarification"))
    restart = bool(RESTART.fullmatch(text))
    correction = bool(CORRECTION.search(text) or
                      re.match(r"^نه[ ،,]", text))
    conditional = bool(CONDITIONAL.search(text))
    current = bool(CURRENT.search(text))
    historical = bool(HISTORICAL.search(text))
    mentioned_crops = sd.context_extract_crops(text)
    scope = actual_scope(state, report, mentioned_crops, reset=restart)
    switched_crop = bool(mentioned_crops and state.get("conversation_crop")
                         and scope["requested"] != state.get("conversation_crop"))
    referenced = bool(SHORT_REFERENCE.fullmatch(text) or ANAPHORA.search(text))
    result = {
        "version": VERSION, "original": original, "normalized": text,
        "resolved": text, "focus": explicit, "previous_focus": prior,
        "mode": "explicit" if explicit else "new_question", "clarification": None,
        "correction": correction, "scope": scope, "new_context": False,
        "current_only": current or historical, "historical": historical,
        "conditional": conditional, "allow_previous_conditions": False,
        "scientific_query": True, "reference_resolved": False,
    }
    if restart:
        clear_context(state, advance=True)
        state["conversation_crop"] = None
        result.update(mode="reset", new_context=True, scientific_query=False)
        return result

    # A specific current thread beats general lexical retrieval. A pending
    # choice only wins when the user actually chooses one of its options.
    if pending and not switched_crop:
        chosen = choice_for(text, pending, explicit)
        if chosen:
            base = pending["question"]
            value = BARE_VALUE.fullmatch(base)
            if pending["kind"] == "value" and value:
                resolved = bare_query(base, chosen, value)
            else:
                resolved = base + " درباره " + ENTITY_LABELS[chosen]
            result.update(resolved=resolved, focus=[chosen],
                          mode="clarification_answer", reference_resolved=True,
                          conditional=pending["kind"] == "value" or conditional,
                          allow_previous_conditions=bool(state.get("scenario_active")))
            return result
    if pending and not (referenced or correction):
        state["pending_clarification"] = None

    if correction:
        replacement = latest_correction(text)
        replacement_entities = normalized_entities(replacement)
        if replacement_entities:
            explicit = replacement_entities
            result.update(resolved=replacement, focus=explicit, mode="correction")
        elif replacement != text:
            result["resolved"] = replacement

    # Only explicit short numeric replies may inherit one actionable variable.
    bare = BARE_VALUE.fullmatch(result["resolved"])
    if bare and not explicit and not switched_crop:
        options = compatible_numeric(prior, bare.group("unit"))
        if not options and pending and pending["kind"] == "value":
            options = compatible_numeric(pending["options"], bare.group("unit"))
        if len(options) == 1:
            result.update(resolved=bare_query(text, options[0], bare),
                          focus=options, mode="numeric_followup",
                          reference_resolved=True, conditional=True,
                          allow_previous_conditions=bool(state.get("scenario_active")))
        else:
            options = options or compatible_numeric(list(SCENARIO_FIELDS), bare.group("unit"))
            if options:
                result.update(mode="clarify", scientific_query=False,
                              clarification=clarification(options, "value", result["resolved"]))
            else:
                result.update(mode="unbound_value", scientific_query=False)
        return result

    # New explicit questions never inherit historical model names or stale
    # conditions merely because a word such as «چرا» is present.
    if explicit and prior and not set(explicit).intersection(prior):
        if not (referenced or correction or conditional):
            clear_context(state, advance=True)
            result["new_context"] = True
    if switched_crop and not result["new_context"]:
        clear_context(state, advance=True)
        result["new_context"] = True
    if scope["requested"]:
        state["conversation_crop"] = scope["requested"]

    if not explicit and referenced and not switched_crop:
        # Broad questions such as "چرا مشکل پیش آمد" can be ambiguous;
        # do not automatically join two unrelated topics.
        if len(prior) == 1:
            result.update(focus=prior, resolved=text+" درباره "+ENTITY_LABELS[prior[0]],
                          mode="followup", reference_resolved=True)
        elif len(prior) > 1:
            # A request to recap all items is not an ambiguous singular reference.
            if (re.search(r"همه|هر دو|جمع بندی|خلاصه|^چرا|^چطور|^چگونه|بیشتر توضیح", text)
                    or state.get("scenario_active")):
                result.update(focus=prior,
                              resolved=text+" درباره "+" و ".join(ENTITY_LABELS[k] for k in prior),
                              mode="followup_all", reference_resolved=True)
            else:
                result.update(mode="clarify", scientific_query=False,
                              clarification=clarification(prior, "reference", text))
        elif SHORT_REFERENCE.fullmatch(text):
            result.update(mode="missing_context", scientific_query=False)

    if result["scientific_query"] and not scope["mismatch"]:
        result["allow_previous_conditions"] = bool(
            state.get("scenario_active") and not result["current_only"]
            and not result["new_context"]
            and (referenced or correction or re.match(r"^(?:و |حالا |پس |بعد )", text))
        )
    return result


def apply_resolution(reference, semantics, resolution):
    """Replace stale competing inheritance, retaining diagnostic metadata."""
    reference = dict(reference)
    reference["turn_resolution"] = resolution
    if resolution["new_context"] or resolution["reference_resolved"] or resolution["correction"]:
        reference["ambiguous_references"] = []
        reference["inherited_entities"] = []
    if resolution["reference_resolved"]:
        reference["inherited_entities"] = entities(resolution["focus"])
        reference["followup"] = True
    if resolution["focus"] and not resolution["reference_resolved"]:
        reference["entities"] = entities(resolution["focus"])
        reference["explicit_topic"] = True
    reference["resolved"] = resolution["resolved"]
    reference["topics"] = list(dict.fromkeys(
        [*sd.identify_topics(resolution["resolved"]),
         *(ENTITY_TOPICS[k] for k in resolution["focus"] if k in ENTITY_TOPICS)]
    ))
    if resolution["mode"] == "clarification_answer":
        reference["correction"] = False
        reference["crop_changed"] = False
    return reference


def update_session(state, resolution, response, question, *, append=False):
    """Finalize the same user turn, never promote assumptions to measurements."""
    pending = resolution.get("clarification")
    if pending:
        state["pending_clarification"] = sanitize_pending(pending)
    elif resolution["mode"] != "clarify":
        state["pending_clarification"] = None
    if isinstance(response.get("numeric_scenario"), dict):
        state["scenario_active"] = bool(response["numeric_scenario"].get("conditions"))
    if resolution["current_only"]:
        state["scenario_active"] = False
        state["conditions"] = {}
    if resolution["scope"]["requested"]:
        state["conversation_crop"] = resolution["scope"]["requested"]
    record = {
        "question": question, "normalized_question": resolution["normalized"],
        "resolved_question": resolution["resolved"], "focus_entities": resolution["focus"],
        "context_epoch": current_epoch(state), "topic_boundary": resolution["new_context"],
        "semantic_entities": entities(resolution["focus"]),
        "semantic_crops": resolution["scope"]["mentioned"],
        "intent": response.get("intent"), "topics": response.get("topics") or [],
        "model_topics": response.get("model_topics") or state.get("previous_model_topics") or [],
        "answer_fa": response.get("answer_fa", ""),
    }
    turns = state.setdefault("turns", [])
    if not append and turns and turns[-1].get("question") == question:
        turns[-1] = {**turns[-1], **record}
    else:
        turns.append(record)
    state["turns"] = turns[-MAX_CONTEXT_TURNS:]


def control_response(resolution):
    mode = resolution["mode"]
    if mode == "clarify":
        answer = resolution["clarification"]["answer_fa"]
        intent = "clarification"
    elif mode == "reset":
        answer = "بله، از شرایط ثبت‌شده شروع می‌کنیم. سؤال بعدی‌ات را بپرس."
        intent = "dialogue_control"
    elif mode == "missing_context":
        answer = "درباره کدام موضوع می‌پرسی؟ اگر نام متغیر یا مشکل را بگویی، ادامه می‌دهم."
        intent = "clarification"
    elif mode == "unbound_value":
        answer = "این عدد مربوط به چه متغیری است؟ نام متغیر و واحد را مشخص کن."
        intent = "clarification"
    else:
        return None
    return {"answer_fa": answer, "intent": intent, "topics": [],
            "automatic_execution": False, "actuator_commands": [],
            "clarification_fa": answer if intent == "clarification" else None}
