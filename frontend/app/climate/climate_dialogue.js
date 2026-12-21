// Private to Climate. Only the local worker may see these observations.
export function dialogue(text,locale,history,snapshot){
  const clean=value=>String(value).replace(/[<>]/g,"");
  const turn=(role,value)=>"<|im_start|>"+role+"\n"+clean(value)+"<|im_end|>\n";
  // Normalize search only. Never change the original question or measured values.
  const normalize=value=>String(value??"").normalize("NFKC").toLowerCase()
    .replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\u064B-\u065F]/gu,"");
  const terms=value=>[...new Set(normalize(value).split(/[^\p{L}\d]+/u).filter(w=>w.length>1))];
  const current=terms(text);
  const previous=terms(history.filter(m=>m.role==="user").at(-1)?.content);
  const rows=(snapshot?.analysis?.rows??[]).filter(r=>Number.isFinite(r.current));
  const score=r=>{
    const description=normalize([r.key,r.label,r.unit].join(" "));
    const matches=words=>words.reduce((n,w)=>n+Number(description.includes(w)),0);
    return matches(current)*1000000+matches(previous)*10000+Math.min(9999,r.stress||0);
  };
  const evidence=rows.sort((a,b)=>score(b)-score(a)).slice(0,12).map(r=>{
    const ref=r.bound?.reference??r.bound?.source;
    return [r.key,r.current,r.unit,Number.isFinite(r.bound?.min)&&Number.isFinite(r.bound?.max)?"range "+r.bound.min+".."+r.bound.max:null,
      Number.isFinite(r.stress)&&Number.isFinite(r.assessed)?"minutes outside "+r.stress+"/"+r.assessed:null,ref].filter(x=>x!=null).join(" ");
  });
  const language={fa:"Persian (فارسی)",de:"German",en:"English",es:"Spanish",nl:"Dutch",zh:"Chinese"}[locale]??locale;
  const system="Reply briefly in "+language+". Use only given farm data. State uncertainty. Never invent numbers, sources or diagnoses. No equipment control. /no_think";
  const reading=snapshot?.report?.reading;
  const facts=reading?[reading.crop,reading.timestamp,snapshot.analysis?.model?.stage,...evidence,
    Number.isFinite(snapshot.report.physics?.leaf_dewpoint_margin_c)?
      "leaf minus dewpoint C "+snapshot.report.physics.leaf_dewpoint_margin_c:null,
    snapshot.analysis?.incomplete?"incomplete journal":null,
    snapshot.analysis?.lightMinutes&&Number.isFinite(snapshot.analysis.photons)?"light mol/m² "+snapshot.analysis.photons+" over "+snapshot.analysis.lightMinutes+" minutes":null
  ].filter(Boolean).join("\n"):"";
  // Only prune complete oldest pairs. Retain the current question and observations.
  const recent=history.slice(-6);
  const turns=recent.map(m=>turn(m.role,m.content.length<=420?m.content:m.content.slice(0,260)+" … "+m.content.slice(-150)));
  const prior=turns.join("");
  const prefix=turn("system",system+(facts?"\nObservations:\n"+facts:""));
  const suffix=turn("user",text)+"<|im_start|>assistant\n<think>\n\n</think>\n\n";
  const shorter=[];
  for(let i=2;i<turns.length;i+=2)shorter.push(prefix+turns.slice(i).join("")+suffix);
  if(turns.length)shorter.push(prefix+recent.slice(-2).map(m=>turn(m.role,m.content.length>150?m.content.slice(0,80)+" … "+m.content.slice(-64):m.content)).join("")+suffix);
  // Under pressure, trim low-ranked measurements before dropping the last exchange.
  if(facts){
    const small=turn("system",system+"\nPartial observations:\n"+facts.split("\n").slice(0,6).join("\n"));
    shorter.push(small+recent.slice(-2).map(m=>turn(m.role,m.content.slice(0,120))).join("")+suffix);
  }
  return {chat:true,prompt:prefix+prior+suffix,shorter};
}

// Retain a selected, verified model only on explicit opt-in. Recheck its digest on every load.
export async function modelStore(value,signal){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open("agrinest.climate.model.v1",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("weights");
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  try{
    return await new Promise((resolve,reject)=>{
      signal?.throwIfAborted();
      const tx=db.transaction("weights",value===undefined?"readonly":"readwrite");
      const store=tx.objectStore("weights");
      const req=value===undefined?store.get("qwen"):value===null?store.delete("qwen"):store.put(value,"qwen");
      const cancel=()=>{try{tx.abort();}catch(error){if(error.name!=="InvalidStateError")throw error;}};
      signal?.addEventListener("abort",cancel,{once:true});
      const detach=()=>signal?.removeEventListener("abort",cancel);
      tx.oncomplete=()=>{detach();resolve(req.result);};
      tx.onabort=()=>{detach();reject(tx.error??signal?.reason);};
    });
  }finally{db.close();}
}
