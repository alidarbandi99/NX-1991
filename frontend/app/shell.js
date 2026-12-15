import { syncViewportChrome, syncNativeBars } from "./platform_layout.js";
import { qs, qsa } from "./dom.js";
import { bindTabNavigation } from "./gestures.js";

const VIEW_CONFIG = {
  dashboard: { mode: "dashboard", anchor: "dashboard" },
  fertilizers: { mode: "calculator", anchor: "fertilizers" },
  stocks: { mode: "stocks", anchor: "stocks" },
  water: { mode: "water", anchor: "water" },
  solver: { mode: "solver", anchor: "profile" },
  nutrition: { mode: "nutrition", anchor: "nutrition" },
  climate: { mode: "climate", anchor: "climate-overview" },
  editor: { mode: "editor", anchor: "editor" },
  tissue: { mode: "tissue", anchor: "tissue" },
  "water-lab": { mode: "water-lab", anchor: "water-lab" },
  soil: { mode: "soil", anchor: "soil" },
  settings: { mode: "settings", anchor: "mobile-settings" },
  reports: { mode: "reports", anchor: "mobile-reports" },
  modules: { mode: "modules", anchor: "mobile-modules" },
  map: { mode: "map", anchor: "mobile-atlas" },
};

export function createShellController({ i18n, onViewChange, onDetailChange = () => {}, beforeViewRender = () => {} }) {
  const appVersion = qs("#appVersion");
  const home = qs("#homeDashboard");
  const shell = home.closest(".app-shell");
  const calculatorMode = qs("#calculatorMode");
  const solverMode = qs("#solverMode");
  const nutritionOverview = qs("#nutritionOverview");
  const climateOverview = qs("#climateV4");
  const climateDetail = qs("#climateDetailPanel");
  const editorMode = qs("#fertilizerEditorMode");
  const waterSection = qs("#waterSection");
  const profileSection = qs("#profileSection");
  const tissueSection = qs("#plantTissueDialog");
  const soilSection = qs("#soilTestDialog");
  const waterLabSection = qs("#waterLab");
  const liveLastCalc = qs("#liveLastCalc");
  const modulePage = qs("#mobileModules");
  const mapPage = qs("#mobileAtlas");
  const batchControl = qs("#configLitersStatus");
  const batchHome = document.createComment("settings-batch-control");
  batchControl.before(batchHome);
  const mobilePanels = [
    { mode: "settings", workspace: qs("#mobileSettings"), panel: qs(".rail-settings") },
    { mode: "reports", workspace: qs("#mobileReports"), panel: qs(".rail-history") },
  ];
  for (const entry of mobilePanels) {
    entry.home = document.createComment(entry.mode);
    entry.panel.before(entry.home);
  }
  let currentView = "dashboard";
  let currentAnchor = VIEW_CONFIG.dashboard.anchor;
  let currentDetail = null;
  let mounted = false;
  let pendingHistoryTraversal = false;
  let latestHistoryDepth = 0;
  const queuedNavigation = [];
  const historyKey = "agrinestWorkspace";
  const waterTabs = new Set(["overview", "analysis", "ions", "charts", "history", "compare", "report", "settings"]);
  const tissueTabs = new Set(["overview", "analysis", "diagnosis", "history", "diagnosticBank", "profileBank", "wueBank", "barsInfo", "radarInfo"]);
  const soilTabs = new Set(["overview", "analysis", "texture", "fertility", "history", "reference", "compare", "report", "fields", "physical", "cropBank", "stageBank", "fieldBank", "sampleBank", "compareBank"]);
  const workspaceTabs = new Map([["water-lab", waterTabs], ["tissue", tissueTabs], ["soil", soilTabs]]);
  workspaceTabs.set("map", new Set(["field", "layers", "scenes", "soil", "archive", "report"]));
  workspaceTabs.set("settings", new Set(["language", "theme", "scale", "units", "batch", "history", "clearhistory"]));
  workspaceTabs.set("nutrition", new Set(["guide", "water", "ro", "cultivation", "substrates", "crop", "stage", "formula", "fertilizer", "targets", "volume", "temperature", "method", "report", "history", "comparison", "inventory", "chemistry", "output", "economics", "prepPlan", "waterBank", "overrides", "advanced", "soilLink", "tissueLink", "waterBreakdown", "nutrientLimits", "prepAcid", "newFertilizer"]));
  workspaceTabs.set("climate", new Set(["context","zone","crop","period","readings","calculate","reference","targets","planning","light","engineering","ventilation","scenario","thermal","history","sensors","online","report","vpd","equipment","outside","air_temp_c","rh_percent","co2_ppm","ppfd_umol_m2_s","leaf_temp_c"]));
  function normalizeDetail(view, detail) {
    if (view === "nutrition" && detail === "tankSettings") return "method";
    if (view === "nutrition" && detail === "newFormula") return "formula";
    if (view === "nutrition" && detail === "acid") return "prepAcid";
    if (view === "nutrition" && detail === "mode") return "fertilizer";
    if (view === "nutrition" && detail === "roAnalysis") return "ro";
    if (view === "nutrition" && detail === "waterSettings") return "water";
    if (view === "nutrition" && detail === "fertilizerTools") return "fertilizer";
    if (view === "nutrition" && detail === "temperatureEvidence") return "overview";
    if (view === "nutrition" && /^target-(?:N_total|P|K|Ca|Mg|S|Fe|Mn|Zn|Cu|B|Mo)$/.test(detail||"")) return detail;
    const tabs = workspaceTabs.get(view);
    if (tabs) return tabs.has(detail) ? detail : "overview";
    return view === "stocks" && ["overview", "lab-review"].includes(detail) ? detail : null;
  }
  const openDialog = () => {
    const dialogs = qsa("dialog[open]:not([data-land-inline])");
    return dialogs[dialogs.length - 1];
  };
  const backButton = qs("#workspaceBack");
  const ownState = () => window.history.state?.[historyKey];
  const workspace = shell.querySelector(".workspace");
  const positions = new Map();
  const positionKey = (view, anchor, detail) => JSON.stringify([view, anchor, detail]);
  function rememberPosition() {
    const key = positionKey(currentView, currentAnchor, currentDetail);
    positions.delete(key);
    positions.set(key, { workspace: workspace.scrollTop, shell: shell.scrollTop ?? 0, page: document.scrollingElement?.scrollTop ?? 0, body: document.body.scrollTop });
    if (positions.size > 128) positions.delete(positions.keys().next().value);
  }
  function restorePosition(position) {
    // Desktop workspace and mobile body are independent scroll containers.
    // Avoid writing the same scrolling element twice in quirks-mode hosts.
    const root = document.scrollingElement;
    if (root && root !== document.body) root.scrollTo({ top: position.page, behavior: "instant" });
    document.body.scrollTo({ top: position.body, behavior: "instant" });
    workspace.scrollTo({ top: position.workspace, behavior: "instant" });
    shell.scrollTo?.({ top: position.shell ?? 0, behavior: "instant" });
  }

  function writeHistory(view, anchor, detail, { replace = false, dialog = null, reset = false } = {}) {
    const previous = ownState();
    const depth = reset ? 0 : (previous?.depth ?? 0) + (replace ? 0 : 1);
    const state = { ...window.history.state, [historyKey]: { view, anchor, detail, depth, dialog } };
    if (replace) window.history.replaceState(state, "");
    else window.history.pushState(state, "");
    // A new branch discards the old Forward entries. Replacing an existing
    // entry must not discard its forward history.
    if (reset || !replace) latestHistoryDepth = depth;
  }

  function syncDialogHistory() {
    if (pendingHistoryTraversal) return;
    const dialog = openDialog();
    const entry = ownState();
    if (dialog) {
      const key = dialog.dataset.navigationKey || "";
      if (entry?.dialog?.id === dialog.id && entry.dialog.key === key) return;
      writeHistory(currentView, currentAnchor, currentDetail, {
        dialog: { id: dialog.id, key }, replace: Boolean(entry?.dialog),
      });
    } else if (entry?.dialog) {
      pendingHistoryTraversal = true;
      window.history.back();
    }
  }

  function restoreHistory(event) {
    pendingHistoryTraversal = false;
    const entry = event.state?.[historyKey];
    if (entry && Object.prototype.hasOwnProperty.call(VIEW_CONFIG, entry.view)) {
      const dialog = openDialog();
      if (dialog && (dialog.id !== entry.dialog?.id || (dialog.dataset.navigationKey || "") !== entry.dialog.key)) dialog.close();
      const changed = entry.view !== currentView || entry.anchor !== currentAnchor || normalizeDetail(entry.view, entry.detail) !== currentDetail;
      if (changed) show(entry.view, { anchor: entry.anchor, detail: entry.detail, record: false });
      if (entry.dialog) {
        const target = document.getElementById(entry.dialog.id);
        if (target instanceof window.HTMLDialogElement && !target.open) {
          const replay = new window.CustomEvent("agrinest:dialog-replay", { cancelable: true, detail: entry.dialog.key });
          if (target.dispatchEvent(replay)) target.showModal();
        }
        // A deleted history record must never reopen a stale actionable report.
        if (!target?.open) writeHistory(currentView, currentAnchor, currentDetail, { replace: true });
      }
    }
    for (const navigate of queuedNavigation.splice(0)) navigate();
  }

  function back(fallback = "dashboard") {
    if (pendingHistoryTraversal) return;
    const dialog = openDialog();
    if (dialog) {
      if (ownState()?.dialog) {
        pendingHistoryTraversal = true;
        window.history.back();
      } else dialog.close();
      return;
    }
    if (ownState()?.depth > 0) {
      pendingHistoryTraversal = true;
      window.history.back();
    } else if (currentView !== fallback) show(fallback, { replace: true });
  }

  function forward() {
    // A modal owns navigation until it has been dismissed. Never skip it
    // through an application keyboard or mouse Forward shortcut.
    if (pendingHistoryTraversal || openDialog() || (ownState()?.depth ?? 0) >= latestHistoryDepth) return;
    pendingHistoryTraversal = true;
    window.history.forward();
  }

  function onNavigationMouse(event) {
    if (event.defaultPrevented || ![3, 4].includes(event.button)) return;
    // Back/Forward mouse buttons only; never reinterpret an ordinary click.
    event.preventDefault();
    if (event.type !== "mouseup") return;
    if (event.button === 3) back();
    else forward();
  }

  function onNavigationKey(event) {
    if (event.defaultPrevented || event.isComposing) return;
    // Keep native dialog cancel and control-specific Escape handlers intact.
    // Repeated Escape must not dismiss a second surface during traversal.
    if (event.key === "Escape" && event.repeat && (openDialog() || pendingHistoryTraversal)) {
      event.preventDefault();
      return;
    }
    const target = event.target;
    if (target?.isContentEditable || target?.closest?.("input, textarea, select, [role=textbox], [role=combobox]")) return;
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      // Consume repeat events too; otherwise the host may perform its own
      // history traversal after the application has handled the first press.
      event.preventDefault();
      if (event.repeat) return;
      if (event.key === "ArrowLeft") back();
      else forward();
    }
  }
  let lastCalculation = null;

  function setMode(mode) {
    shell.dataset.workspace = mode;
    syncViewportChrome(document,window.getComputedStyle(document.documentElement));
    syncNativeBars();
    home.classList.toggle("is-hidden", mode !== "dashboard");
    modulePage.classList.toggle("is-hidden", mode !== "modules");
    mapPage.classList.toggle("is-hidden", mode !== "map");
    calculatorMode.classList.toggle("is-hidden", mode !== "calculator" && mode !== "stocks");
    solverMode.classList.toggle("is-hidden", mode !== "solver");
    nutritionOverview.classList.toggle("is-hidden", mode !== "nutrition");
    climateOverview.classList.toggle("is-hidden", mode !== "climate");
    climateOverview.hidden = mode === "climate" && currentDetail !== "overview";
    climateDetail.hidden = mode !== "climate" || currentDetail === "overview";
    editorMode.classList.toggle("is-hidden", mode !== "editor");
    waterSection.classList.toggle("is-hidden", mode !== "water");
    profileSection.classList.toggle("is-hidden", !["calculator", "solver", "stocks"].includes(mode));
    tissueSection.classList.toggle("is-hidden", mode !== "tissue");
    waterLabSection.classList.toggle("is-hidden", mode !== "water-lab");
    soilSection.classList.toggle("is-hidden", mode !== "soil");
    const settingsControls = mobilePanels[0].panel.querySelector(".rail-settings-controls");
    if (mode === "settings") settingsControls.prepend(batchControl);
    else if (batchControl.parentElement === settingsControls) batchHome.after(batchControl);
    for (const entry of mobilePanels) {
      const active = entry.mode === mode;
      entry.workspace.classList.toggle("is-hidden", !active);
      if (active) {
        const details = entry.panel.matches("details") ? entry.panel : qs("details", entry.panel);
        details.open = true;
        entry.workspace.append(entry.panel);
      } else if (entry.panel.parentElement === entry.workspace) {
        entry.home.after(entry.panel);
      }
    }
  }

  function scrollToAnchor(anchor, { instant = false } = {}) {
    const target = Array.from(qsa("[data-panel-anchor]")).find(element => element.dataset.panelAnchor === anchor);
    if (!target) return;
    const scroller = document.documentElement.dataset.uiLayout === "mobile" ? shell : target.closest(".workspace");
    const behavior = instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    if (scroller && window.getComputedStyle(scroller).overflowY !== "visible") {
      const top = scroller.scrollTop
        + target.getBoundingClientRect().top
        - scroller.getBoundingClientRect().top
        - 12;
      scroller.scrollTo({
        top: Math.max(0, top),
        behavior,
      });
    } else {
      target.scrollIntoView({ behavior, block: "start" });
    }
    target.setAttribute("tabindex", "-1");
    // Keyboard tab-strip navigation intentionally keeps focus on its active
    // tab so another arrow key works after the deferred anchor scroll.
    if (!document.activeElement?.closest?.("#mobileAppNavigation, #waterLab .water-lab-tabs")) {
      target.focus({ preventScroll: true });
    }
  }

  function updateLiveResult(data = lastCalculation) {
    lastCalculation = data;
    if (!liveLastCalc) return;
    liveLastCalc.textContent = data
      ? i18n.t("status.updatedAt", { time: new Date().toLocaleTimeString(i18n.getLocale()) })
      : i18n.t("status.noCalculation");
  }

  function resetScrollPosition() {
    workspace.scrollTo({ top: 0, behavior: "instant" });
    shell.scrollTo?.({ top: 0, behavior: "instant" });
    document.body.scrollTo({ top: 0, behavior: "instant" });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function show(view, { scroll = true, anchor, detail, record = true, replace = false } = {}) {
    if (pendingHistoryTraversal && record) {
      queuedNavigation.push(() => show(view, { scroll, anchor, detail, record, replace }));
      return;
    }
    const nextView = Object.prototype.hasOwnProperty.call(VIEW_CONFIG, view) ? view : "fertilizers";
    const nextAnchor = anchor ?? VIEW_CONFIG[nextView].anchor;
    const nextDetail = normalizeDetail(nextView, detail);
    const previousView = currentView;
    const changed = nextView !== currentView || nextAnchor !== currentAnchor || nextDetail !== currentDetail;
    if (mounted && changed) rememberPosition();
    if (mounted && record && changed) {
      writeHistory(nextView, nextAnchor, nextDetail, { replace: replace || Boolean(ownState()?.dialog) });
    }
    beforeViewRender(previousView);
    currentView = nextView;
    currentAnchor = nextAnchor;
    currentDetail = nextDetail;
    if (backButton) {
      backButton.hidden = nextView === "dashboard";
      backButton.classList.toggle("is-hidden", backButton.hidden);
    }
    shell.dataset.workspaceDetail = nextDetail || "";
    setMode(VIEW_CONFIG[nextView].mode);
    qsa("[data-shell-view]").forEach((button) => {
      const active = button.dataset.shellView === nextView;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    if (!mounted || nextView !== previousView || (record && !changed)) onViewChange(nextView, previousView, nextDetail);
    onDetailChange(nextView, nextDetail);
    updateLiveResult();
    const savedPosition = !record && changed ? positions.get(positionKey(nextView, nextAnchor, nextDetail)) : null;
    if (savedPosition) {
      restorePosition(savedPosition);
    } else if (scroll && ["dashboard", "nutrition", "climate", "settings", "map"].includes(nextView)) {
      resetScrollPosition();
    } else if (scroll) {
      window.setTimeout(() => {
        if (currentView === nextView && currentAnchor === nextAnchor && currentDetail === nextDetail) {
          scrollToAnchor(nextAnchor, { instant: nextView !== previousView && document.documentElement.dataset.uiLayout === "mobile" });
        }
      }, 0);
    }
  }

  function mount({ version = "" } = {}) {
    // The single shell owns history and input once per document. A repeated
    // startup call must not register another handler or reset the user's state.
    if (mounted) return;
    if (appVersion) appVersion.textContent = version ? `v${version}` : "";
    const metrics = qs("#liveMetricsPane");
    if (metrics && window.matchMedia("(max-width: 640px)").matches) metrics.open = false;
    qsa("[data-shell-view]").forEach((button) => {
      button.addEventListener("click", () => show(button.dataset.shellView || "fertilizers"));
    });
    qsa("[data-workspace-jump]").forEach((button) => {
      button.addEventListener("click", () => {
        const target = document.getElementById(button.dataset.workspaceJump);
        const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
        if (target instanceof window.HTMLDetailsElement) target.open = true;
        if (!target.matches("button, input, select, textarea, a[href]")) target.tabIndex = -1;
        target.scrollIntoView({ behavior, block: "center" });
        target.focus({ preventScroll: true });
      });
    });
    show("dashboard", { scroll: false, record: false });
    writeHistory("dashboard", VIEW_CONFIG.dashboard.anchor, null, { replace: true, reset: true });
    mounted = true;
    backButton?.addEventListener("click", () => back());
    bindTabNavigation(qs("#mobileAppNavigation"), "[data-dashboard-route]");
    bindTabNavigation(qs("#waterLab .water-lab-tabs"), "[data-water-tab]");
    bindTabNavigation(qs("#summaryViewToggle"), "[data-summary-view]");
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    window.addEventListener("popstate", restoreHistory);
    document.addEventListener("keydown", onNavigationKey);
    for (const type of ["mousedown", "mouseup", "auxclick"]) document.addEventListener(type, onNavigationMouse);
    // Native hosts delegate to the same back controller as the visible Back button.
    // Once mounted, the app owns Back even at its root: never exit by accident.
    // Android Home/recents remain OS-controlled. A pending transition consumes
    // repeated Back input until popstate has restored the destination.
    document.addEventListener("agrinest:native-back", event => {
      event.preventDefault();
      back();
    });
    document.addEventListener("agrinest:native-forward", event => {
      event.preventDefault();
      forward();
    });
    // Observe dynamically mounted bank pickers as well as initial dialogs.
    // Ignore details elements and unrelated attribute changes.
    const observer = new window.MutationObserver(records => {
      if (records.some(record => record.target instanceof window.HTMLDialogElement)) syncDialogHistory();
    });
    observer.observe(document.body, {
      subtree: true, attributes: true, attributeFilter: ["open", "data-navigation-key"],
    });
  }

  return {
    isActive(view) { return currentView === view; },
    mount,
    back,
    refreshLocalized() { updateLiveResult(); },
    show,
    updateLiveResult,
  };
}

