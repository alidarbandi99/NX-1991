const assert = require("node:assert/strict");

async function configureTwelveTankVolume(page) {
  // The loaded recipe may restore a previous stock size; explicitly set this scenario's shared volume.
  await page.locator("#stockIndependent").uncheck();
  await page.locator("#stockVolume").fill("1000");
  assert.equal(await page.locator("#stockVolume").inputValue(), "1000");
  assert.equal(await page.locator("#stockTankCount").inputValue(), "12");
  assert.deepEqual(await page.locator("#stockTankCount option").evaluateAll((options) =>
    options.filter(option => !option.disabled && !option.hidden).map(option => Number(option.value))), Array.from({ length: 10 }, (_, i) => i + 3));
  const legacyTwo=await page.locator('#stockTankCount option[value="2"]').evaluate(option=>({disabled:option.disabled,hidden:option.hidden}));
  assert.deepEqual(legacyTwo,{disabled:true,hidden:true},"legacy two-tank option must not be selectable for new multi-tank layouts");
}

module.exports = { configureTwelveTankVolume };
