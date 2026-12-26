import {mountClimateVoice} from "./climate_voice.js";

export function mountChat(root,i18n,api,getReport,onAnalysis,onBack,openReadings){
  const words=(fa,en)=>i18n.getLocale()==="fa"?fa:en;
  const el=(name,cls)=>{const node=document.createElement(name);if(cls)node.className=cls;return node;};
  const button=()=>{const b=el("button");b.type="button";return b;};
  const chat=el("dialog","cl-dialog"),bar=el("header"),back=button(),title=el("strong"),clear=button();
  const providers=el("select"),log=el("div","cl-thread"),status=el("div","cl-state"),question=el("textarea");
  const send=button(),stop=button(),composer=el("div","cl-entry"),record=button();
  const voice=mountClimateVoice({question,status,locale:()=>i18n.getLocale()});
  const viewport=window.visualViewport;
  const reading=()=>getReport()?.reading??null;
  const key=()=>JSON.stringify(reading());
  const scope=()=>JSON.stringify([reading()?.zone_id,reading()?.station_id,reading()?.crop]);
  const storage=()=>"agrinest.climate.chat.v171."+context;
  let job=null,session=null,signature=null,context=null,rows=[],options=[],provider="";
  log.setAttribute("role","log");log.setAttribute("aria-live","polite");log.tabIndex=0;
  status.setAttribute("role","status");
  question.dir="auto";question.rows=1;question.maxLength=12000;question.enterKeyHint="enter";
  bar.append(back,title,providers,record,clear);
  composer.append(voice.mic,question,voice.stop,stop,send);
  chat.append(bar,log,status,composer);root.append(chat);
  const icon=(b,value,label)=>{b.textContent=value;b.title=label;b.setAttribute("aria-label",label);};
  function localize(){
    chat.dir=words("rtl","ltr");
    title.textContent=words("گفت‌وگوی اقلیم","Climate");
    chat.setAttribute("aria-label",title.textContent);
    question.placeholder=words("پیام بنویس…","Message…");
    question.setAttribute("aria-label",question.placeholder);
    icon(back,words("→","←"),words("بازگشت","Back"));
    icon(clear,"＋",words("گفت‌وگوی جدید","New chat"));
    icon(record,"☷",words("شرایط گلخانه","Readings"));
    icon(send,"↑",words("ارسال","Send"));icon(stop,"■",words("توقف پاسخ","Stop"));
    voice.localize();
    icon(voice.mic,words("گفتار","Mic"),voice.mic.textContent);
    icon(voice.stop,"◼",voice.stop.textContent);
    providers.setAttribute("aria-label",words("حالت گفتگو","Conversation mode"));
    providers.replaceChildren(new Option(words("محاسبه","Calculator"),""));
    for(const name of options)providers.add(new Option(name==="local"?words("محلی","Local"):
      ({github:"GitHub",gpt_oss:"Groq",nemotron:"OpenRouter"})[name],name));
    providers.value=provider;
  }
  function save(){
    try{localStorage.setItem(storage(),JSON.stringify({rows,session,signature}));}
    catch{status.textContent=words("فضای کافی برای نگهداری گفتگو نیست.","Chat storage unavailable.");}
  }
  function restore(){
    rows=[];session=null;signature=null;question.value="";
    try{
      const data=JSON.parse(localStorage.getItem(storage()));
      if(Array.isArray(data?.rows)){
        rows=data.rows.filter(r=>typeof r?.text==="string"&&typeof r.user==="boolean");
        signature=data.signature;session=data.session;
      }
    }catch{status.textContent=words("بازیابی گفتگو ممکن نشد.","Unable to restore chat.");}
  }
  function resize(){
    if(!chat.open)return;
    const pinned=log.scrollHeight-log.scrollTop-log.clientHeight<50;
    chat.style.height=(viewport?.height??innerHeight)+"px";
    chat.style.top=(viewport?.offsetTop??0)+"px";
    question.style.height="auto";
    question.style.height=Math.min(question.scrollHeight,Math.max(46,chat.clientHeight*.28))+"px";
    if(pinned)log.scrollTop=log.scrollHeight;
  }
  function append(row){
    const node=el("article",row.user?"cl-user":"cl-reply");
    const text=el("div");text.dir="auto";text.textContent=row.text;node.append(text);
    if(!row.user){
      const play=voice.playback(row.text);play.className="cl-listen";icon(play,"▷",play.textContent);
      node.append(play);
    }
    log.append(node);
    return node;
  }
  function render(){
    log.replaceChildren();rows.forEach(append);
    log.scrollTop=log.scrollHeight;
  }
  function busy(value){
    send.hidden=value;stop.hidden=!value;providers.disabled=value;
    voice.mic.disabled=value;log.setAttribute("aria-busy",String(value));
  }
  function cancel(){
    const task=job;job=null;task?.abort();voice.cancel();busy(false);
    if(task){question.value=task.message;render();resize();}
    status.textContent="";
  }
  function sync(){
    if(!chat.open)return;
    if(scope()!==context){
      cancel();context=scope();restore();render();onAnalysis(null);
    }
    if(signature!==null&&signature!==key()){
      cancel();session=null;onAnalysis(null);
      status.textContent=words("قرائت جدید مبنای محاسبه است.","Using the updated reading.");
    }
    signature=key();
  }
  function open(){
    if(chat.open){sync();return;}
    chat.showModal();document.documentElement.classList.add("cl-chat-open");
    sync();resize();log.scrollTop=log.scrollHeight;
    viewport?.addEventListener("resize",resize);viewport?.addEventListener("scroll",resize);
    window.addEventListener("resize",resize);
  }
  function close(){
    if(!chat.open)return;
    cancel();chat.close();document.documentElement.classList.remove("cl-chat-open");
    viewport?.removeEventListener("resize",resize);viewport?.removeEventListener("scroll",resize);
    window.removeEventListener("resize",resize);
  }
  chat.oncancel=e=>{e.preventDefault();onBack();};
  back.onclick=onBack;record.onclick=openReadings;
  providers.onchange=()=>{
    const choice=providers.value;
    if(choice&&choice!=="local"&&!confirm(words(
      "با انتخاب این سرویس، متن گفتگو، سابقهٔ مرتبط و داده‌های اقلیمی برای پاسخ‌گویی به آن ارسال می‌شود. ادامه می‌دهی؟",
      "Send chat text, relevant history and climate values to this service?"))){
      providers.value=provider;return;
    }
    provider=choice;
  };
  send.onclick=async()=>{
    if(job)return;
    voice.finishDraft();sync();
    const text=question.value.trim();
    if(!text)return;
    voice.cancel();
    const task=job=new AbortController();task.message=text;
    const submitted=key(),user={user:true,text};
    question.value="";busy(true);resize();append(user);log.scrollTop=log.scrollHeight;
    status.textContent=words("در حال بررسی…","Thinking…");
    try{
      const answer=await api.postJson("/climate/expert-question",{
        reading:reading(),question:text,session,locale:i18n.getLocale(),
        conversation_provider:provider||null,share_conversation:!!provider&&provider!=="local"
      },"Climate",{signal:task.signal});
      if(job!==task)return;
      if(submitted!==key()){sync();return;}
      const visible=words(answer.answer_fa,answer.answer||answer.answer_fa);
      if(typeof visible!=="string"||!visible.trim())throw Error();
      const reply={user:false,text:visible};
      session=answer.session;rows.push(user,reply);onAnalysis(answer);
      const pinned=log.scrollHeight-log.scrollTop-log.clientHeight<60;
      const node=append(reply);
      status.textContent=provider&&!answer.language_generated?words("مدل زبانی پاسخ معتبر نداد. نتیجهٔ محلی نمایش داده شد.","Local result. Language model unavailable."):"";
      save();
      if(pinned)log.scrollTop+=node.getBoundingClientRect().top-log.getBoundingClientRect().top-12;
    }catch{
      if(job===task){
        cancel();status.textContent=words("پاسخ دریافت نشد. دوباره بفرست.","No response. Please retry.");
      }
    }finally{if(job===task){job=null;busy(false);}}
  };
  question.oninput=resize;
  question.onkeydown=e=>{
    if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&(e.ctrlKey||e.metaKey||matchMedia("(pointer:fine)").matches)){
      e.preventDefault();if(!job)send.click();
    }
  };
  stop.onclick=cancel;
  clear.onclick=()=>{
    cancel();session=null;rows=[];question.value="";signature=key();onAnalysis(null);
    provider=options.includes("local")?"local":"";providers.value=provider;
    render();save();resize();question.focus();
  };
  i18n.onLocaleChange(()=>{localize();render();});
  localize();busy(false);
  api.getJson("/climate/chat-capabilities","Climate").then(data=>{
    options=data.providers||[];provider=options.includes("local")?"local":"";localize();
    if(!options.length)providers.disabled=true;
  }).catch(()=>{providers.disabled=true;});
  return {open,sync,cancel:close,getHistory:()=>rows.map(row=>({...row}))};
}
