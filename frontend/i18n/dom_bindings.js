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
      for (const record of records) {
        if (record.type === "attributes") applyElement(record.target);
        else for (const node of record.addedNodes) {
          if (node.nodeType === 1) applyDomTranslations(node);
        }
      }
    });
    observer.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: [...bindings.map(([name]) => name), "data-i18n-count"],
    });
  }

  return { applyDomTranslations, observeTranslations };
}
