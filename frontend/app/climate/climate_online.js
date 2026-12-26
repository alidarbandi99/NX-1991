// The climate conversation uses the same expert engine as the manual report.
// No downloadable model, remote-model switch, or secondary answer generator.
import {mountClimateVoice} from "./climate_voice.js";

export function mountChat(root,i18n,api,getReport,onAnalysis){
  const words=(fa,en)=>i18n.getLocale()==="fa"?fa:en;
  const el=(tag,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;return n;};
  const button=()=>{const n=el("button","btn btn--outline");n.type="button";return n;};
  const chat=el("section","cl-free-chat"),log=el("div"),status=el("p"),question=el("textarea");
  log.setAttribute("role","log");log.setAttribute("aria-live","polite");status.setAttribute("role","status");
  question.dir="auto";question.rows=2;question.maxLength=12000;question.enterKeyHint="send";
  const send=button(),stop=button(),clear=button(),composer=el("div","cl-compose"),controls=el("div","cl-chat-controls");
  const voice=mountClimateVoice({question,status,locale:()=>i18n.getLocale()});
  controls.append(voice.mic,voice.stop,stop,clear);
  composer.append(question,send);chat.append(log,composer,controls,status);root.append(chat);
  let session=null,job=null,contextKey=null;
  const rows=[];
  const reading=()=>getReport()?.reading??null;
  const key=()=>JSON.stringify(reading());
  function localize(){
    question.placeholder=words("سؤال خود را درباره اقلیم و فیزیولوژی بپرسید…","Ask about climate and plant physiology…");
    question.setAttribute("aria-label",question.placeholder);
    send.textContent=words("ارسال","Send");stop.textContent=words("توقف","Stop");
    clear.textContent=words("گفتگوی جدید","New conversation");voice.localize();
  }
  function busy(value){send.disabled=value;stop.disabled=!value;}
  function render(){
    log.replaceChildren();
    for(const row of rows){
      const node=el(row.user?"strong":"p");node.dir="auto";node.textContent=row.text;
      log.append(node);
      if(!row.user)log.append(voice.playback(row.speech||row.text));
    }
    log.scrollTop=log.scrollHeight;
  }
  function cancel(){
    const pending=job;job=null;pending?.abort();voice.cancel();busy(false);
  }
  function sync(){
    const next=key();
    if(contextKey!==null&&contextKey!==next){
      cancel();session=null;
      status.textContent=words("شرایط ثبت‌شده تغییر کرد؛ تحلیل بعدی بر اساس شرایط جدید است.","The reading changed. The next answer uses the new conditions.");
      onAnalysis(null);
    }
    contextKey=next;
  }
  send.onclick=async()=>{
    if(job)return;
    voice.finishDraft();
    const text=question.value.trim();
    if(!text)return;
    voice.cancel();sync();
    const submitted=reading(),signature=key(),task=job=new AbortController();
    busy(true);status.textContent=words("در حال تحلیل…","Analyzing…");
    const line=el("strong");line.dir="auto";line.textContent=text;log.append(line);log.scrollTop=log.scrollHeight;
    try{
      const answer=await api.postJson("/climate/expert-question",{reading:submitted,question:text,session,locale:i18n.getLocale()},words("پاسخ موتور خبره دریافت نشد","Unable to retrieve expert answer"),{signal:task.signal});
      if(job!==task||task.signal.aborted||signature!==key())return;
      if(typeof answer?.answer_fa!=="string"||!answer.answer_fa.trim())throw Error(words("پاسخ قابل خواندن نیست","Invalid expert response"));
      session=answer.session??null;
      const fa=i18n.getLocale()==="fa";
      const visible=fa?(answer.answer_brief_fa||answer.answer||answer.answer_fa):(answer.answer||answer.answer_fa);
      rows.push({user:true,text},{user:false,text:visible,speech:fa?(answer.answer_speech_brief_fa||answer.answer_speech_fa):visible});
      question.value="";status.textContent="";onAnalysis(answer);
    }catch(error){
      if(job===task&&!task.signal.aborted)status.textContent=error.message;
    }finally{
      if(job===task){job=null;busy(false);render();}
    }
  };
  question.onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();send.click();}};
  stop.onclick=()=>{cancel();render();status.textContent=words("پاسخ متوقف شد","Stopped");};
  clear.onclick=()=>{cancel();rows.length=0;session=null;contextKey=key();status.textContent="";render();onAnalysis(null);};
  i18n.onLocaleChange(()=>{localize();render();});localize();busy(false);
  return {sync,cancel(){cancel();render();},getHistory:()=>rows.map(row=>({...row}))};
}
