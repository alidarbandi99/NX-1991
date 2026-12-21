// Private to Climate. Only the local worker may see these observations.
export function dialogue(text,locale,history,snapshot){
  const clean=value=>String(value).replace(/[<>]/g,"");
  const turn=(role,value)=>"<|im_start|>"+role+"\n"+clean(value)+"<|im_end|>\n";
  const terms=text.toLowerCase().split(/[^\p{L}\d]+/u).filter(w=>w.length>1);
  const rows=(snapshot?.analysis.rows??[]).filter(r=>Number.isFinite(r.current));
  const score=r=>terms.filter(w=>r.key.toLowerCase().includes(w)||r.label?.includes(w)).length*10000+(r.stress||0);
  const evidence=rows.sort((a,b)=>score(b)-score(a)).slice(0,12).map(r=>{
    const ref=r.bound?.reference??r.bound?.source;
    return [r.key,r.current,r.unit,r.bound&&"range "+r.bound.min+".."+r.bound.max,
      r.stress!=null?"minutes outside "+r.stress+"/"+r.assessed:null,ref].filter(x=>x!=null).join(" ");
  });
  const language={fa:"Persian (فارسی)",de:"German",en:"English",es:"Spanish",nl:"Dutch",zh:"Chinese"}[locale]??locale;
  const system="Reply briefly in "+language+". Use only given farm data. State uncertainty. Never invent numbers, sources or diagnoses. No equipment control. /no_think";
  const reading=snapshot?.report.reading;
  const facts=reading?[reading.crop,reading.timestamp,...evidence,
    Number.isFinite(snapshot.report.physics?.leaf_dewpoint_margin_c)?
      "leaf minus dewpoint C "+snapshot.report.physics.leaf_dewpoint_margin_c:null,
    snapshot.analysis.incomplete?"incomplete journal":null,
    snapshot.analysis.lightMinutes?"light mol/m² "+snapshot.analysis.photons+" over "+snapshot.analysis.lightMinutes+" minutes":null
  ].filter(Boolean).join("\n"):"";
  const prior=history.slice(-4).map(m=>turn(m.role,m.content.slice(0,280))).join("");
  return {chat:true,prompt:turn("system",system+(facts?"\nObservations:\n"+facts:""))+prior+turn("user",text)+"<|im_start|>assistant\n<think>\n\n</think>\n\n"};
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
