"""Language-side quantity parsing. Does not solve or modify climate models.

The parser uses explicit unit and variable binding. It separates setpoint,
relative change, transition, and negation instead of matching the first
number after a keyword. Unsupported input is clarified rather than guessed.
"""
import re
from decimal import Decimal
from math import isfinite

ONES = {
    "صفر": 0, "یک": 1, "یه": 1, "دو": 2, "سه": 3, "چهار": 4,
    "پنج": 5, "شش": 6, "شیش": 6, "هفت": 7, "هشت": 8, "نه": 9,
}
TEENS = {
    "ده": 10, "یازده": 11, "دوازده": 12, "سیزده": 13, "چهارده": 14,
    "پانزده": 15, "شانزده": 16, "هفده": 17, "هجده": 18, "هژده": 18,
    "نوزده": 19,
}
TENS = dict(zip("بیست سی چهل پنجاه شصت هفتاد هشتاد نود".split(), range(20, 100, 10)))
HUNDREDS = dict(zip("صد دویست سیصد چهارصد پانصد ششصد هفتصد هشتصد نهصد".split(),
                    range(100, 1000, 100)))
CARDINALS = {**ONES, **TEENS, **TENS, **HUNDREDS, "هزار": 1000}
WORD = "(?:" + "|".join(map(re.escape, sorted(CARDINALS, key=len, reverse=True))) + ")"
CARDINAL = WORD + r"(?:(?:\s+و\s+|\s+(?=هزار\b))" + WORD + r"){0,8}"
FRACTION = r"(?:نیم|نصف|ربع)"
SPOKEN = (
    r"(?:منفی\s+|مثبت\s+)?(?:(?:" + CARDINAL + r"|\d+)"
    r"(?:\s+و\s+" + FRACTION + r"|\s+ممیز\s+(?:" + CARDINAL +
    r"|\d+)(?:\s+" + WORD + r"){0,5})?|" + FRACTION + r")"
)
UNIT = (
    r"درجه(?:\s+سانتی\s*گراد)?|واحد درصد|درصد|٪|%|ppm|پی پی ام|"
    r"کیلو\s*پاسکال|kpa|میکرو\s*مول|µmol|μmol|umol|"
    r"لوکس|lux|ساعت|دقیقه|ثانیه|لیتر|میلی متر|مگاپاسکال|mpa"
)
SPOKEN_WITH_UNIT = re.compile(r"(?<![\w.])(" + SPOKEN + r")\s*(?=(?:" + UNIT + r")(?!\w))")
SPOKEN_BARE = re.compile(r"^(" + SPOKEN + r")(?P<tail>\s+(?:کمتر|بیشتر|بشود|باشد|است|بود))?[ ؟?!،.]*$")
NUMBER = r"[+-]?\d+(?:\.\d+)?"
NUMERIC = re.compile(r"(?<![\w.])" + NUMBER + r"(?![\w.])")
FRACTIONS = {"نیم": Decimal("0.5"), "نصف": Decimal("0.5"), "ربع": Decimal("0.25")}


def integer_words(text):
    """Reject malformed sequences such as بیست و سی (not fifty)."""
    text = text.strip()
    if text.isdecimal():
        return int(text)
    tokens = re.findall(WORD, text)
    if not tokens:
        return None
    if "هزار" in tokens:
        if tokens.count("هزار") != 1:
            return None
        index = tokens.index("هزار")
        left = integer_words(" و ".join(tokens[:index])) if index else 1
        right = integer_words(" و ".join(tokens[index+1:])) if index+1<len(tokens) else 0
        if left is None or right is None or left <= 0 or right >= 1000:
            return None
        return left * 1000 + right
    previous = 1000
    total = 0
    for token in tokens:
        value = CARDINALS[token]
        scale = 100 if value >= 100 else 10 if value >= 10 else 1
        if scale >= previous or value == 0 and len(tokens) > 1:
            return None
        # The teens cannot be followed by another ones word.
        if 10 <= value <= 19:
            scale = 1
        previous = scale
        total += value
    return total


def spoken_decimal(text):
    text = text.strip()
    sign = -1 if text.startswith("منفی ") else 1
    text = re.sub(r"^(?:منفی|مثبت)\s+", "", text)
    if text in FRACTIONS:
        return sign * FRACTIONS[text]
    if " ممیز " in text:
        whole, fraction = text.split(" ممیز ", 1)
        w = integer_words(whole)
        if w is None:
            return None
        if fraction.isdecimal():
            digits = fraction
        else:
            words = fraction.split()
            if all(word in ONES for word in words):
                digits = "".join(str(ONES[word]) for word in words)
            else:
                value = integer_words(fraction)
                if value is None:
                    return None
                digits = str(value)
        return sign * (Decimal(w) + Decimal("0." + digits))
    match = re.fullmatch(r"(.+)\s+و\s+(" + FRACTION + r")", text)
    if match:
        n = integer_words(match.group(1))
        return None if n is None else sign * (Decimal(n) + FRACTIONS[match.group(2)])
    n = integer_words(text)
    return None if n is None else Decimal(sign * n)


def normalize_spoken_quantities(text):
    def replace(match):
        source = match.group(1)
        value = spoken_decimal(source)
        if value is None:
            return match.group(0)
        return format(value, "f") + " "
    text = SPOKEN_WITH_UNIT.sub(replace, text)
    return text


def normalize_bare_quantity(text):
    match = SPOKEN_BARE.fullmatch(text)
    if not match:
        return text
    # Standalone «نه» or «یه» may be conversational acknowledgements.
    if match.group(1) in ("نه", "یه"):
        return text
    value = spoken_decimal(match.group(1))
    if value is None:
        return text
    return format(value, "f") + (match.group("tail") or "")


# Specific mention first. Generic «دما» must never match dمای بیرون or
# dمای برگ, and «رطوبت» must not become RH if the user meant the substrate.
EXCLUDED_VARIABLES = (
    "دمای بیرون", "دمای خارج", "دمای نقطه شبنم", "نقطه شبنم",
    "رطوبت بستر", "رطوبت خاک", "رطوبت حجمی", "رطوبت بیرون",
    "رطوبت نسبی بیرون", "نور روزانه", "dli", "نور بیرون",
    "co2 بیرون", "دی اکسید کربن بیرون", "vpd برگ", "vpd هوا",
)
FIELD_ALIAS_ADDITIONS = {
    "air_temp_c": ("دمای داخل", "حرارت هوا", "حرارت گلخانه"),
    "leaf_temp_c": ("حرارت برگ",),
    "rh_percent": ("درصد رطوبت",),
    "ppfd_umol_m2_s": ("شدت نور", "نور فتوسنتز"),
}
CONNECTOR = re.compile(
    r"^(?:\s|[=:،,])*(?:(?:را|رو|روی|برابر(?: با)?|"
    r"از|به|تا|at|to|is|بگذار|بذار|بشود|باشد|می شود|"
    r"برسانم|ببرم|ثبت کردم|ثبت شده|ببر|بکن|بود|است)"
    r"(?!\w)\s*){0,6}"
)
DIRECTION = r"کمتر|بیشتر|زیادتر|کاهش|افزایش|بالا(?:تر)?|پایین(?:تر)?|کم|زیاد|decrease|increase"
DIR_NEGATIVE = {"کمتر", "کاهش", "پایین", "پایین تر", "پایینتر", "کم", "decrease"}
UNIT_TOKEN = (
    r"واحد درصد|درصد|٪|%|°\s*c|درجه(?: سانتی\s*گراد)?|"
    r"ppm|ppfd|میکرو\s*مول(?:\s*/\s*m(?:2|²)\s*/\s*s)?|"
    r"(?:µ|μ|u)mol(?:\s*/\s*m(?:2|²)\s*/\s*s)?|lux|لوکس|"
    r"kpa|کیلوپاسکال|mpa|مگاپاسکال|فارنهایت"
)
# Require a complete number, then an optional complete unit. The unit may
# touch the number (500ppm), but a random suffix cannot be accepted.
NUMBER_UNIT = r"(" + NUMBER + r")(?![\d.])(?:\s*(" + UNIT_TOKEN + r")(?!\w)|(?!\w))"
VALUE = re.compile(r"^" + NUMBER_UNIT)
TRANSITION = re.compile(r"^\s*(?:به|to)\s*" + NUMBER_UNIT)
RANGE = re.compile(r"^\s*(?:تا|الی|و)\s*(" + NUMBER + r")(?![\w.])")
NEGATED = re.compile(r"^\s*(?:نیست|نبود|نمی خواهم|نمی شود|نباشد|نه)(?!\w)")
CORRECTED = re.compile(r"^\s*[,،]?\s*(?:نه|بلکه)\s*" + NUMBER_UNIT)


def mention_spans(text, fields):
    matches = []
    for key, spec in fields.items():
        terms = spec[0].split("|") + list(FIELD_ALIAS_ADDITIONS.get(key, ()))
        for term in terms:
            for m in re.finditer(r"(?<!\w)" + re.escape(term) + r"(?!\w)", text):
                matches.append((m.start(), m.end(), key))
    for term in EXCLUDED_VARIABLES:
        for m in re.finditer(r"(?<!\w)" + re.escape(term) + r"(?!\w)", text):
            matches.append((m.start(), m.end(), None))
    selected = []
    for candidate in sorted(matches, key=lambda x: (-(x[1]-x[0]), x[0], x[2] is not None)):
        if not any(candidate[0] < old[1] and candidate[1] > old[0] for old in selected):
            selected.append(candidate)
    return sorted(selected)


def unit_kind(unit):
    if not unit:
        return None
    if unit in ("درصد", "٪", "%"):
        return "percent"
    if unit == "واحد درصد":
        return "percentage_point"
    if unit.startswith(("درجه", "°")):
        return "temperature"
    if unit == "ppm":
        return "co2"
    if unit in ("لوکس", "lux"):
        return "lux"
    if unit == "ppfd" or unit.startswith(("میکرو", "µmol", "μmol", "umol")):
        return "ppfd"
    return "unsupported"


def accepts_unit(key, unit, relative):
    kind = unit_kind(unit)
    if kind is None:
        return True
    if kind == "percent" and relative:
        return True
    allowed = {
        "air_temp_c": {"temperature"}, "leaf_temp_c": {"temperature"},
        "rootzone_temp_c": {"temperature"}, "rh_percent": {"percent", "percentage_point"},
        "co2_ppm": {"co2"}, "ppfd_umol_m2_s": {"ppfd"},
        "outside_temp_c": {"temperature"}, "outside_rh_percent": {"percent"},
        "rootzone_vwc_percent": {"percent"}, "illuminance_lux": {"lux"},
    }
    return kind in allowed.get(key, set())


def parse_changes(text, fields, previous, original):
    """Return bounded overrides or a focused clarification; never mutate state."""
    text = text.replace("−", "-")
    mentions = mention_spans(text, fields)
    changes, trace, errors = {}, [], []
    def error(key, reason, message):
        errors.append({"field": key, "reason": reason, "message_fa": message})
    for i, (start, end, key) in enumerate(mentions):
        if key is None:
            continue
        _, low, high, label, default_unit = fields[key]
        boundary = mentions[i+1][0] if i+1 < len(mentions) else len(text)
        tail = text[end:boundary].strip()
        # A separate question is not an implicit continuation of the number.
        tail = re.split(r"[؛;؟?!\n]", tail, maxsplit=1)[0].strip()
        prefix = text[max(0, start-28):start]
        # Contextual leading «کاهش دمای هوا ...» or «دمای هوا ... کاهش».
        leading = re.search(r"(?<!\w)(" + DIRECTION + r")\s*(?:دادن|دادن به|دادن مقدار)?\s*$", prefix)
        if re.search(r"(?:بدون|به جز|غیر از|بررسی نکن)\s*$", prefix):
            continue
        connector = CONNECTOR.match(tail).group()
        rest = tail[len(connector):]
        explicit_target = bool(re.search(r"(?<!\w)(?:به|تا|روی|to)(?!\w)", connector))
        direct = re.match(r"^(" + DIRECTION + r")(?!\w)\s*(?:به میزان|به مقدار|به اندازه)?\s*", rest)
        if direct:
            relative_connector = rest[direct.end():]
            target = re.match(r"^(?:به|تا|to)\s+", relative_connector)
            if target:
                explicit_target = True
                relative_connector = relative_connector[target.end():]
            rest = relative_connector
        value_match = VALUE.match(rest)
        if not value_match:
            continue
        number = float(value_match.group(1))
        unit = value_match.group(2)
        after = rest[value_match.end():]
        direction = re.match(r"^\s*(" + DIRECTION + r")(?!\w)", after)
        corrected = CORRECTED.match(after)
        transition = TRANSITION.match(after)
        relative = bool(direction or direct or leading) and not explicit_target and transition is None and corrected is None
        expression = "relative" if relative else "absolute"
        if corrected:
            number = float(corrected.group(1))
            unit = corrected.group(2) or unit
            expression = "correction"
        elif transition:
            number = float(transition.group(1))
            unit = transition.group(2) or unit
            expression = "transition"
        elif NEGATED.match(after):
            error(key, "negated_value", f"مقدار موردنظر برای {label} را مشخص کن؛ عدد نفی‌شده را اعمال نمی‌کنم.")
            continue
        elif RANGE.match(after):
            error(key, "multiple_values", f"برای {label} دو مقدار گفته شد. قصد مقایسه دو سناریو را داری یا یک مقدار نهایی؟")
            continue
        if not isfinite(number):
            error(key, "nonfinite", f"برای {label} یک عدد معتبر وارد کن.")
            continue
        if unit_kind(unit) == "lux" and key == "ppfd_umol_m2_s":
            error(key, "light_unit", "لوکس و PPFD یکسان نیستند. PPFD را بنویس یا طیف نور را مشخص کن.")
            continue
        if not accepts_unit(key, unit, relative):
            error(key, "unit_mismatch", f"واحد {label} را مشخص کن؛ در این پرسش واحد معمول {default_unit} است.")
            continue
        base = None
        if relative:
            sign_word = (direction or direct or leading).group(1).replace(" ", "")
            base = previous.get(key, original.get(key))
            if type(base) not in (int,float) or not isfinite(base):
                error(key, "missing_baseline", f"مقدار اولیه {label} چند {default_unit} است؟")
                continue
            if number < 0:
                error(key, "double_direction", f"برای تغییر {label} مقدار مثبت و جهت افزایش یا کاهش را جداگانه بگو.")
                continue
            if unit_kind(unit) == "percent":
                if key == "rh_percent":
                    error(key, "relative_humidity_unit", "منظورت تغییر درصدی رطوبت است یا تغییر به اندازه چند واحد درصد؟")
                    continue
                if key.endswith("_temp_c"):
                    error(key, "relative_temperature_unit", "برای تغییر دما مقدار اختلاف بر حسب درجه را بگو؛ درصد دما به مقیاس دما وابسته است.")
                    continue
                number = base * number/100
            number = base + (-number if sign_word in DIR_NEGATIVE else number)
        if not low <= number <= high:
            error(key, "out_of_range", f"مقدار {label} باید بین {low:g} و {high:g} {default_unit} باشد.")
            continue
        if key in changes and changes[key] != number:
            error(key, "conflicting_values", f"برای {label} دو مقدار متفاوت داده شد. کدام را مبنا قرار بدهم؟")
            continue
        changes[key] = number
        trace.append({"field": key, "value": number, "mode": expression,
                      "base": base, "source": "current_user_utterance",
                      "unit": default_unit, "span": [start, end]})
    return {"changes": changes, "trace": trace, "errors": errors,
            "applied": bool(changes) and not errors}
