import { translate } from "../i18n/runtime.js";
// Guidance is UI-only; never changes scientific values or permissions.
export function workspaceHelp(anchor, key, locale, { inside = false } = {}) {
  if (!anchor) return;
  const owner = inside ? anchor : anchor.parentElement;
  if (!owner) return;
  let note = Array.from(owner.children).find(node => node.classList.contains("workspace-detail-help"));
  if (!note) {
    note = document.createElement("p");
    note.className = "workspace-detail-help";
    if (inside) anchor.prepend(note); else anchor.after(note);
  }
  const id = "guidance." + key;
  const message = translate(locale, id, {}, { optional: true });
  note.hidden = message === id;
  note.textContent = note.hidden ? "" : message;
}
