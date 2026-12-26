import {mountClimateVoice} from "./climate_voice.js";
import {dialogue,modelStore} from "./climate_dialogue.js";
import {localInference,releaseModel} from "./climate_inference.js";
// Explicit online messages include a bounded, de-identified numeric climate snapshot. No location, names or stored reports.
// Anonymous volunteer inference may be unavailable. Never retry a submitted job.
const endpoint="https://oai.aihorde.net/v1/";
const preference=[
  /^Qwen\/Qwen4-35B-A3B$/i,/^Qwen\/Qwen3\.8-Flash-Next$/i,
  /^(?:koboldcpp|Qwen)\/Qwen3(?:\.5)?-(?:32|30|14|8)B(?:-A3B)?(?:-Instruct)?$/i,
  /^koboldcpp\/gemma-4-(?:31B|26B-A4B|E4B)-it$/i,
  /^koboldcpp\/Qwen3\.5-4B$/i,/^koboldcpp\/Llama-3\.2-3B-Instruct$/i,
  /^koboldcpp\/Qwen2\.5-1\.5B-Instruct$/i
];
export function selectModels(data){
  if(!Array.isArray(data))throw Error("unavailable");
  const ranked=data.filter(m=>typeof m?.id==="string"&&Number.isFinite(m.context_length)&&m.context_length>=2048&&
    Number.isFinite(m.x_horde?.workers)&&m.x_horde.workers>0&&Number.isFinite(m.x_horde.queued)&&m.x_horde.queued>=0)
    .map(m=>({id:m.id,rank:preference.findIndex(re=>re.test(m.id)),load:m.x_horde.queued/m.x_horde.workers}))
    .filter(m=>m.rank>=0).sort((a,b)=>a.rank-b.rank||a.load-b.load);
  if(!ranked.length)throw Error("unavailable");
  const ready=ranked.filter(m=>m.load<1024).sort((a,b)=>a.load-b.load||a.rank-b.rank);
  return (ready.length&&ranked[0].load>=1024?[ranked[0],...ready.slice(0,2)]:[ranked[0]]).map(m=>m.id);
}
// A remote request can only receive complete turns from its own in-memory log.
// Count UTF-8 bytes conservatively, reserving room for instruction and completion.
export function onlineContext(rows,text,reserved=0,capacity=2048,completion=384){
  const bytes=new TextEncoder();
  let budget=capacity-completion-256-reserved-bytes.encode(text).length;
  if(budget<0)throw Error("tooLong");
  const messages=[];
  for(let i=rows.length-2;i>=0;i-=2){
    const user=rows[i],reply=rows[i+1];
    if(user?.role!=="user"||reply?.role!=="assistant")break;
    const cost=bytes.encode(user.content).length+bytes.encode(reply.content).length+32;
    if(cost>budget)break;
    budget-=cost;
    messages.unshift({role:"user",content:user.content},{role:"assistant",content:reply.content});
  }
  if(rows.length&&!messages.length){
    const last=rows.slice(-2);
    if(budget<240||last[0]?.role!=="user"||last[1]?.role!=="assistant")return [];
    const limit=Math.floor((budget-48)/8);
    for(const entry of last){
      const chars=Array.from(entry.content);
      messages.push({role:entry.role,content:chars.length<=limit?entry.content:
        chars.slice(0,Math.floor(limit/2)).join("")+" … "+chars.slice(-Math.floor(limit/2)).join("")});
    }
  }
  return messages;
}
// Consume a single submission. Some gateways negotiate JSON even for streaming requests.
async function readReply(response,signal,allowed,partial){
  const stream=response.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase()==="text/event-stream";
  if(!response.body?.getReader){
    if(stream)throw Error("runtime");
    return response.json();
  }
  const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let pending="",bytes=0,model,answer="",finish,complete=false;
  function consume(block){
    const value=block.split(/\r?\n/).filter(line=>line.startsWith("data:")).map(line=>line.slice(5).trimStart()).join("\n").trim();
    if(!value)return;
    if(value==="[DONE]"){complete=true;return;}
    const event=JSON.parse(value);
    if(event.error)throw Error("response");
    if(event.model!=null){
      if(!allowed.includes(event.model)||(model&&event.model!==model))throw Error("response");
      model=event.model;
    }
    if(event.choices?.length>1)throw Error("response");
    const choice=event.choices?.[0];
    if(!choice)return;
    const piece=choice.delta?.content;
    if(choice.index>0||choice.delta?.tool_calls||choice.delta?.function_call||finish)throw Error("response");
    if(piece!=null){
      if(typeof piece!=="string"||answer.length+piece.length>100000)throw Error("response");
      answer+=piece;
      if(model&&piece)partial(answer);
    }
    finish=choice.finish_reason;
  }
  try{
    while(!complete){
      signal.throwIfAborted();
      const {done,value}=await reader.read();
      signal.throwIfAborted();
      bytes+=value?.byteLength??0;
      if(bytes>1500000)throw Error("response");
      pending+=decoder.decode(value,{stream:!done});
      if(stream){
        const events=pending.split(/\r?\n\r?\n/);
        pending=events.pop();
        for(const block of events){consume(block);if(complete)break;}
      }
      if(done)break;
    }
    if(!stream)return JSON.parse(pending);
    if(!complete&&pending.trim())consume(pending);
    if(!complete||!finish||!model)throw Error("response");
    return {model,choices:[{message:{content:answer},finish_reason:finish}]};
  }finally{
    await reader.cancel().catch(()=>{ /* The network may already have closed. */ });
    reader.releaseLock();
  }
}
async function json(path,signal,payload,partial){
  const response=await fetch(endpoint+path,{signal,redirect:"error",credentials:"omit",cache:"no-store",
    referrerPolicy:"no-referrer",...(payload?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}:{})});
  if(!response.ok||Number(response.headers.get("Content-Length"))>1500000){
    const error=Error("unavailable");
    error.retryable=!payload&&[502,503,504].includes(response.status);
    throw error;
  }
  return payload?readReply(response,signal,payload.models,partial):response.json();
}
export async function availableModels(signal,withCapacity=false){
  signal.throwIfAborted();
  const task=new AbortController(),abort=()=>task.abort();
  const timer=setTimeout(abort,8000);
  signal.addEventListener("abort",abort,{once:true});
  try{
    let response;
    try{response=await json("models",task.signal);}
    catch(error){if(task.signal.aborted||(!(error instanceof TypeError)&&!error.retryable))throw error;response=await json("models",task.signal);}
    const ids=selectModels(response.data);
    if(!withCapacity)return ids;
    return {ids,capacity:Math.min(...response.data.filter(m=>ids.includes(m.id)).map(m=>m.context_length))};
  }
  finally{clearTimeout(timer);signal.removeEventListener("abort",abort);}
}

// Include only the current measured/derived climate metrics; no identity or location.
export function onlineClimateContext(snapshot){
  const report=snapshot?.report;if(!report?.reading)return "";
  const keys=["air_temp_c","rh_percent","leaf_temp_c","air_vpd_kpa","leaf_vpd_kpa","dewpoint_c","ppfd_umol_m2_s","co2_ppm","outside_temp_c","outside_rh_percent","outside_ppfd_umol_m2_s","outside_co2_ppm","rootzone_temp_c","rootzone_vwc_percent"];
  const rows=snapshot.analysis?.rows||[];
  const values=keys.flatMap(key=>{const row=rows.find(x=>x.key===key);return Number.isFinite(row?.current)?[key+":"+Math.round(row.current*100)/100]:[];});
  const targets=rows.filter(row=>["air_temp_c","rh_percent","leaf_vpd_kpa"].includes(row.key)&&Number.isFinite(row.bound?.min)&&Number.isFinite(row.bound?.max)).map(row=>row.key+":"+row.bound.min+"-"+row.bound.max);
  return ["Current climate (measured or derived, no identity):",report.reading.crop,report.reading.period,values.join(", "),targets.length?"Targets: "+targets.join(", "):""].filter(Boolean).join(" ");
}
// One explicit submission, no background retries, no tool access or HTML.
export function mountChat(root,i18n,local,assistant,api){
  const t=k=>i18n.t("climate.ai."+k);
  const element=(tag,key)=>{
    const n=document.createElement(tag);
    if(key){n.dataset.i18n="climate.ai."+key;n.textContent=t(key);}
    if(tag==="button"){n.type="button";n.className="btn btn--outline";}
    return n;
  };
  const modes=element("div"),offline=element("button","offline"),online=element("button","online");
  const future=element("button","future");future.onclick=()=>window.open("https://chatgpt.com/","_blank","noopener,noreferrer");
  modes.className="cl-ai-modes";modes.append(offline,online,future);
  const chat=element("section"),log=element("div"),status=element("p"),question=element("textarea");
  chat.className="cl-free-chat";log.setAttribute("role","log");status.setAttribute("role","status");
  question.dir="auto";question.rows=1;question.maxLength=12000;question.enterKeyHint="send";
  const send=element("button","submitChat"),stop=element("button","stop"),clear=element("button","erase");
  const composer=element("div"),notice=element("small","sharing"),options=element("div");
  composer.className="cl-compose";
  const voice=mountClimateVoice({question,status,locale:()=>i18n.getLocale()});
  composer.append(question,send,stop,voice.mic,voice.stop);
  const {downloads}=assistant;
  const buttons=[...downloads.querySelectorAll("[data-model-size]")];
  options.className="cl-chat-options";options.append(downloads,clear);
  chat.append(modes,notice,log,status,composer,options);
  root.prepend(chat);
  let installing=false;
  let job,models,remote=false,restoring=true,activeSize=null;
  let expertSession=null,expertReading=null;
  const installed=new Map();
  function modelLabel(){
    const label=downloads.querySelector("[data-model-state]");
    label.removeAttribute("data-i18n");
    if(!installed.has(activeSize))activeSize=installed.has("1.7")?"1.7":installed.has("0.6")?"0.6":null;
    assistant.setCached(installed.get(activeSize)??null);
    label.textContent=activeSize?t("activeModel")+" AGRINEST "+activeSize+"B ✓":"";
    label.hidden=!activeSize;
    for(const b of buttons){
      const size=b.dataset.modelSize;
      b.textContent=(installed.has(size)?t("removeModel"):t("autoInstall"))+" AGRINEST "+size+"B · "+(size==="0.6"?"397 MB":"1.11 GB");
      b.disabled=restoring||!!job;
    }
  }
  const histories=[[],[]],drafts=["",""];
  const history=()=>histories[Number(remote)];
  function render(){
    log.replaceChildren();
    for(const {role,content,recommendations,source,speech,detail,languageModel} of history()){
      const n=element(role==="user"?"strong":"p");n.dir="auto";n.textContent=content;log.append(n);
      if(role==="assistant")log.append(voice.playback(speech||content));
      if(recommendations?.length){
        const list=element("ol");list.className="cl-chat-recommendations";list.dir="auto";
        for(const recommendation of recommendations){const li=element("li");li.textContent=recommendation;list.append(li);}
        log.append(list);
      }
      if(detail&&detail!==content){const full=element("details"),title=element("summary"),body=element("p");
        title.textContent=i18n.getLocale()==="fa"?"جزئیات کامل پاسخ":"Full answer";body.dir="auto";body.textContent=detail;full.append(title,body,voice.playback(detail));log.append(full);}
      if(languageModel){const extra=element("section"),label=element("strong"),body=element("p");
        label.textContent=i18n.getLocale()==="fa"?"توضیح تکمیلی مدل زبانی محلی":"Local language model explanation";
        body.dir="auto";body.textContent=languageModel;extra.append(label,body,voice.playback(languageModel));log.append(extra);}
      if(source){const details=element("details");const heading=element("summary");heading.textContent=t("scientificSource");const original=element("p");original.dir="rtl";original.textContent=source;details.append(heading,original);log.append(details);}
    }
    clear.hidden=!history().length;
    log.scrollTop=log.scrollHeight;
  }
  function busy(value){
    send.hidden=value;stop.hidden=!value;question.readOnly=value;
    for(const b of buttons)b.disabled=value||restoring;
  }
  function cancel(){voice.cancel();job?.abort();job=null;busy(false);status.textContent="";}
  function switchMode(value){
    cancel();if(value)releaseModel();drafts[Number(remote)]=question.value;remote=value;question.value=drafts[Number(remote)];
    models=null;notice.hidden=!remote;downloads.hidden=remote;
    offline.setAttribute("aria-pressed",String(!remote));online.setAttribute("aria-pressed",String(remote));
    render();
  }
  const progress=p=>{status.textContent=p===1?t("startingModel"):t("checkingModel")+" · "+Math.floor(p*100)+"%";};
  function failed(error){
    if(error?.message==="modelNotInstalled"){status.textContent=i18n.getLocale()==="fa"?"مدل هوش مصنوعی نصب نشده است؛ ابتدا دانلود و نصب کنید.":"AI model is not installed. Download and install a model first.";return;}
    status.textContent=t(["wrongFile","runtime","tooLong","timeout","busy","incompleteModel","storageModel","downloadModel"].includes(error?.message)?error.message:remote?"unavailable":"fallback");
  }
  async function askOnline(user,signal,partial){
    const context=onlineClimateContext(assistant.context());
    const catalog=models??await availableModels(signal,true);
    models=catalog;
    const ids=catalog.ids;
    const instruction="Answer naturally in the user's language. Follow their requested depth. Think independently, give practical and conditional advice with partial data, explain alternatives and distinguish hypotheses from measured values. Never invent measurements or sources. No equipment control or app access. "+context;
    const reserved=new TextEncoder().encode(instruction).length;
    const inputSize=new TextEncoder().encode(user.content).length;
    const remaining=catalog.capacity-reserved-inputSize-256;
    if(remaining<128)throw Error("tooLong");
    const completion=Math.max(128,Math.min(4096,Math.floor(remaining*0.65)));
    const previous=onlineContext(histories[1],user.content,reserved,catalog.capacity,completion);
    signal.throwIfAborted();
    const result=await json("chat/completions",signal,{models:ids,stream:true,temperature:0.3,max_tokens:completion,
      messages:[{role:"system",content:instruction},...previous,user]},partial);
    const choice=result.choices?.[0],answer=choice?.message?.content;
    if(result.choices?.length!==1||choice?.message?.tool_calls||choice?.message?.function_call||!ids.includes(result.model)||typeof answer!=="string"||!answer.trim()||answer.length>100000||
      !["stop","length"].includes(choice.finish_reason))throw Error("response");
    return {answer,model:result.model+(choice.finish_reason==="length"?" …":"")};
  }
  send.onclick=async()=>{
    if(job)return;
    voice.finishDraft();
    const text=question.value.trim();
    if(!text)return;
    voice.cancel();

    const user={role:"user",content:text},task=job=new AbortController();
    const timer=setTimeout(()=>task.abort(),remote?60000:301000);
    busy(true);status.textContent=t("queued");
    const reply=element("p");reply.dir="auto";
    const line=element("strong");line.dir="auto";line.textContent=text;log.append(line,reply);log.scrollTop=log.scrollHeight;
    try{
      const preview=partial=>{
          if(job===task){reply.textContent=partial;log.scrollTop=log.scrollHeight;}
      };
      let result;
      if(remote)result=await askOnline(user,task.signal,preview);
      else {
        const snapshot=assistant.context(),reading=snapshot?.report?.reading??null;
        const key=JSON.stringify(reading);
        expertReading=key;
        const outcome=await api.postJson("/climate/expert-question",{
          reading,question:text,session:expertSession,locale:i18n.getLocale()
        },t("fallback"),{signal:task.signal});
        task.signal.throwIfAborted();
        if(JSON.stringify(assistant.context()?.report?.reading??null)!==key)throw Error("readingChanged");
        expertSession=outcome.session;
        const isFa=i18n.getLocale()==="fa";
        const brief=isFa?outcome.answer_brief_fa:null;
        result={answer:brief??outcome.answer??outcome.answer_fa,
          detail:brief?outcome.answer_fa:null,
          speech:isFa?(brief?outcome.answer_speech_brief_fa:outcome.answer_speech_fa):null,
          model:"Climate & Physiology",recommendations:outcome.recommendations,
          source:!isFa&&outcome.answer!==outcome.answer_fa?outcome.answer_fa:null};
        // The user-installed language model is an optional dialogue partner.
        // Its output is distinct from the numerical expert result and never
        // changes that result, its stored conditions, or control signals.
        const ordinary=!["dialogue_control","clarification","direct_observation","numeric_scenario"].includes(outcome.intent);
        if(ordinary&&assistant.getFile()){
          try{
            const context={...snapshot,groundedAnswer:outcome.answer_fa};
            const explanation=await localInference(assistant.getFile(),dialogue(text,i18n.getLocale(),history(),context),task.signal,progress);
            if(typeof explanation.answer==="string"&&explanation.answer.trim())result.languageModel=explanation.answer.trim();
          }catch(error){task.signal.throwIfAborted();}
        }
      }
      if(task!==job)return;
      task.signal.throwIfAborted();
      const rows=history();
      rows.push(user,{role:"assistant",content:result.answer,recommendations:result.recommendations,source:result.source,speech:result.speech,detail:result.detail,languageModel:result.languageModel});
      if(rows.length>24)rows.splice(0,2);
      question.value="";status.textContent=(remote?"":"AGRINEST ")+result.model;
    }catch(error){if(task===job){models=null;failed(task.signal.aborted?Error("timeout"):error);}}
    finally{clearTimeout(timer);if(task===job){busy(false);job=null;render();}}
  };
  question.onkeydown=e=>{
    if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();send.click();}
  };
  offline.onclick=()=>switchMode(false);online.onclick=()=>switchMode(true);
  stop.onclick=()=>{cancel();render();};

  clear.onclick=()=>{cancel();releaseModel();history().length=0;expertSession=null;expertReading=null;question.value="";render();};
  const localFiles=new Map();
  const picker=element("input");
  picker.type="file";picker.accept=".gguf,application/octet-stream";picker.hidden=true;downloads.append(picker);
  let requestedSize;
  picker.onchange=()=>{
    const file=picker.files?.[0],size=requestedSize;picker.value="";
    if(!file||!size)return;
    localFiles.set(size,file);
    buttons.find(b=>b.dataset.modelSize===size)?.click();
  };
  for(const button of buttons)button.onclick=async()=>{
    if(job||restoring)return;
    const size=button.dataset.modelSize, expected=Number(button.dataset.bytes);
    const task=job=new AbortController();installing=true;busy(true);
    try{
      if(installed.has(size)){
        assistant.cancel();releaseModel();
        try{await modelStore(null,task.signal,"qwen-"+size);}catch{throw Error("storageModel");}
        installed.delete(size);modelLabel();status.textContent="";return;
      }
      let selected=localFiles.get(size);localFiles.delete(size);
      if(!selected){
      async function downloadWeights(){
      status.textContent=t("autoInstall")+" · 0%";
      const key="partial-qwen-"+size;
      let partial=await modelStore(undefined,task.signal,key);
      if(!(partial instanceof Blob)||partial.size>expected)partial=new Blob();
      let received=partial.size,parts=[],pending=0;
      const checkpoint=async()=>{
        if(!pending)return;
        partial=new Blob([partial,...parts]);parts=[];pending=0;
        await modelStore(partial,undefined,key);
      };
      if(received<expected){
        let response;
        try{response=await fetch(button.dataset.url,{signal:task.signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",headers:received?{Range:"bytes="+received+"-"}:{}});}
        catch(error){task.signal.throwIfAborted();throw Object.assign(Error("downloadModel"),{detail:error.name});}
        if(!response.ok||!response.body)throw Object.assign(Error("downloadModel"),{detail:"HTTP "+response.status});
        if(response.status===200){partial=new Blob();received=0;await modelStore(null,task.signal,key);}
        else if(response.status===206){
          const range=response.headers.get("Content-Range");
          if(!range||range!==("bytes "+received+"-"+(expected-1)+"/"+expected))throw Error("incompleteModel");
        }else throw Error("downloadModel");
        const length=Number(response.headers.get("Content-Length"));
        if(length&&length!==expected-received)throw Error("incompleteModel");
        const reader=response.body.getReader();
        try{
          while(true){
            task.signal.throwIfAborted();
            const {done,value}=await reader.read();if(done)break;
            received+=value.byteLength;if(received>expected)throw Error("incompleteModel");
            parts.push(value);pending+=value.byteLength;
            if(pending>=32*1024*1024)await checkpoint();
            status.textContent=t("autoInstall")+" · "+Math.floor(received*100/expected)+"%";
          }
          await checkpoint();
        }catch(error){
          if(error.message==="incompleteModel"){await modelStore(null,undefined,key);throw error;}
          await checkpoint();task.signal.throwIfAborted();
          throw Object.assign(Error("downloadModel"),{detail:error.name});
        }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
      }
      if(received!==expected)throw Error("incompleteModel");
      selected=partial;
      }
      await downloadWeights();
      }
      if(selected.size!==expected)throw Error("incompleteModel");
      const result=await localInference(selected,{install:true},task.signal,progress);
      if(result.model!==size+"B")throw Error("wrongFile");
      task.signal.throwIfAborted();
      try{await modelStore(selected,task.signal,"qwen-"+size);}catch{releaseModel();throw Error("storageModel");}
      if(job!==task)return;
      await modelStore(null,undefined,"partial-qwen-"+size);
      installed.set(size,selected);activeSize=size;modelLabel();
      status.textContent=t("activeModel")+" AGRINEST "+result.model+" ✓";
    }catch(error){if(job===task){failed(error);if(error.detail)status.textContent+=" ("+error.detail+")";
      if(!task.signal.aborted&&!installed.has(size)&&["downloadModel","incompleteModel"].includes(error.message)){
        const useFile=element("button");useFile.textContent=i18n.getLocale()==="fa"?"نصب از فایل موجود GGUF":"Install existing GGUF file";
        useFile.onclick=()=>{requestedSize=size;picker.click();};status.append(document.createElement("br"),useFile);
      }
    }}
    finally{installing=false;if(job===task){job=null;busy(false);modelLabel();}}
  };
  // Only previously verified, explicitly installed weights are restored; no network calls.
  // Upgrade old single-model storage without forcing a second download.
  async function restore(){
    try{
      for(const b of buttons){
        const size=b.dataset.modelSize,value=await modelStore(undefined,undefined,"qwen-"+size);
        if(value instanceof Blob&&value.size===Number(b.dataset.bytes))installed.set(size,value);
      }
      const legacy=await modelStore();
      if(legacy instanceof Blob){
        const b=buttons.find(b=>legacy.size===Number(b.dataset.bytes));
        if(b&&!installed.has(b.dataset.modelSize)){
          const result=await localInference(legacy,{verifyOnly:true},new AbortController().signal);
          if(result.model!==b.dataset.modelSize+"B")throw Error("wrongFile");
          await modelStore(legacy,undefined,"qwen-"+b.dataset.modelSize);
          installed.set(b.dataset.modelSize,legacy);
        }
        await modelStore(null);
      }
    }catch(error){status.textContent=t(error?.message==="wrongFile"?"wrongFile":"storageModel");}
    finally{restoring=false;modelLabel();}
  }
  void restore();
  function localize(){voice.localize();modelLabel();if(job)busy(true);question.setAttribute("aria-label",t("chat"));question.placeholder=t("message");}
  function invalidate(){
    if(!remote)cancel();
    releaseModel();if(!remote)render();
  }
  i18n.onLocaleChange(()=>{cancel();releaseModel();render();localize();});localize();switchMode(false);
  function close(){switchMode(false);releaseModel();}
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&!installing){cancel();releaseModel();render();}});
  return {close,invalidate,addProviders(node){local.append(node);}};
}

