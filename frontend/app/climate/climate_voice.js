// Climate-owned voice controls. User initiates dictation and playback; never auto-send.
export function mountClimateVoice({question, status, locale, onBusy}) {
  const Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
  const synth=globalThis.speechSynthesis;
  let recognition=null, generation=0, utterance=null, draft=null, queue=[];
  const fa=()=>locale()==='fa';
  const lang=()=>({fa:'fa-IR',en:'en-US',de:'de-DE',nl:'nl-NL',es:'es-ES',zh:'zh-CN'}[locale()]||'fa-IR');
  const say=(persian,english)=>{status.textContent=fa()?persian:english;};
  const mic=document.createElement('button');mic.type='button';mic.className='btn btn--outline';
  const stop=document.createElement('button');stop.type='button';stop.className='btn btn--outline';
  function localize(){mic.textContent=fa()?'گفتار':'Dictate';stop.textContent=fa()?'قطع صدا':'Stop voice';mic.setAttribute('aria-label',mic.textContent);stop.setAttribute('aria-label',stop.textContent);}
  function renderDictation(includeInterim){
    if(!draft||question.value!==draft.rendered)return;
    const spoken=[draft.final,includeInterim?draft.interim:""].filter(Boolean).join(" ").trim();
    const left=draft.before, right=draft.after;
    const gapBefore=spoken&&left&&!/\s$/.test(left)?" ":"";
    const gapAfter=spoken&&right&&!/^\s/.test(right)?" ":"";
    const result=spoken?left+gapBefore+spoken+gapAfter+right:left+draft.selected+right;
    // Do not lose manually typed text to the input length limit.
    if(question.maxLength>=0&&result.length>question.maxLength)return;
    question.value=draft.rendered=result;
    const cursor=left.length+gapBefore.length+spoken.length;
    try{question.setSelectionRange(cursor,cursor);}catch{}
  }
  function finishDraft(){renderDictation(false);}
  function cancel(){
    generation++;
    finishDraft();draft=null;
    if(recognition){const r=recognition;recognition=null;try{r.abort();}catch{}}
    queue=[];
    if(utterance){utterance=null;synth?.cancel();}
    onBusy?.(false);mic.setAttribute('aria-pressed','false');
  }
  // Manual edits take precedence over intermediate recognition hypotheses.
  question.addEventListener("input",()=>{if(recognition&&draft&&question.value!==draft.rendered)cancel();});
  mic.onclick=()=>{
    if(question.readOnly)return;
    if(recognition){cancel();return;}
    if(!Recognition){say('تشخیص گفتار در این محیط در دسترس نیست؛ از میکروفون صفحه‌کلید استفاده کنید.','Speech recognition unavailable; use keyboard dictation.');return;}
    cancel();const token=generation;
    const at=question.selectionStart??question.value.length,end=question.selectionEnd??at;
    draft={before:question.value.slice(0,at),selected:question.value.slice(at,end),after:question.value.slice(end),rendered:question.value,final:"",interim:""};
    const r=recognition=new Recognition();r.lang=lang();r.interimResults=true;r.continuous=true;r.maxAlternatives=1;
    r.onresult=e=>{
      if(token!==generation||!draft)return;
      if(question.value!==draft.rendered){cancel();return;}
      const final=[],interim=[];
      for(let i=0;i<e.results.length;i++){
        const value=e.results[i][0]?.transcript?.trim();
        if(value)(e.results[i].isFinal?final:interim).push(value);
      }
      draft.final=final.join(" ");draft.interim=interim.join(" ");
      renderDictation(true);
    };
    r.onerror=e=>{
      if(token!==generation)return;
      cancel();
      if(e.error!=="aborted")say('تشخیص گفتار متوقف شد. متن ثبت‌شده باقی مانده است.','Dictation stopped. Confirmed text was retained.');
    };
    r.onend=()=>{if(token===generation){finishDraft();draft=null;recognition=null;mic.setAttribute('aria-pressed','false');onBusy?.(false);say('متن را بررسی و سپس ارسال کنید.','Review the text before sending.');}};
    try{r.start();mic.setAttribute('aria-pressed','true');onBusy?.(true);say('در حال شنیدن… برای پایان گفتار دکمه قطع صدا را بزنید.','Listening… use Stop voice to finish.');}
    catch{cancel();say('شروع گفتار ممکن نیست.','Unable to start dictation.');}
  };
  stop.onclick=cancel;
  function segments(text){
    const value=String(text??"").trim();
    // Segment TTS at sentence/paragraph boundaries without changing numbers.
    const parts=value.match(/[^\n؟?!]+[؟?!]*|[؟?!]+/gu)||[];
    return parts.flatMap(part=>{
      const words=part.trim().split(/\s+/u),chunks=[];let current="";
      for(const word of words){
        if(!word)continue;
        if(current&&current.length+word.length>420){chunks.push(current);current="";}
        current+=(current?" ":"")+word;
      }
      if(current)chunks.push(current);
      return chunks;
    });
  }
  function speak(text){
    cancel();
    if(!synth||!globalThis.SpeechSynthesisUtterance){say('پخش گفتار در این محیط در دسترس نیست.','Speech playback unavailable.');return;}
    const voices=synth.getVoices();
    const voice=voices.find(v=>v.lang.toLowerCase()===lang().toLowerCase()&&v.localService)||
      voices.find(v=>v.lang.toLowerCase()===lang().toLowerCase())||
      voices.find(v=>v.lang.toLowerCase().startsWith(locale().toLowerCase()));
    queue=segments(text);const token=generation;
    function next(){
      if(token!==generation||!queue.length){utterance=null;return;}
      const u=utterance=new SpeechSynthesisUtterance(queue.shift());u.lang=lang();if(voice)u.voice=voice;u.rate=0.95;
      u.onend=()=>{if(utterance===u)next();};
      u.onerror=()=>{if(utterance===u){utterance=null;queue=[];say('پخش گفتار ناموفق بود؛ صدای دستگاه را بررسی کنید.','Speech playback failed; check the device voice.');}};
      synth.speak(u);
    }
    next();
  }
  function playback(text){const b=document.createElement('button');b.type='button';b.className='btn btn--outline';b.textContent=fa()?'خواندن پاسخ':'Read answer';b.onclick=()=>speak(text);return b;}
  localize();return {mic,stop,cancel,finishDraft,localize,playback};
}
