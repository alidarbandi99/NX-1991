// OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
import { storageGet, storageSet } from "../storage.js";
import { PREVIEW_LAYERS, previewTileURL } from "./land_layers.js";
import { fieldGeometryKey } from "./land_core.js";

const key = "agrinest.atlas.view.v1";
const validPoint = p => Array.isArray(p) && p.length === 2 && p.every(v => Number.isFinite(v) && v >= 0 && v <= 1);

export function readAtlasView() {
  const view = storageGet(key, null);
  if (!view || !PREVIEW_LAYERS.includes(view.layer) || typeof view.id !== "string") return null;
  if (!validPoint(view.center) || !Number.isInteger(view.level) || view.level < 1 || view.level > 19) {
    return {id:view.id, geometry:view.geometry, layer:view.layer};
  }
  return view;
}

export function matchesView(view, record) {
  return Boolean(view) && view.geometry === (record ? fieldGeometryKey(record.field) : "");
}

export function rememberAtlasView(record, layer, camera, resume) {
  if (!PREVIEW_LAYERS.includes(layer)) return false;
  return storageSet(key, {
    id:record?.id || "", geometry:record ? fieldGeometryKey(record.field) : "",
    layer, center:camera?.center, level:camera?.level, resume:Boolean(resume)
  });
}

// The viewport is in normalized Web Mercator. Enlarge its shorter dimension
// before requesting the provider image so a centred cover crop stays registered.
export function viewportRequest(layer, center, level, width, height) {
  if (!["tcc","map","fcc"].includes(layer) || !validPoint(center) || !width || !height) return null;
  const [w,h] = width >= height ? [1920,1080] : [1080,1920];
  const scale = Math.max(width/w,height/h) / (256 * 2 ** level);
  const dx = w*scale/2, dy = h*scale/2;
  const [x,y] = center;
  if (x-dx<0 || y-dy<0 || x+dx>1 || y+dy>1) return null;
  const world = 2*Math.PI*6378137;
  const url = new URL(previewTileURL(layer,level,0,0,true));
  url.searchParams.set("BBOX", [x-dx-.5,.5-y-dy,x+dx-.5,.5-y+dy].map(v=>v*world).join(","));
  url.searchParams.set("WIDTH",String(w));
  url.searchParams.set("HEIGHT",String(h));
  return {url:url.href,w,h};
}

export function mountFullResolution(map, panel, credit, tileStatus) {
  const surface = document.createElement("div");
  surface.className = "atlas-full-resolution";
  map.append(surface);
  let timer, previous, pending, lastFrame;
  function reset() {
    window.clearTimeout(timer);
    if (pending) {
      pending.onload = pending.onerror = null;
      pending.removeAttribute("src");
      pending = null;
    }
    previous = null;
    surface.replaceChildren();
    delete panel.dataset.fullResolution;
  }
  function refresh(layer, center, level) {
    const request = viewportRequest(layer,center,level,map.clientWidth,map.clientHeight);
    if (!request) { reset(); return; }
    if (previous === request.url) return;
    reset();
    previous = request.url;
    function present(image) {
      surface.replaceChildren(image);
      tileStatus.hidden = true;
      panel.dataset.fullResolution = request.w+"×"+request.h;
      credit.textContent = "© ESA WorldCover 2021 · 10 m · Full HD " + panel.dataset.fullResolution;
    }
    if (lastFrame?.url === request.url) {
      present(lastFrame.image);
      return;
    }
    timer = window.setTimeout(()=>{
      const image = document.createElement("img");
      pending = image;
      image.alt = "";
      image.decoding = "async";
      image.fetchPriority = "low";
      image.draggable = false;
      const finish = () => {
        if (image !== pending) return;
        pending = null;
        image.onload = image.onerror = null;
        if (image.naturalWidth !== request.w || image.naturalHeight !== request.h) {
          previous = null;
          return;
        }
        lastFrame = {url: request.url, image};
        present(image);
      };
      image.onload = image.onerror = finish;
      image.src = request.url;
    },650);
  }
  return {refresh,reset};
}
