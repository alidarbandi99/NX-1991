async function assertThemePalette(page, theme, expected) {
  const [legacy, applied] = await page.evaluate(name => {
    const sheet = document.querySelector('link[href*="styles/themes.css"]').sheet;
    const rule = [...sheet.cssRules].find(r=>r.selectorText === '.app-body[data-theme="'+name+'"]');
    const live = globalThis.getComputedStyle(document.body);
    const tokens = {panel:"surface",text:"text",solver:"violet"};
    const values = Object.fromEntries(Object.keys(tokens).map(key => {
      const declaration = rule.style.getPropertyValue("--app-" + key).trim();
      const swatch = /^var\((--ag-swatch-[a-z0-9-]+)\)$/.exec(declaration);
      if (!swatch) throw new Error(name + " missing palette binding for " + key);
      return [key, live.getPropertyValue(swatch[1]).trim()];
    }));
    const matches = Object.entries(tokens).every(([key,token])=>{
      const value = live.getPropertyValue("--ag-"+token).trim();
      return value && live.getPropertyValue("--app-"+key).trim() === value;
    });
    return [values, matches];
  }, theme);
  if (Object.entries(expected).some(([key,value])=>legacy[key] !== value)) throw new Error(theme+" theme definition changed");
  if (!applied) throw new Error(theme+" did not inherit the Agrinest screen palette");
}

module.exports = { assertThemePalette };
