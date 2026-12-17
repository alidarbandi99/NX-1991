// Presentation selection is independent of locale and the scientific engine.
export function resolvePresentation(platform, narrow) {
  if (platform === "android" || platform === "ios") {
    return { platform, layout: "mobile" };
  }
  return { platform: "web", layout: narrow ? "mobile" : "desktop" };
}

// The shared shell owns system insets; synchronize browser and native icon contrast with its active surface.
export const usesMobileChrome = doc => doc.documentElement.dataset.uiLayout === "mobile";
let lastNativeStyle, nativeBarsQueue=Promise.resolve();
export function syncViewportChrome(document, palette) {
  const themeColor = document.querySelector?.('meta[name="theme-color"]');
  const colorScheme = document.querySelector?.('meta[name="color-scheme"]');
  const background = palette?.getPropertyValue("--ag-background").trim();
  if (themeColor && background) themeColor.content = background;
  if (colorScheme) colorScheme.content = "dark";
}
export function syncNativeBars(host=globalThis){
  const cap=host.Capacitor;
  if(!host.document||!cap?.isNativePlatform?.())return;
  const style=usesMobileChrome(host.document)?"DARK":"LIGHT";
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

export function applyPresentationTheme(theme, host = window) {
  const { document } = host;
  document.body.dataset.theme = theme;
  syncViewportChrome(document, host.getComputedStyle(document.body));
}

export function applyPresentationScale(percent, doc = document) {
  doc.documentElement.style.setProperty("--app-ui-scale", String(percent / 100));
}
