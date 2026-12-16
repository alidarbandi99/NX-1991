// Mobile Soil Laboratory view. Existing controller owns every measurement, report and persistence operation.
import { renderSoilAssessment, renderSoilTexture } from "./soil_lab_visuals.js";
import metadata from "./crop_profile_metadata.js";
const ns="http://www.w3.org/2000/svg";
const icons={samples:"home-layers",fields:"home-map",ph:"home-flask",coverage:"home-reports",ec:"home-drop",om:"home-leaf",physical:"home-layers",plus:"home-flask",compare:"home-modules",report:"home-reports"};
const icon=id=>'<svg class="sl-icon" aria-hidden="true"><use href="#'+id+'"/></svg>';
const keys=["overview","analysis","texture","fertility","history"];
const labels={
en:["Overview","Analysis","Texture","Fertility","History","Reference & settings","No sample selected","Samples","Fields","Sample pH","Coverage","Fertility screen","Soil texture","Main nutrients","Details","Organic matter","Soil physical & root zone","Compaction · root depth · infiltration","New Soil Test","Compare","View Report","Insufficient data","Not classified","No data","Choose","Close","Search","Sand","Silt","Clay"],
fa:["نمای کلی","آنالیز","بافت","حاصلخیزی","سوابق","مرجع و تنظیمات","نمونه انتخاب نشده","نمونه‌ها","زمین‌ها","pH نمونه","پوشش","ارزیابی حاصلخیزی","بافت خاک","عناصر اصلی","جزئیات","ماده آلی","وضعیت فیزیکی و ریشه","تراکم · عمق ریشه · نفوذپذیری","آزمایش جدید","مقایسه","گزارش","داده ناکافی","طبقه‌بندی نشده","بدون داده","انتخاب","بستن","جست‌وجو","شن","سیلت","رس"],
de:["Übersicht","Analyse","Textur","Fruchtbarkeit","Verlauf","Referenz & Einstellungen","Keine Probe ausgewählt","Proben","Felder","Proben-pH","Abdeckung","Fruchtbarkeit","Bodentextur","Hauptnährstoffe","Details","Organische Substanz","Bodenphysik & Wurzelzone","Verdichtung · Wurzeltiefe · Infiltration","Neue Bodenprobe","Vergleichen","Bericht","Unzureichende Daten","Nicht klassifiziert","Keine Daten","Auswählen","Schließen","Suchen","Sand","Schluff","Ton"],
es:["Resumen","Análisis","Textura","Fertilidad","Historial","Referencia y ajustes","Sin muestra seleccionada","Muestras","Parcelas","pH de muestra","Cobertura","Fertilidad","Textura del suelo","Nutrientes principales","Detalles","Materia orgánica","Suelo físico y raíces","Compactación · profundidad · infiltración","Nuevo análisis","Comparar","Informe","Datos insuficientes","Sin clasificar","Sin datos","Elegir","Cerrar","Buscar","Arena","Limo","Arcilla"],
nl:["Overzicht","Analyse","Textuur","Vruchtbaarheid","Historie","Referentie en instellingen","Geen monster geselecteerd","Monsters","Velden","Monster-pH","Dekking","Vruchtbaarheid","Bodemtextuur","Hoofdvoedingsstoffen","Details","Organische stof","Bodemfysica en wortelzone","Verdichting · worteldiepte · infiltratie","Nieuwe bodemtest","Vergelijken","Rapport","Onvoldoende gegevens","Niet geclassificeerd","Geen gegevens","Kiezen","Sluiten","Zoeken","Zand","Silt","Klei"],
zh:["概览","分析","质地","肥力","历史","参考与设置","未选择样本","样本","地块","样本 pH","覆盖率","肥力筛查","土壤质地","主要养分","详情","有机质","土壤物理与根区","压实 · 根深 · 入渗","新土壤检测","比较","查看报告","数据不足","未分类","无数据","选择","关闭","搜索","砂粒","粉粒","黏粒"]};
export function mountSoilMobile({i18n,getState,format}){
 const root=document.getElementById("soilTestDialog");
 const q=id=>document.getElementById(id);
 const text=n=>(labels[i18n.getLocale()]||labels.en)[n];
 const local=(key)=>i18n.t("science."+key);
 const label=(n)=>'<span data-sl-label="'+n+'"></span>';
 const button=(key,n,extra="")=>'<button type="button" data-sl-go="'+key+'" '+extra+'>'+label(n)+'</button>';
 const stat=(key,n,ic,tone,val)=>'<button type="button" class="sl-stat '+tone+'" data-sl-go="'+key+'">'+icon(ic)+label(n)+'<strong data-sl-value="'+val+'">—</strong></button>';
 const nutrients=["N","P","K","Ca","Mg","S"];
 const node=(tag,cls)=>{const e=document.createElement(tag);e.className=cls;return e};
 const ui=node("div","sl-mobile");
 ui.innerHTML='<div class="sl-hero"><svg class="sl-art" viewBox="0 0 330 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sl-earth" x2=".4" y2="1"><stop stop-color="#b87b42"/><stop offset="1" stop-color="#422515"/></linearGradient><linearGradient id="sl-fade"><stop stop-color="#fff5df"/><stop offset=".42" stop-color="#fff5df" stop-opacity=".8"/><stop offset=".8" stop-color="#fff5df" stop-opacity="0"/></linearGradient></defs><path d="M30 120Q105 111 155 87T250 51Q291 25 330 31V120Z" fill="url(#sl-earth)"/><g class="sl-clods"></g><rect width="330" height="120" fill="url(#sl-fade)"/></svg><span class="sl-hero-icon">'+icon("home-flask")+'</span><div><h2 data-i18n="home.soilLab">Soil Laboratory</h2><small data-i18n="home.soilDescription">Soil fertility &amp; texture</small></div></div><nav class="sl-tabs" aria-label="Soil laboratory">'+keys.map((key,i)=>button(key,i)).join("")+'</nav><div class="sl-overview" data-sl-pane="overview"><div class="sl-status"><span data-sl-sample>'+label(6)+'</span>'+button("reference",5)+'</div><div class="sl-stats">'+stat("history",7,icons.samples,"gold","samples")+stat("fields",8,icons.fields,"violet","fields")+stat("analysis",9,icons.ph,"green","pH")+stat("fertility",10,icons.coverage,"gold","coverage")+'</div><div class="sl-science"><article class="sl-card"><div class="sl-head"><h3>'+label(11)+'</h3>'+button("fertility",14,'aria-label="Fertility details"')+'</div><div class="sl-gauge"><svg viewBox="0 0 160 90" aria-hidden="true"><path d="M15 78a65 65 0 0 1 130 0" fill="none" stroke="#e2e8df" stroke-width="13" stroke-linecap="round"/><path data-sl-arc d="M15 78a65 65 0 0 1 130 0" pathLength="100" fill="none" stroke="#398748" stroke-width="13" stroke-linecap="round" stroke-dasharray="0 100"/></svg><strong data-sl-value="score">—</strong></div><small data-sl-assessed>—</small><span class="sl-pill" data-sl-fertility>'+label(21)+'</span></article><article class="sl-card"><div class="sl-head"><h3>'+label(12)+'</h3>'+button("texture",14,'aria-label="Texture details"')+'</div><div class="sl-texture"><div class="sl-donut"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="39" fill="none" stroke="#e7e2d8" stroke-width="13"/>'+["#d9b454","#b9946a","#86542f"].map((c,i)=>'<circle data-sl-ring="'+i+'" cx="50" cy="50" r="39" pathLength="100" transform="rotate(-90 50 50)" fill="none" stroke="'+c+'" stroke-width="13" stroke-dasharray="0 100"/>').join("")+'</svg><b>USDA</b></div><div class="sl-legend">'+["sand","silt","clay"].map((k,i)=>'<div>'+label(27+i)+'<b data-sl-value="'+k+'">—</b></div>').join("")+'</div></div><span class="sl-pill sl-sand" data-sl-class>'+label(22)+'</span></article></div><article class="sl-card"><div class="sl-head"><h3>'+label(13)+' <small>(mg/kg)</small></h3>'+button("analysis",14)+'</div><div class="sl-nutrients">'+nutrients.map(k=>'<button type="button" data-sl-go="analysis" data-sl-measure="'+k+'"><b>'+k+'</b><strong data-sl-value="'+k+'">—</strong></button>').join("")+'</div></article><div class="sl-metrics">'+[["EC","EC · dS/m",icons.ec],["pH","pH",icons.ph],["OM",label(15),icons.om]].map(([k,n,ic])=>'<button type="button" data-sl-go="analysis" data-sl-measure="'+k+'">'+icon(ic)+'<span>'+n+'<strong data-sl-value="'+k+'">—</strong></span><small data-sl-status="'+k+'">'+label(23)+'</small></button>').join("")+'</div><button class="sl-physical" type="button" data-sl-go="physical">'+icon(icons.physical)+'<span><b>'+label(16)+'</b><small>'+label(17)+'</small></span><span aria-hidden="true">›</span></button><div class="sl-actions">'+button("analysis",18)+button("compare",19)+button("report",20)+'</div></div>';
 root.prepend(ui);
 // Procedural vector terrain, not a bitmap. Stable seed gives reproducible rendering.
 let seed=147;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const art=ui.querySelector(".sl-clods");
 for(let i=0;i<450;i++){const x=30+rnd()*310,y= Math.max(24,120-(x-28)*.29)+rnd()*Math.max(0,132-Math.max(24,120-(x-28)*.29)),r=1+rnd()*6;
 const e=document.createElementNS(ns,"path");const pts=Array.from({length:7},(_,j)=>{const a=j*2*Math.PI/7,v=r*(.68+rnd()*.64);return (x+Math.cos(a)*v*1.35).toFixed(1)+" "+(y+Math.sin(a)*v*.82).toFixed(1)});e.setAttribute("d","M"+pts.join("L")+"Z");e.setAttribute("fill",["#b78250","#986339","#d2a06b","#754724","#a66e3d"][Math.floor(rnd()*5)]);e.setAttribute("stroke","#59351c");e.setAttribute("stroke-width",".35");art.append(e)}
 const pane=(id,groups)=>{const e=q(id);if(!e)return;let parent=e;while(parent.parentElement&&parent.parentElement!==root)parent=parent.parentElement;parent.dataset.slPane=groups};
 const original=[...root.children].filter(e=>e!==ui);
 original.forEach(e=>e.dataset.slPane="analysis");
 original.filter(e=>e.matches("h2,.mobile-workspace-links")).forEach(e=>e.dataset.slPane="legacy");
 pane("soilOverview","history");
 pane("soilReference","reference");
 pane("soilSavedSample","history compare");
 pane("soilSampleName","analysis history");
 pane("soilSampleSave","analysis history");
 ["soilLabNumber","soilSamplingDate","soilAnalysisDate","soilYield","soilDepthStart"].forEach(id=>pane(id,"analysis"));
 ["soilField","soilAtlasField","soilAtlasRefresh","soilAtlasStatus"].forEach(id=>pane(id,"analysis fields reference"));
 ["soilCrop","soilStage"].forEach(id=>pane(id,"analysis reference"));
 pane("soilRootDepth","analysis physical");
 pane("soilMeasurements","analysis physical");
 pane("soilCalculate","analysis physical");
 pane("soilCompareWith","compare history");
 pane("soilResult","analysis report");
 pane("soilReportDownloadActions","analysis report");
 pane("soilExport","analysis report");
 pane("soilStatus","analysis history compare report physical");
 pane("soilNutritionEnabled","analysis report");
 const texture=node("section","sl-mobile-detail");texture.dataset.slPane="texture";root.append(texture);
 const fertility=node("section","sl-mobile-detail");fertility.dataset.slPane="fertility";root.append(fertility);
 const physical=node("section","sl-mobile-detail");physical.dataset.slPane="physical";root.append(physical);
 const picker=document.createElement("dialog");picker.id="soilBankPicker";picker.className="sl-picker";root.append(picker);
 const mobile=()=>document.documentElement.dataset.uiLayout==="mobile";
 function show(key,measure){root.dataset.slPage=key;ui.querySelectorAll(".sl-tabs button").forEach(b=>{if(b.dataset.slGo===key)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});
  root.querySelectorAll("[data-sl-pane]").forEach(e=>{e.toggleAttribute("data-sl-visible",e.dataset.slPane.split(" ").includes(key))});
  const rows=q("soilMeasurements")?.tBodies[0]?.rows||[];for(const row of rows){const input=row.querySelector("input");const k=input?.getAttribute("aria-label");row.toggleAttribute("data-sl-physical",["bulk_density","penetration_resistance","infiltration_rate","aggregate_stability"].includes(k));}
  if(measure){const input=[...rows].map(r=>r.querySelector("input")).find(x=>x?.getAttribute("aria-label")===measure);input?.focus();input?.scrollIntoView({block:"center"})}
  else ui.scrollIntoView({block:"start"});
  update();
 }
 function choices(id){const el=q(id);if(el.tagName==="SELECT")return [...el.options].filter(x=>!x.disabled).map(x=>[x.value,x.textContent]);
  const state=getState();if(id==="soilCrop")return Object.entries(state.schema?.crops||{}).map(([k,v])=>[k,i18n.getLocale()==="fa"?v:k]);
  if(id==="soilStage"){const crop=q("soilCrop").value.toLowerCase().trim();return [...new Set(Object.values(metadata).filter(m=>m.crop===crop&&m.cultivation==="soil"&&m.stage&&m.stage!=="base").map(m=>m.stage))].map(k=>[k,i18n.t("cropFilter.value."+k)])}return [];
 }
 let previousFocus=null;
 function openPicker(id){const el=q(id);if(!el)return;previousFocus=document.activeElement;picker.dataset.navigationKey=id;picker.replaceChildren();
  const h=node("h3","");h.textContent=el.closest("label")?.querySelector("span")?.textContent||el.getAttribute("aria-label")||local("method");picker.append(h);
  const close=node("button","sl-close");close.type="button";close.textContent=text(25);close.onclick=()=>picker.close();picker.append(close);
  const search=document.createElement("input");search.type="search";search.placeholder=text(26);search.setAttribute("aria-label",text(26));picker.append(search);
  const list=node("div","sl-options");picker.append(list);
  const render=()=>{list.replaceChildren();const term=search.value.toLocaleLowerCase();for(const [v,n] of choices(id)){if(!String(n).toLocaleLowerCase().includes(term))continue;const b=node("button","");b.type="button";b.textContent=n;b.setAttribute("aria-pressed",String(el.value===v));b.onclick=()=>{el.value=v;el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));picker.close()};list.append(b)}
   if(!list.children.length){const p=node("p","");p.textContent=text(23);list.append(p)}};
  search.addEventListener("input",render);render();if(!picker.open)picker.showModal();search.focus();
 }
 picker.addEventListener("close",()=>previousFocus?.focus({preventScroll:true}));
 picker.addEventListener("agrinest:dialog-replay",e=>{e.preventDefault();openPicker(e.detail)});
 const addChoice=(id)=>{const el=q(id);if(!el||el.dataset.slPicker)return;const b=node("button","sl-choice");b.type="button";b.dataset.slLabel="24";b.textContent=text(24);b.onclick=()=>openPicker(id);el.after(b);el.dataset.slPicker="1"};
 ["soilReference","soilCrop","soilStage","soilAtlasField","soilSavedSample","soilCompareWith"].forEach(addChoice);
 root.addEventListener("click",e=>{const b=e.target.closest("[data-sl-go]");if(b&&mobile())show(b.dataset.slGo,b.dataset.slMeasure)});
 function updateRings(report,find){
  let offset=0;["sand","silt","clay"].forEach((k,i)=>{const ring=ui.querySelector('[data-sl-ring="'+i+'"]');const v=report?.derived_metrics?.texture_usda&&Number.isFinite(find(k)?.value)?find(k).value:0;ring.setAttribute("stroke-dasharray",v+" 100");ring.setAttribute("stroke-dashoffset",-offset);offset+=v});
 }
 function updateDetails(report,schema){
  for(const [el,kind] of [[texture,"texture"],[fertility,"fertility"],[physical,"physical"]]){el.replaceChildren();if(report){if(kind==="texture")renderSoilTexture(el,report,{t:local,fa:i18n.getLocale()==="fa",displayNumber:format,name:k=>schema?.measurements?.[k]?.name_en||k});else renderSoilAssessment(el,report,local,format,k=>schema?.measurements?.[k]?.name_en||k,kind)}if(!el.children.length){const p=node("p","");p.textContent=text(23);el.append(p)}}
 }
 function update(){const {report,input,stats,schema}=getState();const rows=report?.laboratory_report?.rows||[];const find=k=>rows.find(r=>r.key===k);const f=report?.fertility_screen;
  ui.querySelectorAll("[data-sl-label]").forEach(e=>e.textContent=text(Number(e.dataset.slLabel)));
  root.querySelectorAll(".sl-choice").forEach(e=>e.textContent=text(24));
  const values={samples:schema?stats.samples:null,fields:schema?stats.fields:null,coverage:f?.coverage_percent,score:f?.score_percent};
  const set=(key,value,suffix="")=>ui.querySelectorAll('[data-sl-value="'+key+'"]').forEach(e=>e.textContent=Number.isFinite(value)?format(value)+suffix:"—");
  for(const k of ["samples","fields","coverage","score"])set(k,values[k],["coverage","score"].includes(k)?"%":"");
  for(const k of [...nutrients,"pH","EC","OM","sand","silt","clay"]){const r=find(k);const valid=r&&(!nutrients.includes(k)||r.unit==="mg/kg_dry_soil");set(k,valid?r.value:null,["OM","sand","silt","clay"].includes(k)?"%":"")}
  ui.querySelector("[data-sl-assessed]").textContent=(Number.isFinite(f?.assessed_count)?format(f.assessed_count):"—")+" / 6";
  ui.querySelector("[data-sl-arc]").setAttribute("stroke-dasharray",(Number.isFinite(f?.score_percent)?f.score_percent:0)+" 100");
  ui.querySelector("[data-sl-fertility]").textContent=Number.isFinite(f?.score_percent)?format(f.score_percent)+"%":text(21);
  ui.querySelector("[data-sl-class]").textContent=report?.derived_metrics?.texture_usda?local(report.derived_metrics.texture_usda):text(22);
  updateRings(report,find);
  for(const k of ["EC","pH","OM"]){const r=find(k);ui.querySelector('[data-sl-status="'+k+'"]').textContent=r?local("rating_"+r.status):text(23)}
  const sample=ui.querySelector("[data-sl-sample]");sample.textContent=input?(q("soilSampleName").value.trim()||local("soilOverview")):text(6);
  updateDetails(report,schema);
  ui.querySelector(".sl-hero h2").textContent=i18n.t("home.soilLab");ui.querySelector(".sl-hero small").textContent=i18n.t("home.soilDescription");
 }
 // No duplicate state or second calculation engine. Native selects still provide all method options.
 show("overview");return {update,show};
}
