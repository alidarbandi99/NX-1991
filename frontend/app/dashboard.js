import { preferenceIds } from "./settings_routes.js";
import { byId as q } from "./element_lookup.js";
import { bindSwipe } from "./gestures.js";
import { LAND_REPORTS_CHANGE, listReports } from "./land_store.js";
import { storageGet, storageSet } from "./storage.js";
import { mountMobileAtlas } from "./mobile_atlas.js";
import { fieldKey, growthDay, irrigationEntry, irrigationSummary, localDay, tissueSummary, validDay } from "./dashboard_data.js";
import { rasterIndex } from "./land_raster.js";
import { mountHomeV3 } from "./home_v3.js";

const fieldLogKey = "horticalc.dashboard.field-log.v1";
const readingKey = "horticalc.dashboard.climate.v1";
const svgNamespace = "http://www.w3.org/2000/svg";
const routes = {
  home: "dashboard", calculator: "fertilizers", water: "water", solver: "solver",
  "water-lab": "water-lab", tissue: "tissue", soil: "soil", stocks: "stocks", editor: "editor",
};
const menuTitles = {
  laboratory: "home.laboratory", alerts: "home.alerts", "home-field": "home.chooseField",
};

export function mountDashboard({ api, i18n, shell, landAssessment, onAtlasSoil }) {
  const t = key => i18n.t("home." + key);
  const nav = q("mobileAppNavigation");
  const menu = q("dashboardMenu");
  const localeSelect = q(preferenceIds.locale);
  const mobileModules = q("mobileModules");
  const moduleCards = mobileModules.querySelectorAll(".dash-module-card");
  const search = q("dashboardSearch");
  const ndviCache = new WeakMap();
  const atlas = mountMobileAtlas({ i18n, landAssessment, onSelection: selected => {
    mapRecord = selected;
    updateMap();
  } });
  const isMobile = () => document.documentElement.dataset.uiLayout === "mobile";
  const mapImage = q("dashboardMapImage");
  let reading = storageGet(readingKey, null);
  let calculation;
  let mapRequest = 0;
  let mapRefresh;
  let mapRecord;
  let mapRecords = [];
  let tissueReport;
  let soilSample;
  let waterSample;
  let climateProfiles = {};
  let logs = storageGet(fieldLogKey, {});
  if (!logs || typeof logs !== "object" || Array.isArray(logs)) logs = {};
  const fieldDialog = q("dashboardFieldLog");
  let selectedMenu = "";
  let workspaceTab = "home";
  let returnFromSettings = "dashboard";

  function formatted(value, digits = 1) {
    return Number.isFinite(value)
      ? new Intl.NumberFormat(i18n.getLocale(), { maximumFractionDigits: digits }).format(value)
      : "—";
  }

  function displayValue(id, value, unit, digits) {
    q(id).textContent = formatted(value, digits) + " " + unit;
  }

  function setTab(route) {
    for (const button of nav.querySelectorAll("button")) {
      if (button.dataset.dashboardRoute === route) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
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
    const hasTarget = Number.isFinite(leafVpd) && Array.isArray(target)
      && target.length === 2 && target.every(Number.isFinite) && target[0] <= target[1];
    const below = hasTarget && leafVpd < target[0];
    const above = hasTarget && leafVpd > target[1];
    const status = q("dashboardVpdStatus");
    status.dataset.state = !hasTarget ? "unknown" : below || above ? "warning" : "optimal";
    status.textContent = !hasTarget ? t("unavailable") : below || above ? t("outsideTarget") : t("optimal");
    const problems = (tissueReport?.rows || []).filter(row => Number.isFinite(row.value) && ["deficient", "below", "above", "excess", "toxicity"].includes(row.status));
    const alerts = [...(below ? [t("vpdBelow")] : above ? [t("vpdAbove")] : []), ...problems.map(row => `${t("lastTissue")}: ${row.element} · ${i18n.t("tissue." + row.status)}`)];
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
    const leafVpd = reading?.physics?.leaf_vpd_kpa;
    const air = measured?.air_temp_c;
    const humidity = measured?.rh_percent;
    const stamp = q("dashboardClimateTime");
    const timestamp = new Date(measured?.timestamp);
    stamp.title = [measured?.zone_id, measured?.station_id, reading?.source].filter(Boolean).join(" · ");
    stamp.hidden = !Number.isFinite(timestamp.getTime());
    if (!stamp.hidden) {
      stamp.dateTime = timestamp.toISOString();
      stamp.textContent = t("lastReading") + " · " + new Intl.DateTimeFormat(i18n.getLocale(), {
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
    const water = waterSample?.measurements || {};
    const soilEc = soil.EC;
    q("dashboardSoilMetric").textContent = `pH ${formatted(soil.pH?.value, 2)} · ${soilEc?.method === "saturated_paste_extract_25c" ? "ECe" : "EC"} ${formatted(soilEc?.value, 2)}`;
    q("dashboardWaterLabMetric").textContent = `EC ${formatted(water.ECw, 2)} · pH ${formatted(water.pH, 2)}`;
    const rowValue = element => tissueReport?.rows?.find(row => row.element === element)?.value;
    q("dashboardTissueMetric").textContent = `N ${formatted(rowValue("N"), 2)}% · K ${formatted(rowValue("K"), 2)}%`;
    q("dashboardSoilMetric").title = [t("lastSample"), soilSample?.name].filter(Boolean).join(" · ");
    q("dashboardWaterLabMetric").title = [t("lastSample"), waterSample?.name, waterSample?.source].filter(Boolean).join(" · ");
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
      const segment = document.createElementNS(svgNamespace, "circle");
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
    return logs[fieldKey(mapRecord)] || {};
  }
  function saveLog(next) {
    const key = fieldKey(mapRecord);
    if (!key) return false;
    const updated = { ...logs, [key]: next };
    if (!storageSet(fieldLogKey, updated)) return false;
    logs = updated;
    updateFieldLog();
    return true;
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
        const dot = document.createElementNS(svgNamespace, "circle");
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
      text.textContent = `${new Date(entry.timestamp).toLocaleString(i18n.getLocale())} · ${formatted(entry.volume_m3, 3)} m³`;
      remove.type = "button"; remove.textContent = t("removeRecord");
      remove.addEventListener("click", () => {
        if (window.confirm(t("removeRecord"))) showSaveStatus(saveLog({ ...currentLog(), irrigation: entries.filter((_, i) => i !== index) }));
      });
      row.append(text, remove); root.append(row);
    });
  }
  function showSaveStatus(success) {
    q("dashboardFieldLogStatus").textContent = success ? t("recordSaved") : i18n.t("errors.saveFailed");
  }
  q("dashboardPlantingForm").addEventListener("submit", event => {
    event.preventDefault();
    const planting = q("dashboardPlantingDate").value;
    if (growthDay(planting, localDay()) === null) return;
    const success = saveLog({ ...currentLog(), planting });
    showSaveStatus(success);
    if (success && fieldDialog.dataset.navigationKey === "planting") fieldDialog.close();
  });
  q("dashboardIrrigationForm").addEventListener("submit", event => {
    event.preventDefault();
    const entry = irrigationEntry(q("dashboardIrrigationTime").value, q("dashboardIrrigationVolume").valueAsNumber);
    if (!entry) { q("dashboardFieldLogStatus").textContent = i18n.t("science.invalid"); return; }
    const current = currentLog(), irrigation = Array.isArray(current.irrigation) ? current.irrigation : [];
    const success = saveLog({ ...current, irrigation: [...irrigation, entry] });
    showSaveStatus(success);
    if (success) {
      q("dashboardIrrigationVolume").value = "";
      if (fieldDialog.dataset.navigationKey === "irrigation") fieldDialog.close();
    }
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
      const dot = document.createElementNS(svgNamespace, "circle");
      for (const [name, value] of Object.entries({ cx: x, cy: y, r: 2.5, fill: "var(--ag-cyan)", stroke: "var(--ag-text)" })) {
        dot.setAttribute(name, String(value));
      }
      dots.append(dot);
    }
  }

  function showMap(record, imageUrl) {
    q("dashboardMap").dataset.mapKind = imageUrl ? "field" : "example";
    if (imageUrl) {
      if (mapImage.getAttribute("src") !== imageUrl) mapImage.src = imageUrl;
    } else {
      mapImage.removeAttribute("src");
    }
    q("dashboardSiteName").textContent = [record?.field?.name, record?.field?.crop].filter(Boolean).join(" · ") || "—";
    const kind = q("dashboardMapKind");
    kind.removeAttribute("data-i18n");
    kind.textContent = imageUrl ? i18n.t("land.world") : t("noSatellite");
    const coords = q("dashboardCoords");
    coords.removeAttribute("data-i18n");
    const box = record?.field?.box;
    coords.dir = box ? "ltr" : "";
    coords.textContent = box
      ? ((box[1] + box[3]) / 2).toFixed(4) + ", " + ((box[0] + box[2]) / 2).toFixed(4)
      : "—";
  }

  function updateMap() {
    const matches = mapRecords.filter(record => fieldKey(record) === fieldKey(mapRecord));
    const imageRecord = matches.find(record => record.data?.kind === "worldcover");
    showMap(mapRecord, imageRecord?.data.image || "");
    q("dashboardPlot").textContent = mapRecord?.field?.name || "—";
    displayValue("dashboardArea", mapRecord?.field?.area_ha, "ha", 2);
    const index = matches.find(record => record.data?.kind === "raster" || (record.data?.kind === "index" && record.data.index === "ndvi"));
    if (index && !ndviCache.has(index)) {
      let value;
      try { value = index.data.kind === "raster" ? rasterIndex(index.data, "ndvi").mean : index.data.values.mean; }
      catch { value = null; }
      ndviCache.set(index, value);
    }
    q("dashboardNdvi").textContent = formatted(index && ndviCache.get(index), 2);
    updateFieldLog();
  }

  async function refreshMap(selectedId) {
    const version = ++mapRequest;
    const records = await listReports().catch(() => null);
    if (version !== mapRequest) return;
    // A read error must not discard the selected field or its last valid view.
    if (records === null) {
      atlas.markUnavailable();
      return;
    }
    mapRecords = records;
    atlas.setRecords(records, selectedId);
  }

  // Refresh only existing read-only dashboard records; never reload the app,
  // clear forms or initiate scientific calculations / industrial operations.
  let dashboardRefreshPending = false;
  async function refreshDashboardRecords() {
    if (dashboardRefreshPending || !shell.isActive("dashboard")) return;
    dashboardRefreshPending = true;
    const home = q("homeDashboard");
    home.setAttribute("aria-busy", "true");
    try { mapRefresh = refreshMap(); await mapRefresh; updateClimate(); updateLabMetrics(); }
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
      const text = button.dataset.dashboardRoute === "solver"
        ? [button.textContent, t("industrialModule"), t("industrialModuleDetail"), t("automation")].join(" ")
        : button.textContent;
      button.hidden = !text.toLocaleLowerCase(i18n.getLocale()).includes(query);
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
      const bank = q("homeV3FieldBank"), picker = q("atlasRecords");
      bank.replaceChildren();
      for (const option of picker.options) {
        if (!option.value || option.hasAttribute("data-pick-location")) continue;
        const button = document.createElement("button");
        button.type = "button"; button.className = "dash-menu-item"; button.textContent = option.textContent;
        button.setAttribute("aria-pressed", String(picker.value === option.value));
        button.addEventListener("click", () => { picker.value = option.value; picker.dispatchEvent(new window.Event("change", { bubbles: true })); menu.close(); });
        bank.append(button);
      }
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
  localeSelect.addEventListener("change", () => {
    if (shell.isActive("settings")) shell.back(returnFromSettings);
  });

  function openMap(route) {
    shell.show("map");
    if (route !== "map") void mapRefresh.then(() => {
      if (shell.isActive("map")) atlas.openDetails(route);
    });
  }

  function openReportRoute(button, route) {
    if (!button.closest("#mobileReports")) return false;
    if (["water-lab", "tissue", "soil"].includes(route)) shell.show(route, { detail: "history" });
    else if (route === "solver") shell.show("nutrition", { detail: "history" });
    else return false;
    return true;
  }
  function openClimateRoute(button) {
    const requested = button.dataset.homeClimate;
    const detail = ["history","context"].includes(requested) ? requested
      : button.closest("#mobileReports") ? "history" : button.matches(".dash-quick-button") ? "context" : null;
    if (detail) document.dispatchEvent(new window.CustomEvent("agrinest:climate-detail-open", { detail }));
    else shell.show("climate");
  }
  function prepareFieldDialog(mode) {
    fieldDialog.dataset.navigationKey = ["irrigation","planting"].includes(mode) ? mode : "full";
    const chooseField = fieldDialog.querySelector("button[data-dashboard-route=\"map\"], button[data-dashboard-route=\"home-field\"]");
    if (chooseField) chooseField.dataset.dashboardRoute = fieldDialog.dataset.navigationKey === "full" ? "map" : "home-field";
    updateFieldLog();
    const now = new Date();
    q("dashboardIrrigationTime").value = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    q("dashboardFieldLogStatus").textContent = "";
  }
  fieldDialog.addEventListener("agrinest:dialog-replay", event => { prepareFieldDialog(event.detail); });
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-dashboard-route]");
    if (!button) return;
    const route = button.dataset.dashboardRoute;
    const mobile = isMobile();
    if (route === "field-log") {
      if (menu.open) menu.close();
      prepareFieldDialog(button.dataset.homeEditor);
      if (!fieldDialog.open) fieldDialog.showModal();
      return;
    }
    if (fieldDialog.open) fieldDialog.close();
    if (route === "modules" || route === "search") {
      if (menu.open) menu.close();
      openMobileModules(route === "search");
      return;
    }
    if (Object.prototype.hasOwnProperty.call(menuTitles, route)) {
      openMenu(route);
      return;
    }
    if (menu.open) menu.close();
    // Reports must open the existing saved-record workspaces, not the
    // generic lab overview. The same shell owns Back and Forward.
    if (openReportRoute(button, route)) return;
    if (route === "solver" && (mobile || button.closest("#mobileModules"))) shell.show("nutrition");
    else if (route === "stocks" && mobile) shell.show("stocks", { detail: "overview" });
    else if (route === "soil" && button.closest("#mobileAtlas")) {
      shell.show("soil", { detail: "analysis" });
      if (mapRecord) void onAtlasSoil(mapRecord.id);
    } else if (route in routes) shell.show(routes[route]);
    else if (route === "reports") shell.show("reports");
    else if (route === "compare") shell.show("solver", { anchor: "solver-comparison" });
    else if (route.startsWith("map")) openMap(route);
    else if (route === "climate") openClimateRoute(button);
    else if (route === "settings" || route === "profile") shell.show("settings");
  });

  document.addEventListener("keydown", event => {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches('[role="button"][data-dashboard-route]')) {
      event.preventDefault(); event.target.click();
    }
  });
  function onLocaleChange() {
    q("dashboardLocaleCode").textContent = i18n.getLocale().toUpperCase();
    updateClimate();
    updateCalculation();
    updateTissue();
    updateMap();
    atlas.refreshLocale();
    if (!q("dashboardSearchField").hidden) filterMobileModules();
    if (menu.open) {
      q("dashboardMenuTitle").textContent = i18n.t(menuTitles[selectedMenu]);
    }
  }

  menu.addEventListener("close", () => {
    if (menu.open) return;
    setTab(workspaceTab);
  });
  const landDialog = q("landAssessmentDialog");
  window.addEventListener(LAND_REPORTS_CHANGE, () => {
    if (!landDialog.open) mapRefresh = refreshMap();
  });
  landDialog.addEventListener("close", () => {
    mapRefresh = refreshMap(landAssessment.atlasSelection());
    setTab(workspaceTab);
  });
  mapImage.addEventListener("error", () => {
    if (q("dashboardMap").dataset.mapKind === "field") showMap(mapRecord, "");
  });
  i18n.onLocaleChange(onLocaleChange);
  updateClimate();
  updateLabMetrics();
  mapRefresh = refreshMap();
  setTab("home");
  const mobileHome = mountHomeV3({ api, i18n, getReading: () => reading, getFieldLog: currentLog,
    getLabEvidence: () => ({ water: waterSample, soil: soilSample, tissue: tissueReport }) });
  return {
    onView(view, previousView) {
      if (view !== "map") atlas.closePicker();
      if (view === "settings" && previousView !== "settings") returnFromSettings = previousView;
      workspaceTab = { dashboard: "home", map: "map", nutrition: "solver", solver: "solver", stocks: "solver", climate: "climate" }[view] ?? "modules";
      setTab(workspaceTab);
      if (view === "map") atlas.activate();
      if (view === "dashboard") { updateFieldLog(); mobileHome.onView(); }
    },
    onHistory: updateHistory,
    onTissue(next) { tissueReport = next; updateTissue(); },
    onSoil(next) { soilSample = next; updateLabMetrics(); },
    onWaterLab(next) { waterSample = next; updateLabMetrics(); },
    onClimateProfiles(next) { climateProfiles = next || {}; updateClimate(); },
    onReading(next) {
      reading = next;
      if (next?.stored) storageSet(readingKey, next);
      updateClimate(); mobileHome.onReading();
    },
    onCalculation(next) {
      calculation = next;
      updateCalculation();
    },
  };
}
