"""Answer the question actually asked using the existing report and knowledge.

This is a dialogue adapter. No new physiological model, recommended setpoint,
or field measurement is created here. Direct queries and scope mismatches
use narrower evidence than the integrated reasoning path.
"""
import re
from math import isfinite

from .dialogue_context import ENTITY_LABELS, ENTITY_TOPICS, entities

METRICS = {
    "air_temperature": ("air_temp_c",),
    "leaf_temperature": ("leaf_temp_c",),
    "root_temperature": ("rootzone_temp_c",),
    "outside_temperature": ("outside_temp_c",),
    "humidity": ("rh_percent",),
    "substrate_water": ("rootzone_vwc_percent",),
    "radiation": ("ppfd_umol_m2_s",),
    "carbon_dioxide": ("co2_ppm",),
    "air_vpd": ("air_vpd_kpa",), "leaf_vpd": ("leaf_vpd_kpa",),
    "dew_point": ("dewpoint_c", "dew_point_c"),
}
DERIVED = {"air_vpd_kpa", "leaf_vpd_kpa", "dewpoint_c", "dew_point_c"}
VALUE_REQUEST = re.compile(
    r"(?<!\w)(?:چقدر|چند|چه مقدار|چه عددی|مقدار|"
    r"عدد ثبت شده|قرائت|value|how much)(?!\w)"
)
TARGET_REQUEST = re.compile(
    r"(?<!\w)(?:حد مطلوب|بازه مرجع|دامنه مطلوب|"
    r"چه میزان مناسب|در محدوده|چقدر مناسب|مناسب است)(?!\w)"
)
DEFINITION = re.compile(r"(?<!\w)(?:چیست|یعنی چه|تعریف|معنی|مفهوم)(?!\w)")
DIFFERENCE = re.compile(r"(?<!\w)(?:اختلاف|چقدر فرق|چه تفاوت|فرق عددی)(?!\w)")
OTHER_TASK = re.compile(
    r"(?<!\w)(?:چرا|علت|راهکار|پیشنهاد|چه کار کنم|"
    r"پیش بینی|تاثیر|اثر|مکانیسم|محدودیت|عوارض|"
    r"تغییر|افزایش|کاهش|اگر|سناریو|فرض|روند|"
    r"تاریخچه|دیروز|هفته گذشته)(?!\w)"
)
BROAD_CUES = re.compile(
    r"(?<!\w)(?:همه|کل|جمع بندی|گزارش|"
    r"تحلیل کامل|مقایسه همه|اولویت|وضعیت کلی)(?!\w)"
)
GENERAL_CUES = re.compile(
    r"(?<!\w)(?:به طور کلی|به صورت کلی|اصولا|"
    r"در حالت کلی|مفهوم|تعریف|چیست|یعنی چه)(?!\w)"
)
TOPIC_GROUPS = {
    "air_temperature": {"temperature"}, "leaf_temperature": {"temperature", "vpd"},
    "root_temperature": {"root", "temperature"}, "outside_temperature": {"temperature"},
    "humidity": {"vpd", "disease", "condensation"}, "substrate_water": {"root", "transpiration"},
    "radiation": {"light", "photosynthesis", "carbon"}, "daily_light": {"light"},
    "photosynthesis": {"photosynthesis", "carbon"}, "carbon_dioxide": {"photosynthesis", "carbon"},
    "transpiration": {"transpiration", "vpd"}, "stomata": {"stomata", "transpiration"},
    "air_vpd": {"vpd"}, "leaf_vpd": {"vpd"}, "dew_point": {"vpd", "disease"},
    "root": {"root"}, "irrigation": {"root"}, "respiration": {"temperature"},
    "ventilation": {"vpd", "temperature"}, "heating": {"temperature"},
    "shading": {"light"},
}


def finite(value):
    return type(value) in (float, int) and isfinite(value)


def fmt(value):
    return f"{value:.5g}"


def unique(values):
    return list(dict.fromkeys(x for x in values if isinstance(x, str) and x.strip()))


def base_response(text, focus, intent, **extra):
    topics = unique(ENTITY_TOPICS.get(k) for k in focus)
    return {
        "answer_fa": text, "topics": topics,
        "topic": topics[0] if len(topics) == 1 else None,
        "intent": intent, "automatic_execution": False, "actuator_commands": [],
        "recommendations_fa": [], "focus_entities": entities(focus),
        **extra,
    }


def lookup_metric(report, entity):
    """Select an actual report entry, preferring the interpreted observation."""
    keys = METRICS.get(entity, ())
    sources = (("numeric_interpretation", report.get("numeric_interpretation", [])),
               ("observations", report.get("observations", [])))
    for source, rows in sources:
        if not isinstance(rows, (tuple,list)):
            continue
        for key in keys:
            for index, row in enumerate(rows):
                if (isinstance(row, dict) and row.get("metric") == key
                        and finite(row.get("value")) and isinstance(row.get("unit"),str)
                        and row["unit"]):
                    return {**row, "evidence_path": f"{source}.{index}",
                            "basis": "derived_current" if key in DERIVED else "reported_current"}
    return None


def metric_sentence(entity, item, include_target):
    label = ENTITY_LABELS[entity]
    if item is None:
        return f"{label} در قرائت فعلی موجود نیست."
    name = item.get("name_fa") or label
    basis = "محاسبه‌شده از قرائت فعلی" if item["basis"] == "derived_current" else "ثبت‌شده"
    sentence = f"{name} {basis}: {fmt(item['value'])} {item['unit']}."
    if include_target:
        low, high = item.get("minimum"), item.get("maximum")
        if finite(low) and finite(high) and low <= high:
            sentence += f" بازه مرجع {fmt(low)} تا {fmt(high)} {item['unit']} است."
            status = item.get("status")
            if status in ("below", "above", "within"):
                sentence += {"below": " مقدار ثبت‌شده پایین‌تر از مرجع است.",
                             "above": " مقدار ثبت‌شده بالاتر از مرجع است.",
                             "within": " مقدار ثبت‌شده داخل بازه مرجع است."}[status]
        else:
            sentence += " برای این شرایط بازه مرجع مشخصی در گزارش ثبت نشده است."
    return sentence


def direct_metric_answer(resolution, report, plan):
    question = resolution["resolved"]
    focus = [k for k in resolution["focus"] if k in METRICS]
    if not focus or len(focus) != len(resolution["focus"]):
        return None
    if resolution["conditional"] or resolution["historical"] or resolution["correction"]:
        return None
    if resolution.get("allow_previous_conditions"):
        return None
    if BROAD_CUES.search(question) or OTHER_TASK.search(question):
        return None
    want_target = bool(TARGET_REQUEST.search(question))
    want_difference = bool(DIFFERENCE.search(question)) and len(focus) == 2
    if not (VALUE_REQUEST.search(question) or want_target or want_difference):
        return None
    # A numerical user input is not a request for the registered value.
    if re.search(r"(?<![\w.])[+-]?\d+(?:\.\d+)?(?![\w.])", question):
        return None
    rows = [lookup_metric(report,k) for k in focus]
    lines = [metric_sentence(k, row, want_target) for k,row in zip(focus, rows)]
    if want_difference and all(rows) and rows[0]["unit"] == rows[1]["unit"]:
        first, second = rows
        difference = first["value"] - second["value"]
        if first["basis"] == second["basis"]:
            if difference == 0:
                lines.append("در این قرائت اختلاف عددی ندارند.")
            else:
                higher = first if difference > 0 else second
                lower = second if difference > 0 else first
                lines.append(f"{higher.get('name_fa') or higher['metric']} به اندازه "
                             f"{fmt(abs(difference))} {higher['unit']} از "
                             f"{lower.get('name_fa') or lower['metric']} بیشتر است.")
    found = [row for row in rows if row]
    return base_response("\n".join(lines), focus, "direct_observation",
                         evidence_source="scientific_report",
                         evidence_ids=[row["metric"] for row in found],
                         direct_evidence=found,
                         missing_metrics=[k for k,row in zip(focus, rows) if row is None],
                         references=unique(row.get("reference") for row in found))


def knowledge_items(report, focus, question):
    from .scientific_dialogue import normalize
    requested = set().union(*(TOPIC_GROUPS.get(k,set()) for k in focus))
    result = []
    from .physiology_knowledge import KNOWLEDGE
    for item in report.get("physiology_knowledge") or KNOWLEDGE:
        if not isinstance(item,dict) or not item.get("mechanism"):
            continue
        # The existing scientific knowledge owns the actual statements.
        score = 4 * (item.get("topic") in requested)
        score += sum(1 for term in item.get("terms", [])
                     if isinstance(term,str) and normalize(term) in question)
        if score:
            result.append((score, item))
    result.sort(key=lambda pair: -pair[0])
    return [item for _, item in result]


def definition_answer(resolution, report, plan, *, mismatched=False):
    question = resolution["resolved"]
    focus = resolution["focus"]
    if not mismatched and (not DEFINITION.search(question) or
                           resolution["conditional"] or OTHER_TASK.search(question) or
                           VALUE_REQUEST.search(question)):
        return None
    items = knowledge_items(report, focus, question)
    if not items and not mismatched:
        return None
    # Prefer the highest-matching existing mechanism; additional mechanisms
    # appear when the request actually spans several concepts.
    selected = items if mismatched or plan.get("response_depth") == "detailed" else items[:max(1,len(focus))]
    lines = []
    refs = []
    for item in selected:
        lines.append(item["mechanism"])
        if item.get("limitation"):
            lines.append(item["limitation"])
        refs.extend(item.get("references") or [])
    if mismatched:
        registered = resolution["scope"]["registered"]
        requested = resolution["scope"]["requested"] or "محصول دیگر"
        lines.insert(0, f"گزارش فعلی متعلق به {registered} است؛ اعداد و توصیه‌های اختصاصی آن "
                        f"را به {requested} نسبت نمی‌دهم.")
        if not selected:
            lines.append("موضوع دقیق پرسش را بگو تا از دانش عمومی یا شرایط فرضی همان کشت شروع کنیم.")
        else:
            lines.extend(item["action"] for item in selected if item.get("action"))
            lines.append("این راهکارها عمومی‌اند؛ اگر قرائت همان کشت را داشته باشی می‌توانم نتیجه را دقیق‌تر کنم.")
    return base_response("\n".join(unique(lines)), focus,
                         "scope_mismatch" if mismatched else "concept_explanation",
                         evidence_source="private_physiology_knowledge",
                         references=unique(refs), crop_scope=resolution["scope"],
                         used_registered_measurements=False)


def focused_answer(resolution, report, plan):
    if resolution["scope"]["mismatch"]:
        return definition_answer(resolution, report, plan, mismatched=True)
    return (direct_metric_answer(resolution, report, plan)
            or definition_answer(resolution, report, plan))


def select_visible_answer(response, plan):
    """Make a brief reply when requested, while keeping the complete answer.

    Do not summarize dependent scenarios or remove conflict/safety lines.
    The complete scientific text remains in answer_detail_fa and in the
    expert response. The user can expand it in the existing chat UI.
    """
    full = response.get("answer_fa")
    if not isinstance(full,str) or not full.strip():
        return response
    if plan.get("response_depth") != "concise":
        return response
    if response.get("intent") in {"numeric_scenario","multi_request","clarification",
                                  "scope_mismatch","dialogue_control","direct_observation"}:
        return response
    if plan.get("requires_prediction") or plan.get("requires_comparison"):
        return response
    lines = [s.strip() for s in full.splitlines() if s.strip()]
    if len(lines) <= 5:
        return response
    # Preserve the actual answer, units, conditionality and necessary
    # limitations. Cosmetic headings alone never count as a useful sentence.
    important = re.compile(r"تعارض|خطر|میعان|نباید|مجاز نیست|"
                           r"محدودیت|کافی نیست|مشروط|فرض|"
                           r"نامشخص|عدم قطعیت|نامعتبر|هشدار")
    speaker = re.compile(r"^(?:تحلیل یکپارچه فیزیولوژی گیاه|"
                         r"شواهد عددی مرتبط با پرسش:|"
                         r"مدل اصلی این پرسش:.*)$")
    operation = plan.get("primary_operation")
    cues = {
        "diagnose": r"علت|عامل|ناشی|به دلیل|محدود",
        "recommend": r"پیشنهاد|راهکار|اولویت|بهتر|بررسی|تنظیم",
        "calculate": r"\d",
        "explain": r"است|باعث|اثر|تعریف",
        "evaluate": r"بازه|مطلوب|محدود|زیاد|کم",
    }
    relevant = re.compile(cues.get(operation, r"است|علت|پیشنهاد"))
    selected = {i for i,line in enumerate(lines) if important.search(line)}
    content = [i for i,line in enumerate(lines) if not speaker.fullmatch(line)]
    if content:
        selected.add(content[0])
    for i in content:
        if len(selected) >= 5:
            break
        if relevant.search(lines[i]):
            selected.add(i)
    for i in content:
        if len(selected) >= 4:
            break
        selected.add(i)
    # No shortening when the safety/condition context dominates the answer.
    if len(selected) >= len(lines)-1 or not selected:
        return response
    visible = "\n".join(lines[i] for i in sorted(selected))
    result = dict(response)
    result["answer_detail_fa"] = full
    result["answer_brief_fa"] = visible
    result["presentation"] = {"mode": "extractive_brief", "full_answer_retained": True,
                              "selected_line_indices": sorted(selected),
                              "omitted_line_count": len(lines)-len(selected)}
    return result


def knowledge_only_answer(resolution, report, plan):
    question = resolution["resolved"]
    focus = resolution["focus"]
    selected = knowledge_items(report, focus, question)
    lines, refs, actions = [], [], []
    if selected:
        # Use the known mechanisms and actionable advice, not a fictional
        # complete diagnosis. The user can continue with any of the factors.
        for item in selected:
            lines.append(item["mechanism"])
            if item.get("action"):
                actions.append(item["action"])
            if item.get("limitation"):
                lines.append(item["limitation"])
            refs.extend(item.get("references") or [])
        if actions and (plan.get("requires_management") or
                        plan.get("primary_operation") in {"diagnose", "recommend", "evaluate", "predict"}):
            lines.append("راهکار عملی:")
            lines.extend(actions)
        if plan.get("requires_numeric_answer"):
            lines.append("عدد اختصاصی گلخانه هنوز معلوم نیست؛ می‌توانی مقادیر فرضی یا ثبت‌شده را در همین گفتگو وارد کنی.")
    else:
        lines.append("می‌توانیم بدون ثبت قرائت درباره شرایط کشت گفتگو کنیم. اگر مسئله مشخصی مثل دما، نور، تعرق، رطوبت یا ریشه مطرح کنی، همان را بررسی می‌کنم.")
    return base_response("\n".join(unique(lines)), focus, "general_knowledge",
        evidence_source="private_physiology_knowledge", references=unique(refs),
        recommendations_fa=[], general_actions_fa=unique(actions),
        used_registered_measurements=False)


def answer_without_reading(resolution, report, plan, state):
    """Use values typed into chat independently of the reading form.

    A complete user scenario is calculated by the existing climate solver.
    Partial scenarios retain their values and receive qualitative advice.
    """
    from .scenario_review import QUESTION_FIELDS
    from .dialogue_quantities import parse_changes
    from ..climate_monitor import climate_reading
    old = state.get("conditions") or {} if resolution["allow_previous_conditions"] else {}
    parsed = parse_changes(resolution["resolved"], QUESTION_FIELDS, old, {})
    if parsed["errors"]:
        result = knowledge_only_answer(resolution, report, plan)
        result["answer_fa"] = "\n".join(
            [result["answer_fa"], *(e["message_fa"] for e in parsed["errors"])]
        )
        result["scenario_input_review"] = parsed
        return result
    conditions = {**old, **parsed["changes"]}
    if not conditions:
        return knowledge_only_answer(resolution, report, plan)
    state["conditions"] = conditions
    result = knowledge_only_answer(resolution, report, plan)
    result["intent"] = "numeric_scenario"
    scenario = {"conditions": conditions, "input_provenance": parsed["trace"],
                "time_basis": "user_hypothesis", "mode": "physical_only"}
    lines = ["شرایط واردشده در گفتگو: " + "، ".join(
        f"{QUESTION_FIELDS[k][3]} {v:g} {QUESTION_FIELDS[k][4]}"
        for k, v in conditions.items() if k in QUESTION_FIELDS)]
    if "air_temp_c" in conditions and "rh_percent" in conditions:
        physics = climate_reading(conditions["air_temp_c"], conditions["rh_percent"],
                                  conditions.get("leaf_temp_c"))
        scenario.update(air_vpd_kpa=physics["air_vpd_kpa"], leaf_vpd_kpa=physics["leaf_vpd_kpa"],
                        condensation=physics["leaf_condensation_possible"])
        lines.append(f"کسری فشار بخار هوا: {physics['air_vpd_kpa']:.3f} kPa.")
        if physics["leaf_vpd_kpa"] is not None:
            lines.append(f"کسری فشار بخار برگ: {physics['leaf_vpd_kpa']:.3f} kPa.")
        if physics["leaf_condensation_possible"]:
            lines.append("در دمای فرضی برگ احتمال میعان وجود دارد.")
    elif plan.get("requires_numeric_answer"):
        lines.append("برای محاسبه VPD، دما و رطوبت نسبی هوا باید هم‌زمان معلوم باشند.")
    result["answer_fa"] = "\n".join([*lines, result["answer_fa"]])
    result["numeric_scenario"] = scenario
    return result
