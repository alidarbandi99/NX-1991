import { getJson, putJson } from "../../runtime/json.js";

let preferenceLoadPromise;
let preferenceWritePromise = Promise.resolve();
let preferences = {};

export function loadPreferences() {
  if (!preferenceLoadPromise) {
    const initial = preferences;
    preferenceLoadPromise = getJson("/preferences", "Unable to load preferences")
      .then((data) => {
        if (preferences === initial && data && typeof data === "object") preferences = data;
        return preferences;
      })
      .catch(() => preferences);
  }
  return preferenceLoadPromise.then(() => preferences);
}

export function persistPreferences(updates) {
  const write = preferenceWritePromise.then(() =>
    putJson("/preferences", updates, "Unable to save preferences", { keepalive: true })
      .then((data) => {
        preferences = data && typeof data === "object" ? data : preferences;
        preferenceLoadPromise = Promise.resolve(preferences);
        return preferences;
      })
  );
  // Recover the queue while leaving the operation's rejection with its caller.
  preferenceWritePromise = write.catch(() => {});
  return write;
}

export async function fetchPreferenceOptions(message) {
  const data = await getJson("/schema/preferences", message);
  return {
    defaultTheme: data?.default_theme,
    defaultUiScale: data?.default_ui_scale,
    themes: Array.isArray(data?.themes) ? data.themes : [],
    uiScales: Array.isArray(data?.ui_scales) ? data.ui_scales : [],
    locales: Array.isArray(data?.locales) ? data.locales : [],
  };
}
