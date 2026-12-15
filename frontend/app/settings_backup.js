import { downloadJson } from "./download.js";
import { storageGet, storageSet } from "./storage.js";
const localKey = "agrinest.settings.preference-backup.v1";
const autoKey = "agrinest.settings.preference-backup-auto.v1";
const preferenceIds = { theme: "themeSelect", locale: "languageSelect", ui_scale: "uiScaleSelect", volume_unit: "configVolumeUnit", solid_dose_unit: "configSolidDoseUnit", liquid_dose_unit: "configLiquidDoseUnit" };

export function createSettingsBackup({ q, tr, settings, render, note, dialog, body }) {
  let auto = storageGet(autoKey, false) === true;
  function snapshot(source) {
    return Object.fromEntries(Object.entries(preferenceIds).map(([key, id]) => {
      const value = source === undefined ? q(id).value : source?.[key];
      if (![...q(id).options].some(option => option.value === String(value))) throw new Error(tr("Unsupported setting: ") + key);
      return [key, key === "ui_scale" ? Number(value) : String(value)];
    }));
  }
  function saveLocalBackup(source) {
    try {
      return storageSet(localKey, { schema: 1, scope: "display-and-units", created: new Date().toISOString(), preferences: snapshot(source) });
    } catch {
      return false;
    }
  }
  function exportBackup() {
    const record = { schema: 1, scope: "display-and-units", created: new Date().toISOString(), preferences: snapshot() };
    downloadJson(record, "agrinest-preferences.json", { attach: true });
  }
  async function restore(record) {
    if (record?.schema !== 1 || record.scope !== "display-and-units" || !record.preferences) throw new Error(tr("Invalid preference backup."));
    const clean = snapshot(record.preferences);
    if (!window.confirm(tr("Restore display and unit preferences? Scientific records will not be changed."))) return;
    await settings.restoreDisplayPreferences(clean);
    if (dialog.open) dialog.close();
    render();
  }
  function backupPage(key) {
    const explanation = "This backup contains display and measurement-unit preferences only. It does not contain scientific records, equipment credentials or a full database.";
    if (key === "backup") { note("Backup now", explanation, [["Export preferences", exportBackup], ["Save local copy", () => note("Backup now", saveLocalBackup() ? "Local copy saved." : "Storage unavailable.")]]); return; }
    if (key === "autobackup") { note("Auto backup", explanation, [[auto ? "Disable" : "Enable", () => {
      const next = !auto;
      if (next && !saveLocalBackup()) { note("Auto backup", "Storage unavailable."); return; }
      if (!storageSet(autoKey, next)) { note("Auto backup", "Storage unavailable."); return; }
      auto = next;
      dialog.close();
      render();
    }]]); return; }
    note("Restore from backup", explanation, [["Restore local copy", async () => {
      try { await restore(storageGet(localKey, null)); } catch (error) { note("Restore from backup", error.message); }
    }]]);
    const file = document.createElement("input");
    file.type = "file";
    file.accept = ".json,application/json";
    file.setAttribute("aria-label", tr("Import preference backup"));
    file.addEventListener("change", async () => {
      try {
        if (!file.files[0] || file.files[0].size > 65536) throw new Error(tr("Invalid backup size."));
        await restore(JSON.parse(await file.files[0].text()));
      } catch (error) { note("Restore from backup", error.message); }
    });
    body.append(file);
  }
  return { backupPage, saveLocalBackup, preferenceIds, get auto() { return auto; } };
}
