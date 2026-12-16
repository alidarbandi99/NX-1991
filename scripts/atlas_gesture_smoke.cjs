const assert = require("node:assert/strict");
const { URL } = require("node:url");

// Exercise real browser touch input with a test-only raster fixture.
// No imagery is fetched from a provider or included in the product.
async function assertAtlasGesturesAndRefresh(page) {
  const home = page.locator("#homeDashboard");
  const mapTab = page.locator('#mobileAppNavigation [data-dashboard-route="map"]');
  const homeTab = page.locator('#mobileAppNavigation [data-dashboard-route="home"]');
  const selectedBefore = await page.locator("#atlasRecords").inputValue();
  // A write in a separate document does not notify the open dashboard.
  const archiveWriter = await page.context().newPage();
  const fixture = await (async () => {
    try {
      await archiveWriter.goto(new URL("/app/atlas/land_store.js", page.url()).href);
      return await archiveWriter.evaluate(async () => {
        const { listReports, saveReport } = await import("/app/atlas/land_store.js");
        const { worldURL } = await import("/app/atlas/land_layers.js");
        const base = (await listReports()).find(row => row.field.name === "Atlas regression field");
        if (!base) throw new Error("Missing stored atlas field for gesture test");
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 128;
        const context = canvas.getContext("2d");
        context.fillStyle = "#d5e0bb";
        context.fillRect(0,0,128,128);
        context.fillStyle = "#597644";
        context.fillRect(12,12,104,104);
        const id = "test_atlas_gesture_" + Date.now();
        const box = base.field.box;
        const name = "Test-only atlas gesture fixture";
        await saveReport({ id, saved: new Date().toISOString(), field: {...base.field,field_id: globalThis.crypto.randomUUID(),name},
          data: {kind:"worldcover",box,year:"2021",layer:"map",source:worldURL(box,"2021","map"),
            retrieved:new Date().toISOString(),resolution_m:10,image:canvas.toDataURL("image/png")} });
        return {id,name};
      });
    } finally {
      await archiveWriter.close();
    }
  })();
  const touch = await page.context().newCDPSession(page);
  try {
    assert.equal(await page.locator('#atlasRecords option[value="'+fixture.id+'"]').count(), 0);
    await touch.send("Emulation.setTouchEmulationEnabled", {enabled:true,maxTouchPoints:2});
    const brand = page.locator("#mobileSharedHeader .dash-brand small");
    await brand.scrollIntoViewIfNeeded();
    const b = await brand.boundingBox();
    const x = b.x + b.width / 2, y = b.y + b.height / 2;
    await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
    await touch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y+24}]});
    await touch.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y+80}]});
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await page.locator('#atlasRecords option[value="'+fixture.id+'"]').waitFor({state:"attached"});
    assert.equal(await home.isVisible(),true);
    assert.equal(await page.locator("#atlasRecords").inputValue(),selectedBefore,"Pull refresh changed the selected field");
    await mapTab.click();
    await page.locator("#atlasRecords").selectOption(fixture.id);
    await page.waitForFunction(() => document.querySelector("#atlasMapFrame").dataset.mapKind === "field"
      && document.querySelector("#atlasMapImage").naturalWidth > 0);
    const viewport = page.locator("#atlasViewport");
    await viewport.scrollIntoViewIfNeeded();
    const rect = await viewport.boundingBox();
    const cx=rect.x+rect.width/2,cy=rect.y+rect.height/2;
    const gesture = (type,touchPoints) => touch.send("Input.dispatchTouchEvent",{type,touchPoints});
    await gesture("touchStart",[{x:cx-20,y:cy,id:1},{x:cx+20,y:cy,id:2}]);
    await gesture("touchMove",[{x:cx-45,y:cy,id:1},{x:cx+45,y:cy,id:2}]);
    await gesture("touchEnd",[]);
    assert.ok(parseFloat(await page.locator("#atlasMapImage").evaluate(el=>el.style.width)) > 100,"Map pinch did not zoom");
    const before = await viewport.evaluate(el=>[el.scrollLeft,el.scrollTop]);
    await gesture("touchStart",[{x:cx,y:cy,id:1}]);
    await gesture("touchMove",[{x:cx-35,y:cy-25,id:1}]);
    await gesture("touchEnd",[]);
    assert.notDeepEqual(await viewport.evaluate(el=>[el.scrollLeft,el.scrollTop]),before,"Map pan did not move");
    await gesture("touchStart",[{x:cx,y:cy,id:1}]);
    await page.locator("#landAssessmentDialog[open]").waitFor({timeout:5000});
    await gesture("touchEnd",[]);
    await page.waitForFunction(name=>document.querySelector("#landName").value===name,fixture.name);
    await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
    await page.waitForFunction(()=>!document.querySelector("#landAssessmentDialog").open);
    await page.locator("#atlasRecenter").click();
    assert.equal(await page.locator("#atlasMapImage").evaluate(el=>el.style.width),"100%");
  } finally {
    await touch.send("Input.dispatchTouchEvent",{type:"touchCancel",touchPoints:[]}).catch(()=>{});
    await touch.send("Emulation.setTouchEmulationEnabled",{enabled:false});
    await touch.detach();
    await page.evaluate(async id=>{
      const {deleteReport}=await import("/app/atlas/land_store.js");
      await deleteReport(id);
    },fixture.id);
    await page.locator('#atlasRecords option[value="'+fixture.id+'"]').waitFor({state:"detached"});
  }
  await homeTab.click();
  await home.waitFor();
}

async function assertAtlasSoilLink(page) {
  const tabs = page.locator("#mobileAppNavigation");
  await page.locator('#mobileAtlas [data-dashboard-route="soil"]').click();
  await page.locator('#soilTestDialog .sl-tabs [data-sl-go="analysis"]').click();
  const field = page.locator("#soilAtlasField option").filter({ hasText: "Atlas regression field" });
  await field.waitFor({ state: "attached" });
  const id = await field.getAttribute("value");
  await page.waitForFunction(value => document.querySelector("#soilAtlasField").value === value, id);
  await page.locator("#soilMeasurementGroup").selectOption("all");
  await page.locator("#soilAdvancedEntry").check();
  await page.locator("#soilDepthStart").fill("0");
  await page.locator("#soilDepthEnd").fill("30");
  await page.locator("#soilRootDepth").fill("20");
  await page.locator('#soilMeasurements input[aria-label="penetration_resistance"]').fill("2.2");
  await page.locator('#soilMeasurements tr:has(input[aria-label="penetration_resistance"]) select').selectOption("cone_penetrometer_field_capacity");
  await page.locator("#soilCalculate").click();
  await page.locator("#soilReportDownload:not([disabled])").waitFor();
  assert.match(await page.locator("#soilResult .soil-doc-meta").innerText(), /20 cm/);
  assert.match(await page.locator("#soilResult .soil-doc-meta").innerText(), /0–30/);
  assert.match(await page.locator('#soilResult tr[data-element="penetration_resistance"]').innerText(), /2\.2 MPa/);
  await page.locator("#soilSampleName").fill("Atlas soil regression");
  await page.locator("#soilSampleSave").click();
  await tabs.locator('[data-dashboard-route="map"]').click();
  await page.locator("#atlasRecords").selectOption(id);
  assert.match(await page.locator("#atlasSoilHistory").innerText(), /Atlas soil regression/);
  await tabs.locator('[data-dashboard-route="home"]').click();
}

async function assertAtlasMapWithoutField(page) {
  await page.locator("#atlasZoomIn").click();
  await page.locator(".atlas-location-tiles").waitFor();
  const preview = page.locator(".atlas-location-picker");
  assert.equal(await page.locator("#mobileAtlas button[data-atlas-layer]").count(),4);
  assert.equal(await preview.locator("button[data-preview-layer]").count(),0);
  assert.equal(await preview.getAttribute("data-preview-layer"),"tcc");
  for (const [key,source] of [["fcc","esa-worldcover-s2rgbnir-10m-2021-v2_fcc"],["map","esa-worldcover-map-10m-2021-v2_map"],["road","tile.openstreetmap.org"],["tcc","esa-worldcover-s2rgbnir-10m-2021-v2_tcc"]]) {
    await page.locator(`#mobileAtlas button[data-atlas-layer="${key}"]`).click();
    assert.equal(await preview.getAttribute("data-preview-layer"),key);
    await page.waitForFunction(value=>[...document.querySelectorAll(".atlas-location-tiles img")].some(img=>img.src.includes(value)),source);
  }
  const geometry = await preview.evaluate(p=>{const frame=p.parentElement.getBoundingClientRect(), actions=p.querySelector(".atlas-location-actions").getBoundingClientRect();return {height:frame.height,actionBottom:actions.bottom,frameBottom:frame.bottom};});
  assert.ok(geometry.height<=351 && geometry.actionBottom<=geometry.frameBottom+1,JSON.stringify(geometry));
  await page.locator(".atlas-location-actions [data-atlas-picker-close]").click();
  await preview.waitFor({state:"hidden"});
  assert.equal(await page.locator(".atlas-location-tiles").isVisible(), false);
  await page.locator('#mobileAtlas [data-atlas-layer="map"]').click();
  const map = page.locator(".atlas-location-tiles");
  await map.waitFor();
  assert.equal(await page.locator("#landAssessmentDialog").isVisible(), false);
  assert.equal(await page.locator(".atlas-location-actions button").first().isEnabled(), true);
  // Use actual map dimensions: fixed pixel offsets can land on the action
  // bar when the viewport is short. Preserve genuine pointer interactions.
  async function pickAt(x, y) {
    await map.scrollIntoViewIfNeeded();
    const size = await map.boundingBox();
    assert.ok(size && size.width >= 30 && size.height >= 30, "Map must expose a usable selection surface");
    await map.click({position:{x:Math.round(size.width*x),y:Math.round(size.height*y)}});
  }
  for (let i = 0; i < 3; i++) await pickAt(.5,.4);
  assert.ok(Number(await preview.getAttribute("data-zoom-level")) >= 12);
  await pickAt(.3,.25);
  await pickAt(.65,.65);
  const confirm = page.locator(".atlas-location-actions [data-atlas-picker-confirm]");
  assert.equal(await confirm.isEnabled(),true);
  await confirm.click();
  await page.locator("#landAssessmentDialog[open]").waitFor();
  assert.equal(await page.locator("#landAssessmentDialog").evaluate(el => el.matches(":modal")), false);
  assert.equal(await page.locator("#atlasMapFrame").isVisible(), false);
  assert.equal(await page.locator("#mobileAppNavigation").isVisible(), true);
  await page.waitForFunction(() => document.activeElement?.id === "landName");
  assert.ok(Number(await page.locator("#landEast").inputValue()) > Number(await page.locator("#landWest").inputValue()));
  assert.ok(Number(await page.locator("#landNorth").inputValue()) > Number(await page.locator("#landSouth").inputValue()));
  assert.equal(await page.locator("#landLayer").inputValue(), "map");
  await page.keyboard.press("Escape");
  await page.locator("#landAssessmentDialog").waitFor({ state: "hidden" });
  await page.waitForFunction(() => !globalThis.history.state?.agrinestWorkspace?.dialog);
}

module.exports = { assertAtlasGesturesAndRefresh, assertAtlasSoilLink, assertAtlasMapWithoutField };
