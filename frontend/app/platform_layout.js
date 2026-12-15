// Presentation selection is independent of locale and the scientific engine.
export function resolvePresentation(platform, narrow) {
  if (platform === "android" || platform === "ios") {
    return { platform, layout: "mobile" };
  }
  return { platform: "web", layout: narrow ? "mobile" : "desktop" };
}

// The shared shell owns system insets; synchronize browser and native icon contrast with its active surface.
export const atlasDarkChrome = doc => doc.documentElement.dataset.uiLayout === "mobile" &&
  ["dashboard", "map", "nutrition", "modules", "reports", "settings", "soil", "water-lab", "tissue", "climate", "stocks"].includes(doc.querySelector?.(".app-shell[data-workspace]")?.dataset?.workspace);
let lastNativeStyle, nativeBarsQueue=Promise.resolve();
export function syncViewportChrome(document, palette) {
  const mobile = document.documentElement.dataset.uiLayout === "mobile";
  const themeColor = document.querySelector?.('meta[name="theme-color"]');
  const colorScheme = document.querySelector?.('meta[name="color-scheme"]');
  const darkAtlas=atlasDarkChrome(document);
  if (themeColor) themeColor.content = darkAtlas ? (palette?.getPropertyValue("--ag-background").trim() || "#101713") : mobile ? "#fffefa" : (palette?.getPropertyValue("--app-bg").trim() || "#10172b");
  if (colorScheme) colorScheme.content = mobile ? (darkAtlas?"dark":"light") : (palette?.getPropertyValue("--app-color-scheme").trim() || "dark light");
}
export function syncNativeBars(host=globalThis){
  const cap=host.Capacitor;
  if(!host.document||!cap?.isNativePlatform?.())return;
  const style=atlasDarkChrome(host.document)?"DARK":"LIGHT";
  if(lastNativeStyle===style)return;
  lastNativeStyle=style;
  // Capacitor 8's documented SystemBars enum describes the background, not icon colour.
  nativeBarsQueue=nativeBarsQueue.then(async()=>{
    const plugin=cap.Plugins?.SystemBars||cap.registerPlugin?.("SystemBars");
    if(!plugin?.setStyle){lastNativeStyle=undefined;return;}
    await plugin.setStyle({style});
  }).catch(error=>{
    lastNativeStyle=undefined;
    console.warn("SystemBars appearance unavailable",error?.message);
  });
}

export function installPresentation(host = globalThis) {
  const root = host.document?.documentElement;
  if (!root || typeof host.matchMedia !== "function") return () => {};
  const narrow = host.matchMedia("(max-width: 760px)");
  const native = host.Capacitor?.isNativePlatform?.()
    ? host.Capacitor.getPlatform() : "web";
  const update = () => {
    const view = resolvePresentation(native, narrow.matches);
    root.dataset.uiPlatform = view.platform;
    root.dataset.uiLayout = view.layout;
    const palette = host.document.body && host.getComputedStyle?.(host.document.body);
    syncViewportChrome(host.document, palette);
    syncNativeBars(host);
  };
  update();
  narrow.addEventListener("change", update);
  return () => narrow.removeEventListener("change", update);
}

if (typeof document !== "undefined") installPresentation();
