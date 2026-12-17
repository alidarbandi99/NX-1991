const assert = require("node:assert/strict");

// Check the rendered cascade, not just the presence of palette definitions.
async function assertScientificDark(page) {
  const actual = await page.evaluate(() => {
    const css = selector => globalThis.getComputedStyle(document.querySelector(selector));
    const water = css('#nutritionOverview [data-nutrition-action="water"]');
    const inactive = css('#mobileAppNavigation .dash-tab:not([aria-current="page"])');
    const panel = css('#nutritionOverview .nutrition-panel');
    const tabs = [...document.querySelectorAll('#mobileAppNavigation .dash-tab')];
    return {
      bg: css("#nutritionOverview").backgroundColor,
      cardShadow: water.boxShadow,
      groupBorder: panel.borderTopColor,
      inactiveBackground: inactive.backgroundColor,
      touch: tabs.every(tab => tab.getBoundingClientRect().height >= 47),
    };
  });
  assert.equal(actual.bg, "rgb(14, 21, 18)");
  assert.equal(actual.cardShadow, "none");
  assert.equal(actual.groupBorder, "rgb(52, 70, 63)");
  assert.equal(actual.inactiveBackground, "rgba(0, 0, 0, 0)");
  assert.ok(actual.touch, "Navigation retains at least a 48px target");
}

module.exports = { assertScientificDark };
