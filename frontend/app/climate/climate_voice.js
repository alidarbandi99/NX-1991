// Single-turn recognition and duplex-by-turn conversation share one audio owner.
export function mountClimateVoice({question,status,locale,submit,resize}){
  const native=globalThis.Capacitor?.Plugins?.ClimateSpeech;
  const Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
  const synth=globalThis.speechSynthesis;
  const lang=()=>({fa:"fa-IR",en:"en-US",de:"de-DE",nl:"nl-NL",es:"es-ES",zh:"zh-CN"}[locale()]||"fa-IR");
  const words=(fa,en)=>locale()==="fa"?fa:en;
  const say=(fa,en)=>{status.textContent=words(fa,en);};
  const button=()=>{const b=document.createElement("button");b.type="button";return b;};
  const mic=button(),talk=button(),stop=button();
  let epoch=0,recognizer=null,utterance=null,live=false,listening=false,speaking=false,timer;
  function localize(){
    mic.textContent=words("گفتار","Dictate");stop.textContent=words("قطع صدا","Stop audio");
    mic.setAttribute("aria-label",mic.textContent);stop.setAttribute("aria-label",stop.textContent);
    talk.textContent=live?words("پایان","End"):words("صوتی","Voice");
    talk.title=live?words("پایان مکالمه","End voice chat"):words("مکالمه صوتی","Voice conversation");
    talk.setAttribute("aria-label",talk.title);talk.setAttribute("aria-pressed",String(live));
    mic.setAttribute("aria-pressed",String(listening));stop.hidden=!(listening||speaking);
  }
  function cancel(){
    ++epoch;clearTimeout(timer);
    if(recognizer){try{recognizer.abort();}catch{}recognizer=null;}
    if(utterance){utterance=null;synth?.cancel();}
    if(native&&speaking)native.stop().catch(()=>{});
    if(live||listening||speaking)status.textContent="";
    live=listening=speaking=false;localize();
  }
  function fail(){
    cancel();say("دسترسی میکروفون و زبان گفتار دستگاه را بررسی کن.","Check the microphone and the system speech language.");
  }
  function listen(){
    if(document.hidden||question.readOnly){cancel();return;}
    const token=++epoch;
    const initial=question.value,start=question.selectionStart??initial.length,end=question.selectionEnd??start;
    let confirmed="",rendered=initial;
    const show=text=>{
      if(token!==epoch||question.value!==rendered||!text)return;
      const before=initial.slice(0,start),after=initial.slice(end);
      const left=before+(before&&!/\s$/u.test(before)?" ":"")+text;
      const result=left+(after&&!/^\s/u.test(after)?" ":"")+after;
      if(result.length>question.maxLength){cancel();say("متن طولانی است.","Message too long.");return;}
      question.value=rendered=result;question.setSelectionRange(left.length,left.length);resize();
    };
    const done=text=>{
      if(token!==epoch)return;
      listening=false;recognizer=null;localize();
      if(!text?.trim()){cancel();say("صدایی دریافت نشد.","No speech detected.");return;}
      show(text.trim());
      if(token!==epoch)return;
      if(live&&question.value===rendered&&rendered!==initial&&!document.hidden)submit();
      else{cancel();say("متن آمادهٔ ارسال است.","Ready to send.");}
    };
    listening=true;localize();say("گوش می‌دهم…","Listening…");
    if(native){
      native.listen({lang:lang()}).then(r=>done(r.text)).catch(()=>{if(token===epoch)fail();});
      return;
    }
    if(!Recognition){fail();return;}
    try{
      const r=recognizer=new Recognition();
      r.lang=lang();r.continuous=false;r.interimResults=true;r.maxAlternatives=1;
      r.onresult=e=>{
        if(token!==epoch)return;
        const final=[],partial=[];
        for(const row of Array.from(e.results)){
          (row.isFinal?final:partial).push(row[0].transcript);
        }
        confirmed=final.join(" ").trim();show([...final,...partial].join(" ").trim());
      };
      r.onend=()=>done(confirmed);
      r.onerror=()=>{if(token===epoch)fail();};
      r.start();
    }catch{fail();}
  }
  function speak(text){
    const token=++epoch;
    speaking=true;localize();say("در حال خواندن پاسخ…","Speaking…");
    if(locale()==="fa")text=text.replace(/VPD/gi,"وی پی دی").replace(/°C/g,"درجه سانتیگراد").replace(/٪/g," درصد ");
    const queue=[];
    for(const word of text.split(/\s+/u)){
      if(!queue.length||queue[queue.length-1].length+word.length>340)queue.push(word);
      else queue[queue.length-1]+=" "+word;
    }
    function failed(){
      if(token!==epoch)return;
      cancel();say("پخش ممکن نشد. صدای زبان انتخابی را در دستگاه بررسی کن.","Check the system speech voice.");
    }
    function next(){
      if(token!==epoch)return;
      utterance=null;
      if(!queue.length){
        speaking=false;localize();status.textContent="";
        if(live)timer=setTimeout(()=>{if(token===epoch)listen();},400);
        return;
      }
      const chunk=queue.shift();
      if(native){native.speak({text:chunk,lang:lang()}).then(next).catch(failed);return;}
      if(!synth||!globalThis.SpeechSynthesisUtterance){failed();return;}
      const u=utterance=new SpeechSynthesisUtterance(chunk);u.lang=lang();u.rate=.95;
      const voices=synth.getVoices().filter(v=>v.lang.toLowerCase().split(/[-_]/)[0]===locale());
      if(voices.length)u.voice=voices.find(v=>v.localService)||voices[0];
      u.onend=next;u.onerror=failed;
      try{synth.speak(u);}catch{failed();}
    }
    next();
  }
  talk.onclick=()=>{
    if(live){cancel();return;}
    if(question.value.trim()){say("اول پیش‌نویس را بفرست یا پاک کن.","Send or clear the draft first.");return;}
    cancel();live=true;listen();
  };
  mic.onclick=()=>{const active=listening;cancel();if(!active)listen();};
  stop.onclick=cancel;
  question.addEventListener("input",cancel);
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&!(native&&listening))cancel();});
  window.addEventListener("pagehide",cancel);
  function playback(text){
    const b=button();b.textContent=words("خواندن پاسخ","Read answer");
    b.onclick=()=>{cancel();speak(text);};return b;
  }
  localize();
  return {mic,talk,stop,cancel,localize,playback,
    prepare(){if(listening||speaking)cancel();},
    reply(text){if(live&&!document.hidden)speak(text);else if(live)cancel();}};
}
