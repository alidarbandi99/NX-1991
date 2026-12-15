// Temporarily move live controls without cloning inputs or losing their listeners.
export function createPanelContent(body) {
  const cleanup = [];
  const moved = new Map();
  function transfer(element, destination = body) {
    if (!element || moved.has(element)) return;
    const placeholder = document.createComment("original position");
    const hidden = element.classList.contains("is-hidden");
    element.before(placeholder);
    element.classList.remove("is-hidden");
    destination.append(element);
    moved.set(element, { placeholder, hidden });
  }
  function restore() {
    for (const reset of cleanup.splice(0).reverse()) reset();
    for (const [element, { placeholder, hidden }] of [...moved].reverse()) {
      placeholder.replaceWith(element);
      if (hidden) element.classList.add("is-hidden");
    }
    moved.clear();
    body.replaceChildren();
  }
  return { transfer, restore, cleanup };
}

export function bindPanelKeyboard(panel, close) {
  panel.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.target.closest("dialog[open]")) return;
    if (event.key === "Escape" && !event.repeat) { event.preventDefault(); close(); }
    if (event.key === "Tab" && panel.getAttribute("aria-modal")==="true") {
      const focusable=[...panel.querySelectorAll("button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex='0']")].filter(el=>el.getClientRects().length&&!el.closest("[hidden]"));
      if (!focusable.length) return;
      if (event.shiftKey && (document.activeElement===focusable[0] || !focusable.includes(document.activeElement))) { event.preventDefault(); focusable.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement===focusable.at(-1)) { event.preventDefault(); focusable[0].focus(); }
    }
  });
}
