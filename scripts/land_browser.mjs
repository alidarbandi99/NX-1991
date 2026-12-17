import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1366,height:900},acceptDownloads:true});
const page=await context.newPage();
page.on("dialog",dialog=>dialog.accept());
page.on("pageerror",error=>console.error("Browser page error:",error.message));
page.on("requestfailed",request=>console.error("Request failed:",new URL(request.url()).hostname,request.failure()?.errorText));
try{
  const token=process.env.HORTICALC_SESSION_TOKEN;
  assert.ok(token,"Local acceptance session token is required");
  const url=new URL("http://127.0.0.1:8765/");
  url.searchParams.set("session",token);
  await page.goto(url.href,{waitUntil:"load"});
  await page.waitForFunction(()=>document.querySelector("#apiStatus").dataset.state==="ready",null,{timeout:120000});
  await page.locator('#homeDashboard .home-v7-rail [data-dashboard-route="settings"]').click();
  await page.locator('#settingsOverview [data-open="language"]').click();
  await page.locator("#mobileSettings #languageSelect").selectOption("fa");
  await page.waitForFunction(()=>document.documentElement.lang==="fa" && document.documentElement.dir==="rtl");
  await page.locator("#workspaceBack").click();
  await page.locator('#homeDashboard .home-v7-rail [data-dashboard-route="map"]').click();
  const atlas = page.locator("#mobileAtlas");
  await atlas.waitFor();
  assert.equal(await page.locator("#landAssessmentDialog").isVisible(), false);
  const dashboardButtons=atlas.locator("button[data-atlas-target],button[data-atlas-layer],button[data-atlas-index],.mobile-atlas-map-tools button,.atlas-science-links button");
  assert.equal(await dashboardButtons.count(),33,"All 33 dedicated Atlas dashboard buttons must exist");
  // Verify real mobile viewport and shared chrome at actual phone dimensions.
  await page.setViewportSize({width:412,height:915});
  await page.waitForFunction(()=>document.documentElement.dataset.uiLayout==="mobile");
  await page.evaluate(()=>{document.documentElement.style.setProperty("--safe-area-inset-top","28px");document.documentElement.style.setProperty("--safe-area-inset-bottom","48px");});
  const chrome=await page.evaluate(()=>{const top=document.querySelector("#mobileSharedHeader").getBoundingClientRect(),bottom=document.querySelector("#mobileAppNavigation").getBoundingClientRect(),root=document.documentElement;return {top:top.top,bottom:bottom.bottom,inner:window.innerHeight,bg:getComputedStyle(root).backgroundColor,scheme:document.querySelector('meta[name="theme-color"]').content,dir:getComputedStyle(document.querySelector("#mobileAtlas")).direction};});
  assert.ok(chrome.top>=27&&chrome.inner-chrome.bottom>=47,JSON.stringify(chrome));
  assert.equal(chrome.bg,"rgb(14, 21, 18)");assert.equal(chrome.scheme,"#0E1512");assert.equal(chrome.dir,"ltr");
  await page.screenshot({path:"atlas-actual-mobile-01.png"});
  await page.locator(".app-shell[data-workspace=map]").evaluate(el=>el.scrollTop=el.scrollHeight);
  await page.screenshot({path:"atlas-actual-mobile-02.png"});
  await page.locator(".app-shell[data-workspace=map]").evaluate(el=>el.scrollTop=0);
  await page.evaluate(()=>{document.documentElement.style.removeProperty("--safe-area-inset-top");document.documentElement.style.removeProperty("--safe-area-inset-bottom");});
  await page.setViewportSize({width:1366,height:900});
  // Real OSM tile delivery and coordinate selection, with test-only browser GPS coordinates.
  await context.grantPermissions(["geolocation"], {origin:url.origin});
  await context.setGeolocation({latitude:27.2,longitude:57.1});
  await page.locator("#atlasZoomIn").click();
  const baseMap=page.locator(".atlas-location-tiles");
  await baseMap.waitFor();
  await page.locator(".atlas-location-actions button").nth(2).click();
  const preview=page.locator(".atlas-location-picker");
  await page.waitForFunction(()=>document.querySelector(".atlas-location-picker").dataset.zoomLevel==="17",null,{timeout:15000});
  for(const key of ["tcc","map","fcc","road","tcc"]){
    await atlas.locator('button[data-atlas-layer="'+key+'"]').click();
    await page.waitForFunction(layer=>document.querySelector(".atlas-location-picker").dataset.previewLayer===layer &&
      [...document.querySelectorAll(".atlas-location-tiles img")].some(img=>img.complete&&img.naturalWidth>0 &&
      (layer==="road"?img.src.includes("tile.openstreetmap.org"):new URL(img.src).searchParams.get("LAYERS")?.endsWith("_"+layer))),key,{timeout:45000});
  }
  for(const width of [320,390,430]){
    await page.setViewportSize({width,height:844});
    const layout=await preview.evaluate(p=>{const f=p.parentElement.getBoundingClientRect(),a=p.querySelector(".atlas-location-actions").getBoundingClientRect();return {w:f.width,h:f.height,scroll:p.scrollWidth,client:p.clientWidth,bottom:a.bottom,limit:f.bottom};});
    assert.ok(layout.w<=width&&layout.h<=351&&layout.scroll<=layout.client+2&&layout.bottom<=layout.limit+1,JSON.stringify(layout));
  }
  await page.setViewportSize({width:1366,height:900});
  const baseRect=await baseMap.boundingBox();
  await baseMap.click({position:{x:baseRect.width*.35,y:baseRect.height*.35}});
  await baseMap.click({position:{x:baseRect.width*.65,y:baseRect.height*.65}});
  await page.locator(".atlas-location-actions button").nth(3).click();
  await page.locator("#landAssessmentDialog[open]").waitFor();
  assert.equal(await page.locator("#landAssessmentDialog").evaluate(el=>el.matches(":modal")),false);
  assert.ok(Math.abs(Number(await page.locator("#landLon").inputValue())-57.1)<.01);
  assert.ok(Number(await page.locator("#landEast").inputValue())>Number(await page.locator("#landWest").inputValue()));
  await page.locator("#landName").fill("Atlas OSM test field");
  await page.setViewportSize({width:412,height:915});
  await page.locator("#landCrop").click();
  const cropDialog=page.locator(".atlas-compact-dialog[open]");await cropDialog.waitFor();
  assert.ok(await cropDialog.locator("[data-atlas-choice]").count()>20);
  await cropDialog.locator('[data-atlas-choice="wheat"]').click();
  assert.ok((await page.locator("#landCrop").inputValue()).trim());
  await page.locator("#landRadius").click();
  const compact=page.locator(".atlas-compact-dialog[open]");await compact.waitFor();
  await compact.locator("input").fill("500");await compact.locator("button[type=submit]").click();
  assert.equal(await page.locator("#landRadius").inputValue(),"500");
  await page.locator("#landLon").click();await compact.waitFor();
  assert.equal(await compact.locator("input").count(),2);
  await page.screenshot({path:"atlas-actual-mobile-03-numeric.png"});
  const oldLon=await page.locator("#landLon").inputValue(),oldLat=await page.locator("#landLat").inputValue();
  await compact.locator("input").first().fill("181");await compact.locator("button[type=submit]").click();
  assert.equal(await compact.isVisible(),true,"Invalid pair must not commit");
  assert.equal(await page.locator("#landLon").inputValue(),oldLon);
  await compact.locator("input").first().fill(oldLon);await compact.locator("input").nth(1).fill(oldLat);
  await compact.locator("button[type=submit]").click();await compact.waitFor({state:"hidden"});
  assert.equal(Number(await page.locator("#landLat").inputValue()),Number(oldLat));
  await page.locator("#landUse").click();await compact.waitFor();
  await page.screenshot({path:"atlas-actual-mobile-04-bank.png"});
  await compact.locator(".atlas-bank-list button").filter({hasText:"فضای باز"}).click();
  assert.equal(await page.locator("#landUse").inputValue(),"open");
  await page.setViewportSize({width:1366,height:900});
  await page.locator("#landSaveField").click();
  await page.locator("#atlasRecords option").filter({hasText:"Atlas OSM test field"}).waitFor({state:"attached"});
  const savedRectangle=await page.evaluate(async()=>{const {listReports}=await import("/app/atlas/land_store.js");return (await listReports()).find(r=>r.field.name==="Atlas OSM test field")?.field;});
  assert.ok(savedRectangle?.field_id,"A new rectangular field must have a stable identity just like a polygon");
  await page.locator("#atlasMapFrame").waitFor();
  // Direct dashboard controls, including the three scientific layers and map positioning.
  await page.locator("#atlasRecenter").click();await preview.waitFor();
  const beforeZoom=Number(await preview.getAttribute("data-zoom-level"));
  await page.keyboard.press("Escape");await preview.waitFor({state:"hidden"});
  await page.locator("#atlasZoomOut").click();await preview.waitFor();
  assert.equal(Number(await preview.getAttribute("data-zoom-level")),Math.max(1,beforeZoom-1));
  await page.keyboard.press("Escape");await preview.waitFor({state:"hidden"});
  for(const layer of ["tcc","map","fcc"]){
    await atlas.locator(`[data-atlas-layer="${layer}"]`).click();
    await preview.waitFor();
    assert.equal(await preview.getAttribute("data-preview-layer"),layer);
    assert.equal(await preview.locator("[data-atlas-save-layer]").isVisible(),true);
    await preview.locator("[data-atlas-picker-close]").click();
    await atlas.locator('[data-atlas-target="layers"]').click();
    await compact.locator(`[data-atlas-choice="${layer}"]`).click();
    await page.locator("#landLayer").waitFor();
    await page.waitForFunction(value=>document.querySelector("#landLayer").value===value,layer);
    await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  }
  await atlas.locator('[data-atlas-layer="tcc"]').click();
  await preview.locator("[data-atlas-save-layer]").click();
  await page.waitForFunction(async()=>{
    const {listReports}=await import("/app/atlas/land_store.js");
    return (await listReports()).some(r=>r.field.name==="Atlas OSM test field" && r.data?.layer==="tcc" && r.data.image.startsWith("data:image/png;base64,"));
  },null,{timeout:60000});
  await preview.locator("[data-atlas-picker-close]").click();
  await page.waitForFunction(()=>document.querySelector("#atlasMapImage").naturalWidth>0);
  console.log("ATLAS DIRECT LAYERS, OFFLINE FIELD IMAGE, RECENTER AND ZOOM OUT PASS");
  // Exercise the dashboard road layer, not just its preview-layer counterpart.
  await atlas.locator('[data-atlas-layer="road"]').click();
  await preview.waitFor();
  assert.equal(await preview.getAttribute("data-preview-layer"),"road");
  await page.keyboard.press("Escape");
  await preview.waitFor({state:"hidden"});
  assert.equal(await atlas.locator('[data-atlas-target="details"]').isEnabled(),true,"Road view must retain the selected field controls");
  await page.locator("#atlasHD").click();
  await preview.waitFor();
  assert.equal(await preview.locator(".atlas-location-actions button").nth(3).isVisible(),false,"HD is read-only");
  await page.keyboard.press("Escape");
  await preview.waitFor({state:"hidden"});
  await page.locator("#atlasExpand").click();
  assert.equal(await page.locator("#atlasMapFrame").evaluate(el=>el.classList.contains("atlas-expanded")),true);
  await page.keyboard.press("Escape");
  await preview.waitFor({state:"hidden"});
  assert.equal(await page.locator("#atlasExpand").getAttribute("aria-pressed"),"false");
  console.log("ATLAS ROAD, HD AND EXPAND CONTROL PASS");
  assert.equal(await atlas.locator('[data-atlas-target="details"]').count(),1,"One edit entry only");
  assert.equal(await atlas.locator('[data-atlas-target="archive"]').count(),1,"One archive entry only");
  for(const [target,visible] of [["details","#landName"],["archive","#landRecords"],["history","#landRecords"],["analyze","#landAnalyzeAll"],["advanced","#landAnalyzeAll"],["scenes","#landStart"],["trend","#landOutput"]]){
    await atlas.locator(`[data-atlas-target="${target}"]`).click();
    await page.locator(visible).waitFor({state:"visible"});
    await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
    await page.locator("#atlasMapFrame").waitFor();
    console.log("ATLAS CONTROL ROUTE PASS",target);
  }
  // Direct source banks: first click opens the actual choices, with no intermediate page.
  await atlas.locator('[data-atlas-target="soil"]').click();
  await compact.waitFor();
  assert.equal(await compact.locator("[data-atlas-choice]").count(),10);
  await compact.locator('[data-atlas-choice="soc"]').click();
  await page.locator("#landProperty").waitFor();
  await page.waitForFunction(()=>document.querySelector("#landProperty").value==="soc");
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  await atlas.locator('[data-atlas-target="layers"]').click();
  await compact.waitFor();
  assert.equal(await compact.locator("[data-atlas-choice]").count(),6);
  await compact.locator('[data-atlas-choice="swir"]').click();
  await page.locator("#landLayer").waitFor();
  await page.waitForFunction(()=>document.querySelector("#landLayer").value==="swir");
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  console.log("ATLAS DIRECT SOIL AND LAYER BANKS PASS");
  for(const key of ["ndvi","ndmi","ndwi","ndre"]){
    await atlas.locator(`[data-atlas-index="${key}"]`).click();
    await page.locator("#landAnalyzeAll").waitFor();
    await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
    await page.locator("#atlasMapFrame").waitFor();
  }
  await atlas.locator('[data-atlas-target="report"]').click();
  await page.locator("#landAssessmentDialog[open]").waitFor();
  await page.locator("#landOutput").filter({hasText:"Atlas OSM test field"}).waitFor();
  assert.equal(await page.locator("#landRecords").isVisible(),false);
  await page.locator("#landExport").waitFor();
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  await page.locator("#atlasMapFrame").waitFor();
  // The new boundary editor and dossier are exercised through actual controls.
  await atlas.locator('[data-atlas-target="boundary"]').click();
  await baseMap.waitFor();
  const polygonRect=await baseMap.boundingBox();
  for(const [x,y] of [[.35,.35],[.65,.35],[.48,.65]])await baseMap.click({position:{x:polygonRect.width*x,y:polygonRect.height*y}});
  await page.locator(".atlas-location-actions button").nth(3).click();
  await page.locator("#landAssessmentDialog[open]").waitFor();
  await page.locator("#landName").fill("Atlas polygon test field");
  await page.locator("#landSaveField").click();
  await page.locator("#atlasMapFrame").waitFor();
  const savedPolygon=await page.evaluate(async()=>{
    const {listReports}=await import("/app/atlas/land_store.js");return (await listReports()).find(r=>r.field.name==="Atlas polygon test field")?.field;
  });
  assert.equal(savedPolygon?.polygon?.length,3);assert.ok(savedPolygon.field_id&&savedPolygon.area_ha>0);
  for(const target of ["compare","dossier"]){
    await atlas.locator(`[data-atlas-target="${target}"]`).click();
    await page.locator("#landAssessmentDialog[open]").waitFor();
    await page.locator("#landOutput").filter({hasText:target==="compare"?"مقایسه زمانی":"پرونده علمی زمین"}).waitFor();
    await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
    await page.locator("#atlasMapFrame").waitFor();
  }
  console.log("ATLAS POLYGON, COMPARISON AND DOSSIER ROUTES PASS");
  await atlas.locator('[data-atlas-target="add"]').click();
  await page.locator("#landAssessmentDialog").waitFor();
  for(const [id,value] of Object.entries({landName:"قطعه فلفل آزمون",landCrop:"فلفل",landWest:"۵۷٫۱",landSouth:"۲۷٫۲",landEast:"۵۷٫۱۱",landNorth:"۲۷٫۲۱"})){
    await page.locator("#"+id).fill(value);
  }
  await page.locator("#landArea").click();
  assert.match(await page.locator("#landAreaOutput").textContent(),/ha/);
  const openTab=async key=>{
    const button=page.locator(`[data-land-page="${key}"]`);
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"),"true");
  };
  await openTab("scenes");
  assert.equal(await page.locator("#landName").isVisible(),false);
  await page.locator("#landStart").fill("2025-01-01");
  await page.locator("#landEnd").fill("2025-01-31");
  // A primary catalog plus explicitly approved fallback can each use two bounded attempts.
  // Wait for the same real persisted-success condition; no error is treated as a pass.
  const saved=async()=>page.waitForFunction(()=>document.querySelector("#landStatus").textContent.includes("ذخیره شد"),null,{timeout:120000});
  await page.locator("#landAdvancedSources summary").click();
  await page.locator("#landSearch").click();await saved();
  assert.ok(await page.locator("#landOutput a").count()>0,"Actual browser Sentinel records");
  const catalogID=await page.locator("#landRecords").inputValue();
  await page.locator("#landDownloadRaster").click();await page.waitForFunction(()=>document.querySelector("#landStatus").textContent.includes("ذخیره شد"),null,{timeout:145000});
  assert.ok(await page.locator("#landOutput img").count()>0,"Actual calibrated raster index map");
  const rasterID=await page.locator("#landRecords").inputValue();
  const walk=page.locator("#landOutput .atlas-walk");
  await walk.waitFor();
  assert.equal(await walk.getAttribute("dir"),"rtl");
  assert.match(await walk.innerText(),/راهنمای بازدید زمین/);
  assert.doesNotMatch(await walk.innerText(),/Microsoft Planetary|Earth Search|https:\/\//);
  assert.ok(await walk.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const nativeImage=await page.evaluate(async()=>{
    const {listReports}=await import("/app/atlas/land_store.js");
    const {downloadTrueColor}=await import("/app/atlas/land_raster.js");
    const saved=(await listReports()).find(r=>r.data?.kind==="raster"&&r.data.provider==="earth");
    if(!saved)throw new Error("No saved Earth Search scene for native TCI");
    const d=saved.data,photo=await downloadTrueColor(d.box,{...d.scene,source:d.source});
    const {downloadTerrainMesh,paintTerrain}=await import("/app/atlas/land_terrain.js");
    const mesh=await downloadTerrainMesh(photo.grid);
    const texture=document.createElement("canvas");texture.width=photo.grid.width;texture.height=photo.grid.height;
    const ctx=texture.getContext("2d"),rgba=ctx.createImageData(texture.width,texture.height);
    for(let i=0;i<texture.width*texture.height;i++){
      rgba.data[i*4]=photo.pixels[i*3];rgba.data[i*4+1]=photo.pixels[i*3+1];rgba.data[i*4+2]=photo.pixels[i*3+2];rgba.data[i*4+3]=255;
    }
    ctx.putImageData(rgba,0,0);
    const rendered=document.createElement("canvas");rendered.width=768;rendered.height=512;
    paintTerrain(rendered,texture,mesh,25,50);
    return {width:photo.grid.width,height:photo.grid.height,bytes:photo.pixels.length,resolution:photo.resolution_m,terrain:{count:mesh.points.length,min:mesh.min,max:mesh.max,tiles:mesh.tile_count,png:rendered.toDataURL("image/png").length}};
  });
  assert.equal(nativeImage.resolution,10);
  assert.equal(nativeImage.bytes,nativeImage.width*nativeImage.height*3);
  assert.ok(nativeImage.width>1&&nativeImage.height>1);
  assert.ok(nativeImage.terrain.count>=9&&nativeImage.terrain.tiles>0&&Number.isFinite(nativeImage.terrain.min)&&nativeImage.terrain.max>=nativeImage.terrain.min&&nativeImage.terrain.png>1000);
  console.log("REAL NATIVE SENTINEL TRUE COLOR AND TERRAIN",nativeImage);
  await context.setOffline(true);
  for(const key of ["ndvi","ndmi","ndwi","ndre"]){
    await page.locator("#landIndex").selectOption(key);
    await page.locator("#landOfflineIndex").click();
    const cell=page.locator(`[data-index-summary="${key}"]`);
    const value=Number(await cell.getAttribute("data-mean"));
    assert.ok(Number(await cell.getAttribute("data-valid-pixels"))>0 && Number.isFinite(value)&&Math.abs(value)<=1,key);
    await page.locator(`#landOutput img[alt="${key}"]`).waitFor();
    console.log("REAL OFFLINE INDEX",key,value);
  }
  // The specialized selector uses the same saved real raster with no network or fixture.
  const specialized=page.locator("#landOutput select").first();
  const keys=await specialized.locator("option").evaluateAll(options=>options.map(o=>o.value));
  assert.equal(new Set(keys).size,11,"All 11 supported indices must be selectable");
  for(const key of keys){
    await specialized.selectOption(key);
    await page.locator(`#landOutput img[alt="${key}"]`).waitFor();
    console.log("REAL SPECIALIZED INDEX CONTROL PASS",key);
  }
  await context.setOffline(false);
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  await page.waitForFunction(()=>!document.querySelector("#atlasTerrain").disabled);
  await atlas.locator('[data-atlas-target="source"]').click();
  await compact.waitFor();
  const evidenceLink=compact.locator("a");
  assert.equal(new URL(await evidenceLink.getAttribute("href")).protocol,"https:");
  await compact.locator(".atlas-compact-close").click();
  await atlas.locator('[data-atlas-target="report"]').click();
  await walk.waitFor();
  assert.equal(await page.locator("#landOutput .atlas-measurements").evaluate(el=>el.open),false);
  await page.locator("#landOutput .atlas-measurements summary").click();
  await page.locator("#landOutput .atlas-measurements select").first().waitFor();
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  await atlas.locator('[data-atlas-target="advanced"]').click();
  await compact.waitFor();
  assert.equal(await compact.locator("[data-atlas-choice]").count(),11);
  await compact.locator('[data-atlas-choice="cire"]').click();
  await page.locator('#landOutput img[alt="cire"]').waitFor();
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  await page.locator("#atlasTerrain").click();
  await page.locator(".atlas-terrain-canvas").waitFor({timeout:150000});
  assert.ok(await page.locator(".atlas-terrain-canvas").evaluate(canvas=>canvas.toDataURL().length>1000));
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  console.log("ATLAS DIRECT SOURCE, SPECIALIZED BANK AND TERRAIN PASS");
  await atlas.locator('[data-atlas-target="scenes"]').click();
  await page.locator("#landAnalyzeAll").click();await page.waitForFunction(()=>document.querySelector("#landStatus").textContent.includes("ذخیره شد"),null,{timeout:260000});
  assert.equal(await page.locator("[data-index-summary]").count(),4);
  // Exercise temporal comparison with a second independent observation from the real catalog.
  const first=await page.evaluate(async id=>{const {listReports}=await import("/app/atlas/land_store.js");return (await listReports()).find(r=>r.id===id);},rasterID);
  await openTab("archive");
  await page.locator("#landRecords").selectOption(catalogID);
  await page.locator("#landRestore").click();
  await openTab("scenes");
  const otherScene=await page.evaluate(firstDate=>{
    const options=[...document.querySelector("#landScene").options];
    return options.find(o=>o.textContent.slice(0,10)!==firstDate)?.value;
  },first.data.scene.datetime.slice(0,10));
  assert.ok(otherScene,"Comparison requires two different real acquisition dates");
  await page.locator("#landScene").selectOption(otherScene);
  await page.locator("#landDownloadRaster").click();await saved();
  const secondID=await page.locator("#landRecords").inputValue();
  const second=await page.evaluate(async id=>{const {listReports}=await import("/app/atlas/land_store.js");return (await listReports()).find(r=>r.id===id);},secondID);
  assert.notEqual(second.data.scene.datetime,first.data.scene.datetime);
  assert.equal(second.field.field_id,first.field.field_id);
  assert.deepEqual(second.field.box,first.field.box);
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  await atlas.locator('[data-atlas-target="compare"]').click();
  await page.locator("#landOutput table").waitFor();
  assert.ok(await page.locator("#landOutput table tbody tr").count()>=2);
  assert.equal(await page.locator("#landOutput select").count(),3);
  await page.locator("#landOutput select").first().selectOption("ndmi");
  assert.ok(await page.locator("#landOutput table tbody tr").count()>=2);
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  console.log("ATLAS TWO REAL ACQUISITIONS COMPARISON PASS");
  await atlas.locator('[data-atlas-target="archive"]').click();
  await page.locator("#landRecords").waitFor();
  await page.locator("#landRecords").selectOption(rasterID);
  await page.locator("#landRestore").click();
  await openTab("soil");
  await page.locator("#landMap").click();await saved();
  await page.locator("#landOutput img").first().evaluate(img=>img.decode());
  assert.equal(await page.locator("#landOutput img").count(),2);
  await openTab("layers");
  await page.locator("#landWorld").click();await saved();
  await page.locator("#landPicker").evaluate(img=>img.decode());
  const worldID=await page.locator("#landRecords").inputValue();
  const map=page.locator("#landPicker");await map.scrollIntoViewIfNeeded();
  const rect=await map.boundingBox();
  await map.click({position:{x:rect.width*.2,y:rect.height*.2}});
  await map.click({position:{x:rect.width*.8,y:rect.height*.8}});
  const selectedWest=Number(await page.locator("#landWest").inputValue());
  assert.ok(Math.abs(selectedWest-57.102)<0.00002,"Map selection within two metres of target");
  await openTab("archive");
  await page.locator("#landSaveField").click();await saved();
  const fieldID=await page.locator("#landRecords").inputValue();
  const savedCrop=await page.evaluate(async id=>{
    const {listReports}=await import("/app/atlas/land_store.js");
    return (await listReports()).find(r=>r.id===id);
  },fieldID);
  assert.equal(savedCrop.data.kind,"worldcover");
  assert.deepEqual(savedCrop.data.box,savedCrop.field.box);
  assert.ok(savedCrop.data.source_box,"Cropped historical image retains original provider bounds");
  await context.setOffline(true);
  await page.locator("#landReset").click();
  await openTab("archive");
  await page.locator("#landRecords").selectOption(fieldID);
  await page.locator("#landRestore").click();
  assert.equal(await page.locator("#landName").inputValue(),"قطعه فلفل آزمون");
  assert.equal(Number(await page.locator("#landWest").inputValue()),selectedWest);
  await page.locator("#landRecords").selectOption(worldID);
  await page.locator("#landRestore").click();
  await openTab("layers");
  assert.equal(await page.locator("#landPicker").isVisible(),true);
  await page.locator("#landPicker").evaluate(img=>img.decode());
  await openTab("archive");
  const download=page.waitForEvent("download");
  await page.locator("#landExport").click();
  const exported=await download;
  assert.equal(exported.suggestedFilename(),"agrinest-nutrilab-land.json");
  const originalID=await page.locator("#landRecords").inputValue();
  await page.locator("#landImport").setInputFiles(await exported.path());
  await page.waitForFunction(id=>document.querySelector("#landRecords").value!==id&&document.querySelector("#landStatus").textContent.includes("ذخیره شد"),originalID);
  const importedID=await page.locator("#landRecords").inputValue();
  const pair=await page.evaluate(async ids=>{
    const {listReports}=await import("/app/atlas/land_store.js");const rows=await listReports();
    return ids.map(id=>rows.find(r=>r.id===id));
  },[originalID,importedID]);
  assert.deepEqual(pair[0].field,pair[1].field);
  assert.deepEqual(pair[0].data,pair[1].data);
  await page.locator("#landDelete").click();
  await page.waitForFunction(id=>![...document.querySelector("#landRecords").options].some(o=>o.value===id),importedID);
  assert.ok(await page.locator("#landRecords option").evaluateAll((options,id)=>options.some(o=>o.value===id),originalID));
  console.log("ATLAS OFFLINE EXPORT IMPORT DELETE ROUND TRIP PASS");
  await page.setViewportSize({width:390,height:844});
  const overflow=await page.locator("#landAssessmentDialog").evaluate(el=>el.scrollWidth>el.clientWidth+2);
  assert.equal(overflow,false,"Mobile dialog overflow");
  assert.equal(await page.locator("#landAssessmentDialog").evaluate(el=>el.open),true);
  await page.locator('#landAssessmentDialog form[method="dialog"] button').click();
  await page.locator("#atlasMapFrame").waitFor();
  for(const [route,visible] of [["water-lab","#waterLabOverview"],["soil","#soilTestDialog"],["tissue","#plantTissueDialog"],["climate","#climateV4"]]){
    await atlas.locator(`.atlas-science-links [data-dashboard-route="${route}"]`).click();
    await page.locator(visible).waitFor();
    await page.locator('#mobileAppNavigation [data-dashboard-route="map"]').click();
    await page.locator("#atlasMapFrame").waitFor();
    console.log("ATLAS SCIENCE ROUTE PASS",route);
  }
  // Independent live provider requires connectivity after offline restore checks.
  await context.setOffline(false);
  await page.waitForFunction(()=>navigator.onLine);
  // Independent provider download using the exact same shipped raster adapter.
  const planetary=await page.evaluate(async()=>{
    const {searchSentinel}=await import("/app/atlas/land_core.js");
    const {downloadRaster,rasterIndex}=await import("/app/atlas/land_raster.js");
    const box=[57.1,27.2,57.11,27.21];
    const catalog=await searchSentinel(box,"2025-01-01","2025-01-31","planetary");
    let last;
    for(const scene of catalog.scenes.filter(s=>s.cloud_percent!==null&&s.cloud_percent<40).slice(0,3)){
      try{
        const raster=await downloadRaster(box,scene);
        const results=Object.fromEntries(["ndvi","ndmi","ndwi","ndre"].map(key=>{const r=rasterIndex(raster,key);return [key,{mean:r.mean,count:r.count}]}));
        if(Object.values(results).every(r=>r.count>0))return {provider:raster.provider,source:raster.source,calibration:raster.calibration_source,results,tokenPersisted:Object.values(raster.bands).some(b=>b.href.includes("?"))};
      }catch(error){last=error.message+(error.cause?.message?" · "+error.cause.message:"");}
    }
    throw new Error("Microsoft real raster: "+(last||"no valid scene"));
  });
  assert.equal(planetary.provider,"planetary");
  assert.equal(planetary.tokenPersisted,false);
  for(const [key,r] of Object.entries(planetary.results))assert.ok(Number.isFinite(r.mean)&&Math.abs(r.mean)<=1&&r.count>0,key);
  console.log("REAL PLANETARY FOUR INDICES",JSON.stringify(planetary));
  console.log("LAND BROWSER PASS: real Sentinel / ISRIC / WorldCover, Persian inputs, map selection, IndexedDB offline restore, JSON export, mobile width");
}catch(error){
  console.error("Land status:",await page.locator("#landStatus").textContent().catch(()=>"(unavailable)"));
  console.error("Preview layer and tile evidence:",await page.evaluate(()=>({layer:document.querySelector(".atlas-location-picker")?.dataset.previewLayer,tiles:[...document.querySelectorAll(".atlas-location-tiles img")].map(img=>({origin:new URL(img.src).origin,complete:img.complete,width:img.naturalWidth}))})).catch(()=>null));
  throw error;
}finally{await browser.close();}
