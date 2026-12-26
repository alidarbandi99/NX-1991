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
  const system="Respond naturally in "+language+". Follow the user's requested scope and level of detail. Use general agronomic knowledge and explain plausible mechanisms, alternatives and actionable advice even when observations are incomplete. Distinguish user hypotheses from farm measurements and the specialized engine result. Never invent measured values or sources. Do not claim a calculation was performed when it was not. No equipment control.";
  const reading=snapshot?.report?.reading;
  const facts=reading?[reading.crop,reading.timestamp,snapshot.analysis?.model?.stage,...evidence,
    Number.isFinite(snapshot.report.physics?.leaf_dewpoint_margin_c)?
      "leaf minus dewpoint C "+snapshot.report.physics.leaf_dewpoint_margin_c:null,
    snapshot.analysis?.incomplete?"incomplete journal":null,
    snapshot.groundedAnswer?"Specialized engine result: "+snapshot.groundedAnswer.slice(0,6000):null,
    snapshot.analysis?.lightMinutes&&Number.isFinite(snapshot.analysis.photons)?"light mol/m² "+snapshot.analysis.photons+" over "+snapshot.analysis.lightMinutes+" minutes":null
  ].filter(Boolean).join("\n"):(snapshot?.groundedAnswer?"Specialized engine result (general knowledge, no measured farm data): "+snapshot.groundedAnswer.slice(0,6000):"");
  // Only prune complete oldest pairs. Retain the current question and observations.
  const recent=history.slice(-6);
  const turns=recent.map(m=>{
    const value=m.role==="assistant"&&m.languageModel?m.content+"\nLocal language-model explanation: "+m.languageModel:m.content;
    return turn(m.role,value.length<=1200?value:value.slice(0,650)+" … "+value.slice(-540));
  });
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
    const compact=turn("system",system+(snapshot?.groundedAnswer?"\nSpecialized engine excerpt:\n"+snapshot.groundedAnswer.slice(0,900):""));
    shorter.push(compact+suffix);
  }
  return {chat:true,prompt:prefix+prior+suffix,shorter};
}

// Retain a selected, verified model only on explicit opt-in. Recheck its digest on every load.
export async function modelStore(value,signal,key="qwen"){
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
      const req=value===undefined?store.get(key):value===null?store.delete(key):store.put(value,key);
      const cancel=()=>{try{tx.abort();}catch(error){if(error.name!=="InvalidStateError")throw error;}};
      signal?.addEventListener("abort",cancel,{once:true});
      const detach=()=>signal?.removeEventListener("abort",cancel);
      tx.oncomplete=()=>{detach();resolve(req.result);};
      tx.onabort=()=>{detach();reject(tx.error??signal?.reason);};
    });
  }finally{db.close();}
}

// Deterministic conversation is available even when no downloadable LLM is installed.
// Local only; reports and history never enter the volunteer online service.
export function localReply(text,locale,history,snapshot,label=k=>k){
  const translations={
    fa:["سلام! من دستیار اقلیم هستم. درباره دما، رطوبت، VPD، نور یا وضعیت گلخانه بپرسید.","خواهش می‌کنم. سؤال دیگری درباره اقلیم دارید؟","ابتدا دما و رطوبت داخل گلخانه را در تنظیمات ثبت کنید تا بر اساس داده واقعی پاسخ بدهم.","مقدار اندازه‌گیری‌شده","بازه هدف","هدف مستند موجود نیست","این پارامتر هنوز اندازه‌گیری نشده است؛ مقدار آن را در تنظیمات ثبت کنید.","داخل محدوده","کمتر از حد هدف","بالاتر از حد هدف","دستیار محلی","از داده‌های ثبت‌شده می‌توانم وضعیت دما، رطوبت، VPD، نور، CO₂ و ریشه را بررسی کنم. سؤال مشخصی دارید؟"],
    en:["Hello! I am the climate assistant. Ask about temperature, humidity, VPD, light or greenhouse conditions.","You're welcome. Any other climate questions?","Enter indoor temperature and humidity in settings so I can answer from real data.","Measured","Target range","No documented target","This metric is not measured; enter it in settings.","Within range","Below target","Above target","Local assistant","I can review temperature, humidity, VPD, light, CO₂ and root conditions from recorded data. What would you like to know?"],
    de:["Hallo! Ich bin der Klima-Assistent. Fragen Sie nach Temperatur, Feuchte, VPD oder Licht.","Gern geschehen.","Bitte Temperatur und Luftfeuchte in den Einstellungen erfassen.","Messwert","Zielbereich","Kein belegter Zielwert","Diesen Messwert bitte erfassen.","Im Bereich","Unter Ziel","Über Ziel","Lokaler Assistent","Ich kann die erfassten Klimawerte prüfen. Was möchten Sie wissen?"],
    es:["¡Hola! Soy el asistente climático. Pregunte por temperatura, humedad, VPD o luz.","De nada.","Registre temperatura y humedad interior en ajustes.","Medido","Rango objetivo","Sin objetivo documentado","Registre este dato en ajustes.","En rango","Por debajo","Por encima","Asistente local","Puedo revisar los datos climáticos registrados. ¿Qué desea saber?"],
    nl:["Hallo! Ik ben de klimaatassistent. Vraag naar temperatuur, vochtigheid, VPD of licht.","Graag gedaan.","Voer temperatuur en luchtvochtigheid in bij instellingen.","Gemeten","Doelbereik","Geen gedocumenteerd doel","Voer deze meting in bij instellingen.","Binnen bereik","Onder doel","Boven doel","Lokale assistent","Ik kan de geregistreerde klimaatmetingen beoordelen. Wat wilt u weten?"],
    zh:["您好！我是气候助手，可以询问温度、湿度、VPD或光照。","不客气。","请在设置中记录室内温度和湿度。","实测","目标范围","无有据可查的目标","请在设置中录入该测量值。","范围内","低于目标","高于目标","本地助手","我可以检查已记录的气候数据。您想了解什么？"]
  };
  const m=translations[locale]||translations.en,normalize=x=>String(x||"").toLowerCase().replace(/ي/g,"ی").replace(/ك/g,"ک").trim();
  const question=normalize(text),last=normalize(history.filter(x=>x.role==="user").at(-1)?.content);
  const model=m[10],respond=answer=>({answer,model,ruleBased:true});
  if(/^(سلام|درود|hello|hi|hey|hallo|hola|你好)[\s!?.؟]*$/iu.test(question))return respond(m[0]);
  if(/^(ممنون|مرسی|تشکر|thanks|thank you|danke|gracias|bedankt|谢谢)[\s!?.؟]*$/iu.test(question))return respond(m[1]);
  if(!snapshot?.report?.reading)return respond(m[2]);
  const query=/^(چرا|یعنی چی|بیشتر|why|how|warum|por qué|waarom|为什么)[\s?؟]*$/iu.test(question)?last:question;
  const patterns=[
    [/vpd|وی.?پی.?دی|کسری فشار|بخار/iu,["leaf_vpd_kpa","air_vpd_kpa","dewpoint_c"]],
    [/ریشه|root|wurzel|raíz|wortel|根/iu,["rootzone_temp_c","rootzone_vwc_percent"]],
    [/رطوبت|humidity|feucht|humedad|vocht|湿度/iu,["rh_percent","outside_rh_percent"]],
    [/دما|temperature|temperatur|temperatura|温度/iu,["air_temp_c","leaf_temp_c","outside_temp_c"]],
    [/نور|فتوسنتز|light|licht|luz|光照|ppfd|lux/iu,["ppfd_umol_m2_s","outside_ppfd_umol_m2_s"]],
    [/co₂|co2|کربن|دی.?اکسید|carbon|二氧化碳/iu,["co2_ppm","outside_co2_ppm"]]
  ];
  const matched=patterns.filter(([re])=>re.test(query)).flatMap(([,keys])=>keys);
  const summary=/وضعیت|خلاصه|تحلیل|گزارش|status|summary|analyse|resumen|情况/iu.test(query);
  if(!matched.length&&!summary)return respond(m[11]);
  const rows=snapshot.analysis?.rows||[];
  const output=(summary?rows.filter(r=>Number.isFinite(r.current)).slice(0,8):rows.filter(r=>matched.includes(r.key))).map(r=>{
    const name=label(r.key);
    if(!Number.isFinite(r.current))return name+": "+m[6];
    const fmt=v=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(v);
    const bound=r.bound;
    const target=Number.isFinite(bound?.min)&&Number.isFinite(bound?.max)?m[4]+": "+fmt(bound.min)+"–"+fmt(bound.max)+" "+r.unit+"؛ "+m[r.current<bound.min?8:r.current>bound.max?9:7]:m[5];
    return name+": "+m[3]+" "+fmt(r.current)+" "+r.unit+" · "+target;
  });
  return respond(output.join("\n")||m[11]);
}

