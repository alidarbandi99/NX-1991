// The model can select evidence, never supply numbers, executable instructions
// or a new target. Safety recommendations stay visible in their original order.
export function decision(report,analysis,scenarios,question,cases,water){
  const choices=[],items=[];
  function option(type,index,description){
    if(items.length>=20)return;
    const id=String.fromCharCode(65+items.length);
    choices.push(id);items.push({id,type,index,description});
  }
  for(const [i,row] of cases.entries())option("case",i,[row.key,"priority="+row.priority,...row.metrics.map(m=>m.key+"="+(m.current?.toFixed(2)??"?"))].join(" "));
  if(water?.etc)option("water",0,"FAO crop ET mm "+water.etc.join("-"));
  for(const [i,row] of (analysis.model.stage==="general"?report.expert?.actions??[]:[]).entries())
    option("action",i,[row.code,row.priority,row.current,row.target,row.unit].join(" "));
  for(const [i,row] of scenarios.entries())if(row.preferred)
    option("scenario",i,[row.name,row.fraction,row.last.air_temp_c.toFixed(2),row.last.rh_percent.toFixed(2)].join(" "));
  const indices=analysis.rows.map((_,i)=>i).sort((a,b)=>(analysis.rows[b].stress??0)-(analysis.rows[a].stress??0));
  for(const i of indices){
    const row=analysis.rows[i];
    if(!Number.isFinite(row.current))continue;
    option("metric",i,[row.key,row.current.toFixed(2),row.bound?[row.bound.min,row.bound.max].join("-"):"?",
      row.stress?.toFixed(0)??"?",row.trend.estimate?.toFixed(2)??"?"].join(" "));
  }
  const r=report.reading;
  const prompt="<|im_start|>system\nGreenhouse and open field crop analyst. Choose the single evidence ID most relevant to the question. Prefer serious deviations, condensation and sustained stress. Return only its capital letter. /no_think<|im_end|>\n<|im_start|>user\n"+
    [r.crop,r.period,analysis.model.stage,question.replace(/[<>]/g,"").slice(0,120),
      "Action: priority current target. Scenario: fraction T RH. Metric: value range minutes_out forecast.",
      ...items.map(x=>x.id+" "+x.description)].join("\n")+"<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n";
  return {items,prompt,choices};
}
export function localInference(file,request,signal,progress){
  return new Promise((resolve,reject)=>{
    const memory=navigator.deviceMemory;
    if(!file||file.size>1150000000||file.size<380000000||memory&&memory<(file.size>650000000?8:4)||
      signal.aborted||request.choices.length<2)throw Error("fallback");
    const worker=new Worker(new URL("./vendor/inference/infer.js",import.meta.url),{type:"module"});
    const stop=()=>finish(null,"fallback");
    const timeout=setTimeout(stop,180000);
    function finish(result,error){
      worker.terminate();clearTimeout(timeout);signal.removeEventListener("abort",stop);
      if(error)reject(Error(error));else resolve(result);
    }
    signal.addEventListener("abort",stop,{once:true});
    worker.onerror=stop;
    worker.onmessage=({data})=>{
      if(Number.isFinite(data.progress)){progress(data.progress);return;}
      const item=request.items.find(x=>x.id===data.choice);
      finish({item,model:data.model},item?null:data.error||"fallback");
    };
    try{worker.postMessage({file,choices:request.choices,prompt:request.prompt});}catch{stop();}
  });
}
