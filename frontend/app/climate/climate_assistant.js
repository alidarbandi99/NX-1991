import {numberFormatter,parseAssayInput} from "../formatting.js";
import {downloadBlob} from "../download.js";
import {analyzeWindow,snapshotWindow,stages} from "./climate_window.js";
import {equipment,compare} from "./climate_options.js";
import {decision,localInference} from "./climate_inference.js";
import {explain,waterDemand} from "./climate_reasoning.js";
import {appendExpertAction} from "./climate_reading_view.js";

export function mountAssistant({root,api,i18n,getLocalReport,getBank,getDynamic}){
  const ai=k=>i18n.t("climate.ai."+k), t=k=>i18n.t("science."+k);
  const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  const panel=el("section");panel.className="cl-assistant cl-tool-results";
  root.prepend(panel);
  const label=(tag,key)=>{
    const n=el(tag,ai(key));n.dataset.i18n="climate.ai."+key;return n;
  };
  const button=key=>{const n=label("button",key);n.type="button";n.className="btn btn--outline";return n;};
  const control=(host,key,unit="",input=el("input"))=>{
    const l=el("label");l.append(label("span",key),document.createTextNode(" "+unit),input);
    host.append(l);if(input.tagName==="INPUT")input.inputMode="decimal";
    return input;
  };
  const stage=el("select"),field=el("div"),heading=el("h3");
  panel.append(heading);
  control(panel,"stage","",stage);
  const progress=control(field,"progress");
  const eto=el("input"),etoLabel=el("label","ETo • mm/d");
  eto.inputMode="decimal";etoLabel.append(eto);field.append(etoLabel);
  const rain=control(field,"rain","mm/d");
  field.append(label("small","water"));
  const settings=el("details"),grid=el("div"),inputs={};
  grid.className="climate-grid";
  settings.append(label("summary","compare"),label("p","limits"),grid);
  for(const [key,[,,unit,light]] of Object.entries(equipment)){
    inputs[key]=[control(grid,key,unit),light?control(grid,key,"|ΔPPFD| µmol/m²/s"):null];
  }
  const run=button("run"),stop=button("stop"),save=el("button","JSON • 24 h");
  save.type="button";save.className="btn btn--outline";
  const status=el("p"),output=el("div"),focus=el("details"),answer=el("div");
  const question=el("input");question.maxLength=120;question.dir="auto";
  const infer=button("focus");
  focus.append(label("summary","focus"));
  const downloads=el("div"); downloads.className="cl-model-downloads";
  const downloadState=el("small");downloadState.dataset.modelState="";downloads.append(downloadState);
  for(const [size,mb,bytes,commit] of [["0.6","397 MB",396705472,"f2d6f9ca53a254cc379437c49e4b2eb447f779df"],["1.7","1.11 GB",1107409472,"bd59ef4c1c7af8b7ade0d473f3ab0d48b9f1d338"]]){
    const name="Qwen3-"+size+"B";
    const b=el("button",name+" · "+mb);b.type="button";b.dataset.modelSize=size;b.dataset.bytes=String(bytes);
    b.dataset.url="https://huggingface.co/unsloth/"+name+"-GGUF/resolve/"+commit+"/"+name+"-Q4_K_M.gguf?download=true";downloads.append(b);
  }
  focus.append(question,infer);
  status.setAttribute("role","status");answer.setAttribute("aria-live","polite");
  const tools=el("details");
  tools.append(label("summary","tools"),settings,focus,save);
  panel.append(field,run,stop,status,answer,output,tools);
  const advanced=el("details");advanced.append(label("summary","tools"),stage.parentElement,field,tools);document.getElementById("climateSimpleReport").append(advanced);
  output.className="cl-analysis-body";
  let controller,snapshot,identity,cached;
  function busy(value){run.disabled=value;run.hidden=value||!!snapshot;stop.hidden=!value;infer.disabled=value;save.disabled=value||!snapshot;}
  function cancel(){

    controller?.abort();controller=null;answer.replaceChildren();if(snapshot)delete snapshot.selection;busy(false);status.textContent="";
  }
  function clear(){snapshot=null;cancel();output.replaceChildren();answer.replaceChildren();}
  function sync(){
    const r=getLocalReport()?.reading,profile=getBank()?.field_profiles?.[r?.crop];
    const key=JSON.stringify([r?.zone_id,r?.station_id,r?.crop,r?.timestamp?.slice(0,10)]);
    const last=identity===key?stage.value:"";
    if(identity!==key){
      clear();identity=key;
      for(const input of [...grid.querySelectorAll("input"),progress,eto,rain])input.value="";
    }
    const options=profile?["unspecified","initial","development","mid","late","end"]:["general",...r?.crop==="pepper"?Object.keys(stages):[]];
    stage.replaceChildren(...options.map(k=>new Option(ai(k),k)));
    if(options.includes(last))stage.value=last;
    stage.parentElement.hidden=options.length===1;
    heading.textContent=ai("title");
    field.hidden=!profile||stage.value==="unspecified";settings.hidden=Boolean(profile);
    progress.parentElement.hidden=!["late","development"].includes(stage.value);
    question.placeholder=i18n.t("climate.ask.placeholder");
    question.setAttribute("aria-label",i18n.t("climate.ask.question"));
  }
  function render(data,selected=null){
    const {analysis,cases,scenarios,report,water}=data;
    const nf=numberFormatter(i18n.getLocale(),{maximumFractionDigits:3});
    const fmt=v=>Number.isFinite(v)?nf.format(v):"—";
    const isolate=s=>"\u2066"+s+"\u2069";
    const pair=xs=>isolate(xs[0]===xs[1]?fmt(xs[0]):xs.map(fmt).join(" – "));
    const describe=row=>t(row.key)+" "+isolate(fmt(row.current)+" "+row.unit)+
      (row.bound&&Number.isFinite(row.current)?" ["+pair([row.bound.min,row.bound.max])+"]":"")+
      (row.stress>0?" · "+ai("stress")+" "+isolate(fmt(row.stress)+" / "+fmt(row.assessed)):"")+
      (Number.isFinite(row.trend.rate)?" ("+fmt(row.trend.rate)+"/h)":"");
    const host=selected?answer:output;
    const chosen=(type,index)=>!selected||(selected.type===type&&selected.index===index);
    if(!selected){
      if(analysis.model.stage==="unspecified")host.append(label("p","chooseStage"));
      host.append(el("small",isolate(report.reading.timestamp)+" · "+ai("note")));
      const margin=report.physics.leaf_dewpoint_margin_c;
      if(Number.isFinite(margin))host.append(el("strong",t("leaf_dewpoint_margin_c")+" "+isolate(fmt(margin)+" °C")));
    }
    if(water&&chosen("water",0)){
      host.append(el("p","Kc "+pair(water.kc)+(water.etc?" · ETc "+pair(water.etc)+" mm/d":" · ETo —")+
        (water.balance?" · ETc − Pe "+pair(water.balance)+" mm/d":"")),el("small",getBank().field_source));
    }
    cases.forEach((row,i)=>{
      if(!chosen("case",i))return;
      host.append(el("p",fmt(row.priority)+" · "+ai(row.key)),el("small",row.metrics.map(describe).join(" • ")));
    });
    if(selected?.type==="action")appendExpertAction(host,report.expert.actions[selected.index],t,nf.format,el);
    if(!selected&&analysis.model.origin){
      const dli=analysis.limits.dli;
      host.append(el("p",(analysis.lightMinutes>=1440?"DLI":ai("partial"))+" · "+fmt(analysis.photons)+" mol/m² · "+
        fmt(analysis.lightMinutes)+" min"+(dli?" · "+t("targetSource")+" "+pair([dli.min,dli.max])+" mol/m²/d":"")));
      if(dli)host.append(el("small",dli.source));
    }
    scenarios.forEach((row,i)=>{
      if(!chosen("scenario",i))return;
      const v=row.last;
      host.append(el("p",(row.preferred?"★ ":"")+ai(row.name)+" "+fmt(row.fraction*100)+"% · "+fmt(row.minutes)+" min · "+
        (v?fmt(v.air_temp_c)+" °C · "+fmt(v.rh_percent)+"% · VPD "+fmt(v.leaf_vpd_kpa)+" kPa"+
        (row.photonDelta?" · Δ "+fmt(row.photonDelta)+" mol/m²":"")+(row.condensation?" · "+t("expert_avoid_condensation"):""):t("invalid"))));
    });
    if(!analysis.model.origin)return;
    const list=selected?host:el("details");
    if(!selected){list.append(label("summary","details"));host.append(list);}
    analysis.rows.forEach((row,i)=>{
      if(!chosen("metric",i))return;
      const {bound,trend}=row;
      const card=el("section");
      card.append(el("strong",describe(row)),el("p",ai("coverage")+" "+fmt(row.covered)));
      if(bound){
        if(!Number.isFinite(row.current))card.append(el("p",pair([bound.min,bound.max])+" "+row.unit));
        if(!row.stress)card.append(el("p",ai("stress")+" "+isolate(fmt(row.stress)+" / "+fmt(row.assessed))));
        card.append(el("small",bound.reference??bound.source));
      }
      else card.append(el("small",ai("missing")));
      if(Number.isFinite(trend.mae))card.append(el("p",(trend.kind?"ARX · ":"")+"MAE "+fmt(trend.mae)+" / "+fmt(trend.base)+" "+row.unit+
        (Number.isFinite(trend.estimate)?" · +"+fmt(trend.horizon)+" min → "+fmt(trend.estimate):" · "+i18n.t("climate.ask.withheld"))));
      list.append(card);
    });
  }
  async function analyze(withModel){
    clear();sync();
    const report=getLocalReport(),bank=getBank(),profile=bank?.field_profiles?.[report?.reading?.crop];
    if(!report?.reading||!bank){
      status.textContent=t("cloudNeedReading");
      return;
    }
    const current=controller=new AbortController(),active=()=>controller===current&&!current.signal.aborted;

    busy(true);status.textContent=ai("run")+" …";
    try{
      const capacity={};
      function readCapacity(){
      if(!profile)for(const [name,[input,delta]] of Object.entries(inputs)){
        const max=parseAssayInput(input.value),ppfd=delta?parseAssayInput(delta.value):null;
        if(max===null&&ppfd===null)continue;
        if(!Number.isFinite(max)||!(max>0)||delta&&(!Number.isFinite(ppfd)||!(ppfd>0)))throw Error();
        capacity[name]={max,ppfd};
      }
      }
      readCapacity();
      const values=[progress,eto,rain].map(x=>x.parentElement.hidden?null:parseAssayInput(x.value));
      const evaluateWater=profile&&stage.value!=="unspecified";
      const water=evaluateWater?waterDemand(profile,stage.value,...values):null;
      if(evaluateWater&&(!water||!Number.isFinite(values[1]??0)||!Number.isFinite(values[2]??0)||values.some(x=>x!==null&&!(x>=0))))throw Error();
      // First advice is synchronous. Journal IO, optional simulation and LLM
      // enhancement never gate a decision based on the current reading.
      const instant=snapshotWindow(report,bank,stage.value);
      snapshot={analysis:instant,cases:explain(report,instant),scenarios:[],water,report};render(snapshot);
      const analysis=await analyzeWindow(api,report,bank,stage.value);
      if(!active())return;
      const cases=explain(report,analysis);
      const scenarios=[];
      const data={analysis,cases,scenarios,water,report};
      snapshot=data;output.replaceChildren();render(data);
      status.textContent=analysis.incomplete?t("journalError"):"";
      if(Object.keys(capacity).length){
        async function compareScenarios(){
        try{
          const options=await compare(api,report,getDynamic(),analysis.limits,capacity,active);
          if(!active())return;
          scenarios.push(...options);output.replaceChildren();render(data);
        }catch{if(active())status.textContent=ai("limits");}
        }
        await compareScenarios();
      }
      if(!withModel||!active())return;
      async function runModel(){
      const request=decision(report,analysis,scenarios,question.value,cases,water);
      const result=await localInference(cached,request,current.signal,p=>{
        if(active())status.textContent=p===1?"Qwen3 …":"SHA-256 · "+Math.floor(100*p)+"%";
      });
      if(active()){
        status.textContent="Qwen3 "+result.model+" · Q4_K_M";
        snapshot.selection={model:result.model,evidence:result.item};
        answer.append(el("strong",ai("focus")));render(data,result.item);
      }
      }
      await runModel();
    }catch(error){
      if(active())status.textContent=snapshot?ai(["wrongFile","runtime","busy","timeout","tooLong"].includes(error.message)?error.message:"fallback"):t("invalid");
    }finally{if(active()){busy(false);controller=null;}}
  }
  save.onclick=()=>{
    if(snapshot)downloadBlob(new Blob([JSON.stringify(snapshot,null,2)],{type:"application/json"}),"climate-24h.json");
  };
  stage.onchange=()=>{clear();sync();if(!["development","late"].includes(stage.value))void analyze(false);};
  grid.oninput=field.oninput=clear;
  question.oninput=()=>{cancel();answer.replaceChildren();};
  run.onclick=()=>analyze(false);infer.onclick=()=>analyze(true);stop.onclick=cancel;
  i18n.onLocaleChange(()=>{clear();sync();});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)cancel();});
  clear();sync();
  return {clear,sync,cancel,downloads,place(action){if(action==="reports")advanced.append(panel);else if(action==="online")root.prepend(panel);},getFile:()=>cached,setCached:value=>{cached=value;},
    context:()=>{const report=getLocalReport();if(!report?.reading)return null;const fresh=snapshot&&JSON.stringify(snapshot.report.reading)===JSON.stringify(report.reading)?snapshot:{report,analysis:snapshotWindow(report,getBank(),stage.value)};return {...fresh,analysis:{...fresh.analysis,rows:fresh.analysis.rows.map(r=>({...r,label:t(r.key)}))}};},
    open(){sync();if(getLocalReport()?.reading&&!snapshot&&!controller)void analyze(false);}};
}

