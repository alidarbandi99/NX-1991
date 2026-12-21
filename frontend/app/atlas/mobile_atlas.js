import { workspaceRoutes } from "./routes.js";
import "../../i18n/atlas/i18n_register.js";
import { mountLandAssessment } from "./land_assessment.js";
import { svgNode } from "../graphics.js";
import { formatRecordedDay, formatRecordedTimestamp } from "../civil_day.js";
import { numberFormatter } from "../formatting.js";
import { INDEX_KEYS, newest, latestAtlasRaster, atlasIndexEvidence } from "./atlas_evidence.js";
export { latestAtlasRaster, atlasIndexEvidence };
import { fieldWalk } from "./atlas_scouting.js";
import { walkText } from "./atlas_walk_text.js";
import { readAtlasView, matchesView, rememberAtlasView } from "./atlas_view.js";
import { onReportsChanged, listReports } from "./read_v1.js";
import { saveReport } from "./land_store.js";
import { fetchWorld, checkSatelliteServiceV1, PREVIEW_LAYERS } from "./land_layers.js";
import { mountLocationPicker } from "./atlas_location_picker.js";
import { bindViewport, zoomBounds } from "../gestures.js";
import { rasterIndex, rasterSeries } from "./land_raster.js";
import { fieldKey } from "./field_v1.js";
import { fieldGeometryKey } from "./land_core.js";
import { comparableRasters } from "./land_dossier.js";

export function mountMobileAtlas({ i18n, landAssessment }) {
  const byId = id => document.getElementById(id);
  const root = byId("mobileAtlas");
  const picker = byId("atlasRecords");
  const frame = byId("atlasMapFrame");
  const viewport = byId("atlasViewport");
  const image = byId("atlasMapImage");
  const source = byId("atlasMapSource");
  frame.after(source);
  source.hidden = true;
  const status = byId("atlasStatus");
  const zoomIn = byId("atlasZoomIn");
  const zoomOut = byId("atlasZoomOut");
  const recenter = byId("atlasRecenter");
  const maxZoom = 3;
  const tr = key => i18n.t("land." + key);
  let fields = [];
  let allRecords = [];
  let archiveAvailable = false;
  let evidenceRecords;
  let evidenceField;
  let zoom = 1;
  let layer = "tcc";
  let displayedMap = null;
  let evidence = atlasIndexEvidence([]);
  const selectedField = () => fields.find(record => record.id === picker.value);
  let fieldIndex = new Map();
  const groupKey = field => JSON.stringify([fieldGeometryKey(field),field.crop,field.use]);
  const fieldRecords = () => {
    const field = selectedField();
    return field ? fieldIndex.get(groupKey(field.field)) ?? [] : [];
  };

  let editingBoundary=false;
  let active=false, loaded=false, restoring=true;
  let savedView=readAtlasView();
  let owner, pendingBoundary;
  function remember(record,chosen,camera,resume) {
    if (!rememberAtlasView(record,chosen,camera,resume)) {
      status.textContent=tr("storageFailed");
      return;
    }
    savedView=readAtlasView();
  }
  function savedCamera() {
    return matchesView(savedView,selectedField()) ? savedView : null;
  }
  function startMap(readOnly, restore=true, polygon=false) {
    owner=selectedField();
    editingBoundary=polygon;
    mapPicker.open(owner?.field.box,layer,readOnly,owner?.field.polygon,polygon,restore?savedCamera():null);
  }
  function restoreMap() {
    if (!active || !loaded || !restoring || byId("landAssessmentDialog").open) return;
    restoring=false;
    if ((savedCamera()?.resume || (selectedField() && !displayedMap)) && !mapPicker.isOpen() && !(displayedMap && navigator.onLine===false)) startMap(Boolean(selectedField()));
  }
  function activate() {
    active=true;
    restoreMap();
  }
  async function saveLayer(chosen) {
    const target=owner;
    if (!target || chosen==="road" || fieldKey(target)!==fieldKey(selectedField()) || fieldGeometryKey(target.field)!==fieldGeometryKey(selectedField()?.field)) return "saveFailed";
    if (fieldRecords().some(r=>r.data?.kind==="worldcover" && r.data.year==="2021" && r.data.layer===chosen)) return "saved";
    if (navigator.onLine===false) return "atlasOffline";
    if (!window.confirm(tr("notice"))) return;
    let data;
    try { data=await fetchWorld(target.field.box,"2021",chosen); }
    catch { return "providerUnavailable"; }
    if (!active||owner!==target||fieldKey(target)!==fieldKey(selectedField()) || fieldGeometryKey(selectedField()?.field)!==fieldGeometryKey(target.field)) return "saveFailed";
    try {
      await saveReport({id:globalThis.crypto.randomUUID(),saved:new Date().toISOString(),field:target.field,data});
      return "saved";
    } catch { return "saveFailed"; }
  }
  const mapPicker = mountLocationPicker(frame, i18n, (pickedBounds, chosenLayer, pickedPolygon) => {
    pendingBoundary={box:pickedBounds,layer:chosenLayer,camera:mapPicker.camera()};
    layer = chosenLayer;
    const edit=editingBoundary&&selectedField();
    void landAssessment.open({ newField: !edit, fieldId:edit?.id, pickedBounds, pickedPolygon, target: "landName", layer });
  }, () => {
    if (active) remember(owner,layer,mapPicker.camera(),false);
    render();
  }, (camera,chosen)=>remember(owner,chosen,camera,true),saveLayer);
  const openMap = () => startMap(false);
  const pickButton = document.createElement("button");
  pickButton.type = "button";
  pickButton.className = "btn btn--outline atlas-pick-location";
  byId("atlasEmpty").append(pickButton);
  pickButton.addEventListener("click", () => startMap(Boolean(selectedField())));
  const terrain=byId("atlasTerrain");
  const expand=byId("atlasExpand");
  const viewMap=()=>{ if (!PREVIEW_LAYERS.includes(layer)) layer="tcc"; renderControls(selectedField()); startMap(Boolean(selectedField())); };
  byId("atlasHD").addEventListener("click",()=>{
    if(!mapPicker.isOpen())viewMap();
    byId("atlasHD").setAttribute("aria-pressed",String(mapPicker.toggleHD()));
  });
  terrain.addEventListener("click",()=>openTarget("terrain"));
  expand.addEventListener("click",()=>{
    const expanded=frame.classList.toggle("atlas-expanded");
    expand.setAttribute("aria-pressed",String(expanded));
    if(expanded&&!mapPicker.isOpen())viewMap();
    mapPicker.syncExpanded();
  });
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&frame.classList.contains("atlas-expanded")){mapPicker.close();frame.classList.remove("atlas-expanded");expand.setAttribute("aria-pressed","false");}
  });
  function updateZoomButtons() {
    if(mapPicker.isOpen())return;
    const available = frame.dataset.mapKind === "field";
    zoomIn.disabled = available && zoom === maxZoom;
    zoomOut.disabled = available && zoom === 1;
    recenter.disabled = false;
  }

  function setZoom(value, point) {
    const next = zoomBounds(value, 1, maxZoom);
    const rect = viewport.getBoundingClientRect();
    const x = point ? point.x - rect.left : viewport.clientWidth / 2;
    const y = point ? point.y - rect.top : viewport.clientHeight / 2;
    const centerX = (viewport.scrollLeft + x) / zoom;
    const centerY = (viewport.scrollTop + y) / zoom;
    zoom = next;
    viewport.dataset.viewportZoomed = zoom > 1 ? "true" : "false";
    image.style.width = `${zoom * 100}%`;
    image.style.height = `${zoom * 100}%`;
    viewport.scrollLeft = centerX * zoom - x;
    viewport.scrollTop = centerY * zoom - y;
    updateZoomButtons();
  }

  function showImage(map) {
    displayedMap = map;
    if (!map) image.removeAttribute("src");
    else if (image.getAttribute("src") !== map.data.image) image.src = map.data.image;
    image.hidden = !map;
    frame.dataset.mapKind = map ? "field" : "empty";
    byId("atlasEmpty").hidden = Boolean(map);
    source.hidden = !map;
    source.textContent = tr("atlasMapSource") + ": " + (map ? `ESA WorldCover · ${map.data.year} · ${map.data.layer} · ${map.data.resolution_m} m` : "—");
    image.alt = map ? `ESA WorldCover ${map.data.year} ${map.data.layer}` : "";
    updateZoomButtons();
  }

  function renderControls(field) {
    terrain.disabled = !field || !fieldRecords().some(r=>r.data?.kind==="raster"&&r.data.provider!=="planetary");
    terrain.title = terrain.disabled ? tr(field?"atlasAwait":"atlasNoField") : tr("terrainOpen");
    root.querySelectorAll("[data-atlas-needs-field], [data-atlas-index]").forEach(b => {
      b.disabled = !field && !b.matches('[data-atlas-index], [data-atlas-target="boundary"], [data-atlas-target="analyze"], [data-atlas-target="advanced"]');
    });
    const sourceButton = root.querySelector('[data-atlas-target="source"]');
    if (sourceButton) sourceButton.disabled = !field || !fieldRecords().some(r=>r.data);
    root.querySelectorAll("[data-atlas-layer]").forEach(b => {
      b.setAttribute("aria-pressed", String(b.dataset.atlasLayer === layer));
    });
    pickButton.textContent = field ? tr("hdView") : mapPicker.label();
    const locationOption = picker.querySelector('[data-pick-location]');
    if (locationOption) locationOption.textContent = mapPicker.label();
    picker.options[0].textContent = i18n.t("home.chooseField");
  }

  let trendRecords,trendField,trendSeries=[];
  function renderTrend(format){
    const root=byId("atlasTrend");root.replaceChildren();
    if(trendRecords!==allRecords||trendField!==selectedField()){
      trendSeries=rasterSeries(comparableRasters(allRecords,selectedField()),"ndvi");
      trendRecords=allRecords;trendField=selectedField();
    }
    const series=trendSeries;
    const points=series.filter(p=>p.quality==="adequate"&&Number.isFinite(p.value));
    const adequate=new Set(points);
    if(points.length<2){root.textContent=tr("compareNeed");return;}
    const svg=svgNode("svg");svg.setAttribute("viewBox","0 0 320 92");svg.setAttribute("role","img");svg.setAttribute("aria-label",tr("atlasTrend"));
    const min=Date.parse(points[0].date),max=Date.parse(points.at(-1).date),x=p=>15+290*(Date.parse(p.date)-min)/Math.max(1,max-min),y=p=>80-70*(p.value+1)/2;
    for(const p of points){const dot=svgNode("circle");dot.setAttribute("cx",x(p));dot.setAttribute("cy",y(p));dot.setAttribute("r","3");dot.setAttribute("fill","var(--ag-atlas)");const title=svgNode("title");title.textContent=formatRecordedTimestamp(p.date,i18n.getLocale())+" · "+format.format(p.value);dot.append(title);svg.append(dot);}
    for(let n=1;n<series.length;n++){const a=series[n-1],b=series[n];if(!adequate.has(a)||!adequate.has(b))continue;const line=svgNode("line");for(const [k,v] of Object.entries({x1:x(a),y1:y(a),x2:x(b),y2:y(b),stroke:"var(--ag-atlas)","stroke-width":2}))line.setAttribute(k,v);svg.prepend(line);}
    root.append(svg);const dates=document.createElement("small");dates.textContent=formatRecordedDay(points[0].date,i18n.getLocale())+" — "+formatRecordedDay(points.at(-1).date,i18n.getLocale());root.append(dates);
  }
  function updateWalkNote(d) {
    const message=byId("atlasQualityMessage");
    const use=selectedField()?.field.use;
    const roof=message.parentElement.querySelector('[data-i18n="land.greenhouseWarning"]');
    if(roof)roof.hidden=use!=="greenhouse" || d?.kind==="raster";
    message.textContent=evidence.date?tr("quality_"+(evidence.quality||"unknown")):tr("atlasAwait");
    if(d?.kind!=="raster")return;
    const report=fieldWalk(d,use),t=walkText(i18n.getLocale());
    message.textContent=t(report.state);
    const places=["nw","ne","sw","se"];
    report.zones.forEach(({flags},i)=>{
      if(!flags.length)return;
      const line=document.createElement("span");
      line.className="atlas-walk-note";
      line.textContent=[t(places[i]),...flags.map(t)].join(" · ");
      message.append(line);
    });
  }
  let cachedStat=null;
  function renderEvidence(matches, format) {
    if (evidenceRecords !== allRecords || evidenceField !== selectedField()) {
      evidence = atlasIndexEvidence(matches);
      cachedStat=null;
      const raster=Object.values(evidence.records)[0]?.data;
      if(raster?.kind==="raster")try{cachedStat=rasterIndex(raster,"ndvi");}catch{}
      evidenceField = selectedField();
      evidenceRecords = allRecords;
    }
    for (const key of INDEX_KEYS) {
      const value = evidence.values[key];
      root.querySelector('[data-atlas-value="' + key + '"]').textContent = Number.isFinite(value) ? format.format(value) : "—";
      root.querySelector('[data-atlas-quality="' + key + '"]').textContent = Number.isFinite(value)?tr("quality_"+(evidence.qualities?.[key]||evidence.quality||"unknown")):tr(selectedField()?"atlasAwait":"atlasNoField");
    }
    const note = byId("atlasIndexEvidence");
    note.hidden = !evidence.date;
    const d=Object.values(evidence.records)[0]?.data;
    const stat=cachedStat;
    byId("atlasMeta0").textContent=formatRecordedDay(evidence.date,i18n.getLocale());
    byId("atlasMeta1").textContent=stat?format.format(stat.count)+" · "+format.format(stat.valid_percent)+"%":"—";
    byId("atlasMeta2").textContent=d?.kind==="raster"?"Sentinel-2 · "+(d.provider||"earth"):d?.kind==="index"?"EOPF":"—";
    byId("atlasMeta3").textContent=Number.isFinite(d?.resolution_m)?format.format(d.resolution_m)+" m":"—";
    updateWalkNote(d);
    renderTrend(format);
    note.textContent = evidence.date ? formatRecordedDay(evidence.date,i18n.getLocale()) + " · " + (evidence.masked ? tr("quality_" + (evidence.quality || "unknown")) + " · " : "") + tr(evidence.masked ? "rasterWarning" : "indexWarning") : "";
  }

  function render() {
    const field = selectedField();
    const matches = fieldRecords();
    const map = newest(matches.filter(r => r.data?.kind === "worldcover" && r.data.layer === layer));
    const format = numberFormatter(i18n.getLocale(), { maximumFractionDigits: 3 });
    byId("atlasFieldCount").textContent = archiveAvailable ? format.format(fields.length) : "—";
    byId("atlasFieldArea").textContent = field ? format.format(field.field.area_ha) + " ha" : "—";
    byId("atlasFieldCrop").textContent = field?.field.crop || "—";
    byId("atlasFieldUse").textContent = field ? tr(field.field.use) : "—";
    byId("atlasSelectedName").textContent = field?.field.name || "—";
    byId("atlasEmptyTitle").textContent = tr(field ? "atlasNoMap" : "atlasNoField");
    byId("atlasEmptyHint").textContent = tr(field ? "atlasLoadHint" : "atlasEmptyHint");
    showImage(map);
    renderControls(field);
    renderEvidence(matches, format);
    status.textContent = archiveAvailable ? "" : tr("storageFailed");
  }



  function chooseRecord(selectedId, previous, groups) {
    const explicit=allRecords.find(record=>record.id===selectedId);
    const restored=!loaded && savedView ? fields.find(r=>matchesView(savedView,r)) : null;
    return explicit || restored || (previous && groups.get(fieldKey(previous))) ||
      (savedView?.id==="" && !selectedId ? null : fields[0]);
  }
  function syncLayer(requestedMap,matching,selectedId) {
    const pending=selectedId && pendingBoundary && matching &&
      pendingBoundary.box.every((v,i)=>Math.abs(v-matching.field.box[i])<1e-6) ? pendingBoundary : null;
    if (selectedId) pendingBoundary=null;
    const camera=savedCamera();
    layer = requestedMap?.data.layer || pending?.layer || camera?.layer || matching?.data?.layer || "tcc";
    if (matching && (requestedMap || pending || !camera)) remember(matching,layer,pending?.camera,Boolean(pending));
    setZoom(1);
  }

  function setRecords(records, selectedId) {
    if (records === null) { markUnavailable(); return; }
    const previous = selectedField();
    allRecords = records ?? [];
    const groups = new Map();
    fieldIndex = new Map();
    for (const record of allRecords) {
      const bucket = groupKey(record.field);
      if (!fieldIndex.has(bucket)) fieldIndex.set(bucket,[]);
      fieldIndex.get(bucket).push(record);
      const key = fieldKey(record);
      const candidate = groups.get(key);
      if (!candidate || (!record.field.field_id && candidate.data?.kind !== "worldcover" && record.data?.kind === "worldcover")) groups.set(key, record);
    }
    archiveAvailable = true;
    fields = Array.from(groups.values());
    picker.replaceChildren(new window.Option(i18n.t("home.chooseField"), ""), ...fields.map(record => new window.Option(record.field.name, record.id)));
    const locationOption = new window.Option(mapPicker.label(), "$pick");
    locationOption.dataset.pickLocation = "";
    picker.add(locationOption);
    picker.disabled = false;
    const chosen=chooseRecord(selectedId,previous,groups);
    const matching = chosen && groups.get(fieldKey(chosen));
    picker.value = matching?.id || "";
    picker.dataset.previousField = picker.value;
    const requestedMap = allRecords.find(record => record.id === selectedId && record.data?.kind === "worldcover");
    if (mapPicker.isOpen() && fieldGeometryKey(owner?.field)!==fieldGeometryKey(selectedField()?.field)) mapPicker.close();
    if (requestedMap || !loaded || fieldGeometryKey(previous?.field) !== fieldGeometryKey(selectedField()?.field)) {
      syncLayer(requestedMap,matching,selectedId);
    }
    loaded=true;
    render();
    if(active && selectedId && selectedField() && !displayedMap && !mapPicker.isOpen() && !byId("landAssessmentDialog").open) startMap(true);
    restoreMap();
  }

  function markUnavailable() {
    archiveAvailable = false;
    render();
  }

  function openDetails(route, options = {}) {
    const field = selectedField();
    const targets = {
      "map-layers": "landLayer", "map-center": "landLon", "map-add": "landName",
      "map-details": "landName", "map-report": field ? "landOutput" : "landRecords"
    };
    if (route === "map-boundary") {
      if(mapPicker.isOpen()){editingBoundary=Boolean(selectedField());mapPicker.editPolygon();}
      else startMap(false,true,true);
      return;
    }
    if (route === "map-center") { openMap(); return; }
    if (route === "map-layers" && !field && PREVIEW_LAYERS.includes(options.layer)) { selectLayer(options.layer); return; }
    mapPicker.close();frame.classList.remove("atlas-expanded");expand.setAttribute("aria-pressed","false");
    const target = options.target || targets[route];
    const newField = route === "map-add" || (!field && target!=="landRecords");
    const fieldId = newField ? undefined : (options.record?.id || field?.id);
    void landAssessment.open({ fieldId, newField, target, layer: options.layer, index: options.index, property: options.property, autoAnalyze: options.autoAnalyze });
  }

  function actionRecord(target,kinds,records) {
    if(kinds)return newest(records.filter(r=>kinds.includes(r.data?.kind)));
    if(target==="source")return newest(Object.values(evidence.records)) || displayedMap || newest(records.filter(r=>r.data));
    if(target==="terrain")return latestAtlasRaster(records.filter(r=>r.data?.provider!=="planetary"));
    if(target==="advanced")return latestAtlasRaster(records);
    if(target==="report")return latestAtlasRaster(records) || newest(records.filter(r=>r.data));
    return null;
  }
  function openTarget(target) {
    const targets = {
      archive: "landRecords", history:"landRecords", advanced:"landOutput", terrain:"landTerrain", add: "landName", details: "landName", report: "landOutput",
      scenes: "landStart", analyze: "landAnalyzeAll", soil: "landProperty", source: "landOutput", compare:"landCompare", trend:"landCompare", dossier:"landDossier"
    };
    const kinds = { scenes: ["sentinel", "eopf"], soil: ["soilgrids"], analyze: ["raster", "sentinel", "eopf"] }[target];
    const records = fieldRecords();
    const record = actionRecord(target,kinds,records);
    const route = { add: "map-add", layers: "map-layers", boundary:"map-boundary" }[target] || "map-details";
    if(!selectedField()&&["advanced","analyze","boundary"].includes(target)){openDetails("map-boundary");return;}
    if(target==="analyze"){openDetails(route,{target:"landAnalyzeAll",autoAnalyze:true});return;}
    if(target==="advanced"&&!record){openDetails(route,{target:"landAnalyzeAll",autoAnalyze:true});return;}
    if(target==="advanced"){landAssessment.chooseRasterIndex(index=>openDetails(route,{target:"landOutput",record,index}));return;}
    if(target==="layers"){landAssessment.chooseLayer(value=>PREVIEW_LAYERS.includes(value)?selectLayer(value):openDetails("map-layers",{layer:value,target:"landWorld"}),layer);return;}
    if(target==="soil"){landAssessment.chooseSoilProperty(property=>openDetails(route,{target:"landProperty",record,property}),record?.data?.property);return;}
    if(target==="source"&&record?.data){landAssessment.showSource(record.data);return;}
    if(target==="terrain"&&!record)return;
    openDetails(route, { target: targets[target], record });
  }

  function selectLayer(value) {
    if (!PREVIEW_LAYERS.includes(value)) return;
    layer=value;
    renderControls(selectedField());
    if (!mapPicker.setLayer(value)) startMap(Boolean(selectedField()));
    remember(selectedField(),layer,mapPicker.camera(),true);
  }

  function openIndex(value) {
    if (!selectedField()) {openDetails("map-boundary");return;}
    const matches = fieldRecords();
    const record = evidence.records[value] || newest(matches.filter(r => ["sentinel", "eopf", "raster"].includes(r.data?.kind)));
    const target = evidence.records[value] ? "landOutput" : "landAnalyzeAll";
    openDetails("map-details", { target, record, index: value, autoAnalyze: !evidence.records[value] });
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (button?.closest("#landAssessmentDialog")) return;
    if (!button || button.disabled) return;
    if (button.dataset.atlasTarget) openTarget(button.dataset.atlasTarget);
    else if (button.dataset.atlasLayer) selectLayer(button.dataset.atlasLayer);
    else if (button.dataset.atlasIndex) openIndex(button.dataset.atlasIndex);
  });
  bindViewport(viewport, {
    enabled: () => frame.dataset.mapKind === "field" && !document.querySelector("dialog[open]"),
    onZoom: (factor, point) => setZoom(zoom * factor, point),
    onPan: (dx, dy) => { viewport.scrollLeft -= dx; viewport.scrollTop -= dy; },
    onHold: () => openDetails("map-details"),
    onReset: () => setZoom(1),
  });
  picker.addEventListener("change", () => {
    if (picker.selectedOptions[0]?.hasAttribute("data-pick-location")) {
      picker.value = picker.dataset.previousField || "";
      openMap();
      return;
    }
    mapPicker.close();
    picker.dataset.previousField = picker.value;
    layer = selectedField()?.data?.layer || "tcc";
    remember(selectedField(),layer,null,false);
    setZoom(1);
    render();
    if(selectedField()&&!displayedMap)viewMap();
  });
  function changeMapZoom(delta) {
    if(mapPicker.isOpen()){mapPicker.zoomBy(delta);return;}
    if (displayedMap) { setZoom(zoom + delta * 0.5); return; }
    if (!mapPicker.isOpen()) openMap();
    mapPicker.zoomBy(delta);
  }
  zoomIn.addEventListener("click", () => changeMapZoom(1));
  zoomOut.addEventListener("click", () => changeMapZoom(-1));
  recenter.addEventListener("click", () => {
    if(!mapPicker.isOpen())viewMap();
    mapPicker.locate();
  });
  image.addEventListener("error", () => {
    if (frame.dataset.mapKind === "field") {
      showImage(null);
      status.textContent = tr("providerUnavailable");
    }
  });
  setZoom(1);
  renderControls();

  return { setRecords, markUnavailable, openDetails, activate, closePicker:()=>{active=false;restoring=true;mapPicker.close();frame.classList.remove("atlas-expanded");expand.setAttribute("aria-pressed","false");}, refreshLocale: render };
}

export function register({ i18n, shell }) {
  const land = mountLandAssessment({ i18n, shell });
  const atlas = mountMobileAtlas({ i18n, landAssessment: land });
  const dialog = document.getElementById("landAssessmentDialog");
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  document.getElementById("mobileAtlas").prepend(status);
  let revision = 0, pending = Promise.resolve(), probe, routeRevision = 0, visible = false;
  async function refresh(selected) {
    const token = ++revision;
    const records = await listReports().catch(() => null);
    if (token !== revision) return;
    if (records === null) atlas.markUnavailable();
    else atlas.setRecords(records, selected);
  }
  onReportsChanged(() => {
    if (visible && !dialog.open) pending = refresh();
  });
  dialog.addEventListener("close", () => { if(visible) pending = refresh(land.atlasSelection()); });
  i18n.onLocaleChange(() => atlas.refreshLocale());
  async function checkService() {
    probe?.abort();
    const controller = new AbortController();
    probe = controller;
    const timeout = setTimeout(() => controller.abort(), 8000);
    status.textContent = i18n.t("land.serviceChecking");
    try {
      await checkSatelliteServiceV1(controller.signal);
      if (probe === controller) status.textContent = i18n.t("land.serviceAvailable");
    } catch {
      if (probe === controller) status.textContent = i18n.t("land.serviceUnavailable");
    } finally { clearTimeout(timeout); }
  }
  return {
    routes: workspaceRoutes,
    layout(mode) { document.getElementById("mobileAtlas")?.classList.toggle("is-hidden", mode !== "map"); },
    view(next) {
      routeRevision++;
      const entering = next === "map" && !visible;
      visible = next === "map";
      if (visible) {
        if (entering) { atlas.activate(); pending = refresh(); }
      }
      else { probe?.abort(); probe = null; revision++; atlas.closePicker(); land.leave(); }
    },
    detail(view, key) {
      const token = ++routeRevision;
      if (view !== "map" || key !== "service") { probe?.abort(); probe = null; status.textContent = ""; }
      if (view !== "map") return;
      if (key === "service") { void checkService(); return; }
      if (key?.startsWith("map-")) {
        void pending.then(() => { if (token === routeRevision && shell.isActive("map")) atlas.openDetails(key); });
      } else land.renderDetail(key);
    },
  };
}
