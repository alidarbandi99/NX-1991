// Climate-owned, explicit voice actions. Browser support and installed voices vary.
export function mountClimateVoice({question, status, locale, onBusy}) {
  const Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
  const synth=globalThis.speechSynthesis;
  let recognition=null, generation=0, utterance=null;
  const fa=()=>locale()==='fa';
  const lang=()=>({fa:'fa-IR',en:'en-US',de:'de-DE',nl:'nl-NL',es:'es-ES',zh:'zh-CN'}[locale()]||'fa-IR');
  const say=(persian,english)=>{status.textContent=fa()?persian:english;};
  const mic=document.createElement('button');mic.type='button';mic.className='btn btn--outline';
  const stop=document.createElement('button');stop.type='button';stop.className='btn btn--outline';
  function localize(){mic.textContent=fa()?'گفتار':'Dictate';stop.textContent=fa()?'قطع صدا':'Stop voice';mic.setAttribute('aria-label',mic.textContent);stop.setAttribute('aria-label',stop.textContent);}
  function cancel(){generation++;if(recognition){try{recognition.abort();}catch{} recognition=null;}if(utterance){synth?.cancel();utterance=null;}onBusy?.(false);mic.setAttribute('aria-pressed','false');}
  mic.onclick=()=>{
    if(question.readOnly)return;
    if(recognition){cancel();return;}
    if(!Recognition){say('تشخیص گفتار در این محیط در دسترس نیست؛ از میکروفون صفحه‌کلید استفاده کنید.','Speech recognition unavailable; use keyboard dictation.');return;}
    cancel();const token=generation;const base=question.value;let final='';
    const r=recognition=new Recognition();r.lang=lang();r.interimResults=true;r.continuous=false;
    r.onresult=e=>{if(token!==generation)return;let interim='';final='';for(let i=0;i<e.results.length;i++){const value=e.results[i][0]?.transcript||'';if(e.results[i].isFinal)final+=value+' ';else interim+=value+' ';}question.value=[base,final,interim].filter(Boolean).join(' ').trim().slice(0,question.maxLength);};
    r.onerror=()=>{if(token===generation){say('تشخیص گفتار ناموفق بود؛ مجوز میکروفون یا سرویس گفتار را بررسی کنید.','Speech recognition failed; check microphone permission or speech service.');cancel();}};
    r.onend=()=>{if(token===generation){recognition=null;mic.setAttribute('aria-pressed','false');onBusy?.(false);}};
    try{r.start();mic.setAttribute('aria-pressed','true');onBusy?.(true);say('در حال شنیدن… متن را پیش از ارسال بررسی کنید.','Listening… review the text before sending.');}catch{cancel();say('شروع گفتار ممکن نیست.','Unable to start dictation.');}
  };
  stop.onclick=cancel;
  function speak(text){cancel();if(!synth||!globalThis.SpeechSynthesisUtterance){say('پخش گفتار در این محیط در دسترس نیست.','Speech playback unavailable.');return;}const voices=synth.getVoices();const voice=voices.find(v=>v.lang.toLowerCase()===lang().toLowerCase())||voices.find(v=>v.lang.toLowerCase().startsWith(locale().toLowerCase()));if(!voice){say('صدای مناسب این زبان پیدا نشد؛ بسته گفتار دستگاه را بررسی کنید.','No matching voice found; check device speech settings.');return;}const u=utterance=new SpeechSynthesisUtterance(text);u.lang=lang();u.voice=voice;u.rate=0.95;u.onend=()=>{if(utterance===u)utterance=null;};u.onerror=()=>{if(utterance===u){utterance=null;say('پخش گفتار ناموفق بود.','Speech playback failed.');}};synth.speak(u);}
  function playback(text){const b=document.createElement('button');b.type='button';b.className='btn btn--outline';b.textContent=fa()?'خواندن پاسخ':'Read answer';b.onclick=()=>speak(text);return b;}
  localize();return {mic,stop,cancel,localize,playback};
}
