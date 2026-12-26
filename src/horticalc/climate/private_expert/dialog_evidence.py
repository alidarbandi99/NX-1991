"""Resolve requested quantities against typed snapshots without reusing report prose."""
import re
from decimal import Decimal
from .turn_language import canonical, FIELDS, AIR, RH, LEAF, ROOT, mention_spans

DERIVED = {
    'air_vpd_kpa':('VPD هوا','کیلوپاسکال',3),
    'leaf_vpd_kpa':('VPD برگ','کیلوپاسکال',3),
    'dewpoint_c':('نقطه شبنم','درجه',2),
    'leaf_dewpoint_margin_c':('فاصلهٔ برگ تا نقطه شبنم','درجه',2),
}
def requested(text):
    result=[]
    if re.search(r'vpd|وی پی دی|کسری فشار|کمبود فشار بخار',text):
        air='هوا' in text
        leaf='برگ' in text
        if air or not leaf:
            result.append('air_vpd_kpa')
        if leaf or not air:
            result.append('leaf_vpd_kpa')
    if 'نقطه شبنم' in text:
        result.append('leaf_dewpoint_margin_c' if re.search('فاصله|حاشیه|اختلاف',text) else 'dewpoint_c')
    if not result:
        result=[k for _,_,k in mention_spans(text,FIELDS) if k]
    return list(dict.fromkeys(result))

def pretty(k,v):
    if k in DERIVED:
        label,unit,places=DERIVED[k]
        return f'{label} {v:.{places}f} {unit}'
    unit=FIELDS[k][4].replace('°C','درجه').replace('٪','درصد')
    return f'{FIELDS[k][3]} {v:g} {unit}'

def focus_lines(f,values,physics,memory):
    text=f['text']
    if f['observed'] or f['scenario'] or f['fresh'] or re.search(
            'چرا|اثر|تاثیر|خطر|تشکیل|توصیه|علت|احتمال|مناسب|کاری|راهکار|خیس|تعریف|یعنی|تحلیل|چطور',text):
        return []
    if not re.search(r'چند|عدد|مقدار|بگو|حساب|محاسبه|چقد|بود|قبلی|واقعی|اندازه|مقایسه',text):
        return []
    keys=requested(text)
    if not keys and memory.get('focus') and 'واقعی' not in text:
        keys=[memory['focus']]
    if not keys:
        return []
    current={**values,**physics}
    output=[]
    past=memory.get('previous',{})
    for k in keys:
        if k not in current or current[k] is None:
            required=[AIR,RH] if k in DERIVED else [k]
            if k in ('leaf_vpd_kpa','leaf_dewpoint_margin_c'):
                required.append(LEAF)
            missing=[FIELDS[key][3] for key in required if key not in values]
            output.append((' و '.join(missing)+' را ندارم.') if missing else
                          DERIVED[k][0]+' در این شرایط مقدار متناهی ندارد.')
        elif k in past and re.search(r'قبلی|مقایسه|تغییر|قبلش',text):
            output.append(pretty(k,past[k])+' بود. اکنون '+pretty(k,current[k])+' است.')
        else:
            output.append(pretty(k,current[k])+' است.')
    return output

def quantities(text):
    text=canonical(text)
    # List markers are formatting. Compare numerical values independently of
    # trailing zeroes, bidi isolation or the decimal separator used by speech.
    text=re.sub(r'(?:^|\s)[1-9][.)](?=\s)',' ',text)
    return {Decimal(x) for x in re.findall(r'(?<![a-zA-Z\d.])[+-]?\d+(?:\.\d+)?',text)}

def valid_generation(answer,lines,physical,scenario):
    if not answer:
        return False
    derived={k:v for k,v in physical.items() if k in DERIVED and v is not None}
    if not quantities(answer)<=quantities(' '.join(lines)):
        return False
    if scenario and re.search(r'اندازه گیری شد|ثبت قطعی|مشاهده شد',canonical(answer)):
        return False
    # Reject swapped air/leaf and dew-point values even if both numbers occur
    # elsewhere in the source snapshot.
    text=canonical(answer)
    for k,v in derived.items():
        name,_,digits=DERIVED[k]
        if k=='leaf_dewpoint_margin_c':
            continue
        for match in re.finditer(re.escape(name.lower())+r'\s*(?:برابر با|برابر|است|[:=])?\s*([+-]?\d+(?:\.\d+)?)',text):
            if Decimal(match[1])!=Decimal(f'{v:.{digits}f}'):
                return False
    return True
