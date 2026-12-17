// Detailed route lists and normalization functions come from registered owners.
export function createDetailRouter(routes) {
  return (view, detail) => {
    const rule = routes[view]?.details;
    if (typeof rule === "function") return rule(detail);
    if (!rule) return null;
    return rule.includes(detail) ? detail : rule.includes("overview") || rule.length > 1 ? "overview" : null;
  };
}

export function navigationTarget(button, homeView) {
  const descriptor = button.dataset;
  const mobile = document.documentElement.dataset.uiLayout === "mobile";
  const name = (mobile && descriptor.routeMobile) || descriptor.routeView;
  if (!name) return null;
  const view = name === "@home" ? homeView : name;
  return view ? [view, {
    detail: descriptor.routeDetail,
    anchor: descriptor.routeAnchor,
    scroll: descriptor.routeScroll !== "false",
  }] : null;
}
