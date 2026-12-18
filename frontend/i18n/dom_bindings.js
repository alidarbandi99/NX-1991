// Explicit text slots allow mixed text/SVG markup to keep its original node geometry.
// Keys are static application identifiers; translations are written only as textContent.
export function messageTextSlot(key) {
  return "{{i18n:" + String(key).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + "}}";
}

export function bindMessageTextSlots(root, translateMessage) {
  const pattern = /\{\{i18n:([^{}]+)\}\}/g;
  const slots = [];
  const walker = root.ownerDocument.createTreeWalker(root, 4); // NodeFilter.SHOW_TEXT
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const template = node.textContent;
    if (template.includes("{{i18n:") && [...template.matchAll(pattern)].length) slots.push([node, template]);
  }
  return () => {
    for (const [node, template] of slots) {
      node.textContent = template.replace(pattern, (_, key) => translateMessage(key));
    }
  };
}

export function createTranslationBindings(t) {
  const bindings = [
    ["data-i18n", null],
    ["data-i18n-placeholder", "placeholder"],
    ["data-i18n-aria-label", "aria-label"],
    ["data-i18n-title", "title"],
  ];
  const bindingSelector = bindings.map(([name]) => "[" + name + "]").join(",");

  function applyElement(element) {
    const params = element.dataset.i18nCount ? { count: element.dataset.i18nCount } : {};
    for (const [source, target] of bindings) {
      const key = element.getAttribute(source);
      if (!key) continue;
      const value = t(key, params);
      if (target === null) {
        // Text bindings belong on leaf captions, never containers with form controls.
        if (element.childElementCount === 0 && element.textContent !== value) element.textContent = value;
      } else if (element.getAttribute(target) !== value) {
        element.setAttribute(target, value);
      }
    }
  }

  function applyDomTranslations(root = document) {
    if (root.matches?.(bindingSelector)) applyElement(root);
    root.querySelectorAll(bindingSelector).forEach(applyElement);
  }

  // Observe explicit translation bindings on newly created UI elements.
  // Never rewrite arbitrary text, input values, identifiers or API data.
  function observeTranslations() {
    if (!globalThis.MutationObserver || typeof document === "undefined") return;
    const observer = new globalThis.MutationObserver(records => {
      const roots = new Set(), changed = new Set();
      for (const record of records) {
        if (record.type === "attributes") changed.add(record.target);
        else for (const node of record.addedNodes) {
          if (node.nodeType === 1 && node.isConnected) roots.add(node);
        }
      }
      // A bulk owner mount may report nested additions in one batch.
      // Translate a subtree once, not again for every descendant record.
      for (const root of roots) {
        let covered = false;
        for (let parent = root.parentElement; parent; parent = parent.parentElement) {
          if (roots.has(parent)) { covered = true; break; }
        }
        if (!covered) applyDomTranslations(root);
      }
      for (const element of changed) {
        if (!element.isConnected) continue;
        let covered = roots.has(element);
        for (let parent = element.parentElement; !covered && parent; parent = parent.parentElement) covered = roots.has(parent);
        if (!covered) applyElement(element);
      }
    });
    observer.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: [...bindings.map(([name]) => name), "data-i18n-count"],
    });
  }

  return { applyDomTranslations, observeTranslations };
}
