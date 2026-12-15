import { renderWalk } from "./atlas_farmer_report.js";
import { mountAtlasInputEditors } from "./land_inputs.js";
import { localDay } from "./dashboard_data.js";
import { bindCropSuggestions } from "./crop_suggestions.js";
import { workspaceHelp } from "./workspace_help.js";
import { renderAtlasSoilHistory } from "./soil_atlas_history.js";
import { SOIL_SAMPLE_CHANGE } from "./soil_lab_samples.js";
import { downloadRaster,rasterIndex,evidenceQuality,RASTER_INDEX_KEYS,rasterSeries,rasterDisplayRange,downloadTrueColor } from "./land_raster.js";
import { parseAssayInput } from "./formatting.js";
import { bounds,areaHectares,searchSentinel,fetchSoilMap,STORAGE_KEY,validatePolygon,polygonAreaHectares,fieldGeometryKey,samePolygon } from "./land_core.js";
import { centerBounds,mapPoint,cornerBounds,fetchWorld,searchEopf,fetchIndex,fieldRecord,reportRecord,validateData,cropWorldMap } from "./land_layers.js";
import { listReports,saveReport,deleteReport } from "./land_store.js";
import { mountTerrainPreview } from "./land_terrain.js";
import { renderFieldComparison,renderFieldDossier } from "./land_dossier.js";

export function mountLandAssessment({ i18n, shell, api }) {
  const q=id=>document.getElementById(id);
  const t=k=>i18n.t("land."+k);
  const coords=["landWest","landSouth","landEast","landNorth"];
  const meta=["landName","landCrop","landUse","landNotes"];
  const selection=["landStart","landEnd","landYear","landLayer","landProperty","landDepth","landStatistic"];
  let revision=0, record=null, map=null, corner=null, eopf=null, sentinel=null, records=[];
  let reportIndex=null,reportScope="surface",polygon=null,fieldIdDraft,reportMode="single";
  let openRequest = 0;
  let gpsRequest = 0;
  let returnToAtlasAfterSave = false;
  const status=v=>{q("landStatus").textContent=v;};
  const sameBox=(a,b)=>a?.length===4&&b?.length===4&&a.every((value,i)=>value===b[i]);
  function ensureName() {
    if(!q("landName").value.trim()) {
      const [w,s,e,n]=getBox();
      q("landName").value=t("fieldDefault")+" "+((s+n)/2).toFixed(5)+", "+((w+e)/2).toFixed(5);
    }
  }
  const getBox=()=>bounds(...coords.map(id=>parseAssayInput(q(id).value)));
  const inputEditors=mountAtlasInputEditors({i18n,parseAssayInput});
  function field() { return fieldRecord({name:q("landName").value,crop:q("landCrop").value,use:q("landUse").value,notes:q("landNotes").value,box:getBox(),polygon,field_id:fieldIdDraft}); }
  function line(root,content,tag="p") { const el=document.createElement(tag);el.textContent=content;root.append(el); }
  function image(root,src,alt) { const el=document.createElement("img");el.src=src;el.alt=alt;root.append(el); }
  function fail(error) { const keys=["invalidBounds","invalidDates","invalidLayer","invalidProvider","providerUnavailable","invalidField","gpsFailed","invalidCloud","storageFailed","noScenes","insufficientCoverage"];status(t(keys.includes(error.message)?error.message:"providerUnavailable")); }
  function resetResults() { revision++;record=null;eopf=null;sentinel=null;reportIndex=null;reportScope="surface";render();status(""); }
  function setBox(box,vertices=null) {
    polygon=vertices==null?null:validatePolygon(vertices,box);
    coords.forEach((id,i)=>{q(id).value=String(Number(box[i].toFixed(7)));});
    resetResults();
    q("landAreaOutput").textContent=(polygon?polygonAreaHectares(polygon):areaHectares(getBox())).toFixed(3)+" ha";
  }
  function clearMap() { map=null;corner=null;q("landPicker").hidden=true;q("landPicker").removeAttribute("src");q("landMapFrame").hidden=true;q("landSelection").hidden=true;q("landPickStatus").textContent="";q("landMapResolution").textContent=""; }
  function showMap(data) {
    map = data;
    corner = null;
    q("landPicker").src = data.image;
    q("landPicker").hidden = false;
    q("landMapFrame").hidden=false;
    q("landSelection").hidden=true;
    q("landMapResolution").textContent=t("nativeResolution")+": "+data.resolution_m+" m · "+data.year;
    q("landPickStatus").textContent = t("pickHint");
  }
  function dates() {
    const now=new Date();
    q("landEnd").value=localDay(now);
    now.setDate(now.getDate()-30);
    q("landStart").value=localDay(now);
  }
  function filtered(data) {
    const limit=parseAssayInput(q("landMaxCloud").value);
    if (!Number.isFinite(limit)||limit<0||limit>100) throw new Error("invalidCloud");
    return data.scenes.filter(s=>s.cloud_percent===null?limit===100:s.cloud_percent<=limit).sort((a,b)=>
      q("landSort").value==="cloud"?(a.cloud_percent??101)-(b.cloud_percent??101)||b.datetime.localeCompare(a.datetime):b.datetime.localeCompare(a.datetime));
  }
  function selectScenes() {
    const select=q("landScene");const selected=select.value;
    select.replaceChildren();
    let rows=[];
    if(eopf||sentinel)try{rows=filtered(eopf||sentinel);}catch(error){fail(error);}
    for(const s of rows){const o=document.createElement("option");o.value=s.id;o.textContent=s.datetime+" | "+(s.cloud_percent??"—")+"% | "+s.id;select.append(o);}
    if(rows.some(s=>s.id===selected))select.value=selected;
    select.disabled=!rows.length;q("landIndexRun").disabled=!rows.length||!eopf;
    q("landDownloadRaster").disabled=!rows.length||!sentinel;
    q("landOfflineIndex").disabled=record?.data?.kind!=="raster";
  }
  function renderRasterSummary(root,d,stats,selected,scope) {
    const nf = new Intl.NumberFormat(i18n.getLocale(),{maximumFractionDigits:4});
    const summary = document.createElement("div");
    summary.className = "atlas-index-summary";
    for (const key of ["ndvi","ndmi","ndwi","ndre"]) {
      const result = key === selected ? stats : rasterIndex(d,key,scope);
      const cell=document.createElement("p");
      cell.dataset.indexSummary=key;
      cell.dataset.validPixels=String(result.count);
      cell.dataset.mean=result.mean===null?"":String(result.mean);
      cell.textContent=key.toUpperCase()+": "+(result.mean===null?"—":nf.format(result.mean))+" | "+nf.format(result.valid_percent)+"% · "+t("quality_"+evidenceQuality(result));
      summary.append(cell);
    }
    root.append(summary);
  }
  function analysisSelect(root,label,items,value,change){
    const wrapper=document.createElement("label"),caption=document.createElement("span"),select=document.createElement("select");
    caption.textContent=label;
    for(const [key,title] of items){const option=document.createElement("option");option.value=key;option.textContent=title;select.append(option);}
    select.value=value;
    select.addEventListener("change",()=>{change(select.value);render();});
    wrapper.append(caption,select);root.append(wrapper);
  }
  function drawIndexMap(root,d,stats,index){
    if(!stats.count)return;
    const [low,high]=rasterDisplayRange(index);
    const canvas=document.createElement("canvas");canvas.width=d.grid.width;canvas.height=d.grid.height;
    const ctx=canvas.getContext("2d"),img=ctx.createImageData(canvas.width,canvas.height);
    const water=["ndwi","mndwi"].includes(index);
    for(let i=0;i<stats.pixels.length;i++){
      const v=stats.pixels[i];if(!Number.isFinite(v))continue;
      const ratio=Math.max(0,Math.min(1,(v-low)/(high-low)));
      const strength=index==="msi"?1-ratio:ratio;
      img.data[i*4]=Math.round(255*(1-strength));
      img.data[i*4+1]=Math.round(130+90*strength);
      img.data[i*4+2]=water?Math.round(65+190*strength):64;
      img.data[i*4+3]=255;
    }
    ctx.putImageData(img,0,0);image(root,canvas.toDataURL("image/png"),index);
    line(root,t("rasterLegendScaled")+" "+low+" → "+high);
  }
  function renderSeries(root,d,f,index,scope){
    const history=records.filter(r=>r.data?.kind==="raster"&&fieldGeometryKey(r.field)===fieldGeometryKey(f)&&
      r.field.crop===f.crop&&r.field.use===f.use).map(r=>r.data);
    const points=rasterSeries([d,...history],index,scope);
    if(points.length<2)return;
    line(root,t("historyActual"),"h4");
    const nf=new Intl.NumberFormat(i18n.getLocale(),{maximumFractionDigits:4});
    for(const p of points)line(root,p.date.slice(0,10)+" | "+(p.value===null?"—":nf.format(p.value))+" | "+nf.format(p.valid_percent)+"% | "+t("quality_"+p.quality));
  }
  function trueColorControl(root,d,directTerrain=false){
    if(d.provider==="planetary")return;
    const button=document.createElement("button"),output=document.createElement("div");
    button.type="button";button.textContent=t("trueColor");button.dataset.atlasTrueColor="";
    output.setAttribute("aria-live","polite");root.append(button,output);
    button.addEventListener("click",async()=>{
      if(!window.confirm(t("notice")))return;
      button.disabled=true;output.textContent=t("loading");
      try{
        const photo=await downloadTrueColor(d.box,{...d.scene,source:d.source});
        if(!output.isConnected)return;
        const {width,height}=photo.grid,canvas=document.createElement("canvas");
        canvas.width=width;canvas.height=height;
        const ctx=canvas.getContext("2d"),rgba=ctx.createImageData(width,height);
        for(let i=0;i<width*height;i++){
          rgba.data[i*4]=photo.pixels[i*3];rgba.data[i*4+1]=photo.pixels[i*3+1];rgba.data[i*4+2]=photo.pixels[i*3+2];rgba.data[i*4+3]=255;
        }
        ctx.putImageData(rgba,0,0);
        output.replaceChildren();
        const png=canvas.toDataURL("image/png");
        line(output,t("trueColorEvidence")+" · "+photo.datetime+" · 10 m · "+width+" × "+height+" px");
        image(output,png,"Sentinel-2 TCI");
        const save=document.createElement("a");save.href=png;save.download="sentinel-2-"+d.scene.id+"-10m.png";save.textContent=t("trueColorSave");
        const source=document.createElement("a");source.href=photo.source;source.target="_blank";source.rel="noopener noreferrer";source.textContent=t("atlasSource");
        output.append(save,document.createElement("p"),source);
        mountTerrainPreview(output,canvas,photo.grid,t,{start:directTerrain});
      }catch{if(output.isConnected)output.textContent=t("providerUnavailable");}
      finally{button.disabled=false;}
    });
  }
  function renderRasterResult(root,d,f){
    const index=reportIndex||q("landIndex").value,scope=reportScope;
    const stats=rasterIndex(d,index,scope);
    analysisSelect(root,t("index"),RASTER_INDEX_KEYS.map(key=>[key,key.toUpperCase()]),index,value=>{reportIndex=value;});
    analysisSelect(root,t("surfaceScope"),["surface","land","vegetation"].map(key=>[key,t("scope_"+key)]),scope,value=>{reportScope=value;reportIndex=index;});
    renderRasterSummary(root,d,stats,index,scope);
    const nf=new Intl.NumberFormat(i18n.getLocale(),{maximumFractionDigits:4});
    for(const k of ["mean","min","max","count","valid_percent","field_count","clear_percent","vegetation_percent"])
      line(root,t("stat_"+k)+": "+(stats[k]===null?"—":nf.format(stats[k])));
    drawIndexMap(root,d,stats,index);
    line(root,t("rasterWarning"));
    if(f.use==="greenhouse")line(root,t("greenhouseWarning"));
    renderSeries(root,d,f,index,scope);
    trueColorControl(root,d);
  }
  function renderRecordData(root,d,f) {
    line(root,t("retrieved")+": "+d.retrieved);
    if(["sentinel","eopf"].includes(d.kind)) {
      let rows=[];try{rows=filtered(d);}catch(error){fail(error);}
      if(d.kind==="sentinel")line(root,d.provider==="planetary"?"Microsoft Planetary Computer":"Earth Search");
      line(root,t("sceneCount")+": "+rows.length+" / "+d.scenes.length+" (≤20)");
      if(!d.scenes.length)line(root,t("noScenes"));
      for(const s of rows){const a=document.createElement("a");a.href=s.source;a.target="_blank";a.rel="noopener noreferrer";a.textContent=s.datetime+" | "+t("cloud")+": "+(s.cloud_percent??"—")+"% | "+s.id;root.append(a,document.createElement("p"));}
    } else if(d.kind==="soilgrids") {
      line(root,d.property+" | "+d.depth+" | 250 m | "+d.statistic);
      image(root,d.image,t("map"));image(root,d.legend,t("legend"));
    } else if(d.kind==="worldcover") {
      line(root,t("world")+" | "+d.year+" | "+d.resolution_m+" m | "+d.layer);
      image(root,d.image,t("world"));line(root,t("worldCredit"));
    } else if(d.kind==="raster"){
      line(root,"Sentinel-2 | "+d.scene.datetime+" | "+d.resolution_m+" m");
      line(root,d.provider==="planetary"?"Microsoft Planetary Computer":"Earth Search");
      renderRasterResult(root,d,f);
    } else if(d.kind==="index"){
      line(root,d.index.toUpperCase()+" | "+d.scene.datetime);
      for(const [k,v] of Object.entries(d.values))line(root,k+": "+v.toFixed(4));
      line(root,t("indexWarning"));
    }
    line(root,d.source);line(root,t("scope"));
  }
  function render() {
    const root=q("landOutput");root.replaceChildren();q("landExport").disabled=landPage==="report"?!record:!record&&!records.length;
    root.toggleAttribute("data-detail-hidden",q("landAssessmentDialog").dataset.landFocused==="true"&&(landPage==="field"||(landPage==="layers"&&record?.data?.kind==="worldcover")));
    q("landGreenhouseWarning").hidden=q("landUse").value!=="greenhouse";
    selectScenes();
    renderAtlasSoilHistory(q("landSoilHistory"), record, records, i18n);
    if(!record){if(landPage==="report")line(root,t("empty"));return;}
    if(landPage==="report"&&reportMode==="compare"){renderFieldComparison(root,records,record,i18n);return;}
    if(landPage==="report"&&reportMode==="dossier"){renderFieldDossier(root,records,record,i18n,api);return;}
    const f=record.field,d=record.data;
    if(landPage==="report"&&reportMode==="terrain"){
      line(root,t("terrainOpen"),"h3");line(root,f.name);line(root,t("terrainEvidence"));
      if(d?.kind==="raster"&&d.provider!=="planetary")trueColorControl(root,d,true);else line(root,t("atlasAwait"));
      return;
    }
    renderFieldData(root,d,f);
  }
  function renderFieldData(root,d,f) {
    const technical=d?.kind==="raster" ? renderWalk(root,f,d,i18n) : root;
    if (technical!==root) technical.open=landPage!=="report" || Boolean(reportIndex);
    if(landPage==="report" && d?.kind!=="raster"){
      const next=document.createElement("button");
      next.type="button";
      next.textContent=analyzeAll.textContent;
      next.onclick=()=>open({fieldId:record.id,target:"landAnalyzeAll"});
      root.append(next);
    }
    line(technical,f.name,"h3");line(technical,f.crop+" | "+t(f.use)+" | "+f.area_ha.toFixed(3)+" ha");
    if(f.notes)line(technical,f.notes);
    line(technical,f.box.join(", "));
    if(d)renderRecordData(technical,d,f);
  }
  async function refresh(selected, current = () => true) {
    const next = await listReports();
    if (!current()) return;
    records = next;
    const select=q("landRecords");select.replaceChildren();
    if(!records.length){const empty=document.createElement("option");empty.value="";empty.textContent=t("empty");select.append(empty);}
    q("landDelete").disabled=!records.length;
    q("landExport").disabled=landPage==="report"?!record:!records.length&&!record;
    for(const r of records){const o=document.createElement("option");o.value=r.id;o.textContent=r.field.name+" | "+(r.data?.kind??t("field"))+" | "+r.saved.slice(0,10);select.append(o);}
    if(selected&&records.some(r=>r.id===selected))select.value=selected;
    renderAtlasSoilHistory(q("landSoilHistory"), record, records, i18n);
  }
  window.addEventListener(SOIL_SAMPLE_CHANGE, () => renderAtlasSoilHistory(q("landSoilHistory"), record, records, i18n));
  function makeRecord(f,data) {
    return reportRecord({id:globalThis.crypto.randomUUID(),saved:new Date().toISOString(),field:f,data});
  }
  let explicitAtlasSelection;
  async function persist(r) {
    const version=revision;
    const previousSelection=explicitAtlasSelection;
    explicitAtlasSelection=r.id;
    try {
      await saveReport(r);
      await refresh(r.id);
      if (version === revision) status(t("saved"));
      return version === revision;
    } catch { if (version === revision) { explicitAtlasSelection=previousSelection;status(t("saveFailed")); } }
  }
  async function online(load,kind) {
    const preview = kind === "worldcover" && !q("landName").value.trim();
    let f, box;
    try {
      if (!preview) { ensureName(); f = field(); }
      box = f?.box ?? getBox();
    } catch (error) {
      fail(error);
      return;
    }
    if (navigator.onLine === false) {
      status(i18n.t("land.atlasOffline"));
      return;
    }
    if(!window.confirm(t("notice")))return;
    const version=++revision;
    // A failed provider refresh must not discard a previously verified result.
    // Keep it visible with its original source/date until a new result validates.
    status(t("loading"));
    try {
      const data=validateData(await load(box,f?.polygon??null));
      if(version!==revision)return;
      if (kind === "worldcover") showMap(data);
      if (preview) { status(t("previewReady")); q("landMapFrame").scrollIntoView({block:"nearest"}); return; }
      record=makeRecord(f,data);
      if(kind==="eopf"){eopf=data;sentinel=null;}
      if(kind==="sentinel"){sentinel=data;eopf=null;}
      render();await persist(record);
    }catch(error){if(version===revision)fail(error);}
  }
  function restore(r, index) {
    explicitAtlasSelection = r.id;
    revision++;record=r;clearMap();eopf=null;sentinel=null;reportIndex=null;reportScope="surface";
    const f=r.field;polygon=f.polygon??null;fieldIdDraft=f.field_id;[f.name,f.crop,f.use,f.notes].forEach((v,i)=>{q(meta[i]).value=v;});
    refreshCropBank();
    coords.forEach((id,i)=>{q(id).value=f.box[i];});
    q("landAreaOutput").textContent=f.area_ha.toFixed(3)+" ha";
    const [west, south, east, north] = f.box;
    q("landLon").value = ((west + east) / 2).toFixed(7);
    q("landLat").value = ((south + north) / 2).toFixed(7);
    const d=r.data;
    if(d&&["sentinel","eopf"].includes(d.kind)){q("landStart").value=d.start;q("landEnd").value=d.end;if(d.kind==="eopf")eopf=d;else sentinel=d;}
    if(d?.kind==="soilgrids"){q("landProperty").value=d.property;q("landDepth").value=d.depth;q("landStatistic").value=d.statistic==="mean_prediction"?"mean":d.statistic;}
    if(d?.kind==="worldcover"){q("landYear").value=d.year;q("landLayer").value=d.layer;showMap(d);}
    if (index && [...q("landIndex").options].some(o => o.value === index)) q("landIndex").value = index;
    if(d?.kind==="raster"&&RASTER_INDEX_KEYS.includes(index))reportIndex=index;
    render();status(t("restored"));
  }
  const landDialog = q("landAssessmentDialog");
  landDialog.dataset.landInline = "";
  q("mobileAtlas").append(landDialog);
  let pendingOpen;
  let openingForm = false;
  const pageForTarget = target => ["landOutput","landCompare","landDossier","landTerrain"].includes(target) ? "report" : q(target)?.closest("[data-land-pane]")?.dataset.landPane;
  const refreshCropBank = bindCropSuggestions(q("landCrop"), i18n);
  const landNav = landDialog.querySelector(".mobile-workspace-links");
  const landPages = { field: ["landName", "landLon"], layers: ["landLayer"], scenes: ["landStart"], soil: ["landProperty"], archive: ["landRecords"], report: [] };
  const locationPanel = q("landLon").closest("fieldset");
  const pageLabels = { field: "land.field", layers: "home.layers", scenes: "land.sceneCount", soil: "land.atlasSoilMaps", archive: "land.atlasArchive", report: "land.atlasReport" };
  let landPage = "field";
  const exportButton = q("landExport");
  const exportHome = document.createComment("land-export-home");
  exportButton.before(exportHome);
  const reportActions = document.createElement("div");
  reportActions.className = "land-actions";
  q("landOutput").after(reportActions);
  for (const [page, ids] of Object.entries(landPages)) {
    for (const id of ids) q(id).closest("fieldset").dataset.landPane = page;
  }
  function selectLandPage(page) {
    landPage = Object.prototype.hasOwnProperty.call(landPages, page) ? page : "field";
    const focused = true;
    for (const panel of landDialog.querySelectorAll("[data-land-pane]")) {
      const visible = panel.dataset.landPane === landPage || (landPage === "layers" && panel === locationPanel && !coords.every(id => q(id).value.trim()));
      panel.toggleAttribute("data-detail-hidden", focused && !visible);
    }
    for (const button of landNav.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.landPage === landPage));
    }
    q("landFieldActions").toggleAttribute("data-detail-hidden", focused && !["field","layers","archive"].includes(landPage));
    q("landScope").toggleAttribute("data-detail-hidden", focused && !["scenes", "soil"].includes(landPage));
    q("landSoilHistory").toggleAttribute("data-detail-hidden", focused && !["soil", "archive"].includes(landPage));
    q("landOutput").toggleAttribute("data-detail-hidden", focused && (landPage === "field" || (landPage === "layers" && record?.data?.kind === "worldcover")));
    reportActions.hidden = landPage !== "report" || reportMode!=="single";
    if (landPage === "report") { reportActions.append(exportButton); render(); }
    else if (exportButton.parentElement === reportActions) { exportHome.after(exportButton); render(); }
    workspaceHelp(landNav, "land." + landPage, i18n.getLocale());
  }
  function renderLandNav() {
    landNav.replaceChildren(...Object.entries(pageLabels).map(([page, key]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.dataset.landPage = page;
      const ns="http://www.w3.org/2000/svg",symbol=document.createElementNS(ns,"svg"),use=document.createElementNS(ns,"use");symbol.setAttribute("class","dash-icon land-tab-icon");symbol.setAttribute("aria-hidden","true");use.setAttribute("href","#"+{field:"icon-editor",layers:"home-layers",scenes:"home-satellite",soil:"home-soil",archive:"home-reports",report:"home-reports"}[page]);symbol.append(use);
      const label=document.createElement("span");label.textContent=i18n.t(key);button.append(symbol,label);
      return button;
    }));
    selectLandPage(landPage);
  }
  landNav.addEventListener("click", event => {
    const page = event.target.closest("[data-land-page]")?.dataset.landPage;
    if (!page) return;
    reportMode="single";
    shell.show("map", { detail: page });
  });
  renderLandNav();
  i18n.onLocaleChange(renderLandNav);
  function startRequestedTerrain(target){if(target==="landTerrain")q("landOutput").querySelector("[data-atlas-true-color]")?.click();}
  function applyBankValue(id,value){if(value&&[...q(id).options].some(o=>o.value===value))q(id).value=value;}
  async function openForm(page, { fieldId, target, newField = false, pickedBounds, pickedPolygon, layer, index, property } = {}) {
    const dialog = q("landAssessmentDialog");
    const request = ++openRequest;
    reportMode=target==="landCompare"?"compare":target==="landDossier"?"dossier":target==="landTerrain"?"terrain":"single";
    returnToAtlasAfterSave = Boolean(pickedBounds);
    explicitAtlasSelection = undefined;
    dialog.dataset.landFocused = "true";
    if (!dialog.open) dialog.show();
    dialog.scrollTo({top:0,behavior:"instant"});
    if (newField) {
      openingForm = true;
      try { q("landReset").click(); } finally { openingForm = false; }
    }
    selectLandPage(page);
    if (pickedBounds) {
      setBox(pickedBounds,pickedPolygon);
      const [west,south,east,north] = pickedBounds;
      q("landLon").value = ((west + east) / 2).toFixed(7);
      q("landLat").value = ((south + north) / 2).toFixed(7);
    }
    const openedRevision = revision;
    try {
      await refresh(fieldId, () => dialog.open && request === openRequest);
      if (!dialog.open || request !== openRequest || openedRevision !== revision) return;
      const selected = fieldId && records.find(entry => entry.id === fieldId);
      if (selected) {
        restore(selected,index);
        if(pickedBounds){fieldIdDraft=fieldIdDraft||globalThis.crypto.randomUUID();setBox(pickedBounds,pickedPolygon);
          const [w,s,e,n]=pickedBounds;q("landLon").value=((w+e)/2).toFixed(7);q("landLat").value=((s+n)/2).toFixed(7);}

      }
      else applyBankValue("landIndex",index);
      applyBankValue("landLayer",layer);
      applyBankValue("landProperty",property);
      if (landPage !== page) return;
      selectLandPage(page);
      startRequestedTerrain(target);
      if (target) {
        const element = q(["landCompare","landDossier","landTerrain"].includes(target)?"landOutput":target);
        if (!element) return;
        if (!element.matches("input, select")) element.tabIndex = -1;
        element.focus({ preventScroll: true });
      }
    } catch {
      if (dialog.open && request === openRequest) fail(new Error("storageFailed"));
    }
  }
  function open(options = {}) {
    pendingOpen = options;
    const { pickedBounds, layer, target } = options;
    const page = !pickedBounds && (layer || target === "landWorld") ? "layers" : pageForTarget(target) || "field";
    shell.show("map", { detail: page });
  }
  function renderDetail(page) {
    if (!page || page === "overview") {
      leave();
      return;
    }
    if (pendingOpen || !landDialog.open) {
      const options = pendingOpen || {};
      pendingOpen = undefined;
      void openForm(page, options);
    } else {
      selectLandPage(page);
    }
  }
  function leave() {
    inputEditors.close();
    pendingOpen = undefined;reportMode="single";
    if (landDialog.open) {
      openRequest++; gpsRequest++; revision++;
      landDialog.close();
    }
  }
  function returnToAtlas() {
    shell.show("map", { detail: "overview", replace: true });
  }
  landDialog.querySelector('form[method="dialog"]').addEventListener("submit", event => {
    event.preventDefault();
    returnToAtlas();
  });
  landDialog.addEventListener("keydown", event => {
    if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]:not([data-land-inline])")) {
      event.preventDefault();
      returnToAtlas();
    }
  });
  dates();
  q("openLandAssessment").addEventListener("click", () => void open());
  for(const id of [...coords,...selection])q(id).addEventListener("input",()=>{resetResults();if(coords.includes(id)){polygon=null;q("landAreaOutput").textContent="";clearMap();}});
  for(const id of meta)q(id).addEventListener("input",()=>{revision++;if(record)try{record=reportRecord({...record,field:field()});}catch{record=null;}render();status("");});
  for(const id of ["landSort","landMaxCloud"])q(id).addEventListener("input",render);
  q("landCenter").addEventListener("click",()=>{try{clearMap();setBox(centerBounds(...["landLon","landLat","landRadius"].map(id=>parseAssayInput(q(id).value))));}catch(error){fail(error);}});
  q("landGPS").addEventListener("click",()=>{
    if(!navigator.geolocation){fail(new Error("gpsFailed"));return;}
    const request = ++gpsRequest;
    const version = revision;
    const current = () => q("landAssessmentDialog").open && request === gpsRequest && version === revision;
    navigator.geolocation.getCurrentPosition(p => {
      if (!current()) return;
      q("landLon").value = p.coords.longitude;
      q("landLat").value = p.coords.latitude;
      try {
        clearMap();setBox(centerBounds(p.coords.longitude,p.coords.latitude,parseAssayInput(q("landRadius").value)));
        status(t("gpsReady"));
      }catch(error){fail(error);}
    }, () => {
      if (current()) fail(new Error("gpsFailed"));
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
  for (const id of ["landLon", "landLat"]) q(id).addEventListener("input", () => { gpsRequest++; });
  q("landArea").addEventListener("click",()=>{try{q("landAreaOutput").textContent=(polygon?polygonAreaHectares(polygon):areaHectares(getBox())).toFixed(3)+" ha";status("");}catch(error){fail(error);}});
  q("landWorld").addEventListener("click",()=>online(box=>fetchWorld(box,q("landYear").value,q("landLayer").value),"worldcover"));
  q("landPicker").addEventListener("click",event=>{
    if(!map)return;
    try{const r=q("landPicker").getBoundingClientRect();const point=mapPoint(map.box,(event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height);
      const overlay=q("landSelection");
      const relative=([lon,lat])=>[(lon-map.box[0])/(map.box[2]-map.box[0]),(map.box[3]-lat)/(map.box[3]-map.box[1])];
      const mark=(a,b)=>{const [x,y]=relative(a),[u,v]=relative(b);
        Object.assign(overlay.style,{left:Math.min(x,u)*100+"%",top:Math.min(y,v)*100+"%",width:Math.abs(x-u)*100+"%",height:Math.abs(y-v)*100+"%"});
        overlay.hidden=false;};
      if(!corner){corner=point;mark(point,point);q("landPickStatus").textContent=t("secondCorner");return;}
      const box=cornerBounds(corner,point);mark(corner,point);corner=null;setBox(box);q("landPickStatus").textContent=t("selected");
    }catch(error){corner=null;fail(error);}
  });
  const analyzeAll = document.createElement("button");
  analyzeAll.type = "button";
  analyzeAll.id = "landAnalyzeAll";
  analyzeAll.className = "btn btn--primary";
  const analyzeWords = {
    en:"Calculate NDVI, NDMI, NDWI and NDRE from one scene",
    fa:"تحلیل تصویر و تهیه گزارش بازدید زمین",
    de:"NDVI, NDMI, NDWI und NDRE aus einer Szene berechnen",
    es:"Calcular NDVI, NDMI, NDWI y NDRE de una escena",
    nl:"Bereken NDVI, NDMI, NDWI en NDRE uit één opname",
    zh:"从同一影像计算 NDVI、NDMI、NDWI 和 NDRE"
  };
  const updateAnalyze = () => { analyzeAll.textContent = analyzeWords[i18n.getLocale()] || analyzeWords.en; };
  updateAnalyze(); i18n.onLocaleChange(updateAnalyze);
  q("landSearch").before(analyzeAll);
  // Retain advanced provider operations, but present a single primary analysis action.
  const advanced = document.createElement("details");
  advanced.id = "landAdvancedSources";
  const advancedTitle = document.createElement("summary");
  const advancedWords={en:"Advanced satellite controls",fa:"تنظیمات پیشرفته ماهواره",de:"Erweiterte Satellitenoptionen",es:"Opciones avanzadas",nl:"Geavanceerde satellietopties",zh:"高级卫星选项"};
  const updateAdvanced = () => { advancedTitle.textContent=advancedWords[i18n.getLocale()]||advancedWords.en; };
  updateAdvanced(); i18n.onLocaleChange(updateAdvanced);
  advanced.append(advancedTitle);
  analyzeAll.after(advanced);
  for(const id of ["landSearch","landEopf","landScene","landIndex","landIndexRun","landDownloadRaster","landOfflineIndex"]){
    const control=q(id);
    advanced.append(control.closest("label")||control);
  }
  q("landIndex").addEventListener("change",()=>{reportIndex=null;if(record?.data?.kind==="raster")render();});
  async function analyzeFromFreeProviders(box,start,end,vertices=null) {
    // Each provider is explicitly identified; a separate confirmation is required
    // before sharing the same field coordinates with the fallback provider.
    let hadScenes=false,lastError,bestLimited=null,bestCoverage=-1;
    for(const provider of ["earth","planetary"]){
      if(provider==="planetary"&&!window.confirm(t("notice")+"\nMicrosoft Planetary Computer"))break;
      try{
        const catalog=await searchSentinel(box,start,end,provider);
        const candidates=filtered(catalog).slice(0,2);
        hadScenes ||= candidates.length>0;
        for(const scene of candidates){
          try{
            const raster=await downloadRaster(box,scene,vertices);
            const stats=["ndvi","ndmi","ndwi","ndre"].map(key=>rasterIndex(raster,key));
            if(stats.every(s=>evidenceQuality(s)==="adequate"))return raster;
            const coverage=Math.min(...stats.map(s=>s.valid_percent));
            // Preserve a partial observation for inspection, never classify it as adequate.
            if(stats.some(s=>s.count>0)&&coverage>bestCoverage){bestLimited=raster;bestCoverage=coverage;}
          }catch(error){lastError=error;}
        }
      }catch(error){
        if(["invalidDates","invalidBounds","invalidCloud"].includes(error.message))throw error;
        lastError=error;
      }
    }
    if(bestLimited)return bestLimited;
    throw new Error(hadScenes&&!lastError?"insufficientCoverage":!hadScenes&&!lastError?"noScenes":"providerUnavailable");
  }
  analyzeAll.addEventListener("click", async () => {
    if (analyzeAll.disabled) return;
    analyzeAll.disabled = true;
    try {
      await online(async (box,vertices) => {
        const start=q("landStart").value,end=q("landEnd").value;
        return analyzeFromFreeProviders(box,start,end,vertices);
      },"raster");
    } finally { analyzeAll.disabled = false; }
  });
  q("landSearch").addEventListener("click",()=>online(async box=>{
    const start=q("landStart").value,end=q("landEnd").value;
    let primary=null;
    try { primary=await searchSentinel(box,start,end); if(primary.scenes.length)return primary; } catch(error) { if(error.message==="invalidDates"||error.message==="invalidBounds")throw error; }
    if(!window.confirm(t("notice")+"\nMicrosoft Planetary Computer")){if(primary)return primary;throw new Error("providerUnavailable");}
    return searchSentinel(box,start,end,"planetary");
  },"sentinel"));
  q("landEopf").addEventListener("click",()=>online(box=>searchEopf(box,q("landStart").value,q("landEnd").value),"eopf"));
  q("landIndexRun").addEventListener("click",()=>{
    if(polygon){status(t("polygonRasterOnly"));return;}
    const s=eopf?.scenes.find(s=>s.id===q("landScene").value);if(!s)return;
    online(box=>fetchIndex(box,s,q("landIndex").value),"index");
  });
  q("landDownloadRaster").addEventListener("click",()=>{
    const s=sentinel?.scenes.find(row=>row.id===q("landScene").value);if(!s)return;
    online((box,vertices)=>downloadRaster(box,s,vertices),"raster");
  });
  q("landOfflineIndex").addEventListener("click",()=>{if(record?.data?.kind==="raster")try{render();status(t("offlineIndex"));}catch(error){fail(error);}});
  q("landMap").addEventListener("click",()=>online(box=>fetchSoilMap(box,q("landProperty").value,q("landDepth").value,q("landStatistic").value),"soilgrids"));
  q("landSaveField").addEventListener("click",async()=>{
    const button=q("landSaveField");if(button.disabled)return;button.disabled=true;
    const version=++revision;
    try {
      ensureName();const f=field();
      let data=sameBox(record?.data?.box,f.box)&&samePolygon(record?.field?.polygon,f.polygon)?record.data:null;
      if(!data&&map) {
        if(sameBox(map.box,f.box))data=map;
        else if(f.box[0]>=map.box[0]&&f.box[1]>=map.box[1]&&f.box[2]<=map.box[2]&&f.box[3]<=map.box[3])data=await cropWorldMap(map,f.box);
      }
      if(version!==revision)return;
      record=makeRecord(f,data);render();
      if (await persist(record) && returnToAtlasAfterSave && landDialog.open) returnToAtlas();
    }catch(error){if(version===revision)fail(error);}finally{button.disabled=false;}
  });
  q("landRestore").addEventListener("click",()=>{
    const r=records.find(r=>r.id===q("landRecords").value);if(r){restore(r);return;}
    try{const old=localStorage.getItem(STORAGE_KEY);if(!old){status(t("empty"));return;}const d=validateData(JSON.parse(old));
      const migrated=makeRecord(fieldRecord({name:t("field"),crop:"",notes:"",use:"other",box:d.box}),d);restore(migrated);persist(migrated);
    }catch(error){fail(error);}
  });
  q("landDelete").addEventListener("click",async()=>{
    const id=q("landRecords").value;if(!id||!window.confirm(t("confirmDelete")))return;
    try {
      await deleteReport(id);
      if (record?.id === id) resetResults();
      await refresh();
      status(t("deleted"));
    } catch { fail(new Error("storageFailed")); }
  });
  q("landExport").addEventListener("click",()=>{
    const selected=landPage==="report"?record:records.find(r=>r.id===q("landRecords").value)||record;
    if(!selected)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(selected,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="agrinest-nutrilab-land.json";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  q("landImport").addEventListener("change",async()=>{
    const file=q("landImport").files[0];if(!file)return;
    const version=++revision;
    try{if(file.size>5000000)throw new Error("invalidProvider");const r=reportRecord(JSON.parse(await file.text()));if(version!==revision)return;const copy=makeRecord(r.field,r.data);restore(copy);await persist(copy);}catch(error){if(version===revision)fail(error);}finally{q("landImport").value="";}
  });
  q("landReset").addEventListener("click",()=>{
    polygon=null;fieldIdDraft=globalThis.crypto.randomUUID();
    clearMap();for(const id of [...coords,"landName","landCrop","landNotes","landLon","landLat"])q(id).value="";
    q("landUse").value="open";q("landRadius").value="500";dates();q("landAreaOutput").textContent="";refreshCropBank();resetResults();
    explicitAtlasSelection=undefined;
    if (!openingForm && landPage !== "field") shell.show("map", { detail: "field" });
    else selectLandPage("field");
  });
  i18n.onLocaleChange(render);
  function chooseLayer(onSelect,value){applyBankValue("landLayer",value);inputEditors.bank(q("landLayer"),onSelect);}
  function chooseSoilProperty(onSelect,value){applyBankValue("landProperty",value);inputEditors.bank(q("landProperty"),onSelect);}
  function chooseRasterIndex(onSelect){inputEditors.choose(t("index"),RASTER_INDEX_KEYS.map(key=>({value:key,textContent:key.toUpperCase()})),onSelect);}
  return { open, renderDetail, leave, chooseLayer, chooseSoilProperty, chooseRasterIndex, showSource:inputEditors.source, atlasSelection: () => explicitAtlasSelection };
}
