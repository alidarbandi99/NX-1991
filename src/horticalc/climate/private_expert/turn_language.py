"""Climate discourse frames. Only user assertions may supply observations."""
import re
from difflib import get_close_matches
from .scientific_dialogue import normalize, context_extract_crops
from .dialogue_quantities import (normalize_spoken_quantities, normalize_bare_quantity,
                                 parse_changes, mention_spans)
from .scenario_review import QUESTION_FIELDS

AIR, RH, LEAF, ROOT = 'air_temp_c','rh_percent','leaf_temp_c','rootzone_temp_c'
FIELDS = {
    **QUESTION_FIELDS,
    'rootzone_vwc_percent': ('رطوبت حجمی بستر|رطوبت حجمی خاک|vwc',0,100,'رطوبت حجمی بستر','٪'),
    'outside_temp_c': ('دمای هوای بیرون|دمای خارج گلخانه',-40,70,'دمای بیرون','°C'),
    'outside_rh_percent': ('رطوبت هوای بیرون|رطوبت خارج گلخانه',0,100,'رطوبت بیرون','٪'),
    'illuminance_lux': ('روشنایی داخل|روشنایی',0,300000,'روشنایی','لوکس'),
    'fruit_count': ('تعداد میوه|تعداد میوه ها',0,100000,'تعداد میوه','عدد'),
    'plant_age_days': ('سن گیاه|سن بوته',0,100000,'سن گیاه','روز'),
}
DOMAIN = {AIR:'temperature',RH:'humidity',LEAF:'temperature',ROOT:'root',
          'rootzone_vwc_percent':'root','co2_ppm':'co2','ppfd_umol_m2_s':'light',
          'illuminance_lux':'light','outside_temp_c':'ventilation','outside_rh_percent':'ventilation',
          'fruit_count':'growth','plant_age_days':'growth'}
TERMS = {
    'vpd':r'vpd|وی پی دی|کسری فشار|کمبود فشار بخار',
    'condensation':r'شبنم|میعان|چگالش|عرق (?:کرد|می)|خیسی برگ|برگ.{0,12}خیس',
    'growth':r'رشد|میوه|رویشی|زایشی|برگ.{0,15}(?:ریز|کوچ|جوان)|سرشاخه|گل دهی',
    'carbon':r'کربن|مخزن|قند|نشاسته|آسیمیلاسیون',
    'photosynthesis':r'فتوسنتز|جذب کربن|کربن گیری',
    'root':r'ریشه|بستر|زهکش|آبیاری|جذب آب',
    'stress':r'تنش|پژمرد|شل شد|افتاد|سوختگی|ریزش',
    'calcium':r'کلسیم|گلگاه',
    'light':r'نور|تابش|dli|روشنایی|لوکس|ppfd',
    'ventilation':r'تهویه|پنجره|هواکش|فن\b',
    'stomata':r'روزنه',
    'transpiration':r'تعرق|تبخیر|از دست دادن آب',
    'energy':r'تراز انرژی|تعادل انرژی|سرمایش|گرمایش|بخاری',
    'disease':r'بیماری|قارچ|کپک',
    'trend':r'روند|تاریخچه|روزهای گذشته',
    'options':r'راهکار|چه کار|چیکار|پیشنهاد|اقدام|چطور تنظیم',
    'uncertainty':r'عدم قطعیت|خطای حسگر|دقت سنسور',
    'projection':r'پیش بینی|پیشبینی',
    'calibration':r'کالیبر|واسنجی',
}
SYMPTOMS = {
    'load':r'(?:بار|تعداد)\s*(?:میوه)?(?: ها)?(?:ی)?\s*(?:خیلی )?(?:زیاد|بالا|سنگین)|میوه (?:خیلی )?زیاد|پربار',
    'small':r'(?:برگ|سرشاخه).{0,26}(?:کوچ|ریز شد|ریز ماند|ریز هست)',
    'slow':r'رشد.{0,18}(?:کم|کاهش|متوقف|کند|ضعیف|افت)|توقف رشد',
    'wilt':r'پژمرد|برگ.{0,15}(?:شل|افتاد)',
}
VOCAB = 'رطوبت فتوسنتز گلخانه شبنم میعان تهویه روزنه تعرق ریشه فلفل دمای'.split()
def repair(m):
    word=m[0]
    if word in VOCAB or len(word)>9:
        return word
    choices=get_close_matches(word,VOCAB,n=2,cutoff=.79)
    if not choices and len(word)>5:
        choices=get_close_matches(word,VOCAB,n=2,cutoff=.72)
    return choices[0] if len(choices)==1 and word[0]==choices[0][0] else word

def canonical(raw):
    t=normalize(raw)
    # Keep correction scope local to the mentioned variable; never apply the
    # rejected number when a self-repair follows it.
    t=re.sub(r'(?<!\w)(?:نه\s+)?[-+]?\d+(?:\.\d+)?\s*(?:درجه|درصد|٪|%)?\s*'
             r'(?:نیست|نبود|گفتم اشتباه (?:شد|بود)|نه بلکه)\s*[,،]?\s*'
             r'(?:درستش |منظورم |بلکه )?(?=[-+]?\d)', 'اصلاح ',t)
    t=re.sub(r'(?<!\w)(?:اشتباه گفتم|اصلاح می کنم|درستش|منظورم|اصلاح)\s*[,،]?\s*(?=[-+]?\d)', '',t)
    t=re.sub(r'(?<!\w)(برگ|ریشه|هوا)(?=\s+(?:به |روی )?[-+]?\d+(?:\.\d+)?\s*(?:درجه|بشود|باشد|و |است|برسه|$))',
             lambda m:m[0] if t[:m.start()].endswith(('دمای ','دما ','vpd ','محیط ','سطح ','رطوبت ')) else 'دمای '+m[0],t)
    for pattern, replacement in (
        (r'(?<=\d)/(?=\d)', '.'),
        (r'دمای? (?:محیط |ناحیه |اطراف |محل )?(?:ریشه|خاک|بستر)(?: ام|م)?','دمای ریشه'),
        (r'دمای? (?:سطح )?برگ(?: ها|ها)?(?:م)?','دمای برگ'),
        (r'دمای? (?:هوای )?(?:داخل )?گلخانه|دمای? هوا(?:م)?','دمای هوا'),
        (r'دمای بیرون|دمای خارج\b(?! گلخانه)','دمای هوای بیرون'),
        (r'رطوبت (?:نسبی )?بیرون','رطوبت هوای بیرون'),
        (r'رطوبتم|رطوبت (?:نسبی )?(?:داخل )?گلخانه','رطوبت'),
        (r'درصده\b','درصد'),(r'درجه س?ت\b|درجه ست\b','درجه است'),
        (r'(?<!\w)(?:بره|برود|میره|برسه|ببرمش|می رسد|بذارم|بگذارم|بشه|بشود) (?=روی |به |\d)',''),
        (r'(?<!\w)(?:من|الان|فعلا|حدود|تقریبا|هم|داره|هستش) (?=[\d-])',''),
        (r'(?:شدت )?نور(?=.{0,14}(?:لوکس|lux))','روشنایی'),
        (r'(?<=\d)ه\b',''),(r'(?<=\d)\.(?!\d)',' '),
    ):
        t=re.sub(pattern,replacement,t)
    t=re.sub(r'[\u0621-\u06cc]{4,}',repair,t)
    return normalize_bare_quantity(normalize_spoken_quantities(t)).strip()

def frame(raw, memory, base):
    text=canonical(raw)
    crops=context_extract_crops(text)
    topics=[k for k,p in TERMS.items() if re.search(p,text)]
    symptoms=dict(memory.get('symptoms',{}))
    fresh=[]
    for name,p in SYMPTOMS.items():
        match=re.search(p,text)
        if match:
            fresh.append(name)
            if re.match(r'.{0,9}(?:نیست|ندار|نشد|برطرف)',text[match.end():]):
                symptoms.pop(name,None)
            else:
                symptoms[name]=True
    actual=bool(re.search(r'اشتباه|اصلاح|منظورم|نیست',normalize(raw)) or re.search(r'واقعی|اندازه گرفتم|ثبت کن|اصلاح|اشتباه|در حقیقت|برگرد|فرض نیست',text))
    conditional=r'(?<!\w)(?:اگر|فرض کن|فرض کنیم|فرضی|چنانچه|در صورتی که|سناریو|اگه)(?!\w)'
    branch=memory.get('scenario',{})
    continuation=bool(branch and not actual and re.search(r'همان فرض|همون فرض|اون حالت|همان حالت|آن حالت|همین حالت|در ادامه|سناریوی قبلی|علاوه بر|همزمان|هم زمان',text))
    observed,scenario={},dict(branch) if continuation else {}
    errors=[]
    last=memory.get('focus')
    hypothetical=continuation
    # A connector can move the rest of a compound utterance into a new scope.
    for clause in re.split(r'(?='+conditional+r')|[؛؟!\n]|(?=ولی الان|اما الان|در واقع )',text):
        if not clause.strip():
            continue
        if re.search(conditional,clause) or re.search(r'برسه|برود روی|ببرم|بشود (?:چه|چی)|بشه چی',clause):
            hypothetical=True
        elif re.search(r'ولی الان|اما الان|در واقع ',clause):
            hypothetical=False
        spans=mention_spans(clause,FIELDS)
        for _,_,key in spans:
            if key:
                topics.append(DOMAIN[key])
        if not spans and re.search(r'\d',clause):
            if re.search(r'\d\s*(?:درصد|٪|%)',clause) and last not in (RH,'rootzone_vwc_percent','outside_rh_percent'):
                last=RH
            elif re.search(r'\d\s*ppm',clause):
                last='co2_ppm'
            elif re.search(r'\d\s*درجه',clause) and last not in (LEAF,ROOT,AIR,'outside_temp_c'):
                candidates=[k for k in (LEAF,ROOT,AIR) if k in base]
                if len(candidates)==1:
                    last=candidates[0]
                elif len(candidates)>1 and re.fullmatch(r'(?:اگر )?[-+]?\d+(?:\.\d+)? درجه.*',clause.strip()):
                    errors.append('منظورت کدام دماست؟ '+'، '.join(FIELDS[k][3] for k in candidates))
                    continue
        if not spans and last in FIELDS:
            bare=re.fullmatch(r'\s*(?:(?:حالا|نه|منظورم|اشتباه گفتم|اصلاح|اگر|پس|اون رو|اونو|بکنش|به|روی|شد|همون|،)\s*)*([-+]?\d+(?:\.\d+)?(?:\s*(?:درجه|درصد|٪|%|ppm|واحد درصد))?(?:\s*(?:کمتر|بیشتر|بالاتر|پایین تر|کم|زیاد))?)(?:\s*(?:بشود|است|چی|کن|بود|باشه|درسته|چی میشه))*\s*',clause)
            if bare:
                clause=FIELDS[last][0].split('|')[0]+' '+bare[1]
        previous={**base,**observed,**(scenario if hypothetical else {})}
        parsed=parse_changes(clause,FIELDS,previous,previous)
        errors.extend(e['message_fa'] for e in parsed['errors'])
        for key,value in parsed['changes'].items():
            if key in ('fruit_count','plant_age_days') and not value.is_integer():
                errors.append('تعداد و سن را با عدد صحیح بگو.')
                continue
            target=scenario if hypothetical else observed
            target[key]=int(value) if key in ('fruit_count','plant_age_days') else value
            last=key
            topics.append(DOMAIN[key])
    if not observed and not scenario and not actual and branch and re.search(r'اون وقت|چرا|همون سناریو|در این حالت|چه اثری|پس چی',text) and not fresh:
        scenario=dict(branch)
    if not observed and not scenario and not errors and re.search(r'اشتباه|اصلاح',normalize(raw)) and re.search(r'\d',text):
        errors.append('مقدار اصلاح‌شده را همراه با نام کمیت و واحد بگو.')
    if not topics and re.search(r'قبلی|چرا|دوباره|همون|بیشتر|ادامه|اون|توضیح|چطور|حالا|نتیجه|پس چی',text):
        topics.extend(memory.get('topics',[]))
    return dict(text=text,crops=crops,topics=list(dict.fromkeys(topics)),observed=observed,
                scenario=scenario,focus=last,errors=errors,symptoms=symptoms,fresh=fresh,actual=actual)
