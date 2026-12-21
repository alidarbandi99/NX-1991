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
await chat.locator('summary').click();await chat.locator('input[type=file]').setInputFiles('../large.gguf');
await chat.locator('summary').click();
for(const q of ["سلام"]){
await chat.locator('textarea').fill(q);await chat.locator('textarea').press("Enter");
await page.waitForFunction(()=>!document.querySelector('.cl-free-chat textarea').readOnly,null,{timeout:310000});
console.log(await chat.innerText());await page.screenshot({path:"../large-final.png"});if(await chat.locator('textarea').inputValue())throw Error("generation failed");
}
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
