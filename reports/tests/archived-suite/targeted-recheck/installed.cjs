const {chromium}=require("playwright");
(async()=>{
const browser=await chromium.launch({executablePath:"/tmp/chromium"});
try{
const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
page.on("crash",()=>console.log("crash"));page.on("pageerror",e=>console.log(e.message));page.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,200))});
await page.goto("http://127.0.0.1:8118/?session="+"t".repeat(43));
await page.locator('#apiStatus[data-state="ready"]').waitFor({state:"attached"});
await page.evaluate(async()=>{(await import("/i18n/runtime.js")).setLocale("fa",{persist:false});await document.fonts.ready;});
await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
await page.locator('#mobileModules [data-dashboard-route="climate"]').click();
await page.locator('#climateV4 [data-cl-action="online"]').click();
const chat=page.locator('.cl-free-chat');
await chat.waitFor();await page.waitForTimeout(600);await page.screenshot({path:"../large-screen.png"});
console.log(await chat.innerText(),await page.evaluate(()=>navigator.deviceMemory));
await chat.locator('summary').click();await chat.locator('input[type=file]').setInputFiles('../model.gguf');
await chat.locator('[data-i18n="climate.ai.install"]').click();
await chat.locator('[role=status]').filter({hasText:"✓"}).waitFor({timeout:80000});
console.log("verified installed");
await page.route("**/*",r=>new URL(r.request().url()).hostname==="127.0.0.1"?r.continue():r.abort());
await page.reload();
await page.locator('#apiStatus[data-state="ready"]').waitFor({state:"attached"});
await page.evaluate(async()=>{(await import("/i18n/runtime.js")).setLocale("fa",{persist:false});await document.fonts.ready;});
await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
await page.locator('#mobileModules [data-dashboard-route="climate"]').click();
await page.locator('#climateV4 [data-cl-action="online"]').click();

await chat.locator('[data-i18n="climate.ai.removeModel"]').waitFor({state:"attached"});
await page.waitForFunction(()=>!document.querySelector('[data-i18n="climate.ai.removeModel"]').hidden);
console.log("model recovered");
for(const q of ["سلام"]){
await chat.locator('textarea').fill(q);await chat.locator('textarea').press("Enter");
await page.waitForFunction(()=>!document.querySelector('.cl-free-chat textarea').readOnly,null,{timeout:310000});
console.log(await chat.innerText());await page.screenshot({path:"../installed.png"});if(await chat.locator('textarea').inputValue())throw Error("generation failed");
}
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
