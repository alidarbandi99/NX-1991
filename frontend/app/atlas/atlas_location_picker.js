import { formatLocalizedNumber } from "../formatting.js";
import { svgNode } from "../graphics.js";
import { labelsFor } from "../../i18n/runtime.js";
import { mountFullResolution } from "./atlas_view.js";
import { polygonBounds,validatePolygon } from "./land_core.js";
import { cornerBounds, previewTileRequests, PREVIEW_LAYERS } from "./land_layers.js";

const wrap = x => ((x % 1) + 1) % 1;
const clamp = y => Math.min(1, Math.max(0, y));
const latitude = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
function project(lon, lat) {
  return [wrap((lon + 180) / 360), clamp((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2)];
}

export function mountLocationPicker(frame, i18n, onConfirm, onClose = () => {}, onView = () => {}, saveLayer) {
  const panel = document.createElement("section");
  panel.className = "atlas-location-picker";
  panel.hidden = true;
  const tabs = frame.closest("#mobileAtlas")?.querySelector(".atlas-map-tabs");
  const map = document.createElement("div");
  map.className = "atlas-location-tiles";
  map.tabIndex = 0;
  const saved = document.createElement("span");
  saved.className = "atlas-location-boundary atlas-saved-boundary";
  const polygonSVG=svgNode("svg");
  polygonSVG.setAttribute("class","atlas-polygon-overlay");polygonSVG.setAttribute("aria-hidden","true");
  const selection = document.createElement("span");
  selection.className = "atlas-location-boundary";
  const controls = document.createElement("div");
  controls.className = "atlas-location-actions";
  const hint = document.createElement("small");
  hint.setAttribute("role", "status");
  const tileStatus = document.createElement("small");
  tileStatus.setAttribute("role", "status");
  tileStatus.hidden = true;
  function button(label, action) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", action);
    controls.append(b);
    return b;
  }
  const labels = () => labelsFor(i18n.getLocale()).locationCaptions;
  let center, level, first, second, box, drag, savedCorners, generation = 0;
  let activeLayer = "tcc", scientificLayer = "tcc", viewOnly=false;
  let polygonMode=false,vertices=[],savedVertices=null;
  // Fast cached tiles are the default; Full HD is an explicit display-only request.
  let hdEnabled=false;
  const highDetail=()=>false;
  const toolbar=frame.querySelector(".mobile-atlas-map-tools");
  const footer=frame.querySelector(".atlas-map-footer");
  const toolbarHome=document.createComment("atlas-toolbar-home");
  const footerHome=document.createComment("atlas-footer-home");
  toolbar?.before(toolbarHome); footer?.before(footerHome);
  function syncExpanded(){
    if(!tabs)return;
    if(frame.classList.contains("atlas-expanded"))panel.prepend(tabs);
    else if(tabs.parentElement===panel)frame.before(tabs);
    scheduleDraw();
  }
  const words = () => labelsFor(i18n.getLocale()).layerWords;
  function setLayer(key) {
    if (panel.hidden || !PREVIEW_LAYERS.includes(key)) return false;
    activeLayer = key;
    if (key !== "road") scientificLayer = key;
    if (viewOnly) hint.textContent=i18n.t("land.hdViewHint");
    refreshLayers();
    retryTiles();
    map.focus({preventScroll:true});
    return true;
  }
  const camera = () => ({center:[...center],level});
  let saveTimer;
  function persist() {
    window.clearTimeout(saveTimer);
    if (!panel.hidden) onView(camera(), activeLayer);
  }
  window.addEventListener("pagehide",persist);
  const activePointers = new Map();
  let pinch = null;
  let suppressPick = false;
  const tiles = new Map();
  const scale = () => 256 * 2 ** level;
  const position = (x, y) => [wrap(center[0] + (x - map.clientWidth / 2) / scale()), clamp(center[1] + (y - map.clientHeight / 2) / scale())];
  function drawBoundary(element, corners) {
    element.hidden = !corners;
    if (!corners) return;
    const points = corners.map(([x,y]) => [
      (wrap(x - center[0] + .5) - .5) * scale() + map.clientWidth / 2,
      (y - center[1]) * scale() + map.clientHeight / 2,
    ]);
    const [[a,b],[c,d]] = points;
    Object.assign(element.style, {left: Math.min(a,c)+"px", top: Math.min(b,d)+"px", width: Math.max(6, Math.abs(a-c))+"px", height: Math.max(6, Math.abs(b-d))+"px"});
  }
  // Only retain successful tiles. Keep the decoded pixel budget bounded on mobile.
  const warm = new Map();
  let pixels = 0, pendingDraw = 0;
  function retire(key,img) {
    tiles.delete(key);
    img.remove();
    img.onload = img.onerror = null;
    if (!img.complete || !img.naturalWidth) {
      img.removeAttribute("src");
      return;
    }
    warm.set(key,img);
    pixels += img.naturalWidth * img.naturalHeight;
    while (pixels > 3145728 || warm.size > 32) {
      const [old, tile] = warm.entries().next().value;
      pixels -= tile.naturalWidth * tile.naturalHeight;
      warm.delete(old);
    }
  }
  function scheduleDraw() {
    if (!pendingDraw && !panel.hidden) pendingDraw = window.requestAnimationFrame(() => {
      pendingDraw = 0;
      draw();
    });
  }
  function createTile(key,x,y,priority){
    const cached = warm.get(key);
    if (cached) {
      warm.delete(key);
      pixels -= cached.naturalWidth * cached.naturalHeight;
      tiles.set(key,cached);
      map.append(cached);
      return cached;
    }
    const img=document.createElement("img");
    img.alt="";img.draggable=false;img.decoding="async";img.fetchPriority=priority;
    img.referrerPolicy="strict-origin-when-cross-origin";
    const requests=previewTileRequests(activeLayer,level,x,y,highDetail());
    let attempt=0;
    img.onerror=()=>{
      if(tiles.get(key)!==img)return;
      if(++attempt<requests.length)img.src=requests[attempt];
      updateTileStatus();
    };
    img.onload=updateTileStatus;
    tiles.set(key,img);map.append(img);img.src=requests[0];
    return img;
  }
  function drawPolygon(){
    polygonSVG.replaceChildren();
    polygonSVG.setAttribute("viewBox",`0 0 ${map.clientWidth} ${map.clientHeight}`);
    const drawRing=(ring,draft)=>{
      if(!ring?.length)return;
      const screen=ring.map(([x,y])=>[(wrap(x-center[0]+.5)-.5)*scale()+map.clientWidth/2,(y-center[1])*scale()+map.clientHeight/2]);
      const shape=svgNode(screen.length>=3?"polygon":"polyline");
      shape.setAttribute("points",screen.map(pt=>pt.join(",")).join(" "));
      shape.setAttribute("fill",screen.length>=3?"var(--ag-green)":"none");shape.setAttribute("fill-opacity",".16");
      shape.setAttribute("stroke",draft?"var(--ag-green)":"var(--ag-text)");shape.setAttribute("stroke-width","2");polygonSVG.append(shape);
      if(draft)for(const [x,y] of screen){const dot=svgNode("circle");dot.setAttribute("cx",x);dot.setAttribute("cy",y);dot.setAttribute("r",4);dot.setAttribute("fill","var(--ag-green)");polygonSVG.append(dot);}
    };
    drawRing(savedVertices,false);drawRing(vertices,true);
  }
  function draw() {
    if (panel.hidden || !map.clientHeight || !map.clientWidth) return;
    const count = 2 ** level;
    const margin = Math.min(.5, map.clientHeight / (2 * scale()));
    center[1] = Math.max(margin, Math.min(1 - margin, center[1]));
    const left = center[0] * scale() - map.clientWidth / 2;
    const top = center[1] * scale() - map.clientHeight / 2;
    const keep = new Set(),visible=[];
    const width=map.clientWidth,height=map.clientHeight,detail=highDetail();
    for (let x = Math.floor(left / 256); x < (left + width) / 256; x++) {
      for (let y = Math.max(0, Math.floor(top / 256)); y < Math.min(count,(top + height) / 256); y++) {
        const key = [activeLayer,level,x,y,detail].join("/");
        keep.add(key);
        const dx=x*256-left,dy=y*256-top;
        visible.push({key,x,y,dx,dy,distance:(dx+128-width/2)**2+(dy+128-height/2)**2});
      }
    }
    for (const [key,img] of tiles) if (!keep.has(key)) retire(key,img);
    visible.sort((a,b)=>a.distance-b.distance).forEach(({key,x,y,dx,dy},index)=>{
      const img=tiles.get(key)||createTile(key,x,y,index<4?"high":"auto");
      img.style.left=dx+"px";
      img.style.top=dy+"px";
    });
    drawBoundary(selection, !polygonMode&&first&&[first,second||first]);
    drawBoundary(saved, !savedVertices&&savedCorners);
    drawPolygon();
    if (hdEnabled) full.refresh(activeLayer,center,level);
    else full.reset();
    updateTileStatus();
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(persist,250);
    panel.dataset.zoomLevel = String(level);
    plus.disabled = level >= 19;
    minus.disabled = level <= 1;
    if(toolbar){toolbar.querySelector("#atlasZoomIn").disabled=plus.disabled;toolbar.querySelector("#atlasZoomOut").disabled=minus.disabled;}
  }
  function refreshLayers() {
    panel.dataset.previewLayer = activeLayer;
    const hd=toolbar?.querySelector("#atlasHD");if(hd){hd.disabled=activeLayer==="road";hd.setAttribute("aria-pressed",String(hdEnabled&&activeLayer!=="road"));}
    archive.hidden = !saveLayer || !viewOnly || !savedCorners || activeLayer === "road";
    archive.textContent = i18n.t("common.save");
    credit.textContent = activeLayer === "road" ? "© OpenStreetMap" : "© ESA WorldCover 2021 · Copernicus Sentinel · " + words()[4];
    if (panel.dataset.fullResolution && activeLayer!=="road") credit.textContent="© ESA WorldCover 2021 · 10 m · Full HD "+panel.dataset.fullResolution;
    credit.href = activeLayer === "road" ? "https://www.openstreetmap.org/copyright" : "https://esa-worldcover.org/en/data-access";
  }
  function updateTileStatus() {
    if (panel.hidden) return;
    const images=[...tiles.values()];
    const failed = images.some(img => img.complete && !img.naturalWidth);
    const loaded=images.filter(img=>img.complete&&img.naturalWidth>0);
    const hd=loaded.length>0&&loaded.every(img=>img.naturalWidth>=512)&&loaded.length===images.length;
    panel.dataset.tileQuality=hd?"512":loaded.length?"256":"pending";
    if(activeLayer!=="road" && !panel.dataset.fullResolution)credit.textContent="© ESA WorldCover 2021 · "+words()[4]+" · 10 m"+(hd?" · HD 512 px":"");
    tileStatus.hidden = Boolean(panel.dataset.fullResolution) || (!failed && navigator.onLine !== false);
    tileStatus.textContent = navigator.onLine === false ? i18n.t("land.atlasOffline") : i18n.t("land.providerUnavailable");
  }
  function zoomBy(delta) {
    if (panel.hidden) return;
    level = Math.max(1, Math.min(19, level + delta));
    draw();
  }
  function pick(point) {
    if(viewOnly)return;
    if (level < 12) { center = point; level = Math.min(15, level + 4); draw(); return; }
    if(polygonMode){
      if(vertices.length>=64)return;
      vertices.push(point);updatePolygonDraft();drawPolygon();return;
    }
    if (!first || second) { first = point; second = null; box = null; }
    else {
      const coords = ([x,y]) => [x * 360 - 180, latitude(y)];
      try { box = cornerBounds(coords(first), coords(point)); second = point; }
      catch { hint.textContent = i18n.t("land.invalidBounds"); return; }
    }
    hint.textContent = labels()[second ? 3 : 2];
    confirm.disabled = !box;
    drawBoundary(selection, first && [first, second || first]);
    drawBoundary(saved, !savedVertices&&savedCorners);
  }
  function close() {
    if (panel.hidden) return;
    persist();
    full.reset();
    generation++;
    if (tabs?.parentElement === panel) frame.before(tabs);
    if(toolbar)toolbarHome.after(toolbar);
    if(footer)footerHome.after(footer);
    panel.hidden = true;
    frame.classList.remove("atlas-picking","atlas-expanded");
    frame.querySelector("#atlasExpand")?.setAttribute("aria-pressed","false");
    window.cancelAnimationFrame(pendingDraw);
    pendingDraw = 0;
    for (const [key,img] of tiles) retire(key,img);
    drag = null;
    activePointers.clear();
    pinch = null;
    suppressPick = false;
    onClose();
  }
  const plus = button("+", () => zoomBy(1));
  const minus = button("−", () => zoomBy(-1));
  const gps = button("⌖", () => {
    const current = generation;
    const fail = () => { if (current === generation) hint.textContent = i18n.t("land.gpsFailed"); };
    if (!navigator.geolocation) { fail(); return; }
    navigator.geolocation.getCurrentPosition(p => {
      if (current !== generation) return;
      center = project(p.coords.longitude, p.coords.latitude); level = 17; draw();
    }, fail, {timeout: 15000});
  });
  const polygonCoordinates=()=>vertices.map(([x,y])=>[Number((x*360-180).toFixed(7)),Number(latitude(y).toFixed(7))]);
  function updatePolygonDraft(){
    box=null;
    try{const ring=polygonCoordinates();box=polygonBounds(ring);validatePolygon(ring,box);}
    catch{box=null;}
    confirm.disabled=!box;
    hint.textContent=i18n.t("land.polygonHint")+" · "+formatLocalizedNumber(vertices.length, i18n.getLocale(), {useGrouping:false})+(vertices.length>=3&&!box?" · "+i18n.t("land.invalidBounds"):"");
    undo.disabled=!vertices.length;
  }
  const confirm = button("", () => { if (box) { const ring=polygonMode?polygonCoordinates():null;close();onConfirm(box,scientificLayer,ring); } });
  confirm.dataset.atlasPickerConfirm = "";
  const cancel = button("×", close);
  cancel.dataset.atlasPickerClose = "";
  const modeButton=button("",()=>{polygonMode=!polygonMode;vertices=[];first=null;second=null;box=null;confirm.disabled=true;refreshPolygonMode();draw();});
  modeButton.dataset.boundaryMode="polygon";
  const undo=button("",()=>{vertices.pop();updatePolygonDraft();drawPolygon();});
  undo.dataset.boundaryUndo="";
  function refreshPolygonMode(){modeButton.hidden=viewOnly;undo.hidden=viewOnly||!polygonMode;modeButton.textContent=i18n.t("land.polygonMode");modeButton.setAttribute("aria-pressed",String(polygonMode));undo.textContent=i18n.t("land.polygonUndo");if(polygonMode&&!viewOnly)updatePolygonDraft();else hint.textContent=viewOnly?i18n.t("land.hdViewHint"):labels()[1];}
  const archive = button("", async()=>{
    const ticket=generation, chosen=activeLayer;
    archive.disabled=true;
    archive.setAttribute("aria-busy", "true");
    hint.textContent=i18n.t("status.loadingData");
    try {
      const result=await saveLayer(chosen);
      if (ticket===generation && chosen===activeLayer && result) hint.textContent=i18n.t("land."+result);
    } catch {
      if (ticket===generation && chosen===activeLayer) hint.textContent=i18n.t("land.saveFailed");
    } finally {
      archive.disabled=false;
      archive.removeAttribute("aria-busy");
    }
  });
  archive.dataset.atlasSaveLayer="";
  const credit = document.createElement("a");
  credit.textContent = "© OpenStreetMap";
  credit.href = "https://www.openstreetmap.org/copyright";
  credit.target = "_blank"; credit.rel = "noopener noreferrer";
  credit.className = "atlas-location-credit";
  map.append(saved, selection, polygonSVG, credit);
  const full = mountFullResolution(map,panel,credit,tileStatus);
  const messages = document.createElement("div");
  messages.append(hint,tileStatus);
  messages.className = "atlas-location-messages";
  panel.append(map,controls,messages);
  if(toolbar){plus.hidden=true;minus.hidden=true;gps.hidden=true;}
  function retryTiles() {
    for (const [key,img] of tiles) {
      if (img.complete && !img.naturalWidth) { img.remove(); tiles.delete(key); }
    }
    draw();
  }
  window.addEventListener("online",retryTiles);
  window.addEventListener("offline", updateTileStatus);
  frame.append(panel);
  function pointerDistance() {
    const [a,b] = activePointers.values();
    return b ? Math.hypot(a.x-b.x,a.y-b.y) : 0;
  }
  function midpoint() {
    const [a,b] = activePointers.values();
    const rect = map.getBoundingClientRect();
    return [(a.x+b.x)/2-rect.left,(a.y+b.y)/2-rect.top];
  }
  function zoomAt(point, anchor, nextLevel) {
    level = Math.max(1, Math.min(19, nextLevel));
    center = [wrap(anchor[0]-(point[0]-map.clientWidth/2)/scale()),
      clamp(anchor[1]-(point[1]-map.clientHeight/2)/scale())];
    scheduleDraw();
  }
  map.addEventListener("pointerdown", e => {
    if (e.button !== 0 || panel.hidden || e.target.closest("a")) return;
    activePointers.set(e.pointerId, {x:e.clientX,y:e.clientY});
    map.setPointerCapture(e.pointerId);
    if (activePointers.size === 1) {
      suppressPick = false;
      drag = {x:e.clientX, y:e.clientY, center:[...center], moved:false};
    } else {
      suppressPick = true;
      drag = null;
      pinch = {distance:pointerDistance(),level,anchor:position(...midpoint())};
    }
  });
  map.addEventListener("pointermove", e => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, {x:e.clientX,y:e.clientY});
    if (pinch && activePointers.size === 2) {
      const distance = pointerDistance();
      if (pinch.distance > 0 && distance > 0) {
        zoomAt(midpoint(),pinch.anchor,Math.round(pinch.level + Math.log2(distance/pinch.distance)));
      }
      return;
    }
    if (!drag || suppressPick) return;
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
    if (Math.hypot(dx,dy)>4) drag.moved = true;
    if (drag.moved) { center=[wrap(drag.center[0]-dx/scale()),clamp(drag.center[1]-dy/scale())]; scheduleDraw(); }
  });
  function finishPointer(e) {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    if (e.type === "pointerup" && !suppressPick && drag && !drag.moved) {
      const rect=map.getBoundingClientRect();
      pick(position(e.clientX-rect.left,e.clientY-rect.top));
    }
    drag=null;
    if (!activePointers.size) { pinch=null; suppressPick=false; }
  }
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) map.addEventListener(type,finishPointer);
  map.addEventListener("wheel", e => {
    if (panel.hidden || !e.deltaY) return;
    e.preventDefault();
    const rect=map.getBoundingClientRect();
    const point=[e.clientX-rect.left,e.clientY-rect.top];
    zoomAt(point,position(...point),level+(e.deltaY<0?1:-1));
  }, {passive:false});
  map.addEventListener("keydown", e => {
    const delta = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if (delta) { center=[wrap(center[0]+delta[0]*64/scale()),clamp(center[1]+delta[1]*64/scale())]; draw(); }
    else if (e.key === "Enter") pick(center);
    else if (e.key === "Escape") close();
    else return;
    e.preventDefault();
  });
  panel.addEventListener("keydown", e => {
    if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); close(); }
  });
  new window.ResizeObserver(scheduleDraw).observe(map);
  i18n.onLocaleChange(() => { if (!panel.hidden) { refreshLayers(); hint.textContent = viewOnly?i18n.t("land.hdViewHint"):labels()[second ? 3 : first ? 2 : 1]; confirm.textContent = labels()[3]; refreshPolygonMode(); updateTileStatus(); } });
  return { label: () => labels()[0], open(fieldBox, initialLayer = "tcc", readOnly=false,existingPolygon=null,editPolygon=false,restored=null) {
    full.reset();
    if(toolbar)panel.prepend(toolbar);
    if(footer)panel.append(footer);
    syncExpanded();
    viewOnly=Boolean(readOnly);confirm.hidden=viewOnly;polygonMode=Boolean(editPolygon);vertices=[];savedVertices=existingPolygon?.map(([lon,lat])=>project(lon,lat))??null;
    scientificLayer = ["tcc","map","fcc"].includes(initialLayer) ? initialLayer : "tcc";
    activeLayer = initialLayer==="road"?"road":scientificLayer;
    generation++; first=null; second=null; box=null; drag=null;
    center=fieldBox ? project((fieldBox[0]+fieldBox[2])/2,(fieldBox[1]+fieldBox[3])/2) : [.5,.5];
    savedCorners = fieldBox && [project(fieldBox[0],fieldBox[1]),project(fieldBox[2],fieldBox[3])];
    level=2;
    refreshLayers();
    panel.hidden=false; frame.classList.add("atlas-picking");
    if (savedCorners) {
      const [[x1,y1],[x2,y2]]=savedCorners;
      const fit=Math.min(map.clientWidth/Math.abs(x2-x1),map.clientHeight/Math.abs(y2-y1));
      level=Math.max(1,Math.min(19,Math.floor(Math.log2(fit/320))));
    }
    if (restored?.center) { center=[...restored.center]; level=restored.level; }
    hint.textContent=viewOnly?i18n.t("land.hdViewHint"):labels()[1]; tileStatus.hidden=true; confirm.textContent=labels()[3]; confirm.disabled=true;
    for (const [b,k] of [[plus,"aria.scaleUp"],[minus,"aria.scaleDown"],[gps,"land.gps"],[cancel,"common.close"]]) b.setAttribute("aria-label",i18n.t(k));
    refreshPolygonMode();map.setAttribute("aria-label",viewOnly?i18n.t("land.hdViewHint"):polygonMode?i18n.t("land.polygonHint"):labels()[1]); draw(); map.focus({preventScroll:true});
  }, close, setLayer, zoomBy, camera, syncExpanded,
    locate:()=>gps.click(),
    toggleHD(){hdEnabled=!hdEnabled;draw();return hdEnabled;},
    editPolygon(){
      if(panel.hidden)return;
      if(!viewOnly&&polygonMode)return;
      viewOnly=false;confirm.hidden=false;polygonMode=true;
      first=null;second=null;box=null;vertices=[];refreshLayers();refreshPolygonMode();draw();
    },
    isOpen: () => !panel.hidden };
}
