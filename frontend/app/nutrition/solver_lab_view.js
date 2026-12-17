import { formatScaleFactor } from "../formatting.js";

// Both laboratory data bridges are locked OFF. No external state, readers or diagnostics.
export function createSolverLabView() {
  function render() {
    for (const name of ["Soil", "Tissue"]) {
      const panel = document.querySelector(`#solver${name}Context`);
      if (panel) panel.hidden = true;
      document.querySelector(`#solver${name}ContextRows`)?.replaceChildren();
    }
  }
  return {
    render,
    reportText: () => "",
    labPayload: () => ({}),
    wueDraft: () => null,
    renderTargetScale(value, down, up, factor) {
      if (value) value.textContent = formatScaleFactor(factor);
      if (down) down.disabled = false;
      if (up) up.disabled = false;
    },
    actions: {},
  };
}
