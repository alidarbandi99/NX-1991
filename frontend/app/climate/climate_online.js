import {askClimate,deviceReady} from "./chat_inference.js";
import {mountClimateVoice} from "./climate_voice.js";

export function mountChat(root,i18n,api,getReport,onAnalysis,onBack,openReadings){
  const words=(fa,en)=>i18n.getLocale()==="fa"?fa:en;
  const el=(name,cls)=>{const node=document.createElement(name);if(cls)node.className=cls;return node;};
  const button=()=>{const b=el("button");b.type="button";return b;};
  const chat=el("dialog","cl-dialog"),bar=el("div","cl-toolbar"),back=button(),title=el("strong"),clear=button();
  const providers=el("select"),log=el("div","cl-thread"),status=el("div","cl-state"),question=el("textarea");
  const send=button(),stop=button(),composer=el("div","cl-entry"),record=button();
  const voice=mountClimateVoice({question,status,locale:()=>i18n.getLocale(),resize,submit:()=>send.click()});
  const viewport=window.visualViewport;
  chat.dataset.inlineDialog="";chat.id="climate-conversation";
  const reading=()=>getReport()?.reading??null;
  const key=()=>JSON.stringify(reading());
  const scope=()=>JSON.stringify([reading()?.zone_id,reading()?.station_id,reading()?.crop]);
  const storage=()=>"agrinest.climate.chat.v171."+context;
  let token="",job=null,session=null,signature=null,context=null,rows=[],options=[],provider="";
  log.setAttribute("role","log");log.setAttribute("aria-live","polite");log.tabIndex=0;
  status.setAttribute("role","status");
  question.dir="auto";question.rows=1;question.maxLength=12000;question.enterKeyHint="enter";
  title.setAttribute("role","heading");bar.setAttribute("role","toolbar");bar.append(back,title,providers,voice.talk,record,clear);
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
    icon(clear,"+",words("گفت‌وگوی جدید","New chat"));
    icon(record,"☷",words("شرایط گلخانه","Readings"));
    icon(send,"↑",words("ارسال","Send"));icon(stop,"■",words("توقف پاسخ","Stop"));
    voice.localize();

    providers.setAttribute("aria-label",words("حالت گفتگو","Conversation mode"));
    providers.replaceChildren(new Option(words("محاسبه","Calculator"),""));
    for(const name of options)providers.add(new Option(name==="local"?words("محلی","Local"):
      ({device:words("روی دستگاه","On device"),personal:"Groq",gpt_oss:"Groq",nemotron:"OpenRouter"})[name],name));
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
    const text=el("div");text.dir=words("rtl","auto");text.textContent=row.text;node.append(text);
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
    send.hidden=value;stop.hidden=!value;providers.disabled=value||!options.length;
    voice.mic.disabled=value;voice.talk.disabled=value&&voice.talk.getAttribute("aria-pressed")!=="true";log.setAttribute("aria-busy",String(value));
  }
  function cancel(){
    const task=job;job=null;task?.abort();voice.cancel();busy(false);
    if(task){question.value=task.message;render();resize();}
    status.textContent="";
  }
  function sync(){
    if(!chat.open)return;
    if(scope()!==context){
      token="";if(provider==="personal"){provider="";providers.value="";}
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
    cancel();token="";if(provider==="personal"){provider="";providers.value="";}chat.close();document.documentElement.classList.remove("cl-chat-open");
    viewport?.removeEventListener("resize",resize);viewport?.removeEventListener("scroll",resize);
    window.removeEventListener("resize",resize);
  }
  chat.oncancel=e=>{e.preventDefault();onBack();};
  back.onclick=onBack;record.onclick=openReadings;
  providers.onchange=()=>{
    const choice=providers.value;
    if(choice&&!["local","device"].includes(choice)&&!confirm(words(
      "با انتخاب این سرویس، متن گفتگو، سابقهٔ مرتبط و داده‌های اقلیمی برای پاسخ‌گویی به آن ارسال می‌شود. ادامه می‌دهی؟",
      "Send chat text, relevant history and climate values to this service?"))){
      providers.value=provider;return;
    }
    if(choice==="personal"){
      const dialog=el("dialog","cl-access"),form=el("form"),field=el("input"),ok=button(),dismiss=button();
      field.type="password";field.autocomplete="off";field.spellcheck=false;field.required=true;
      field.placeholder=words("کلید شخصی Groq","Personal Groq key");
      field.setAttribute("aria-label",field.placeholder);
      ok.textContent=words("اتصال","Connect");ok.type="submit";
      dismiss.textContent=words("انصراف","Cancel");dismiss.onclick=()=>dialog.close();
      form.append(field,ok,dismiss);dialog.append(form);chat.append(dialog);
      form.onsubmit=e=>{
        e.preventDefault();
        if(field.value.trim()){token=field.value.trim();provider=choice;dialog.close();}
      };
      dialog.onclose=()=>{field.value="";dialog.remove();providers.value=provider;};
      dialog.showModal();return;
    }
    token="";provider=choice;
  };
  send.onclick=async()=>{
    if(job)return;
    sync();
    const text=question.value.trim();
    if(!text)return;
    voice.prepare();
    const task=job=new AbortController();task.message=text;
    const submitted=key(),user={user:true,text};
    question.value="";busy(true);resize();append(user);log.scrollTop=log.scrollHeight;
    status.textContent=words("در حال بررسی…","Thinking…");
    try{
      const answer=await askClimate(api,{
        reading:reading(),question:text,session,locale:i18n.getLocale(),
        conversation_provider:provider==="personal"?"device":provider||null,share_conversation:!!provider&&!["local","device"].includes(provider)
      },task.signal,token);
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
      voice.reply(answer.answer_speech_fa&&i18n.getLocale()==="fa"?answer.answer_speech_fa:visible);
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
    token="";provider=options.find(x=>x==="local"||x==="device")||"";providers.value=provider;
    render();save();resize();question.focus();
  };
  i18n.onLocaleChange(()=>{localize();render();});
  localize();busy(false);
  api.getJson("/climate/chat-capabilities","Climate").then(async data=>{
    options=data.providers||[];
    if(await deviceReady())options.push("device");
    if(document.querySelector('meta[name="horticalc-runtime"]')?.content==="local")options.push("personal");
    token="";provider=options.find(x=>x==="local"||x==="device")||"";localize();
    if(!options.length)providers.disabled=true;
  }).catch(()=>{providers.disabled=true;});
  return {open,sync,cancel:close,getHistory:()=>rows.map(row=>({...row}))};
}
