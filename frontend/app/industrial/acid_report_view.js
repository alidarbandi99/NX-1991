import { industrialReportActions } from "./industrial_report_actions.js";
import { getLocale } from "../../i18n/runtime.js";
import { formatLocalizedNumber } from "../formatting.js";
import { createTextElement } from "../dom.js";
import { downloadBlob } from "../download.js";
import { industrialText, isStoredFingerprint as isFingerprint } from "./industrial_display.js";
import { storageBackend, readStoredJson, storageSet } from "../storage.js";

const key = "horticalc.acid_simulation_report.v1";
const columns = [
  "index", "evaluated_at_s", "observation_source", "acid_channel", "planned_liters",
  "observed_liters", "difference_liters", "carrier_volume_liters", "carrier_flow_m3_h",
  "acid_flow_l_per_h", "planned_flow_l_per_h", "carrier_sampled_at_s", "acid_sampled_at_s",
  "carrier_counter_status", "acid_counter_status", "carrier_counter_sampled_at_s", "acid_counter_sampled_at_s",
  "sensor_evidence_status", "feedback_status", "protection_status",
  "acknowledgement", "stop_required", "ph_inlet", "ph_inlet_sampled_at_s", "ph_inlet_status", "ph_inlet_quality",
  "ph", "ph_sampled_at_s", "ph_status", "ph_quality", "temperature_inlet", "temperature_inlet_sampled_at_s",
  "temperature_inlet_status", "temperature_inlet_quality", "temperature", "temperature_sampled_at_s",
  "temperature_status", "temperature_quality", "warnings",
];

const numericColumns = new Set(columns.filter(name => /(?:_liters|_at_s|_m3_h|_l_per_h)$/.test(name)));
for (const name of ["ph_inlet", "ph", "temperature_inlet", "temperature"]) numericColumns.add(name);

function numberOrNull(value) {
  return value === null || Number.isFinite(value);
}

function validCell(name, value) {
  if (name === "warnings") return Array.isArray(value) && value.every(item => typeof item === "string");
  if (name === "stop_required") return typeof value === "boolean";
  if (name === "index" || numericColumns.has(name)) return numberOrNull(value);
  return value === null || typeof value === "string";
}

function consistentDifference(row) {
  const { planned_liters: planned, observed_liters: observed, difference_liters: difference } = row;
  if ((planned !== null && planned < 0) || (observed !== null && observed < 0)) return false;
  if (planned === null || observed === null) return difference === null;
  const expected = observed - planned;
  return difference !== null && Number.isFinite(expected)
    && Math.abs(difference - expected) <= Number.EPSILON * Math.max(1, Math.abs(expected));
}

function safeRow(row, index) {
  return row && row.index === index && Number.isFinite(row.evaluated_at_s)
    && columns.every(name => validCell(name, row[name])) && consistentDifference(row);
}

function safeUpstream(review, last) {
  return review?.recipe_changed === false && review.automatic_recalculation === false
    && review.status === (last.difference_liters === null ? "insufficient_evidence" : "review_required")
    && ["planned_liters", "observed_liters", "difference_liters"].every(name => review[name] === last[name])
    && review.observation_scope === "supplied_simulation_evidence_only";
}

export function validAcidReport(report) {
  return report?.schema === "agrinest.acid-simulation-report" && report.schema_version === 1
    && report.source === "bounded_software_simulation" && report.hardware_command === false
    && report.live_measurement === false && report.execution_authorized === false
    && typeof report.session_id === "string" && isFingerprint(report.fingerprint)
    && isFingerprint(report.equipment_profile_fingerprint)
    && (report.receipt_fingerprint === null || isFingerprint(report.receipt_fingerprint))
    && typeof report.stop_latched === "boolean" && numberOrNull(report.target_ph)
    && Number.isFinite(report.reserved_simulation_liters) && report.reserved_simulation_liters >= 0
    && Array.isArray(report.rows) && report.rows.length > 0 && report.rows.length <= 101
    && report.rows.every((row, index) => safeRow(row, index) && row.planned_liters === report.rows[0].planned_liters)
    && safeUpstream(report.upstream_review, report.rows.at(-1));
}

function archive(storage) {
  const data = readStoredJson(key, undefined, storage);
  if (data === undefined) return [];
  // Migrate the previous single report in memory. Only a successful write replaces it.
  if (validAcidReport(data)) return [data];
  if (data?.schema !== "agrinest.acid-history.v1" || !Array.isArray(data.reports)
    || !data.reports.every(validAcidReport)) throw new Error("Invalid local archive");
  return data.reports;
}

export function readAcidHistory(storage) {
  try {
    return archive(storageBackend(storage));
  } catch {
    return [];
  }
}

export function saveAcidReport(report, storage) {
  try {
    if (!validAcidReport(report)) return false;
    const target = storageBackend(storage);
    const previous = archive(target);
    const same = previous.find(item => item.fingerprint === report.fingerprint);
    if (same && JSON.stringify(same) !== JSON.stringify(report)) return false;
    const reports = [report, ...previous.filter(item => item.fingerprint !== report.fingerprint)];
    return storageSet(key, { schema: "agrinest.acid-history.v1", reports }, target);
  } catch {
    return false;
  }
}

export function readAcidReport(storage) {
  return readAcidHistory(storage)[0] ?? null;
}

function csvCell(value) {
  if (value === null || value === undefined) return "";
  if (typeof value !== "string") return String(value);
  // Prevent spreadsheet formula interpretation of externally supplied text.
  const text = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function acidReportCsv(report) {
  if (!validAcidReport(report)) throw new Error("Invalid acid simulation report");
  const header = ["session_id", "report_fingerprint", "receipt_fingerprint", "equipment_profile_fingerprint",
    "source", "target_ph", "reserved_simulation_liters", "stop_latched", "live_measurement", ...columns];
  const rows = report.rows.map(row => [
    report.session_id, report.fingerprint, report.receipt_fingerprint, report.equipment_profile_fingerprint,
    report.source, report.target_ph, report.reserved_simulation_liters, report.stop_latched, report.live_measurement,
    ...columns.map(name => name === "warnings" ? row.warnings.join("; ") : row[name]),
  ]);
  return [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function download(content, name, type) {
  downloadBlob(new Blob([content], { type }), name, { attach: true });
}

const displayNumber = value => Number.isFinite(value) ? formatLocalizedNumber(value, getLocale(), {maximumSignificantDigits: 15, useGrouping:false}) : "—";

function reviewLines(review, textElement, t) {
  const lines = [];
  for (const name of ["planned_liters", "observed_liters", "difference_liters"]) {
    lines.push(textElement("p", industrialText(t, name) + ": " + displayNumber(review[name])));
  }
  lines.push(textElement("p", industrialText(t, "Upstream review: ") + t(review.status === "review_required" ? "industrial.stock.injectionStatus.review_required" : "industrial.ui.Check the solution inputs") + industrialText(t, " · difference = observed minus full planned dose. No recipe change.")));
  return lines;
}

export function renderAcidSolverReview(panel, { report, archived }, t) {
  const textElement = createTextElement;
  panel.replaceChildren(
    textElement("h3", industrialText(t, "Acid simulation review")),
    textElement("p", industrialText(t, "Software simulation only · ") + report.session_id),
    ...(archived ? [textElement("p", industrialText(t, "Local historical archive; not reverified · ").trim().replace(/ ·$/, ""))] : []),
    textElement("p", industrialText(t, "Source acid receipt") + ": " + report.receipt_fingerprint),
    ...reviewLines(report.upstream_review, textElement, t),
  );
}

export function createAcidReportView(textElement, t = key => key) {
  const panel = document.createElement("details");
  panel.id = "stockAcidReport";
  panel.append(textElement("summary", industrialText(t, "C16.6 · Acid simulation report and archive")));
  const body = document.createElement("section");
  const status = textElement("p", "");
  const save = textElement("button", industrialText(t, "Save current simulation to history"), "btn btn--outline");
  const restore = textElement("button", industrialText(t, "Open saved report (read only)"), "btn btn--outline");
  const csv = textElement("button", industrialText(t, "Export CSV"), "btn btn--outline");
  const json = textElement("button", industrialText(t, "Export upstream review JSON"), "btn btn--outline");
  for (const button of [save, restore, csv, json]) button.type = "button";
  status.setAttribute("role", "status");
  const history = document.createElement("select");
  history.id = "stockAcidReportHistory";
  history.setAttribute("aria-label", industrialText(t, "Saved simulations, newest first"));
  const back = textElement("button", industrialText(t, "Show current simulation"), "btn btn--outline");
  back.type = "button";
  function refreshHistory() {
    history.replaceChildren();
    for (const item of readAcidHistory()) {
      const label = item.session_id + " · " + displayNumber(item.rows.at(-1).evaluated_at_s) + " s · " + item.fingerprint.slice(0, 12);
      const option = textElement("option", label);
      option.value = item.fingerprint;
      history.append(option);
    }
    restore.disabled = history.disabled = !history.options.length;
  }
  refreshHistory();
  panel.addEventListener("toggle", () => { if (panel.open) refreshHistory(); });
  let current = null;
  let displayed = null;
  let displayingArchive = false;
  const actions=industrialReportActions({t,getLocale,readText:()=>displayed ? [displayingArchive?industrialText(t,'Local historical archive; not reverified · '):'',industrialText(t,'Software simulation only · ')+displayed.session_id,...reviewLines(displayed.upstream_review,textElement,t).map(n=>n.textContent),...displayed.rows.flatMap(row=>columns.map(name=>industrialText(t,name)+': '+(Array.isArray(row[name])?row[name].join('; '):typeof row[name]==='number'?displayNumber(row[name]):row[name]??'—')))].join('\n'):null,title:()=>industrialText(t,'Acid simulation review'),filename:'industrial-acid-report'});
  function show(report, archived = false) {
    displayed = report;
    displayingArchive = archived; actions.refresh();
    body.replaceChildren();
    csv.disabled = json.disabled = !report;
    if (!report) return;
    body.append(textElement("p", (archived ? industrialText(t, "Local historical archive; not reverified · ") : "")
      + industrialText(t, "Software simulation only · ") + report.session_id + " · " + (report.stop_latched ? industrialText(t, "stopped") : industrialText(t, "not latched"))));
    body.append(textElement("p", industrialText(t, "Reserved simulation volume (not delivery): ") + displayNumber(report.reserved_simulation_liters) + " L"));
    body.append(...reviewLines(report.upstream_review, textElement, t));
    for (const row of report.rows) {
      const details = document.createElement("details");
      details.append(textElement("summary", industrialText(t, "Observation ") + displayNumber(row.index) + " · " + displayNumber(row.evaluated_at_s) + " s"));
      for (const name of columns) {
        const value = row[name];
        details.append(textElement("p", industrialText(t, name) + ": " + (Array.isArray(value) ? value.join("; ") : typeof value === "number" ? displayNumber(value) : value ?? "—")));
      }
      body.append(details);
    }
  }
  function update(report) {
    current = validAcidReport(report) ? report : null;
    back.disabled = save.disabled = !current;
    show(current);
    status.textContent = "";
  }
  save.addEventListener("click", () => {
    status.textContent = saveAcidReport(current) ? industrialText(t, "Saved locally") : industrialText(t, "Save failed. Export JSON to keep a copy.");
    refreshHistory();
  });
  restore.addEventListener("click", () => {
    const saved = readAcidHistory().find(item => item.fingerprint === history.value);
    if (saved) show(saved, true);
    status.textContent = saved ? industrialText(t, "Opened saved report; no active session restored") : industrialText(t, "No valid saved report");
  });
  csv.addEventListener("click", () => {
    if (displayed) download(acidReportCsv(displayed), "acid-simulation.csv", "text/csv;charset=utf-8");
  });
  json.addEventListener("click", () => {
    if (displayed) download(JSON.stringify(displayed, null, 2), "acid-simulation-review.json", "application/json");
  });
  back.addEventListener("click", () => { show(current); status.textContent = ""; });
  panel.append(save, history, restore, back, csv, json);
  panel.append(status, body, actions.panel);
  update(null);
  return { panel, update };
}
