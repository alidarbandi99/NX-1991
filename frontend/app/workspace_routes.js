// Detailed route lists and normalization functions come from registered owners.
export function createDetailRouter(routes) {
  return (view, detail) => {
    const rule = routes[view]?.details;
    if (typeof rule === "function") return rule(detail);
    if (!rule) return null;
    return rule.includes(detail) ? detail : rule.includes("overview") || rule.length > 1 ? "overview" : null;
  };
}

export function navigationTarget(button) {
  const name = button.dataset.dashboardRoute;
  const reports = button.closest("#mobileReports");
  if (name === "home") return ["dashboard"];
  if (name === "profile") return ["settings"];
  if (name === "calculator") return ["fertilizers"];
  if (name === "compare") return ["solver", { anchor: "solver-comparison" }];
  if (name === "search") return ["modules", { scroll: false }];
  if (name === "solver") {
    if (reports) return ["nutrition", { detail: "history" }];
    return [document.documentElement.dataset.uiLayout === "mobile" || button.closest("#mobileModules") ? "nutrition" : "solver"];
  }
  if (name.startsWith("map-")) return ["map", { detail: name }];
  if (name === "climate") {
    const detail = button.dataset.homeClimate || (reports ? "history" : button.matches(".dash-quick-button") ? "context" : null);
    return ["climate", { detail }];
  }
  if (reports && ["soil", "water-lab", "tissue"].includes(name)) return [name, { detail: "history" }];
  if (["alerts", "laboratory", "home-field", "field-log"].includes(name)) return null;
  return [name];
}
