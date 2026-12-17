const assert = require("node:assert/strict");

async function assertIndustrialPalette(page) {
  const palette = await page.locator("#stockSolutionPanel").evaluate(node => {
    const read=el=>globalThis.getComputedStyle(el);
    const probe=document.createElement("span");
    probe.style.color="var(--ag-background)";
    node.append(probe);
    const expected=read(probe).color;
    probe.remove();
    return {expected,background:read(node).backgroundColor,direction:read(node).direction,
      stopDisabled:node.querySelector("#industrialStopDock button").disabled};
  });
  assert.equal(palette.background,palette.expected);
  assert.equal(palette.direction,"ltr");
  assert.equal(palette.stopDisabled,true);
}

module.exports = { assertIndustrialPalette };
