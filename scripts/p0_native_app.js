// CI-only native WebView integration smoke. Never shipped in clean packages.
import * as api from "./app/api.js";
import { check, sameDoses, until, exerciseOriginalUI } from "./p0-ui-scenario.js";

const platform = window.Capacitor.getPlatform();
const files = window.Capacitor.Plugins.Filesystem;
// The test runner's stage must not depend on asynchronous WebView localStorage.
async function readReport(name) {
  const result = await files.readFile({ path: name + ".json", directory: "DATA", encoding: "utf8" });
  return JSON.parse(result.data);
}
async function nativeRunContext() {
  if (platform === "android") {
    const launch = await readReport("p0-launch-stage");
    check(launch.stage === "connected" || launch.stage === "relaunch", "Invalid native launch stage");
    return { mode: launch.stage, previous: launch.stage === "relaunch" ? await readReport("connected") : null };
  }
  // iOS installs a clean test variant, then terminates and relaunches it.
  // The completed native report is the independent reference, not a user record.
  const listing = await files.readdir({ path: "", directory: "DATA" });
  const exists = listing.files.some(entry => entry.name === "connected.json");
  return { mode: exists ? "relaunch" : "connected", previous: exists ? await readReport("connected") : null };
}
async function emit(name, report) {
  await files.writeFile({ path: name + ".json", directory: "DATA", encoding: "utf8", data: JSON.stringify(report) });
  console.log("P0_NATIVE_" + name, JSON.stringify(report));
}

function assertParity(actual, expected) {
  check(Object.keys(actual).length === Object.keys(expected).length, "Different element count");
  for (const [key, value] of Object.entries(expected)) {
    check(Number.isFinite(actual[key]) && Math.abs(actual[key] - value) < 1e-6, "Parity: " + key);
  }
}

async function solveAndSave(fixture, name) {
  const water = fixture.water_raw;
  const saved = await api.saveWaterProfileData({ name, mg_per_l: water, osmosis_percent: 0 });
  const measured = await api.fetchWaterProfileData(saved.filename);
  check(measured.mg_per_l.NH4 === "Trace" && measured.mg_per_l.Mn === "<0.01", "Unknown evidence lost");
  const result = await api.solve({
    liters: 1000,
    targets: fixture.profile.targets_mg_per_l,
    water_profile: { mg_per_l: water, osmosis_percent: 0 },
    fertilizers_allowed: fixture.products.map((item) => item.name),
    solver_config: { balanced_nutrients: true },
  });
  const achieved = result.achieved_elements_mg_per_l;
  check(result.nutrient_diagnostics.feasibility.application_status === "draft_only", "Scientific status lost");
  check(Math.abs(achieved.N_total - 117.51197864468155) < 1e-6 && achieved.K === 156, "Desktop parity failed");
  const savedRecipe = await api.saveRecipeData({
    name, liters: 1000, fertilizers: result.fertilizers, water_profile: saved.filename,
  });
  const reopened = await api.fetchRecipeData(savedRecipe.filename);
  check(sameDoses(reopened.fertilizers, result.fertilizers), "Saved dose mismatch");
  const calc = await api.calculate({ liters: 1000, fertilizers: reopened.fertilizers, water_mg_l: measured.mg_per_l });
  assertParity(calc.elements_mg_per_l, achieved);
  const history = await api.fetchSolverHistory();
  check(history.entries.length > 0, "Missing local solver history");
  return { waterFilename: saved.filename, filename: savedRecipe.filename, elements: achieved, fertilizers: result.fertilizers };
}

// RFC 6979 A.2.5 P-256/SHA-256 "sample" vector: public key and signature only.
// The installed app invokes its real JCA/CryptoKit provider, not an injected BLE fake.
async function exerciseNativeBle(mode) {
  const bridge = window.Capacitor.Plugins.AgrinestBle;
  check(bridge != null, "Native BLE bridge missing");
  const status = await bridge.status();
  check(status.platform === platform && status.read_only === false && status.receipt_probe_only === false && status.simulation_request_transfer === true
    && status.execution_authorized === false, "Wrong native BLE bridge or execution boundary");
  const vector = {
    public_key: "0460fed4ba255a9d31c961eb74c6356d68c049b8923b61fa6ce669622e60f29fb67903fe1008b8bc99a41ae9e95628bc64f2f1b20c2d7e9f5177a3c294d4462299",
    payload: "73616d706c65",
    signature: "efd48b2aacb6a8fd1140dd9cd45e81d69d2c877b56aaf991c34d0ea84eaf3716f7cb1c942d657c41d436c7a1b6e29f65f3e900dbb9aff4064dc4ab2f843acda8",
  };
  check((await bridge.verifySignature(vector)).verified === true, "Native ECDSA did not verify standard vector");
  check((await bridge.verifySignature({ ...vector, payload: "73616d706c64" })).verified === false, "Native ECDSA accepted modified bytes");
  let rejected = false;
  try { await bridge.readFrame({ service: "not-a-uuid", manifest: "invalid", chunks: [] }); }
  catch (error) { rejected = /invalid/i.test(String(error)); }
  check(rejected, "Native BLE accepted malformed binding");
  let probeRejected = false;
  try {
    await bridge.exchangeReceiptProbe({ service: "12345678-1234-1234-1234-123456789abc",
      manifest: "87654321-4321-4321-4321-cba987654321", chunks: ["11111111-1234-1234-1234-123456789abc"],
      probe_uuid: "87654321-4321-4321-4321-cba987654321" });
  } catch (error) { probeRejected = /invalid/i.test(String(error)); }
  check(probeRejected, "Native BLE accepted a probe UUID overlapping a read characteristic");
  const now = Date.now() / 1000;
  let simulationRejected = false;
  try {
    await bridge.exchangeReceiptProbe({
      service: "12345678-1234-1234-1234-123456789abc", manifest: "87654321-4321-4321-4321-cba987654321",
      chunks: ["11111111-1234-1234-1234-123456789abc"], probe_uuid: "44444444-1234-1234-1234-123456789abc",
      public_key: vector.public_key, device_id: "gateway", profile_fingerprint: "a".repeat(64),
      request_id: "r1", request_fingerprint: "b".repeat(64), plc_id: "plc", session_id: "session",
      issued_at_s: now - 1, expires_at_s: now + 20, simulation_envelope_hex: "7b7d",
    });
  } catch (error) { simulationRejected = /invalid/i.test(String(error)); }
  check(simulationRejected, "Native BLE accepted a malformed simulation envelope");
  const key = "f".repeat(64);
  const old = JSON.stringify({ profile_fingerprint: key, boot_id: "native-test", sequence: 1, sample_times: { main: 10 } });
  const next = JSON.stringify({ profile_fingerprint: key, boot_id: "native-test", sequence: 2, sample_times: { main: 11 } });
  const expected = mode === "connected" ? null : old;
  const target = mode === "connected" ? old : next;
  check((await bridge.getCheckpoint({ key })).value === expected, "Native BLE checkpoint lost across app lifecycle");
  check((await bridge.compareCheckpoint({ key, expected: "wrong", next: target })).saved === false, "Native BLE accepted stale checkpoint update");
  check((await bridge.compareCheckpoint({ key, expected, next: target })).saved === true, "Native BLE checkpoint save failed");
  check((await bridge.getCheckpoint({ key })).value === target, "Native BLE checkpoint readback failed");
  const webKey = "horticalc.gateway_checkpoint.v1::" + key;
  localStorage.setItem(webKey, "webview-only");
  localStorage.removeItem(webKey);
  check((await bridge.getCheckpoint({ key })).value === target, "WebView data removal changed native checkpoint");
  return { bridge: true, signature: true, tamper_rejected: true, invalid_binding_rejected: true,
    receipt_probe_invalid_binding_rejected: true, execution_authorized: false,
    checkpoint: true, checkpoint_reopened: mode === "relaunch", physical_gatt_verified: false };
}

async function verifyCoreGateway() {
  const payload = await fetch("./c10-signed-fixture.json").then((response) => response.json());
  const report = await api.reviewGatewayFrame(payload);
  check(report.accepted && report.device_authentication_verified && !report.hardware_command && !report.live_measurement,
    "Local Python BLE signature failed: " + JSON.stringify(report));
  payload.frame.samples.main.raw = 43;
  const rejected = await api.reviewGatewayFrame(payload);
  check(!rejected.accepted && rejected.reasons.includes("gateway_signature_invalid"), "Local Python accepted modified data");
  return true;
}

async function exerciseMobileNavigation() {
  const q = selector => document.querySelector(selector);
  const headerRoutes = new Set(["reports", "settings"]);
  const tab = name => q(`${headerRoutes.has(name) ? "#mobileSharedHeader" : "#mobileAppNavigation"} [data-dashboard-route="${name}"]`);
  const home = q("#homeDashboard");
  const views = {
    modules: "#mobileModules", map: "#mobileAtlas", reports: "#mobileReports", settings: "#mobileSettings",
  };
  function open(name) {
    check(tab(name)?.getClientRects().length > 0, "Native visible navigation control: " + name);
    tab(name).click();
    check(q(views[name]).getClientRects().length > 0, "Native workspace is not visible: " + name);
    check(home.getClientRects().length === 0, "Native home is still displayed above " + name);
    if (!headerRoutes.has(name)) check(tab(name).getAttribute("aria-current") === "page", "Wrong active native tab: " + name);
    check(!q("dialog[open]"), "Native tab opened a dialog: " + name);
  }

  open("modules");
  const cards = Array.from(q("#mobileModules").querySelectorAll(".dash-module-card"));
  check(cards.length === 7 && !cards.some(card => card.dataset.dashboardRoute === "stocks") && cards.every(card => card.getBoundingClientRect().height > 0), "Mobile module grid");
  check(cards.every(card => card.dataset.dashboardRoute && !card.querySelector("img")), "Module routes must not depend on decorative imagery");
  async function openModule(route, selector) {
    const card = cards.find(card => card.dataset.dashboardRoute === route);
    check(card && card.getClientRects().length > 0, "Native visible module card: " + route);
    card.click();
    await until(() => q(selector)?.getClientRects().length > 0, "Native module route: " + route);
  }
  const enter = (selector, value) => {
    const input = q(selector);
    check(input?.getClientRects().length > 0 && !input.disabled, "Native editable field: " + selector);
    input.value = String(value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  await openModule("water-lab", "#waterLabOverview");
  const water = q("#waterLab");
  check(water.getClientRects().length > 0 && !water.querySelector("img, svg image"), "Native Water Laboratory vector workspace");
  if (platform === "android" && window.matchMedia("(orientation: portrait)").matches) {
    const header = q("#mobileSharedHeader").getBoundingClientRect();
    const footer = q("#mobileAppNavigation").getBoundingClientRect();
    check(header.top >= 27 && window.innerHeight - footer.bottom >= 47, "Native Android system bars overlap the shared controls");
    check(getComputedStyle(document.body).backgroundColor === getComputedStyle(q("#mobileAppNavigation")).backgroundColor,
      "Native Android safe area does not match the navigation surface");
  }
  q("#waterLabSettingsOpen").click();
  await until(() => q('#waterLab [data-water-panel="settings"]').getClientRects().length > 0, "Native Water Laboratory settings route");
  q('#waterLab [data-water-panel="settings"] [data-water-back]').click();
  await until(() => q("#waterLabOverview").getClientRects().length > 0, "Native Water Laboratory settings Back");
  q("#waterLabNew").click();
  await until(() => q("#waterLabMeasure-pH")?.getClientRects().length > 0 && !q("#waterLabInterpret").disabled, "Native water analysis schema and entry");
  enter("#waterLabName", "CI native water");
  enter("#waterLabMeasure-pH", "7.2");
  enter("#waterLabMeasure-ECw", "1.1");
  q("#waterLabInterpret").click();
  await until(() => !q("#waterLabAnalysisReport").disabled && q('#waterLabResult tr[data-element="pH"]'), "Native water laboratory diagnosis");
  q("#waterLabAnalysisReport").click();
  await until(() => q("#waterLabResult").getClientRects().length > 0, "Native water laboratory report");
  check(q('#waterLabResult tr[data-element="ECw"]') && q("#waterLabResult").textContent.includes("CI native water"), "Native water report preserves measured values and sample name");
  open("modules");
  await openModule("soil", "#soilTestDialog");
  q('#soilTestDialog .sl-tabs [data-sl-go="analysis"]').click();
  await until(() => q('#soilMeasurements input[aria-label="pH"]')?.getClientRects().length > 0 && !q("#soilCalculate").disabled, "Native soil analysis schema and entry");
  if (!q("#soilAdvancedEntry").checked) q("#soilAdvancedEntry").click();
  enter("#soilSampleName", "CI native soil");
  enter("#soilDepthStart", "0");
  enter("#soilDepthEnd", "30");
  enter("#soilRootDepth", "20");
  enter('#soilMeasurements input[aria-label="pH"]', "7.2");
  enter('#soilMeasurements tr:has(input[aria-label="pH"]) select', "water_1_2_5");
  q("#soilCalculate").click();
  await until(() => !q("#soilReportDownload").disabled && q('#soilResult tr[data-element="pH"]'), "Native soil laboratory diagnosis");
  q('#soilTestDialog [data-sl-report-action]').click();
  await until(() => q("#soilResult").getClientRects().length > 0, "Native soil laboratory report");
  check(q("#soilResult").textContent.includes("CI native soil") && q('#soilResult tr[data-element="pH"]'), "Native soil report preserves sample and measurement");
  open("modules");
  await openModule("solver", "#nutritionOverview");
  const industrial = q("#nutritionWorkbench #nutritionIndustrial");
  check(industrial?.getClientRects().length > 0 && !industrial.disabled, "Industrial entry inside nutrition");
  industrial.click();
  await until(() => q("#stockSolutionPanel").getClientRects().length > 0, "Native Industrial Automation workspace");
  const industrialOverview = q("#industrialOverview");
  check(industrialOverview.getClientRects().length > 0, "Native Industrial Automation overview");
  check(q("#industrialStopDock .stop").disabled, "Unverified native physical control must remain locked");
  q('#industrialOverview .section-head [data-open="tanks"]').click();
  await until(() => q("#stockSolutionPanel").dataset.industrialDetail === "preparation"
    && q("#stockDeliveryMode").getClientRects().length > 0
    && q("#updateStocks").getClientRects().length > 0, "Native Industrial Automation controls");
  const deliveryMode = q("#stockDeliveryMode");
  const originalMode = deliveryMode.value;
  deliveryMode.value = "ab";
  deliveryMode.dispatchEvent(new Event("change", { bubbles: true }));
  await until(() => q("#stockDetails").getClientRects().length > 0
    && q("#stockTankSettings").getClientRects().length > 0, "Native A/B preparation controls");
  deliveryMode.value = originalMode;
  deliveryMode.dispatchEvent(new Event("change", { bubbles: true }));
  check(q("#industrialStopDock .stop").disabled, "Preparation navigation must not unlock unverified physical control");
  q("#industrialOverviewBack").click();
  check(industrialOverview.getClientRects().length > 0, "Native return to Industrial Automation overview");
  open("modules");
  await openModule("settings", "#settingsOverview");
  for (const name of ["Devices", "Connectivity", "System", "About", "General"]) {
    q(`#settingsOverview [data-tab="${name}"]`).click();
    check(q(`#settingsOverview [data-tab="${name}"]`).getAttribute("aria-selected") === "true"
      && q("#settingsOverview #st-panel").getClientRects().length > 0, "Native settings tab: " + name);
  }
  q('#settingsOverview [data-open="language"]').click();
  await until(() => q("#mobileSettings").dataset.preferenceDetail === "language" && q("#languageSelect").getClientRects().length > 0, "Native Settings language subpage");
  q("#workspaceBack").click();
  await until(() => q("#settingsOverview").getClientRects().length > 0, "Native Settings Back to overview");
  open("map");
  const atlas = q("#atlasMapImage");
  const picker = q("#atlasRecords");
  picker.value = "";
  picker.dispatchEvent(new Event("change", { bubbles: true }));
  check(q("#atlasMapFrame").getBoundingClientRect().height > 100, "Native atlas viewport is not available");
  check(atlas.hidden && !atlas.hasAttribute("src") && q("#atlasMapFrame").dataset.mapKind === "empty", "Unselected field must not display archived imagery");
  check(!q("#atlasZoomIn").disabled, "Unselected map must permit location selection");
  check([...document.querySelectorAll("#mobileAtlas [data-atlas-needs-field], #mobileAtlas [data-atlas-index]")].every(button => button.disabled), "Field-specific actions remain locked without a field");
  q("#atlasZoomIn").click();
  await until(() => q(".atlas-location-tiles")?.getClientRects().length > 0, "Native world map picker opens without a field");
  const closeMapPicker = q(".atlas-location-actions [data-atlas-picker-close]");
  check(closeMapPicker && !closeMapPicker.disabled, "Native location picker close control");
  closeMapPicker.click();
  await until(() => !q(".atlas-location-tiles")?.getClientRects().length, "Native world map picker closes");
  check(tab("map").querySelector("use").getAttribute("href") === "#home-satellite", "Native atlas satellite icon");
  // CI-only fixture exercises actual native WebView rendering and IndexedDB.
  // Live provider imagery is independently verified by land_browser and land_live.
  const { saveReport, deleteReport } = await import("./app/atlas/land_store.js");
  const { worldURL } = await import("./app/atlas/land_layers.js");
  const id = "native_atlas_fixture_" + Date.now();
  const box = [57.1, 27.2, 57.11, 27.21];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#597644";
  ctx.fillRect(0, 0, 128, 128);
  const now = new Date().toISOString();
  await saveReport({ id, saved: now, field: { name: "CI-only native atlas fixture", crop: "", notes: "", use: "open", box },
    data: { kind: "worldcover", box, year: "2021", layer: "tcc", source: worldURL(box, "2021", "tcc"),
      retrieved: now, resolution_m: 10, image: canvas.toDataURL("image/png") } });
  try {
    tab("home").click();
    await until(() => [...picker.options].some(option => option.value === id), "Native atlas archive refresh");
    open("map");
    picker.value = id;
    picker.dispatchEvent(new Event("change", { bubbles: true }));
    await until(() => !atlas.hidden && atlas.naturalWidth > 0, "Native selected archived map");
    await atlas.decode();
    check(atlas.getBoundingClientRect().height > 100, "Native selected map geometry");
    q("#atlasZoomIn").click();
    check(atlas.style.width === "150%", "Native atlas zoom did not change the map");
    q("#atlasRecenter").click();
    check(atlas.style.width === "100%", "Native atlas recenter did not reset zoom");
    picker.value = "";
    picker.dispatchEvent(new Event("change", { bubbles: true }));
    check(atlas.hidden && !atlas.hasAttribute("src") && q("#atlasMapFrame").dataset.mapKind === "empty", "Native archived map must clear on deselection");
    check(!q("#atlasZoomIn").disabled, "Native location picker remains available after deselection");
  } finally {
    await deleteReport(id);
    await until(() => ![...picker.options].some(option => option.value === id), "Native atlas archive removal");
  }
  open("reports");

  const originalLanguage = document.documentElement.lang;
  const physicalOrder = selector => [...document.querySelectorAll(selector)]
    .map((el, index) => ({ index, x: el.getBoundingClientRect().left }))
    .sort((a, b) => a.x - b.x || a.index - b.index).map(item => item.index).join(",");
  let referenceOrder;
  const locales = ["en", "fa", "de", "es", "nl", "zh"].filter(locale => locale !== originalLanguage);
  locales.push(originalLanguage);
  check(new Set(locales).size === 6, "Unexpected original native locale");
  for (const locale of locales) {
    open("settings");
    q('#settingsOverview [data-tab="General"]').click();
    q('#settingsOverview [data-open="language"]').click();
    await until(() => q("#mobileSettings").dataset.preferenceDetail === "language" && q("#languageSelect").getClientRects().length > 0, "Native language selection page");
    const language = q("#mobileSettings #languageSelect");
    language.value = locale;
    language.dispatchEvent(new Event("change", { bubbles: true }));
    await until(() => document.documentElement.lang === locale
      && q("#settingsOverview").getClientRects().length > 0
      && q("#mobileSettings").dataset.preferenceDetail === "overview", "Native language change returns to Settings overview");
    q("#workspaceBack").click();
    await until(() => q("#mobileSettings").getClientRects().length === 0
      && q("#mobileReports").getClientRects().length > 0, "Native Settings Back restores actual reports parent");
    tab("home").click();
    const order = [physicalOrder("#mobileAppNavigation .dash-tab"), physicalOrder("#homeV3 .hv3-metric")].join("|");
    if (referenceOrder === undefined) referenceOrder = order;
    check(order === referenceOrder, "Locale changed physical navigation or gauge order");
    check(getComputedStyle(q("#homeDashboard")).direction === "ltr", "Dashboard direction changed with language");
    check(getComputedStyle(q("#mobileAppNavigation")).direction === "ltr", "Navigation direction changed with language");
    open("reports");
  }
  tab("home").click();
  check(home.getClientRects().length > 0, "Native home did not return");
  return { tabs: Object.keys(views), atlas_image: true, atlas_empty_without_selection: true, atlas_location_picker: true, atlas_fixture_only: true, language_auto_close: true, physical_order_preserved: true, water_laboratory_report: true, soil_laboratory_report: true, settings_subpages: true, locales };
}

// Android's host runner sends real KEYCODE_BACK events. No JS history.back() here.
async function exerciseAndroidSystemBack(mode) {
  if (platform !== "android") return null;
  const q = selector => document.querySelector(selector);
  const state = () => window.history.state?.agrinestWorkspace;
  q('#mobileAppNavigation [data-dashboard-route="home"]').click();
  q('#mobileAppNavigation [data-dashboard-route="modules"]').click();
  await until(() => state()?.view === "modules" && q("#mobileModules").getClientRects().length > 0, "Android module before system Back");
  await emit("back-page-ready-" + mode, { platform, view: state().view });
  await until(() => state()?.view === "dashboard" && q("#homeDashboard").getClientRects().length > 0
    && q("#mobileModules").getClientRects().length === 0, "Android system Back to home");
  // Climate is a routed page, not a dialog. Use the actual module card and
  // require native KEYCODE_BACK to return to the exact preceding workspace.
  const visible = selector => [...document.querySelectorAll(selector)].find(el => el.getClientRects().length > 0);
  const climateVisible = () => state()?.view === "climate" && !state()?.dialog
    && Boolean(visible("#climateV4, #climateDetailPanel"));
  const homeVisible = () => state()?.view === "dashboard" && Boolean(visible("#homeDashboard")) && !state()?.dialog;
  const modulesVisible = () => state()?.view === "modules" && Boolean(visible("#mobileModules")) && !state()?.dialog;
  q('#mobileAppNavigation [data-dashboard-route="modules"]').click();
  await until(modulesVisible, "Android modules before climate");
  const previous = JSON.stringify(state());
  const climate = visible('#mobileModules [data-dashboard-route="climate"]');
  check(climate, "Visible climate module card");
  climate.click();
  await until(climateVisible, "Android climate workspace before system Back");
  document.activeElement?.blur();
  await emit("back-climate-ready-" + mode, { platform, view: state().view, previous: "modules" });
  await until(() => modulesVisible() && JSON.stringify(state()) === previous
    && !visible("#climateV4, #climateDetailPanel"), "Android system Back restores preceding modules workspace");
  await emit("back-climate-parent-ready-" + mode, { platform, view: state().view });
  await until(() => homeVisible() && state()?.depth === 0, "Android system Back from modules to root");
  // Retain genuine modal coverage with a visible Alerts control.
  const openAlerts = async () => {
    const alerts = visible('[data-dashboard-route="alerts"]');
    check(alerts, "Visible Alerts control");
    alerts.click();
    await until(() => state()?.dialog?.id === "dashboardMenu" && q("#dashboardMenu").open, "Android Alerts modal ready");
    document.activeElement?.blur();
  };
  await openAlerts();
  await emit("back-dialog-ready-" + mode, { platform, dialog: state().dialog.id });
  await until(() => homeVisible() && !q("#dashboardMenu").open, "Android system Back closes modal only");
  check(state()?.depth === 0, "Android root history before root Back");
  let rootBackObserved = false;
  document.addEventListener("agrinest:native-back", event => {
    rootBackObserved = event.defaultPrevented;
  }, { once: true });
  await emit("back-root-ready-" + mode, { platform, depth: state().depth });
  await until(() => rootBackObserved && state()?.depth === 0 && state()?.view === "dashboard"
    && q("#homeDashboard").getClientRects().length > 0 && !q("dialog[open]"), "Android root Back remains in app");
  // The host now sends actual edge swipes, not JS history or Back key events.
  q('#mobileAppNavigation [data-dashboard-route="modules"]').click();
  await until(() => state()?.view === "modules" && q("#mobileModules").getClientRects().length > 0, "Android module before edge Back");
  const beforeCancel = JSON.stringify(state());
  let cancellationObserved = false;
  let unexpectedCommit = false;
  const observeCommit = () => { unexpectedCommit = true; };
  document.addEventListener("agrinest:native-back", observeCommit);
  document.addEventListener("agrinest:native-back-cancelled", () => { cancellationObserved = true; }, { once: true });
  await emit("back-cancel-ready-" + mode, { platform, view: state().view });
  await until(() => cancellationObserved, "Android actual predictive Back cancellation");
  document.removeEventListener("agrinest:native-back", observeCommit);
  check(!unexpectedCommit && JSON.stringify(state()) === beforeCancel && q("#mobileModules").getClientRects().length > 0,
    "Cancelled predictive Back changed workspace or dispatched navigation");
  await emit("back-cancel-passed-" + mode, { unchanged: true, no_commit: true });
  await emit("back-edge-page-ready-" + mode, { platform, view: state().view });
  await until(() => state()?.view === "dashboard" && q("#homeDashboard").getClientRects().length > 0
    && q("#mobileModules").getClientRects().length === 0, "Android left-edge gesture to home");
  const homeClimate = visible('#homeV3 [data-home-climate-overview]');
  check(homeClimate, "Visible climate dashboard card");
  homeClimate.click();
  await until(climateVisible, "Android climate workspace before edge Back");
  document.activeElement?.blur();
  await emit("back-edge-climate-ready-" + mode, { platform, view: state().view });
  await until(() => homeVisible() && state()?.depth === 0
    && !visible("#climateV4, #climateDetailPanel"), "Android edge gesture returns from climate to dashboard");
  await openAlerts();
  await emit("back-edge-dialog-ready-" + mode, { platform, dialog: state().dialog.id });
  await until(() => homeVisible() && state()?.depth === 0
    && !q("#dashboardMenu").open, "Android right-edge gesture closes modal only");
  const evidence = { page_back: true, climate_back: true, climate_parent_back: true, climate_edge_back: true, dialog_back: true, host_input_required: true, root_protected: true, left_edge_page: true, right_edge_dialog: true, predictive_cancelled: true };
  await emit("back-passed-" + mode, evidence);
  return evidence;
}

async function main() {
  check(window.Capacitor.isNativePlatform(), "Not a native application");
  const health = await api.getJson("/health", "Local API health failed");
  check(health.status === "ok", "Local API health");
  await until(() => document.querySelectorAll("#profileSelect option").length > 2
    && document.querySelector("#apiStatus")?.dataset.state === "ready", "Original UI and all scientific controllers ready");
  check(document.documentElement.dataset.uiPlatform === platform, "Native presentation platform mismatch");
  check(document.documentElement.dataset.uiLayout === "mobile", "Native app must retain mobile presentation");
  const { mode, previous } = await nativeRunContext();
  check((mode === "relaunch") === Boolean(previous), "Native reference report missing");
  const systemBack = await exerciseAndroidSystemBack(mode);
  const mobileNavigation = await exerciseMobileNavigation();
  const fixture = await fetch("./p0-fixture.json").then((response) => response.json());
  const current = await solveAndSave(fixture, "Native_" + mode);
  if (previous) {
    const saved = previous;
    const earlier = await api.fetchRecipeData(saved.filename);
    const water = await api.fetchWaterProfileData(saved.waterFilename);
    check(water.mg_per_l.NH4 === "Trace", "Cold restart lost water evidence");
    check(sameDoses(earlier.fertilizers, saved.fertilizers), "Cold restart lost recipe");
    assertParity(current.elements, saved.elements);
    check(sameDoses(current.fertilizers, saved.fertilizers), "Cold restart changed doses");
  }
  const uiResult = await exerciseOriginalUI(fixture, "Native_UI_" + mode, current.fertilizers);
  await emit("c8-" + mode, { platform, mode, ui: true, reopened: Boolean(previous), uiResult });
  let ble;
  try {
    ble = await exerciseNativeBle(mode);
    ble.core_signature_verified = await verifyCoreGateway();
  } catch (error) {
    // Collect both lifecycle results; the original shell C10 assertions still fail the job.
    ble = { error: String(error), stack: error.stack };
    await emit("c10-" + mode + "-failed", { platform, mode, ...ble });
  }
  await emit(mode, {
    platform, mode, native: true, ui: true, reopened: Boolean(previous), parity: Boolean(previous),
    onlineSignal: navigator.onLine, mobileNavigation, systemBack, uiResult, ble, ...current,
  });
}

main().catch(async (error) => {
  console.error("P0_NATIVE_FAILED", String(error), error.stack);
  try { await emit("failed", { error: String(error), stack: error.stack, platform }); } catch (writeError) {
    console.error("P0_NATIVE_WRITE_FAILED", String(writeError));
  }
});
