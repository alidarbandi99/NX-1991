"""Shared reference intervals and classification for soil and irrigation reports."""
import json
from pathlib import Path
BANK=json.loads(Path(__file__).with_name("soil_threshold_bank.json").read_text(encoding="utf-8"))
LABEL={"low":"کمتر از حد بحرانی/مرجع","marginal":"مرزی","medium":"متوسط","adequate":"در بازه کفایت","at_or_above_critical":"در حد یا بالاتر از حد بحرانی کمبود (حد بالای کفایت تعیین نشده)","high":"بالا / بیشبود نسبت به مرجع","excessive":"بیشبود شدید نسبت به مرجع","environmental_risk":"بیشبود و عبور از آستانه خطر زیست‌محیطی","none":"بدون محدودیت در این راهنما","moderate":"محدودیت خفیف تا متوسط","severe":"محدودیت شدید","restriction":"دارای محدودیت","fresh":"شیرین","slightly_saline":"کمی شور تا مرزی","brackish":"لب‌شور","saline":"شور","very_saline":"بسیار شور","hyper_saline":"فوق شور"}
LABEL["very_low"]="خیلی پایین"
LABEL.update({"rsc_low":"پایین‌تر از حد هشدار RSC","rsc_marginal":"مرزی؛ نیازمند بررسی","rsc_high":"خطر بالای کربنات باقیمانده"})
LABEL.update({"response_unlikely":"احتمال پاسخ به کود کم","below_risk_screen":"زیر یا برابر حد هشدار؛ ایمنی قطعی نیست","possible_toxicity":"خطر احتمالی سمیت","above_sufficiency":"بالاتر از دامنه کفایت","above_published_range":"بالاتر از دامنه منتشرشده"})
LABEL.update({"very_high":"خیلی زیاد","acidic":"اسیدی","slightly_alkaline":"کمی قلیایی؛ در بازه مطلوب","alkaline":"قلیایی","lime_low":"آهک کم","lime_medium":"آهک متوسط","lime_high":"آهکی","non_saline":"غیرشور","slight_salinity":"اندکی شور","moderate_salinity":"شور متوسط","strong_salinity":"شور شدید","extreme_salinity":"بسیار شور"})
def classify(value,bands):
    for b in bands:
        if b["max"] is None or value<b["max"] or (b["inclusive"] and value==b["max"]):return b["status"]
    raise ValueError("Invalid bands")
def band_text(bands):
    out=[];lower=None;prev_inclusive=False
    for b in bands:
        hi=b["max"]
        l="" if lower is None else ("بیشتر از " if prev_inclusive else "از ")+f"{lower:g}"
        h="" if hi is None else ("تا و شامل " if b["inclusive"] else "کمتر از ")+f"{hi:g}"
        out.append(" ".join(x for x in (l,h) if x)+" : "+LABEL[b["status"]])
        lower=hi;prev_inclusive=b["inclusive"]
    return "؛ ".join(out)
