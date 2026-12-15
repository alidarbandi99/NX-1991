// Mobile Soil Laboratory view. Existing controller owns every measurement, report and persistence operation.
import { renderSoilAssessment, renderSoilTexture } from "./soil_lab_visuals.js";
import { renderFertilityDetails, renderSoilHistory, soilDetailWords, textureKeys, fertilityKeys } from "./soil_detail_views.js";
const ns="http://www.w3.org/2000/svg";
const icons={samples:"home-layers",fields:"home-map",ph:"home-flask",coverage:"home-reports",ec:"home-drop",om:"home-leaf",physical:"home-layers",plus:"home-flask",compare:"home-modules",report:"home-reports"};
const icon=id=>'<svg class="sl-icon" aria-hidden="true"><use href="#'+id+'"/></svg>';
const keys=["overview","analysis","texture","fertility","history"];
const standardKeys = new Set("EC pH OC N_total P K Zn Fe Cu Mn TNV sand silt clay".split(" "));
const groups=["standard","basic","nutrients","salts","physical","special","all"];
const groupTitleLabels={en:"Parameter group",fa:"گروه آزمایش",de:"Parametergruppe",es:"Grupo de parámetros",nl:"Parametergroep",zh:"检测项目组"};
const standardLabels={en:"Standard soil test",fa:"آزمایش معمول خاک",de:"Standard-Bodenanalyse",es:"Análisis estándar",nl:"Standaard bodemtest",zh:"常规土壤检测"};
const groupLabels={
 en:["Basic soil","Nutrients","Salinity & exchange","Texture & physical","Special tests / metals","All parameters"],
 fa:["آزمایش عمومی","عناصر غذایی","شوری و تبادل یونی","بافت و خواص فیزیکی","فلزات و آزمایش‌های تخصصی","همه پارامترها"],
 de:["Grundwerte","Nährstoffe","Salz & Austausch","Textur & Physik","Spezialtests / Metalle","Alle Parameter"],
 es:["Suelo básico","Nutrientes","Salinidad e intercambio","Textura y física","Pruebas especiales / metales","Todos los parámetros"],
 nl:["Basiswaarden","Voedingsstoffen","Zout en uitwisseling","Textuur en fysica","Speciale tests / metalen","Alle parameters"],
 zh:["基础指标","养分","盐分与交换","质地与物理","专项检测与金属","全部参数"]
};
export function soilMeasurementGroup(key){
 if(["pH","EC","OM","OC","TNV","SP","gypsum","CEC","BS"].includes(key))return "basic";
 if(["N","N_total","NO3_N","NH4_N","P","K","Ca","Mg","S","Fe","Mn","Zn","Cu","B","Mo"].includes(key))return "nutrients";
 if(["sand","silt","clay","bulk_density","penetration_resistance","infiltration_rate","aggregate_stability"].includes(key))return "physical";
 if(key.endsWith("_exchangeable")||key.endsWith("_extract")||["Na","Cl","SAR","ESP","RSC","hardness"].includes(key))return "salts";
 return "special";
}
const labels={
en:["Overview","Analysis","Texture","Fertility","History","Reference & settings","No sample selected","Samples","Fields","Sample pH","Coverage","Fertility screen","Soil texture","Main nutrients","Details","Organic matter","Soil physical & root zone","Compaction · root depth · infiltration","New Soil Test","Compare","View Report","Insufficient data","Not classified","No data","Choose","Close","Search","Sand","Silt","Clay"],
fa:["نمای کلی","آنالیز","بافت","حاصلخیزی","سوابق","مرجع و تنظیمات","نمونه انتخاب نشده","نمونه‌ها","زمین‌ها","pH نمونه","پوشش","ارزیابی حاصلخیزی","بافت خاک","عناصر اصلی","جزئیات","ماده آلی","وضعیت فیزیکی و ریشه","تراکم · عمق ریشه · نفوذپذیری","آزمایش جدید","مقایسه","گزارش","داده ناکافی","طبقه‌بندی نشده","بدون داده","انتخاب","بستن","جست‌وجو","شن","سیلت","رس"],
de:["Übersicht","Analyse","Textur","Fruchtbarkeit","Verlauf","Referenz & Einstellungen","Keine Probe ausgewählt","Proben","Felder","Proben-pH","Abdeckung","Fruchtbarkeit","Bodentextur","Hauptnährstoffe","Details","Organische Substanz","Bodenphysik & Wurzelzone","Verdichtung · Wurzeltiefe · Infiltration","Neue Bodenprobe","Vergleichen","Bericht","Unzureichende Daten","Nicht klassifiziert","Keine Daten","Auswählen","Schließen","Suchen","Sand","Schluff","Ton"],
es:["Resumen","Análisis","Textura","Fertilidad","Historial","Referencia y ajustes","Sin muestra seleccionada","Muestras","Parcelas","pH de muestra","Cobertura","Fertilidad","Textura del suelo","Nutrientes principales","Detalles","Materia orgánica","Suelo físico y raíces","Compactación · profundidad · infiltración","Nuevo análisis","Comparar","Informe","Datos insuficientes","Sin clasificar","Sin datos","Elegir","Cerrar","Buscar","Arena","Limo","Arcilla"],
nl:["Overzicht","Analyse","Textuur","Vruchtbaarheid","Historie","Referentie en instellingen","Geen monster geselecteerd","Monsters","Velden","Monster-pH","Dekking","Vruchtbaarheid","Bodemtextuur","Hoofdvoedingsstoffen","Details","Organische stof","Bodemfysica en wortelzone","Verdichting · worteldiepte · infiltratie","Nieuwe bodemtest","Vergelijken","Rapport","Onvoldoende gegevens","Niet geclassificeerd","Geen gegevens","Kiezen","Sluiten","Zoeken","Zand","Silt","Klei"],
zh:["概览","分析","质地","肥力","历史","参考与设置","未选择样本","样本","地块","样本 pH","覆盖率","肥力筛查","土壤质地","主要养分","详情","有机质","土壤物理与根区","压实 · 根深 · 入渗","新土壤检测","比较","查看报告","数据不足","未分类","无数据","选择","关闭","搜索","砂粒","粉粒","黏粒"]};
export function mountSoilMobile({i18n,getState,format,onNavigate,onBack}){
 const root=document.getElementById("soilTestDialog");
 const q=id=>document.getElementById(id);
 const text=n=>(labels[i18n.getLocale()]||labels.en)[n];
 const local=(key)=>i18n.t("science."+key);
 const label=(n)=>'<span data-sl-label="'+n+'"></span>';
 const button=(key,n,extra="")=>'<button type="button" data-sl-go="'+key+'" '+extra+'>'+label(n)+'</button>';
 const stat=(key,n,ic,tone,val)=>'<button type="button" class="sl-stat '+tone+'" data-sl-go="'+key+'">'+icon(ic)+label(n)+'<strong data-sl-value="'+val+'">—</strong></button>';
 const nutrients=["N_total","P","K","Ca","Mg","S"];
 const node=(tag,cls)=>{const e=document.createElement(tag);e.className=cls;return e};
 const ui=node("div","sl-mobile");
 ui.innerHTML='<div class="sl-hero"><svg class="sl-art" viewBox="0 0 330 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sl-earth" x2=".4" y2="1"><stop stop-color="var(--ag-amber)"/><stop offset="1" stop-color="var(--ag-background)"/></linearGradient><linearGradient id="sl-fade"><stop stop-color="var(--ag-background)"/><stop offset=".42" stop-color="var(--ag-background)" stop-opacity=".8"/><stop offset=".8" stop-color="var(--ag-background)" stop-opacity="0"/></linearGradient></defs><path d="M30 120Q105 111 155 87T250 51Q291 25 330 31V120Z" fill="url(#sl-earth)"/><g class="sl-clods"></g><rect width="330" height="120" fill="url(#sl-fade)"/></svg><span class="sl-hero-icon">'+icon("home-flask")+'</span><div><h2 data-i18n="home.soilLab">Soil Laboratory</h2><small data-i18n="home.soilDescription">Soil fertility &amp; texture</small></div></div><nav class="sl-tabs" aria-label="Soil laboratory">'+keys.map((key,i)=>button(key,i)).join("")+'</nav><div class="sl-overview" data-sl-pane="overview"><div class="sl-status"><span data-sl-sample>'+label(6)+'</span>'+button("reference",5)+'</div><div class="sl-stats">'+stat("history",7,icons.samples,"gold","samples")+stat("fields",8,icons.fields,"violet","fields")+stat("analysis",9,icons.ph,"green","pH").replace('data-sl-go="analysis"','data-sl-go="analysis" data-sl-measure="pH"')+stat("fertility",10,icons.coverage,"gold","coverage")+'</div><div class="sl-science"><article class="sl-card"><div class="sl-head"><h3>'+label(11)+'</h3>'+button("fertility",14,'aria-label="Fertility details"')+'</div><div class="sl-gauge"><svg viewBox="0 0 160 90" aria-hidden="true"><path d="M15 78a65 65 0 0 1 130 0" fill="none" stroke="var(--ag-border)" stroke-width="13" stroke-linecap="round"/><path data-sl-arc d="M15 78a65 65 0 0 1 130 0" pathLength="100" fill="none" stroke="var(--ag-green)" stroke-width="13" stroke-linecap="round" stroke-dasharray="0 100"/></svg><strong data-sl-value="score">—</strong></div><small data-sl-assessed>—</small><span class="sl-pill" data-sl-fertility>'+label(21)+'</span></article><article class="sl-card"><div class="sl-head"><h3>'+label(12)+'</h3>'+button("texture",14,'aria-label="Texture details"')+'</div><div class="sl-texture"><div class="sl-donut"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="39" fill="none" stroke="var(--ag-border)" stroke-width="13"/>'+["var(--ag-amber)","var(--ag-blue)","var(--ag-violet)"].map((c,i)=>'<circle data-sl-ring="'+i+'" cx="50" cy="50" r="39" pathLength="100" transform="rotate(-90 50 50)" fill="none" stroke="'+c+'" stroke-width="13" stroke-dasharray="0 100"/>').join("")+'</svg><b>USDA</b></div><div class="sl-legend">'+["sand","silt","clay"].map((k,i)=>'<div>'+label(27+i)+'<b data-sl-value="'+k+'">—</b></div>').join("")+'</div></div><span class="sl-pill sl-sand" data-sl-class>'+label(22)+'</span></article></div><article class="sl-card"><div class="sl-head"><h3>'+label(13)+'</h3>'+button("analysis",14,'data-sl-group="nutrients"')+'</div><div class="sl-nutrients">'+nutrients.map(k=>'<button type="button" data-sl-go="analysis" data-sl-measure="'+k+'"><b>'+(k==="N_total"?"N total":k)+'</b><strong data-sl-value="'+k+'">—</strong><small data-sl-unit="'+k+'"></small></button>').join("")+'</div></article><div class="sl-metrics">'+[["EC","EC · dS/m",icons.ec],["pH","pH",icons.ph],["OC",'<span data-sl-carbon-label>OC</span>',icons.om]].map(([k,n,ic])=>'<button type="button" data-sl-go="analysis" data-sl-measure="'+k+'">'+icon(ic)+'<span>'+n+'<strong data-sl-value="'+k+'">—</strong></span><small data-sl-status="'+k+'">'+label(23)+'</small></button>').join("")+'</div><button class="sl-physical" type="button" data-sl-go="physical">'+icon(icons.physical)+'<span><b>'+label(16)+'</b><small>'+label(17)+'</small></span><span aria-hidden="true">›</span></button><div class="sl-actions">'+button("analysis",18,'data-sl-new="true"')+button("compare",19)+button("report",20)+'</div></div>';
 root.prepend(ui);
 // Procedural vector terrain, not a bitmap. Stable seed gives reproducible rendering.
 let seed=147;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const art=ui.querySelector(".sl-clods");
 for(let i=0;i<450;i++){const x=30+rnd()*310,y= Math.max(24,120-(x-28)*.29)+rnd()*Math.max(0,132-Math.max(24,120-(x-28)*.29)),r=1+rnd()*6;
 const e=document.createElementNS(ns,"path");const pts=Array.from({length:7},(_,j)=>{const a=j*2*Math.PI/7,v=r*(.68+rnd()*.64);return (x+Math.cos(a)*v*1.35).toFixed(1)+" "+(y+Math.sin(a)*v*.82).toFixed(1)});e.setAttribute("d","M"+pts.join("L")+"Z");e.setAttribute("fill",["color-mix(in srgb, var(--ag-amber) 20%, var(--ag-surface))","color-mix(in srgb, var(--ag-amber) 12%, var(--ag-surface))","color-mix(in srgb, var(--ag-amber) 36%, var(--ag-surface))","var(--ag-surface)","color-mix(in srgb, var(--ag-amber) 26%, var(--ag-surface))"][Math.floor(rnd()*5)]);e.setAttribute("stroke","var(--ag-border)");e.setAttribute("stroke-width",".35");art.append(e)}
 const pane=(id,groups)=>{const e=q(id);if(!e)return;let parent=e;while(parent.parentElement&&parent.parentElement!==root)parent=parent.parentElement;parent.dataset.slPane=groups};
 const saveActions=node("div","actions sl-save-actions");
 const save=q("soilSampleSave");
 save.parentElement.before(saveActions);
 saveActions.append(save);
 const original=[...root.children].filter(e=>e!==ui);
 original.forEach(e=>e.dataset.slPane="analysis");
 original.filter(e=>e.matches("h2,.mobile-workspace-links")).forEach(e=>e.dataset.slPane="legacy");
 pane("soilOverview","history compare");
 pane("soilReference","analysis reference");
 pane("soilSavedSample","compare");
 pane("soilSampleName","analysis report");
 pane("soilSampleSave","analysis report");
 pane("soilSampleLoad","history compare");
 ["soilApplicantName","soilLabNumber","soilSamplingDate","soilAnalysisDate","soilYield","soilDepthStart"].forEach(id=>pane(id,"analysis"));
 ["soilField","soilAtlasField","soilAtlasRefresh","soilAtlasStatus"].forEach(id=>pane(id,"analysis fields reference"));
 ["soilCrop","soilStage"].forEach(id=>pane(id,"analysis reference"));
 pane("soilRootDepth","analysis physical");
 pane("soilMeasurements","analysis physical texture fertility");
 pane("soilReset","analysis physical");
 pane("soilCalculate","analysis physical texture fertility");
 pane("soilCompareWith","compare");
 pane("soilResult","analysis report");
 pane("soilReportDownloadActions","analysis report");
 pane("soilExport","analysis report");
 pane("soilStatus","analysis history compare report physical texture fertility");
 pane("soilNutritionEnabled","analysis report");
 const texture=node("section","sl-mobile-detail");texture.dataset.slPane="texture";root.append(texture);
 const fertility=node("section","sl-mobile-detail");fertility.dataset.slPane="fertility";root.append(fertility);
 const physical=node("section","sl-mobile-detail");physical.dataset.slPane="physical";root.append(physical);
 const history=node("section","sl-history-list");history.id="soilHistoryList";history.dataset.slPane="history";q("soilSavedSample").closest("label").before(history);
 q("soilOverviewTitle").dataset.i18n="science.savedSamples";
 const picker=document.createElement("section");picker.id="soilBankPage";picker.className="sl-bank-page";picker.hidden=true;root.append(picker);
 const bankRoutes={reference:"soilReference",cropBank:"soilCrop",stageBank:"soilStage",fieldBank:"soilAtlasField",sampleBank:"soilSavedSample",compareBank:"soilCompareWith"};
 const mobile=()=>document.documentElement.dataset.uiLayout==="mobile";
 const reportActions=node("div","sl-report-nav actions");reportActions.dataset.slPane="analysis physical report texture fertility";
 const viewReport=node("button","");viewReport.type="button";viewReport.dataset.slGo="report";viewReport.dataset.slReportAction="true";
 const editReport=node("button","");editReport.type="button";editReport.dataset.slGo="analysis";
 const emptyReport=node("p","sl-report-empty");emptyReport.dataset.slPane="report";
 reportActions.append(editReport,viewReport);q("soilStatus").before(reportActions,emptyReport);
 const desktopAnchors={overview:"soilOverview",analysis:"soilMeasurements",reference:"soilReference",fields:"soilAtlasField",physical:"soilRootDepth",texture:"soilMeasurements",fertility:"soilMeasurements",history:"soilHistoryList",compare:"soilCompareWith",report:"soilResult"};
 function navigate(key,options){
  root.dataset.slRouted="true";
  // The shell's deferred anchor focus must not steal focus from a routed bank.
  const bank=Boolean(bankRoutes[key]);
  onNavigate(key,bank?{...options,scroll:false}:options);
  if(!mobile()&&!bank)q(desktopAnchors[key])?.scrollIntoView({block:"nearest"});
 }
 const advanced=q("soilAdvancedEntry");
 const updateEntryMode=()=>{root.toggleAttribute("data-sl-simple", !advanced.checked && q("soilReference").value === "iran_lab_general" && ["analysis","texture","fertility"].includes(root.dataset.slPage));};
 advanced.addEventListener("change",updateEntryMode);
 q("soilReference").addEventListener("input",updateEntryMode);
 pane("soilAdvancedEntry","analysis texture fertility");
 q("soilSampleName").closest("label").before(advanced.closest("label"));
 const measurementTools=node("label","sl-measurement-tools");measurementTools.dataset.slPane="analysis";
 const groupTitle=node("span","");const groupSelect=node("select","");groupSelect.id="soilMeasurementGroup";
 measurementTools.append(groupTitle,groupSelect);q("soilMeasurements").before(measurementTools);
 let selectedGroup="standard";
 function refreshMeasurementGroups(){
  const words=groupLabels[i18n.getLocale()]||groupLabels.en;
  const standard=standardLabels[i18n.getLocale()]||standardLabels.en;
  groupTitle.textContent=groupTitleLabels[i18n.getLocale()]||groupTitleLabels.en;
  if(groupSelect.options[0]?.textContent!==standard)groupSelect.replaceChildren(...groups.map((key,i)=>new window.Option(i===0?standard:words[i-1],key)));
  groupSelect.value=selectedGroup;
  for(const row of q("soilMeasurements").tBodies[0].rows){const key=row.querySelector("input")?.getAttribute("aria-label")||"";const group=soilMeasurementGroup(key);row.toggleAttribute("data-sl-physical",group==="physical");row.toggleAttribute("data-sl-texture",textureKeys.has(key));row.toggleAttribute("data-sl-fertility",fertilityKeys.has(key));row.toggleAttribute("data-sl-standard",standardKeys.has(key));row.toggleAttribute("data-sl-filter-hidden",selectedGroup==="standard"?!standardKeys.has(key):selectedGroup!=="all"&&selectedGroup!==group);}
 }
 groupSelect.addEventListener("change",()=>{selectedGroup=groupSelect.value;refreshMeasurementGroups();});
 q("soilReset").addEventListener("click",()=>{selectedGroup="standard";refreshMeasurementGroups();});
 function show(key){if(mobile())root.dataset.slRouted="true";if(root.dataset.slPage!==key)closePicker();root.dataset.slPage=key;ui.querySelectorAll(".sl-tabs button").forEach(b=>{if(b.dataset.slGo===key)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});
  root.querySelectorAll("[data-sl-pane]").forEach(e=>{e.toggleAttribute("data-sl-visible",e.dataset.slPane.split(" ").includes(key))});
  refreshMeasurementGroups();
  updateEntryMode();
  if(bankRoutes[key]&&picker.hidden)openPicker(bankRoutes[key]);
  update();
 }
 function choices(id){const el=q(id);if(el.tagName==="SELECT")return [...el.options].filter(x=>!x.disabled).map(x=>[x.value,x.textContent]);
  const state=getState();if(id==="soilCrop")return Object.entries(state.schema?.crops||{}).map(([k,v])=>[k,i18n.getLocale()==="fa"?v:k]);
  if(id==="soilStage"){
   const standard={vegetative:["Vegetative","رشد رویشی","Vegetativ","Vegetativo","Vegetatief","营养生长"],flowering:["Flowering","گل‌دهی","Blüte","Floración","Bloei","开花"],fruiting:["Fruiting","میوه‌دهی","Fruchtbildung","Fructificación","Vruchtvorming","结果"]};
   const index=Math.max(0,["en","fa","de","es","nl","zh"].indexOf(i18n.getLocale()));
   return Object.entries(standard).map(([k, names])=>[k,names[index]]);
  }return [];
 }
 let renderActivePicker=()=>{};
 function closePicker(){renderActivePicker=()=>{};picker.hidden=true;root.removeAttribute("data-sl-bank");}
 function openPicker(id){
  const el=q(id);if(!el)return;
  picker.dataset.navigationKey=id;picker.replaceChildren();root.dataset.slBank=id;
  const h=node("h3","");h.textContent=el.closest("label")?.querySelector("span")?.textContent||el.getAttribute("aria-label")||local("method");picker.append(h);
  const search=document.createElement("input");search.type="search";search.placeholder=text(26);search.setAttribute("aria-label",text(26));picker.append(search);
  const list=node("div","sl-options");picker.append(list);
  const render=()=>{list.replaceChildren();const term=search.value.toLocaleLowerCase();for(const [v,n] of choices(id)){if(!String(n).toLocaleLowerCase().includes(term))continue;const b=node("button","");b.type="button";b.dataset.bankValue=v;b.textContent=n;b.setAttribute("aria-pressed",String(el.value===v));b.onclick=()=>{el.value=v;el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));onBack();};list.append(b)}
   if(!list.children.length){const p=node("p","");p.textContent=text(23);list.append(p)}};
  search.addEventListener("input",render);renderActivePicker=render;render();picker.hidden=false;h.tabIndex=-1;h.focus({preventScroll:true});
  window.requestAnimationFrame(()=>{
   if(picker.hidden||root.dataset.slBank!==id||!h.isConnected||!picker.getClientRects().length)return;
   picker.scrollIntoView({block:"start",behavior:"instant"});
   if(!picker.contains(document.activeElement))h.focus({preventScroll:true});
  });
 }
 root.addEventListener("keydown",event=>{if(event.key==="Escape"&&!picker.hidden&&root.dataset.slBank){event.preventDefault();event.stopPropagation();if(!event.repeat)onBack();}});
 const addChoice=(id,route)=>{const el=q(id);if(!el||el.dataset.slPicker)return;const b=node("button","sl-choice");b.type="button";b.dataset.slSource=id;b.textContent=text(24);b.onclick=()=>navigate(route);el.after(b);el.dataset.slPicker="1";};
 for(const [route,id] of Object.entries(bankRoutes))addChoice(id,route);
 root.addEventListener("click", event => {
  const button = event.target.closest("[data-sl-go]");
  if (!button || (!mobile() && root.dataset.slRouted!=="true" && !button.closest(".sl-report-nav"))) return;
  const measure = button.dataset.slMeasure;
  if (button.dataset.slNew === "true") {
    selectedGroup = "standard";
    q("soilReset").click();
  }
  if(measure)selectedGroup=standardKeys.has(measure)?"standard":soilMeasurementGroup(measure);
  else if(button.dataset.slGroup)selectedGroup=button.dataset.slGroup;
  else if(button.dataset.slGo==="analysis"&&button.closest(".sl-tabs"))selectedGroup="standard";
  navigate(button.dataset.slGo, { scroll: !measure });
  if (!measure) return;
  const input = Array.from(q("soilMeasurements").querySelectorAll("input"))
    .find(field => field.getAttribute("aria-label") === measure);
  if (input) window.requestAnimationFrame(() => {
    if (root.dataset.slPage !== button.dataset.slGo || !input.getClientRects().length) return;
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: "center", behavior: "instant" });
  });
 });
 function reportTexture(report){return report?.derived_metrics?.texture_usda||report?.laboratory_report?.texture_code;}
 function updateRings(report,find){
  let offset=0;["sand","silt","clay"].forEach((k,i)=>{const ring=ui.querySelector('[data-sl-ring="'+i+'"]');const v=reportTexture(report)&&Number.isFinite(find(k)?.value)?find(k).value:0;ring.setAttribute("stroke-dasharray",v+" 100");ring.setAttribute("stroke-dashoffset",-offset);offset+=v});
 }
 function updateDetails(report,schema,samples){
  const words=soilDetailWords(i18n.getLocale());
  const options={t:local,fa:i18n.getLocale()==="fa",displayNumber:format,name:k=>schema?.measurements?.[k]?.name_en||k};
  if(texture.hasAttribute("data-sl-visible")){
   texture.replaceChildren();
   if(report)renderSoilTexture(texture,report,options);
   if(!texture.children.length){const p=node("p","sl-detail-empty");p.textContent=words.texture;texture.append(p);}
  }
  if(fertility.hasAttribute("data-sl-visible"))renderFertilityDetails(fertility,report,options,words);
  if(physical.hasAttribute("data-sl-visible")){
   physical.replaceChildren();
   if(report)renderSoilAssessment(physical,report,local,format,options.name,"physical");
   if(!physical.children.length){const p=node("p","sl-detail-empty");p.textContent=words.physical;physical.append(p);}
  }
  if(history.hasAttribute("data-sl-visible"))renderSoilHistory(history,q("soilSavedSample"),samples,words,local);
 }
 function refreshNavigation(report){
  const current=root.dataset.slPage||"overview";
  viewReport.textContent=text(20);viewReport.disabled=!report;viewReport.hidden=current==="report";
  editReport.textContent=text(1);editReport.hidden=current==="analysis";
  emptyReport.textContent=soilDetailWords(i18n.getLocale()).report || text(23);emptyReport.hidden=Boolean(report);
 }
 function carbonKey(find){return find("OC") || !find("OM") ? "OC" : "OM";}
 function updateCarbonLabel(find){
  const key=carbonKey(find);
  const metric=ui.querySelector("[data-sl-carbon-label]");
  metric.textContent=key==="OC"?"OC":text(15);
  metric.closest("button").dataset.slMeasure=key;
 }
 function updateMeasurements(find,set){
  updateCarbonLabel(find);
  for(const key of [...nutrients,"pH","EC","OC","sand","silt","clay"]){
   const row=find(key==="OC"?carbonKey(find):key);
   const unit=row?.unit==="mg/kg_dry_soil"?"mg/kg":row?.unit;
   const cell=ui.querySelector('[data-sl-unit="'+key+'"]');
   if(cell)cell.textContent=unit||"";
   set(key,row?.value,["OC","sand","silt","clay"].includes(key)&&row?.unit==="%"?"%":"");
   const button=ui.querySelector('.sl-nutrients [data-sl-measure="'+key+'"]');
   if(button)button.dataset.rating=row?.status||"unknown";
  }
 }
 function updateMetricStatus(find){
  for(const k of ["EC","pH","OC"]){const r=find(k==="OC"?carbonKey(find):k);const status=ui.querySelector('[data-sl-status="'+k+'"]');status.textContent=r?local("rating_"+r.status):text(23);status.dataset.rating=r?.status||"unknown"}
 }
 function displayStat(key,value,set){const percent=["coverage","score"].includes(key);set(key,percent&&Number.isFinite(value)?Math.round(value*10)/10:value,percent?"%":"");}
 function update(){const {report,input,stats,schema,samples}=getState();refreshNavigation(report);const rows=report?.laboratory_report?.rows||[];const find=k=>rows.find(r=>r.key===k);const f=report?.fertility_screen;
  ui.querySelectorAll("[data-sl-label]").forEach(e=>e.textContent=text(Number(e.dataset.slLabel)));
  root.querySelectorAll(".sl-choice").forEach(e=>{const el=q(e.dataset.slSource);e.textContent=el?.selectedOptions?.[0]?.textContent||el?.value||text(24);});
  const values={samples:schema?stats.samples:null,fields:schema?stats.fields:null,coverage:f?.coverage_percent,score:f?.score_percent};
  const set=(key,value,suffix="")=>ui.querySelectorAll('[data-sl-value="'+key+'"]').forEach(e=>e.textContent=Number.isFinite(value)?format(value)+suffix:"—");
  for(const k of ["samples","fields","coverage","score"])displayStat(k,values[k],set);
  updateMeasurements(find,set);
  const assessed=ui.querySelector("[data-sl-assessed]");assessed.dir="ltr";assessed.textContent=(Number.isFinite(f?.assessed_count)?format(f.assessed_count):"—")+" / "+format(6);
  const arc=ui.querySelector("[data-sl-arc]");
  const score=Number.isFinite(f?.score_percent)?f.score_percent:0;
  arc.setAttribute("stroke-dasharray",score+" 100");
  arc.setAttribute("visibility",Number.isFinite(f?.score_percent)?"visible":"hidden");
  ui.querySelector("[data-sl-fertility]").textContent=Number.isFinite(f?.score_percent)?format(Math.round(f.score_percent*10)/10)+"%":text(21);
  const textureCode=reportTexture(report);
  ui.querySelector("[data-sl-class]").textContent=textureCode?local(textureCode):text(22);
  updateRings(report,find);
  updateMetricStatus(find);
  const sample=ui.querySelector("[data-sl-sample]");sample.textContent=input?(q("soilSampleName").value.trim()||local("soilOverview")):text(6);
  refreshMeasurementGroups();
  updateEntryMode();
  renderActivePicker();
  updateDetails(report,schema,samples);
  ui.querySelector(".sl-hero h2").textContent=i18n.t("home.soilLab");ui.querySelector(".sl-hero small").textContent=i18n.t("home.soilDescription");
 }
 // No duplicate state or second calculation engine. Native selects still provide all method options.
 show("overview");return {update,show};
}
