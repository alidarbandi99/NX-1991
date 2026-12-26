import { workspaceRoutes } from "./routes.js";
import "../../i18n/dashboard/i18n_register.js";
// OWNER LAW — MODULE REMOVABILITY (AGENTS.md): every function must preserve other domains when this domain or its UI is physically removed. Cross-domain runtime coupling is forbidden; violations block acceptance.
import { svgNode } from "../graphics.js";
import { numberFormatter } from "../formatting.js";
import { dateFormatter, formatRecordedDay, localDateTime, localTimestamp } from "../civil_day.js";
import { byId as q } from "../element_lookup.js";
import { bindSwipe } from "../gestures.js";
import * as journal from "./dashboard_api.js";
import { fieldSnapshot, climateSnapshot, fieldKey, growthDay, irrigationEntry, irrigationSummary, localDay, tissueSummary, validDay } from "./dashboard_data.js";
import { mountHomeV3 } from "./home_v3.js";


const menuTitles = {
  laboratory: "home.laboratory", alerts: "home.alerts", "home-field": "home.chooseField",
};

export function register({ i18n, shell, publicInfo }) {
  const t = key => i18n.t("home." + key);
  const menu = q("dashboardMenu");
  const mobileModules = q("mobileModules");
  const moduleCards = mobileModules.querySelectorAll(".dash-module-card");
  const search = q("dashboardSearch");
  const isMobile = () => document.documentElement.dataset.uiLayout === "mobile";
  const mapShape = q("dashboardMapShape");
  let publicSummary=publicInfo?.climate?.latest();
  let reading;
  let calculation;
  let mapRecord;
  let tissueReport;
  let soilSample;
  let waterSample;
  let climateProfiles = {};
  let journalError;
  function loadFields() {
    journalError = null;
    return journal.fields(error => { journalError = error; });
  }
  let logs = loadFields();
  const fieldDialog = q("dashboardFieldLog");
  let selectedMenu = "";

  const displayFormats = new Map();
  function displayFormat(digits, minimum = 0) {
    const locale = i18n.getLocale();
    const key = [locale, digits, minimum].join("/");
    if (!displayFormats.has(key)) displayFormats.set(key, numberFormatter(locale, {
      minimumFractionDigits: minimum, maximumFractionDigits: digits,
    }));
    return displayFormats.get(key);
  }

  function formatted(value, digits = 1) {
    return Number.isFinite(value)
      ? displayFormat(digits).format(value)
      : "—";
  }

  function displayValue(id, value, unit, digits) {
    q(id).textContent = formatted(value, digits) + " " + unit;
  }

  function drawPointer(id, value, low, high, semicircle) {
    const pointer = q(id);
    pointer.toggleAttribute("hidden", !Number.isFinite(value));
    if (!Number.isFinite(value)) return;
    const ratio = Math.min(1, Math.max(0, (value - low) / (high - low)));
    const radians = Math.PI * (1 - ratio);
    pointer.setAttribute("cx", String(semicircle ? 90 + 76 * Math.cos(radians) : 4 + 302 * ratio));
    if (semicircle) pointer.setAttribute("cy", String(83 - 76 * Math.sin(radians)));
  }

  function updateVpdStatus(leafVpd, target) {
    const hasTarget = Number.isFinite(leafVpd) && Array.isArray(target) && target.length === 2 &&
      target.every(Number.isFinite) && target[0] <= target[1];
    const below = hasTarget && leafVpd < target[0], above = hasTarget && leafVpd > target[1];
    const status = q("dashboardVpdStatus");
    status.dataset.state = !hasTarget ? "unknown" : below || above ? "warning" : "optimal";
    status.textContent = !hasTarget ? t("unavailable") : below || above ? t("outsideTarget") : t("optimal");
    const problems = (tissueReport?.rows || []).filter(row => Number.isFinite(row.value) && ["deficient", "below", "above", "excess", "toxicity"].includes(row.status));
    const alerts = [...(below ? [t("vpdBelow")] : above ? [t("vpdAbove")] : []), ...problems.map(row => `${t("lastTissue")}: ${row.element} · ${t("tissueStatus." + row.status)}`)];
    const count = alerts.length;
    const alertEvidence = hasTarget || tissueSummary(tissueReport?.rows).total > 0;
    q("dashboardAlertCount").textContent = formatted(alertEvidence ? count : null, 0);
    q("dashboardBellCount").textContent = formatted(count, 0);
    q("dashboardBellCount").hidden = !count;
    const sharedBadge = q("mobileSharedBellCount");
    if (sharedBadge) {
      sharedBadge.textContent = formatted(count, 0);
      sharedBadge.hidden = !count;
    }
    const alert = alerts.length ? alerts.slice(0, 2).join(" · ") : !hasTarget ? t("unavailable") : t("noAlerts");
    const alertText = q("dashboardAlertText");
    alertText.removeAttribute("data-i18n");
    alertText.textContent = alert;
    q("dashboardAlertsDetail").textContent = alerts.join("\n") || alert;
  }

  function updateClimate() {
    const measured = reading?.reading;
    const source = [measured?.zone_id,measured?.station_id,measured?.crop].filter(Boolean).join(" · ");
    q("dashboardPublicSource").textContent=source||"—";
    for (const [label,key,unit] of [["AirVpd","air_vpd_kpa","kPa"],["Dew","dewpoint_c","°C"],["Outside","outside_temp_c","°C"],["Leaf","leaf_temp_c","°C"],["Root","rootzone_temp_c","°C"],["Carbon","co2_ppm","ppm"]]) {
      displayValue("dashboardPublic"+label,reading?.physics?.[key]??measured?.[key],unit, key.includes("vpd")?2:1);
    }
    const leafVpd = reading?.physics?.leaf_vpd_kpa;
    const air = measured?.air_temp_c;
    const humidity = measured?.rh_percent;
    const stamp = q("dashboardClimateTime");
    const timestamp = new Date(measured?.timestamp ?? NaN);
    stamp.title = [measured?.zone_id, measured?.station_id, reading?.source].filter(Boolean).join(" · ");
    stamp.hidden = !Number.isFinite(timestamp.getTime());
    if (!stamp.hidden) {
      stamp.dateTime = timestamp.toISOString();
      stamp.textContent = [measured?.zone_id,measured?.station_id].filter(Boolean).join(" / ") + " · " + dateFormatter(i18n.getLocale(), {
        dateStyle: "short", timeStyle: "short",
      }).format(timestamp);
    }
    displayValue("dashboardAirValue", air, "°C");
    displayValue("dashboardHumidityValue", humidity, "%");
    displayValue("dashboardVpd", leafVpd, "kPa", 2);
    drawPointer("dashboardAirPointer", air, Math.min(0, air ?? 0), Math.max(50, air ?? 0), true);
    drawPointer("dashboardHumidityPointer", humidity, 0, 100, true);
    const target = reading?.vpd_chart?.target_kpa;
    const range = Array.isArray(target) ? target.filter(Number.isFinite) : [];
    const vpdLow = Math.min(.2, leafVpd ?? .2, ...range);
    const vpdHigh = Math.max(1.5, leafVpd ?? 1.5, ...range);
    drawPointer("dashboardVpdPointer", leafVpd, vpdLow, vpdHigh, false);
    const labels = Array.from({ length: 7 }, (_, index) => {
      const node = document.createElement("span");
      node.textContent = formatted(vpdLow + (vpdHigh - vpdLow) * index / 6, 2);
      return node;
    });
    q("dashboardVpdRange").replaceChildren(...labels);
    const profile = climateProfiles[measured?.crop];
    const rangeText = range => range && Number.isFinite(range.min) && Number.isFinite(range.max)
      ? `${t("referenceRange")}: ${formatted(range.min)}–${formatted(range.max)}` : "—";
    q("dashboardAirTarget").textContent = rangeText(profile?.[`${measured?.period}_air_temp_c`]);
    q("dashboardHumidityTarget").textContent = rangeText(profile?.rh_percent);
    for (const kind of ["Air", "Humidity"]) {
      q("dashboard" + kind + "SvgValue").textContent = q("dashboard" + kind + "Value").textContent;
      q("dashboard" + kind + "SvgTarget").textContent = q("dashboard" + kind + "Target").textContent;
    }
    updateVpdStatus(leafVpd, target);
  }

  function updateLabMetrics() {
    const soil = soilSample?.measurements || {};
    const soilEc = soil.EC;
    q("dashboardSoilMetric").textContent = `pH ${formatted(soil.pH?.value, 2)} · ${soilEc?.method === "saturated_paste_extract_25c" ? "ECe" : "EC"} ${formatted(soilEc?.value, 2)}`;
    const rowValue = element => tissueReport?.rows?.find(row => row.element === element)?.value;
    q("dashboardTissueMetric").textContent = `N ${formatted(rowValue("N"), 2)}% · K ${formatted(rowValue("K"), 2)}%`;
    q("dashboardSoilMetric").title = [t("lastSample"), soilSample?.name].filter(Boolean).join(" · ");
    q("dashboardTissueMetric").title = [t("lastTissue"), tissueReport?.context?.crop, tissueReport?.context?.stage].filter(Boolean).join(" · ");
  }
  function updateTissue() {
    const { total, shares } = tissueSummary(tissueReport?.rows);
    q("dashboardNpk").textContent = total ? formatted(shares[0], 0) + "%" : "—";
    q("dashboardDonut").replaceChildren();
    let offset = 0;
    const circumference = Math.PI * 56;
    const colors = ["var(--ag-green)", "var(--ag-amber)", "var(--ag-danger)"];
    for (const [index, id] of ["dashboardNShare", "dashboardPShare", "dashboardKShare"].entries()) {
      const share = shares[index];
      q(id).textContent = total ? formatted(share, 0) + "%" : "—";
      if (!share) continue;
      const segment = svgNode("circle");
      const length = circumference * share / 100;
      for (const [key, val] of Object.entries({cx: 36, cy: 36, r: 28, fill: "none", stroke: colors[index], "stroke-width": 9,
        "stroke-dasharray": length + " " + circumference, "stroke-dashoffset": -offset, transform: "rotate(-90 36 36)"})) segment.setAttribute(key, String(val));
      q("dashboardDonut").append(segment);
      offset += length;
    }
    updateLabMetrics();
    updateClimate();
  }
  function updateCalculation() {
    displayValue("dashboardWater", calculation?.liters, "L");
  }

  function currentLog() {
    const key = fieldKey(mapRecord);
    return key && Object.prototype.hasOwnProperty.call(logs, key) ? logs[key] : {};
  }
  const pendingWrites = new Set();
  async function saveLog(change, onSuccess) {
    const id = fieldKey(mapRecord);
    if (!id || pendingWrites.has(id)) return;
    pendingWrites.add(id);
    try {
      await change(id);
      logs = loadFields();
      if (fieldKey(mapRecord) !== id) return;
      updateFieldLog();
      showSaveStatus(true);
      onSuccess?.();
    } catch {
      if (fieldKey(mapRecord) === id) showSaveStatus(false);
    } finally {
      pendingWrites.delete(id);
    }
  }
  function updateFieldLog() {
    const day = localDay();
    const current = currentLog();
    q("dashboardGrowthDay").textContent = formatted(growthDay(current.planting, day), 0);
    q("dashboardFieldLogName").textContent = mapRecord?.field?.name || t("chooseField");
    const entries = Array.isArray(current.irrigation) ? current.irrigation : [];
    const { total, points } = irrigationSummary(entries, day);
    displayValue("dashboardIrrigation", total, "m³", 2);
    const line = q("dashboardIrrigationLine"), area = q("dashboardIrrigationArea"), dots = q("dashboardIrrigationDots");
    line.removeAttribute("d"); area.removeAttribute("d"); dots.replaceChildren();
    if (points.length) {
      const xy = points.map(p => [4 + 172 * p.minute / 1440, 49 - 42 * p.total / total]);
      const path = xy.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("");
      if (xy.length > 1) { line.setAttribute("d", path); area.setAttribute("d", `${path} L${xy.at(-1)[0]} 49 L${xy[0][0]} 49 Z`); }
      for (const [x, y] of xy) {
        const dot = svgNode("circle");
        for (const [key, val] of Object.entries({ cx: x, cy: y, r: 2.5, fill: "var(--ag-cyan)", stroke: "var(--ag-text)" })) dot.setAttribute(key, String(val));
        dots.append(dot);
      }
    }
    q("dashboardPlantingDate").max = day;
    q("dashboardPlantingDate").value = validDay(current.planting) ? current.planting : "";
    for (const form of [q("dashboardPlantingForm"), q("dashboardIrrigationForm")]) {
      for (const control of form.elements) control.disabled = !mapRecord;
    }
    const root = q("dashboardIrrigationRecords"); root.replaceChildren();
    entries.forEach((entry, index) => {
      if (!Number.isFinite(Date.parse(entry?.timestamp)) || !Number.isFinite(entry?.volume_m3)) return;
      const row = document.createElement("div"), text = document.createElement("span"), remove = document.createElement("button");
      text.textContent = `${localTimestamp(entry.timestamp, i18n.getLocale())} · ${formatted(entry.volume_m3, 3)} m³`;
      remove.type = "button"; remove.textContent = t("removeRecord");
      remove.addEventListener("click", () => {
        if (window.confirm(t("removeRecord"))) saveLog(id => journal.removeReading(id, index, entry));
      });
      row.append(text, remove); root.append(row);
    });
  }
  function setMessage(node, key) {
    if (key) node.dataset.i18n = key;
    else delete node.dataset.i18n;
    node.textContent = key ? i18n.t(key) : "";
  }
  function showSaveStatus(success) {
    setMessage(q("dashboardFieldLogStatus"), success ? "home.recordSaved" : "errors.saveFailed");
  }
  q("dashboardPlantingForm").addEventListener("submit", event => {
    event.preventDefault();
    const planting = q("dashboardPlantingDate").value;
    if (growthDay(planting, localDay()) === null) return;
    saveLog(id => journal.recordPlanting(id, planting, localDay()), () => {
      if (fieldDialog.dataset.navigationKey === "planting") fieldDialog.close();
    });
  });
  q("dashboardIrrigationForm").addEventListener("submit", event => {
    event.preventDefault();
    const entry = irrigationEntry(q("dashboardIrrigationTime").value, q("dashboardIrrigationVolume").valueAsNumber);
    if (!entry) { setMessage(q("dashboardFieldLogStatus"), "science.invalid"); return; }
    saveLog(id => journal.recordIrrigation(id, entry), () => {
      q("dashboardIrrigationVolume").value = "";
      if (fieldDialog.dataset.navigationKey === "irrigation") fieldDialog.close();
    });
  });

  function updateHistory(entries) {
    const historyReadings = Array.isArray(entries)
      ? entries.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .map(entry => entry.liters ?? entry.setup?.liters).filter(Number.isFinite).slice(0, 8).reverse() : [];
    const line = q("dashboardWaterLine");
    const area = q("dashboardWaterArea");
    const dots = q("dashboardWaterDots");
    dots.replaceChildren();
    area.removeAttribute("d");
    if (historyReadings.length < 2) {
      line.removeAttribute("d");
      return;
    }
    const max = Math.max(1, ...historyReadings);
    const points = historyReadings.map((value, index) => [
      4 + 172 * index / (historyReadings.length - 1), 49 - 42 * value / max,
    ]);
    const path = points.map(([x, y], index) => (index === 0 ? "M" : "L") + x + " " + y).join("");
    line.setAttribute("d", path);
    area.setAttribute("d", path + " L176 49 L4 49 Z");
    for (const [x, y] of points) {
      const dot = svgNode("circle");
      for (const [name, value] of Object.entries({ cx: x, cy: y, r: 2.5, fill: "var(--ag-cyan)", stroke: "var(--ag-text)" })) {
        dot.setAttribute(name, String(value));
      }
      dots.append(dot);
    }
  }

  function showMap(record) {
    const box=record?.field?.box;
    const rect=mapShape.querySelector("[data-field-box]");
    rect.toggleAttribute("hidden",!box);
    q("dashboardMap").dataset.mapKind=box?"field":"example";
    if(box){
      const lat=(box[1]+box[3])/2*Math.PI/180;
      const w=(box[2]-box[0])*Math.max(.01,Math.cos(lat)),h=box[3]-box[1];
      const scale=Math.min(146/w,76/h);
      for(const [key,value] of Object.entries({x:(180-w*scale)/2,y:(100-h*scale)/2,width:w*scale,height:h*scale}))rect.setAttribute(key,value);
    }
    q("dashboardSiteName").textContent = [record?.field?.name, record?.field?.crop].filter(Boolean).join(" · ") || "—";
    const kind = q("dashboardMapKind");
    kind.removeAttribute("data-i18n");
    kind.textContent = box ? t("fieldBounds") : t("noSatellite");
    const coords = q("dashboardCoords");
    coords.removeAttribute("data-i18n");
    coords.dir = box ? "ltr" : "";
    coords.textContent = box
      ? [1, 0].map(i => displayFormat(4, 4).format((box[i] + box[i + 2]) / 2)).join(", ")
      : "—";
  }

  function updateMap() {
    showMap(mapRecord, mapRecord?.image||"");
    q("dashboardPlot").textContent = mapRecord?.field?.name || "—";
    displayValue("dashboardArea", mapRecord?.field?.area_ha, "ha", 2);
    q("dashboardNdvi").textContent = formatted(mapRecord?.ndvi, 2);
    const observed = mapRecord?.date;
    const day = observed ? formatRecordedDay(observed, i18n.getLocale()) : "—";
    q("dashboardNdvi").title = day === "—" ? "" : day;
    if (day !== "—") q("dashboardMapKind").textContent += " · NDVI " + day;
    updateFieldLog();
  }

  function selectClimate(imported) {
    const latest=publicSummary;
    // The public observation is explicitly labelled by its source station;
    // it is not assigned to a dashboard parcel by name or by guessing.
    reading=latest ? {reading:latest.reading,physics:latest.reading,vpd_chart:{target_kpa:latest.target},source:"public"} : imported;
  }
  function selectField(id) {
    const row = id && Object.prototype.hasOwnProperty.call(logs, id) ? logs[id] : null;
    mapRecord = row ? { id, field: { name: row.name || id }, ...row.snapshot } : null;
    selectClimate(row?.climate);
    updateClimate();
    if (row) journal.select(id);
    updateMap();
  }
  function refreshFields() {
    logs = loadFields();
    const key = journal.selectedField();
    selectField(Object.prototype.hasOwnProperty.call(logs, key) ? key : Object.keys(logs)[0]);
  }

  // Refresh only existing read-only dashboard records; never reload the app,
  // clear forms or initiate scientific calculations / industrial operations.
  let dashboardRefreshPending = false;
  async function refreshDashboardRecords() {
    if (dashboardRefreshPending || !shell.isActive("dashboard")) return;
    dashboardRefreshPending = true;
    const home = q("homeDashboard");
    home.setAttribute("aria-busy", "true");
    try { refreshFields(); updateClimate(); updateLabMetrics(); }
    finally { dashboardRefreshPending = false; home.removeAttribute("aria-busy"); }
  }
  // Keep the original read-only gesture on both explicit dashboard surfaces.
  const refreshSwipe = direction => {
    if (direction !== "down") return false;
    void refreshDashboardRecords();
    return true;
  };
  const refreshSwipeOptions = { directions: ["down"], capture: true, eligible: target => {
    const workspace = q("homeDashboard").closest(".workspace");
    return isMobile() && shell.isActive("dashboard") && !document.querySelector("dialog[open]")
      && !target.closest("button, a, input, select, textarea, svg, [role=button], [contenteditable], [data-dashboard-route]")
      && (workspace?.scrollTop ?? 0) <= 0 && (workspace?.closest(".app-shell")?.scrollTop ?? 0) <= 0 && document.body.scrollTop <= 0
      && (document.scrollingElement?.scrollTop ?? 0) <= 0;
  } };
  for (const surface of [q("homeDashboard"), q("mobileSharedHeader")]) {
    if (surface) bindSwipe(surface, refreshSwipe, refreshSwipeOptions);
  }


  function filterModules(input, results, empty) {
    const query = input.value.trim().toLocaleLowerCase(i18n.getLocale());
    for (const button of results) {
      const text = button.textContent;
      button.hidden = button.getAttribute("aria-disabled") === "true" || !text.toLocaleLowerCase(i18n.getLocale()).includes(query);
    }
    empty.hidden = !query || Array.from(results).some(button => !button.hidden);
  }

  function filterMobileModules() {
    filterModules(search, moduleCards, q("dashboardSearchEmpty"));
  }

  function openMobileModules(searching) {
    shell.show("modules", { scroll: !searching });
    q("dashboardSearchField").hidden = !searching;
    search.value = "";
    filterMobileModules();
    if (searching) search.focus();
  }

  function openMenu(name) {
    selectedMenu = name;
    if (name === "home-field") {
      const bank = q("homeV3FieldBank");
      bank.replaceChildren();
      if (journalError) {
        const warning = document.createElement("p");
        warning.setAttribute("role","alert");
        setMessage(warning, "errors.archiveUnreadable");
        warning.title = journalError.name;
        bank.append(warning);
      }
      for (const [id, row] of Object.entries(logs)) {
        const button = document.createElement("button");
        button.type = "button"; button.className = "dash-menu-item"; button.textContent = row.name || id;
        button.setAttribute("aria-pressed", String(fieldKey(mapRecord) === id));
        button.addEventListener("click", () => { selectField(id); menu.close(); });
        bank.append(button);
      }
      const add = document.createElement("button");
      add.type = "button"; add.className = "dash-menu-item"; add.textContent = "+ ";
      const caption = document.createElement("span");
      setMessage(caption, "home.chooseField");
      add.append(caption);
      add.addEventListener("click", async () => {
        const name = window.prompt(t("chooseField"))?.trim();
        if (!name) return;
        add.disabled = true;
        try {
          const id = await journal.addField(name);
          logs = loadFields();
          if (menu.open && selectedMenu === "home-field" && add.isConnected) {
            selectField(id);
            menu.close();
          }
        } catch { showSaveStatus(false); }
        finally { add.disabled = false; }
      });
      bank.append(add);
      const upload=document.createElement("input"),label=document.createElement("label"),status=document.createElement("p");
      upload.type="file";upload.accept=".json,application/json";const uploadCaption=document.createElement("span");
      setMessage(uploadCaption, "home.importSnapshot");
      label.append(uploadCaption);
      label.className="dash-menu-item";label.append(upload);status.setAttribute("role","status");
      bank.append(label,status);
      upload.onchange=async()=>{
        const file=upload.files[0],id=fieldKey(mapRecord);
        if(!file)return;
        const active=()=>menu.open&&upload.isConnected&&selectedMenu==="home-field"&&fieldKey(mapRecord)===id&&upload.files[0]===file;
        try{
          if(file.size>3500000)throw Error("size");
          const doc=JSON.parse(await file.text());
          if(!active())return;
          let key=id;
          if(doc.schema==="agrinest-field-dossier-v1"){
            const snapshot=fieldSnapshot(doc);
            key=fieldKey(snapshot);
            journal.updateSnapshot(key,snapshot);
          }else{
            const climate=climateSnapshot(doc);
            if(!id||!window.confirm(t("attach")+" "+mapRecord.field.name+" · "+climate.reading.timestamp))return;
            journal.updateField(id,row=>{
              if(Date.parse(row.climate?.reading.timestamp)>Date.parse(climate.reading.timestamp))throw Error("stale");
              return {...row,climate};
            });
          }
          logs=loadFields();selectField(key);menu.close();
        }catch{if(active())setMessage(status, "home.invalidSnapshot");}
        finally{if(upload.files[0]===file)upload.value="";}
      };
    }
    menu.dataset.navigationKey = name;
    q("dashboardMenuTitle").textContent = i18n.t(menuTitles[name]);
    for (const section of menu.querySelectorAll("[data-dashboard-menu]")) {
      section.hidden = section.dataset.dashboardMenu !== name;
    }
    if (!menu.open) menu.showModal();
  }

  menu.addEventListener("agrinest:dialog-replay", event => {
    event.preventDefault();
    if (Object.prototype.hasOwnProperty.call(menuTitles, event.detail)) openMenu(event.detail);
  });
  search.addEventListener("input", filterMobileModules);
  function prepareFieldDialog(mode) {
    fieldDialog.dataset.navigationKey = ["irrigation","planting"].includes(mode) ? mode : "full";
    const chooseField = fieldDialog.querySelector("button[data-dashboard-route=\"map\"], button[data-dashboard-route=\"home-field\"]");
    if (chooseField) { chooseField.dataset.dashboardRoute = "home-field"; delete chooseField.dataset.routeView; chooseField.dataset.routeOwner = "dashboard"; }
    updateFieldLog();
    q("dashboardIrrigationTime").value = localDateTime();
    setMessage(q("dashboardFieldLogStatus"), null);
  }
  fieldDialog.addEventListener("agrinest:dialog-replay", event => { prepareFieldDialog(event.detail); });
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-dashboard-route]");
    if (!button || button.hidden || button.disabled || event.defaultPrevented) return;
    const route = button.dataset.dashboardRoute;

    if (route === "field-log") {
      if (menu.open) menu.close();
      prepareFieldDialog(button.dataset.homeEditor);
      if (!fieldDialog.open) fieldDialog.showModal();
      return;
    }
    if (fieldDialog.open) fieldDialog.close();
    if (route === "modules" || route === "search") {
      if (menu.open) menu.close();
      event.preventDefault();
      openMobileModules(route === "search");
      return;
    }
    if (Object.prototype.hasOwnProperty.call(menuTitles, route)) {
      openMenu(route);
      return;
    }
    if (menu.open) menu.close();
  });
  function onLocaleChange() {
    q("dashboardLocaleCode").textContent = i18n.getLocale().toUpperCase();
    const planting = q("dashboardPlantingDate");
    const draft = planting.value;
    updateCalculation();
    updateTissue();
    updateMap();
    if (fieldDialog.open) planting.value = draft;
    if (!q("dashboardSearchField").hidden) filterMobileModules();
    if (menu.open) {
      q("dashboardMenuTitle").textContent = i18n.t(menuTitles[selectedMenu]);
    }
  }


  q("dashboardLocaleCode").textContent = i18n.getLocale().toUpperCase();
  i18n.onLocaleChange(onLocaleChange);
  updateClimate();
  updateLabMetrics();
  refreshFields();
  updateHistory([]);
  updateCalculation();
  const mobileHome = mountHomeV3({ i18n, formatted, getReading: () => reading, getFieldLog: currentLog, getTrend: () => reading?.source==="public" ? publicSummary?.trend??[] : [],
    getLabEvidence: () => ({ water: waterSample, soil: soilSample, tissue: tissueReport }) });
  publicInfo?.climate?.subscribe(summary=>{publicSummary=summary;selectClimate(currentLog().climate);updateClimate();mobileHome.render();});
  return {
    routes: workspaceRoutes,
    layout(mode) {
      for (const [id, route] of [["homeDashboard", "dashboard"], ["mobileModules", "modules"], ["mobileReports", "reports"]]) {
        q(id)?.classList.toggle("is-hidden", mode !== route);
      }
    },
    view(view) {
      if (view === "dashboard") { refreshFields(); mobileHome.onView(); }
    },
  };
}
