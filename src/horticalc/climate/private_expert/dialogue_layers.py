"""Conservative Persian conversational preprocessing and dialogue controls.
No scientific values are inferred by this layer; the existing expert owns analysis.
"""
import re
import unicodedata

_ALIASES = {
    'میخوام': 'می خواهم', 'میخام': 'می خواهم', 'میشه': 'می شود',
    'میتونی': 'می توانی', 'میتونم': 'می توانم', 'چجوری': 'چگونه',
    'چطوری': 'چگونه', 'واسه': 'برای', 'بخاطر': 'به خاطر',
    'دماش': 'دمای آن', 'رطوبتش': 'رطوبت آن', 'برگاش': 'برگ های آن',
    'گلخونه': 'گلخانه', 'گوجه فرنگیم': 'گوجه فرنگی من',
    'فلفلام': 'فلفل های من', 'وی پی دی': 'vpd', 'دی ال آی': 'dli',
    'پی پی اف دی': 'ppfd', 'سی او دو': 'co2', 'سی او تو': 'co2',
    'پی اچ': 'ph', 'ای سی': 'ec', 'کیلو پاسکال': 'کیلوپاسکال',
    'سانتی گراد': 'سانتیگراد', 'نقطه ی شبنم': 'نقطه شبنم',
    'چقدره': 'چقدر است', 'چیکار': 'چه کار', 'نمیدونم': 'نمی دانم',
    'نمیخوام': 'نمی خواهم', 'نباشه': 'نباشد', 'باشه': 'باشد',
    'بشه': 'بشود', 'بگم': 'بگویم', 'بهم': 'به من',
}
_PATTERN = re.compile(r'(?<!\w)(?:' + '|'.join(map(re.escape, sorted(_ALIASES, key=len, reverse=True))) + r')(?!\w)')

def prepare_utterance(question):
    text = unicodedata.normalize('NFKC', question).translate(str.maketrans('يك','یک'))
    text = re.sub(r'[\u200e\u200f\u202a-\u202e\u2066-\u2069]', '', text)
    text = text.replace('\u200c', ' ')
    changes = []
    def replace(match):
        source = match.group()
        changes.append({'original': source, 'normalized': _ALIASES[source]})
        return _ALIASES[source]
    text = _PATTERN.sub(replace, text)
    text = re.sub(r'(?<!\w)(?:اِ+|اِم+|اوم+)(?!\w)', '', text)
    text = re.sub(r'[ \t]+', ' ', text).strip()
    return text or question, {'version': 'CL171.8', 'substitutions': changes, 'original': question, 'normalized': text or question}


def dialogue_control(question, state, plan, reference):
    """Handle only unambiguous standalone conversation acts, without fabricating evidence."""
    text = re.sub(r'[.!؟?،؛\s]+', ' ', question).strip().lower()
    turns = state.get('turns', [])
    last = next((t for t in reversed(turns) if t.get('intent') not in ('dialogue_control',) and isinstance(t.get('answer_fa'), str)), None)
    if text in {'سلام', 'سلام خوبی', 'درود', 'سلام وقت بخیر', 'صبح بخیر', 'عصر بخیر'}:
        answer = 'سلام. درباره اقلیم گلخانه، وضعیت گیاه یا مدیریت شرایط محیطی چه سؤالی دارید؟'
    elif text in {'ممنون', 'متشکرم', 'مرسی', 'خیلی ممنون', 'سپاس', 'دستت درد نکند'}:
        answer = 'خواهش می‌کنم. اگر سؤال دیگری درباره همین موضوع دارید، ادامه می‌دهیم.'
    elif text in {'صبر کن', 'فعلا صبر کن', 'ادامه نده', 'توقف'}:
        answer = 'باشه. هر زمان خواستید ادامه می‌دهیم.'
    elif text in {'دوباره بگو', 'تکرار کن', 'جواب قبلی را تکرار کن', 'پاسخ قبلی'}:
        answer = last['answer_fa'] if last else 'هنوز پاسخ قبلی در این گفتگو ثبت نشده است.'
    elif text in {'چه کار می توانی بکنی', 'چه قابلیت هایی داری', 'راهنما', 'چه کار می کنی'}:
        answer = 'می‌توانم درباره دما، رطوبت، VPD، نور، فتوسنتز، تعرق و شرایط ریشه توضیح بدهم، داده‌های ثبت‌شده را تحلیل کنم و راهکار مدیریتی ارائه دهم. برای شروع، موضوع یا مشکل گلخانه را بیان کنید.'
    else:
        return None
    response = {'answer_fa': answer, 'answer_speech_fa': answer, 'intent': 'dialogue_control', 'topics': [], 'automatic_execution': False, 'actuator_commands': [], 'conversation_plan': plan, 'reference_profile': reference}
    state['turns'] = (turns + [{'question': question, 'answer_fa': answer, 'intent': 'dialogue_control', 'topics': []}])[-24:]
    return {'response': response, 'session': state, 'automatic_execution': False, 'actuator_commands': []}
