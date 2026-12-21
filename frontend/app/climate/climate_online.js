import {dialogue,modelStore} from "./climate_dialogue.js";
import {localInference,releaseModel} from "./climate_inference.js";
// Only explicit chat messages. No access to readings, expert output, location or stored reports.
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
export function onlineContext(rows,text){
  const bytes=new TextEncoder();
  let budget=2048-384-256-bytes.encode(text).length;
  if(budget<0)throw Error("tooLong");
  const messages=[];
  for(let i=rows.length-2;i>=0&&messages.length<6;i-=2){
    const user=rows[i],reply=rows[i+1];
    if(user?.role!=="user"||reply?.role!=="assistant")break;
    const cost=bytes.encode(user.content).length+bytes.encode(reply.content).length+32;
    if(cost>budget)break;
    budget-=cost;
    messages.unshift({role:"user",content:user.content},{role:"assistant",content:reply.content});
  }
  if(rows.length&&!messages.length){
    const last=rows.slice(-2);
    if(budget<240||last[0]?.role!=="user"||last[1]?.role!=="assistant")throw Error("tooLong");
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
      if(typeof piece!=="string"||answer.length+piece.length>8000)throw Error("response");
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
export async function availableModels(signal){
  signal.throwIfAborted();
  const task=new AbortController(),abort=()=>task.abort();
  const timer=setTimeout(abort,8000);
  signal.addEventListener("abort",abort,{once:true});
  try{
    let response;
    try{response=await json("models",task.signal);}
    catch(error){if(task.signal.aborted||(!(error instanceof TypeError)&&!error.retryable))throw error;response=await json("models",task.signal);}
    return selectModels(response.data);
  }
  finally{clearTimeout(timer);signal.removeEventListener("abort",abort);}
}

// One explicit submission, no background retries, no tool access or HTML.
export function mountChat(root,i18n,local,assistant){
  const t=k=>i18n.t("climate.ai."+k);
  const element=(tag,key)=>{
    const n=document.createElement(tag);
    if(key){n.dataset.i18n="climate.ai."+key;n.textContent=t(key);}
    if(tag==="button"){n.type="button";n.className="btn btn--outline";}
    return n;
  };
  const modes=element("div"),offline=element("button","offline"),online=element("button","online");
  const future=element("button","future");future.disabled=true;
  modes.className="cl-ai-modes";modes.append(offline,online,future);
  const chat=element("section"),log=element("div"),status=element("p"),question=element("textarea");
  chat.className="cl-free-chat";log.setAttribute("role","log");status.setAttribute("role","status");
  question.dir="auto";question.rows=1;question.maxLength=1400;question.enterKeyHint="send";
  const send=element("button","submitChat"),stop=element("button","stop"),clear=element("button","erase");
  const composer=element("div"),notice=element("label"),consent=element("input"),options=element("div");
  consent.type="checkbox";notice.append(consent,element("small","sharing"));
  composer.className="cl-compose";composer.append(question,send,stop);
  const {file,downloads}=assistant;
  const install=element("button","install"),remove=element("button","removeModel");
  downloads.append(install,remove);options.className="cl-chat-options";options.append(downloads,clear);
  chat.append(modes,notice,log,status,composer,options);
  local.prepend(element("h3","title"));root.prepend(chat);
  let job,models,remote=false,revision=0;
  const verified=new WeakMap();
  function modelLabel(){
    const selected=assistant.getFile();
    const label=downloads.querySelector("summary");
    label.removeAttribute("data-i18n");
    const model=verified.get(selected);
    label.textContent=model?"Qwen3 "+model+" · "+t("modelOptions"):t("downloadModel");
    remove.hidden=!selected;
    install.disabled=!file.files[0];
  }
  const histories=[[],[]],drafts=["",""];
  const history=()=>histories[Number(remote)];
  function render(){
    log.replaceChildren();
    for(const {role,content} of history()){
      const n=element(role==="user"?"strong":"p");n.dir="auto";n.textContent=content;log.append(n);
    }
    clear.hidden=!history().length;
    log.scrollTop=log.scrollHeight;
  }
  function busy(value){
    send.hidden=value;stop.hidden=!value;question.readOnly=value;
    remove.disabled=file.disabled=value;install.disabled=value||!file.files[0];
  }
  function cancel(){job?.abort();job=null;busy(false);status.textContent="";}
  function switchMode(value){
    cancel();if(value)releaseModel();drafts[Number(remote)]=question.value;remote=value;question.value=drafts[Number(remote)];
    models=null;consent.checked=false;notice.hidden=!remote;downloads.hidden=remote;
    offline.setAttribute("aria-pressed",String(!remote));online.setAttribute("aria-pressed",String(remote));
    render();
  }
  const progress=p=>{status.textContent=p===1?"Qwen3 …":"SHA-256 · "+Math.floor(p*100)+"%";};
  function failed(error){
    status.textContent=t(["wrongFile","runtime","tooLong","timeout","busy"].includes(error?.message)?error.message:remote?"unavailable":"fallback");
  }
  async function connect(){
    models=null;
    if(!consent.checked)return;
    const task=job=new AbortController();busy(true);status.textContent=t("connecting");
    try{
      const ids=await availableModels(task.signal);
      if(task===job){models=ids;status.textContent=t("reachable")+" · "+ids.join(" / ");}
    }catch(error){if(task===job)failed(error);}
    finally{if(task===job){busy(false);job=null;}}
  }
  async function askOnline(user,signal,partial){
    const previous=onlineContext(histories[1],user.content);
    const ids=models??await availableModels(signal);
    signal.throwIfAborted();
    const result=await json("chat/completions",signal,{models:ids,stream:true,temperature:0.3,max_tokens:384,
      messages:[{role:"system",content:"Reply concisely in the user's language. Explain uncertainty. Never invent measurements or sources. No equipment control or app access."},...previous,user]},partial);
    const choice=result.choices?.[0],answer=choice?.message?.content;
    if(result.choices?.length!==1||choice?.message?.tool_calls||choice?.message?.function_call||!ids.includes(result.model)||typeof answer!=="string"||!answer.trim()||answer.length>8000||
      !["stop","length"].includes(choice.finish_reason))throw Error("response");
    return {answer,model:result.model+(choice.finish_reason==="length"?" …":"")};
  }
  send.onclick=async()=>{
    const text=question.value.trim();
    if(job||!text)return;
    if(remote&&!consent.checked){consent.focus();return;}
    if(!remote&&!assistant.getFile()){downloads.open=true;status.textContent=t("chooseFile");return;}
    const user={role:"user",content:text},task=job=new AbortController();
    const timer=setTimeout(()=>task.abort(),remote?60000:301000);
    busy(true);status.textContent=t("queued");
    const reply=element("p");reply.dir="auto";
    const line=element("strong");line.dir="auto";line.textContent=text;log.append(line,reply);log.scrollTop=log.scrollHeight;
    try{
      const preview=partial=>{
          if(job===task){reply.textContent=partial;log.scrollTop=log.scrollHeight;}
      };
      const result=remote?await askOnline(user,task.signal,preview):
        await localInference(assistant.getFile(),dialogue(text,i18n.getLocale(),history(),assistant.context()),task.signal,progress,preview);
      if(task!==job)return;
      task.signal.throwIfAborted();
      if(!remote){verified.set(assistant.getFile(),result.model);modelLabel();}
      const rows=history();
      rows.push(user,{role:"assistant",content:result.answer});
      if(rows.length>24)rows.splice(0,2);
      question.value="";status.textContent=(remote?"":"Qwen3 ")+result.model;
    }catch(error){if(task===job){models=null;failed(task.signal.aborted?Error("timeout"):error);}}
    finally{clearTimeout(timer);if(task===job){busy(false);job=null;render();}}
  };
  question.onkeydown=e=>{
    if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();send.click();}
  };
  offline.onclick=()=>switchMode(false);online.onclick=()=>switchMode(true);
  stop.onclick=()=>{cancel();render();};
  consent.onchange=()=>{if(!consent.checked){models=null;cancel();render();}else if(remote)void connect();};
  clear.onclick=()=>{cancel();releaseModel();history().length=0;question.value="";render();};
  file.addEventListener("change",()=>{revision++;cancel();releaseModel();modelLabel();render();});
  install.onclick=async()=>{
    const selected=file.files[0];if(!selected||job)return;
    revision++;
    const task=job=new AbortController();busy(true);
    try{
      const result=await localInference(selected,{verifyOnly:true},task.signal,progress);
      task.signal.throwIfAborted();
      await modelStore(selected,task.signal);
      if(job!==task)return;
      verified.set(selected,result.model);
      assistant.setCached(selected);modelLabel();
      if(job===task)status.textContent="Qwen3 "+result.model+" ✓";
    }catch(error){if(job===task)failed(error);}
    finally{if(job===task){busy(false);job=null;}}
  };
  remove.onclick=async()=>{
    if(job)return;
    revision++;cancel();assistant.cancel();releaseModel();
    const task=job=new AbortController();busy(true);
    try{
      await modelStore(null,task.signal);
      if(job!==task)return;
      file.value="";assistant.setCached(null);modelLabel();
    }catch{if(job===task)status.textContent=i18n.t("errors.saveFailed");}
    finally{if(job===task){job=null;busy(false);}}
  };
  modelStore().then(value=>{if(!revision&&!file.files[0]&&value instanceof Blob){assistant.setCached(value);modelLabel();}})
    .catch(()=>{remove.title=i18n.t("errors.archiveUnreadable");});
  function localize(){modelLabel();if(job)busy(true);question.setAttribute("aria-label",t("chat"));question.placeholder=t("message");}
  function invalidate(){
    if(!remote)cancel();
    releaseModel();histories[0].length=0;drafts[0]="";
    if(!remote){question.value="";render();}
  }
  i18n.onLocaleChange(()=>{cancel();releaseModel();render();localize();});localize();switchMode(false);
  function close(){switchMode(false);releaseModel();}
  document.addEventListener("visibilitychange",()=>{if(document.hidden){cancel();releaseModel();render();}});
  return {close,invalidate,addProviders(node){local.append(node);}};
}
