import { createDetailRouter, navigationTarget } from "./workspace_routes.js";
import { syncViewportChrome, syncNativeBars } from "./platform_layout.js";
import { qs, qsa } from "./dom.js";
import { bindTabNavigation } from "./gestures.js";
export function createShellController({ i18n, workspaces, onError = console.error }) {
  function notifyOwners(event, ...args) {
    for (const owner of workspaces) {
      try {
        const result = owner[event]?.(...args);
        if (result?.then) Promise.resolve(result).catch(onError);
      } catch (error) {
        onError(error);
      }
    }
  }
  const routes = Object.create(null);
  let navigationRevision = 0;
  const available = name => Object.prototype.hasOwnProperty.call(routes, name);
  const shell = qs(".app-shell");
  let homeView;
  const appVersion = qs("#appVersion");
  const directory = qs("#workspaceDirectory");
  let currentView, currentAnchor;
  let currentDetail = null;
  let mounted = false;
  let initialHomeTicket = null;
  let pendingHistoryTraversal = false;
  let latestHistoryDepth = 0;
  const queuedNavigation = [];
  const historyKey = "agrinestWorkspace";
  const normalizeDetail = createDetailRouter(routes);
  const openDialog = () => {
    const dialogs = qsa("dialog[open]:not([data-inline-dialog])");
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

  async function restoreHistory(event) {
    pendingHistoryTraversal = false;
    const entry = event.state?.[historyKey];
    try {
      if (!entry || !available(entry.view)) return;
      const dialog = openDialog();
      if (dialog && (dialog.id !== entry.dialog?.id || (dialog.dataset.navigationKey || "") !== entry.dialog.key)) dialog.close();
      const detail = normalizeDetail(entry.view, entry.detail);
      const changed = entry.view !== currentView || entry.anchor !== currentAnchor || detail !== currentDetail;
      if (changed) {
        const shown = await show(entry.view, { anchor: entry.anchor, detail: entry.detail, record: false });
        if (!shown) return;
      }
      // A newer navigation may have won while its controller was loading.
      if (entry.view !== currentView || entry.anchor !== currentAnchor || detail !== currentDetail || ownState()?.depth !== entry.depth) return;
      if (entry.dialog) {
        const target = document.getElementById(entry.dialog.id);
        if (target instanceof window.HTMLDialogElement && !target.open) {
          const replay = new window.CustomEvent("agrinest:dialog-replay", { cancelable: true, detail: entry.dialog.key });
          if (target.dispatchEvent(replay)) target.showModal();
        }
        // A deleted history record must never reopen a stale actionable report.
        if (!target?.open) writeHistory(currentView, currentAnchor, currentDetail, { replace: true });
      }
    } finally {
      if (!pendingHistoryTraversal) for (const navigate of queuedNavigation.splice(0)) navigate();
    }
  }

  let loaderTimer;
  function setWorkspaceLoading(loading) {
    clearTimeout(loaderTimer);
    const status = qs("#appStartup strong");
    if (loading) {
      shell.setAttribute("aria-busy", "true");
      if (status) status.textContent = i18n.t("status.loadingData");
    } else shell.removeAttribute("aria-busy");
    if (!loading) document.documentElement.removeAttribute("data-workspace-loading");
    else loaderTimer = setTimeout(() => {
      if (shell.getAttribute("aria-busy") === "true") document.documentElement.setAttribute("data-workspace-loading", "");
    }, 160);
  }

  function back(fallback = homeView) {
    navigationRevision++;
    setWorkspaceLoading(false);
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
    navigationRevision++;
    setWorkspaceLoading(false);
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


  function setMode(mode) {
    shell.dataset.workspace = mode;
    syncViewportChrome(document,window.getComputedStyle(document.documentElement));
    syncNativeBars();
    directory?.classList.toggle("is-hidden", mode !== "workspace-directory");
    notifyOwners("layout", mode, currentDetail);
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
    if (!document.activeElement?.closest?.("[data-preserve-anchor-focus]")) {
      target.focus({ preventScroll: true });
    }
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
    if (!available(view)) return;
    const alias = routes[view].redirect;
    const nextView = view === "modules" && available("workspace-directory") && !routes[view].owner?.ready
      ? "workspace-directory" : alias?.view ?? view;
    if (!available(nextView)) return;
    if (alias) detail = alias.detail;
    const ticket = ++navigationRevision;
    const owner = routes[nextView].owner;
    if (owner && !owner.ready && (mounted || !owner.prepared)) {
      setWorkspaceLoading(true);
      // Do not change visibility or create history until the real controller
      // is ready. A newer click or Back invalidates this navigation.
      return owner.activate().then(() => {
        if (ticket !== navigationRevision) return false;
        setWorkspaceLoading(false);
        return show(view, { scroll, anchor, detail, record, replace });
      }, error => {
        if (ticket === navigationRevision) setWorkspaceLoading(false);
        onError(error);
        return false;
      });
    }
    setWorkspaceLoading(false);
    const nextAnchor = anchor ?? routes[nextView].anchor;
    const nextDetail = normalizeDetail(nextView, detail);
    const previousView = currentView;
    const changed = nextView !== currentView || nextAnchor !== currentAnchor || nextDetail !== currentDetail;
    function recordNavigation(){
    if (mounted && changed) rememberPosition();
    if (mounted && record && changed) {
      writeHistory(nextView, nextAnchor, nextDetail, { replace: replace || Boolean(ownState()?.dialog) });
    }
    }
    recordNavigation();
    notifyOwners("leave", previousView);
    currentView = nextView;
    currentAnchor = nextAnchor;
    currentDetail = nextDetail;
    function updateChrome() {
    if (backButton) {
      backButton.hidden = nextView === homeView || (nextView === "workspace-directory" && (ownState()?.depth ?? 0) === 0);
      backButton.classList.toggle("is-hidden", backButton.hidden);
    }
    shell.dataset.workspaceDetail = nextDetail || "";
    setMode(routes[nextView].mode);
    qsa("[data-shell-view]").forEach((button) => {
      const active = button.dataset.shellView === nextView;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    if (!mounted || nextView !== previousView || (record && !changed)) {
      notifyOwners("view", nextView, previousView, nextDetail);
    }
    notifyOwners("detail", nextView, nextDetail);
    const tab = routes[nextView].tab ?? "modules";
    for (const button of qsa("#mobileAppNavigation button")) {
      if (button.dataset.navigationTab === tab) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
    }
    updateChrome();
    const savedPosition = !record && changed ? positions.get(positionKey(nextView, nextAnchor, nextDetail)) : null;
    if (savedPosition) {
      restorePosition(savedPosition);
    } else if (scroll && routes[nextView].top) {
      resetScrollPosition();
    } else if (scroll) {
      window.setTimeout(() => {
        if (currentView === nextView && currentAnchor === nextAnchor && currentDetail === nextDetail) {
          scrollToAnchor(nextAnchor, { instant: nextView !== previousView && document.documentElement.dataset.uiLayout === "mobile" });
        }
      }, 0);
    }
    return true;
  }

  function refreshNavigation() {
    if (!Object.keys(routes).length) return;
    for (const node of qsa("[data-workspace-owner]:not([data-owner-declaration])")) {
      if (!available(node.dataset.workspaceOwner)) {
        node.hidden = true;
        node.classList.add("is-hidden");
        node.inert = true;
      }
    }
    for (const button of qsa("[data-route-view], [data-route-owner], [data-shell-view]")) {
      const target = button.dataset.shellView ? [button.dataset.shellView] : navigationTarget(button, homeView);
      if (target ? !available(target[0]) : !available(button.dataset.routeOwner)) {
        button.hidden = true;
        button.setAttribute("aria-disabled", "true");
      }
    }
  }

  function mount({ version = "", deferHome = false } = {}) {
    // The single shell owns history and input once per document. A repeated
    // startup call must not register another handler or reset the user's state.
    if (mounted) return;
    for (const owner of workspaces) {
      for (const [view, [mode, anchor, details, presentation]] of Object.entries(owner.routes)) {
        if (available(view)) throw new Error("Duplicate workspace: " + view);
        routes[view] = { mode, anchor, details, ...presentation, owner };
      }
    }
    // The shell-owned directory is always available, even if a private home
    // needs several seconds for CSS, translations or controller registration.
    const directoryView = "workspace-directory";
    if (directory) {
      if (available(directoryView)) throw new Error("Reserved shell route: " + directoryView);
      const directoryRoute = { mode: directoryView, anchor: directoryView, top: true };
      routes[directoryView] = directoryRoute;
      if (!available("modules")) routes.modules = { ...directoryRoute };
      const list = directory.querySelector("nav");
      for (const [view, route] of Object.entries(routes)) {
        if (!route.label) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "btn btn--outline";
        button.dataset.routeView = view;
        button.dataset.i18n = route.label;
        button.textContent = i18n.t(route.label);
        list.append(button);
      }
    }
    homeView = Object.keys(routes).find(view => routes[view].home) ?? (available("modules") ? "modules" : Object.keys(routes)[0]);
    const initialView = deferHome && directory ? directoryView : homeView;
    currentView = initialView;
    currentAnchor = routes[initialView]?.anchor;
    refreshNavigation();
    document.addEventListener("click", event => {
      const button = event.target.closest("[data-route-view], [data-shell-view], [data-workspace-jump]");
      if (!button || button.hidden || button.disabled || event.defaultPrevented) return;
      if (button.dataset.workspaceJump) {
        const target = document.getElementById(button.dataset.workspaceJump);
        if (!target) return;
        const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
        if (target instanceof window.HTMLDetailsElement) target.open = true;
        if (!target.matches("button, input, select, textarea, a[href]")) target.tabIndex = -1;
        target.scrollIntoView({ behavior, block: "center" });
        target.focus({ preventScroll: true });
        return;
      }
      const target = button.dataset.routeView ? navigationTarget(button, homeView) : [button.dataset.shellView];
      if (target && available(target[0])) show(...target);
    });
    document.addEventListener("keydown", event => {
      if ((event.key === "Enter" || event.key === " ") && event.target.matches('[role="button"]:is([data-route-view], [data-route-owner])')) {
        event.preventDefault(); event.target.click();
      }
    });
    if (appVersion) appVersion.textContent = version ? `v${version}` : "";
    if (initialView) {
      show(initialView, { scroll: false, record: false });
      writeHistory(initialView, currentAnchor, null, { replace: true, reset: true });
    }
    mounted = true;
    if (deferHome && directory && homeView !== initialView) initialHomeTicket = navigationRevision;
    backButton?.addEventListener("click", () => back());
    bindTabNavigation(qs("#mobileAppNavigation"), "[data-route-view]");
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    window.addEventListener("popstate", event => { void restoreHistory(event).catch(onError); });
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
    refreshNavigation,
    // Only while no newer navigation owns the loading state.
    setInitialHomeLoading(loading) {
      if (initialHomeTicket !== null && navigationRevision === initialHomeTicket) setWorkspaceLoading(loading);
    },
    showInitialHome() {
      if (initialHomeTicket === null || navigationRevision !== initialHomeTicket) return false;
      initialHomeTicket = null;
      return show(homeView, { scroll: false, replace: true });
    },
    setVersion(version) { if (appVersion) appVersion.textContent = version ? `v${version}` : ""; },
    back,
    available,
    show,
  };
}

