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
  const ranked=data.filter(m=>m.context_length>=2048&&m.x_horde?.workers>0)
    .map(m=>({id:m.id,rank:preference.findIndex(re=>re.test(m.id)),load:m.x_horde.queued/m.x_horde.workers}))
    .filter(m=>m.rank>=0).sort((a,b)=>a.rank-b.rank||a.load-b.load);
  if(!ranked.length)throw Error();
  const ready=ranked.filter(m=>m.load<1024).sort((a,b)=>a.load-b.load||a.rank-b.rank);
  return (ready.length&&ranked[0].load>=1024?[ranked[0],...ready.slice(0,2)]:[ranked[0]]).map(m=>m.id);
}
async function json(path,signal,payload){
  const response=await fetch(endpoint+path,{signal,redirect:"error",credentials:"omit",cache:"no-store",
    referrerPolicy:"no-referrer",...(payload?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}:{})});
  if(!response.ok||Number(response.headers.get("Content-Length"))>1500000)throw Error();
  return response.json();
}
export async function availableModels(signal){
  const task=new AbortController(),abort=()=>task.abort();
  const timer=setTimeout(abort,8000);
  signal.addEventListener("abort",abort,{once:true});
  try{return selectModels((await json("models",task.signal)).data);}
  finally{clearTimeout(timer);signal.removeEventListener("abort",abort);}
}

// One explicit submission, no background retries, no tool access or HTML.
export function mountChat(root,i18n,local,cancelLocal){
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
  question.dir="auto";question.rows=3;question.maxLength=1400;
  const send=element("button","send"),stop=element("button","stop"),clear=element("button","erase");
  chat.append(element("small","sharing"),status,log,question,send,stop,clear);
  root.prepend(modes,chat);
  let job,models,history=[];
  function busy(value){send.disabled=value;stop.hidden=!value;question.readOnly=value;}
  function cancel(){job?.abort();job=null;busy(false);status.textContent="";}
  function visible(active){
    chat.hidden=!active;local.hidden=active;
    offline.setAttribute("aria-pressed",String(!active));online.setAttribute("aria-pressed",String(active));
  }
  function close(){cancel();visible(false);}
  async function connect(){
    cancelLocal();cancel();visible(true);models=null;
    const task=job=new AbortController();busy(true);status.textContent=t("connecting");
    try{
      const ids=await availableModels(task.signal);
      if(task===job){models=ids;status.textContent=t("reachable");}
    }catch{if(task===job)status.textContent=t("unavailable");}
    finally{if(task===job){busy(false);job=null;}}
  }
  send.onclick=async()=>{
    const text=question.value.trim();
    if(job||!text||chat.hidden)return;
    const user={role:"user",content:text};
    const task=job=new AbortController(),timer=setTimeout(()=>task.abort(),8000);
    busy(true);status.textContent=t("queued");
    try{
      const ids=models??await availableModels(task.signal);
      if(task!==job||task.signal.aborted)return;
      const result=await json("chat/completions",task.signal,{models:ids,temperature:0.3,max_tokens:384,
        messages:[{role:"system",content:"Reply concisely in the language of the user. Be honest about uncertainty. You have no access to equipment or app data."},...history.slice(-2),user]});
      const choice=result.choices?.[0],answer=choice?.message?.content;
      if(task!==job)return;
      if(!ids.includes(result.model)||typeof answer!=="string"||!answer.trim()||answer.length>8000||
        !["stop","length"].includes(choice.finish_reason))throw Error();
      history=[user,{role:"assistant",content:answer}];
      for(const [tag,line] of [["strong",text],["p",answer]]){
        const n=element(tag);n.dir="auto";n.textContent=line;log.append(n);
      }
      while(log.childElementCount>12)log.firstChild.remove();
      question.value="";status.textContent=result.model+(choice.finish_reason==="length"?" …":"");
      log.scrollTop=log.scrollHeight;
    }catch{if(task===job){models=null;status.textContent=t("unavailable");}}
    finally{clearTimeout(timer);if(task===job){busy(false);job=null;}}
  };
  offline.onclick=close;online.onclick=connect;stop.onclick=cancel;
  clear.onclick=()=>{cancel();history=[];question.value="";log.replaceChildren();};
  function localize(){question.setAttribute("aria-label",t("send"));question.placeholder=i18n.t("climate.ask.placeholder");}
  i18n.onLocaleChange(localize);localize();close();
  document.addEventListener("visibilitychange",()=>{if(document.hidden)cancel();});
  return {close,addProviders(node){chat.append(node);}};
}
