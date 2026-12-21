const {chromium}=require("playwright");
(async()=>{
const browser=await chromium.launch({executablePath:"/tmp/chromium"});
try{
const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
page.on("pageerror",e=>console.log(e.message));page.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,200))});
await page.goto("http://127.0.0.1:8118/?session="+"t".repeat(43));
await page.locator('#apiStatus[data-state="ready"]').waitFor({state:"attached"});
await page.evaluate(async()=>{(await import("/i18n/runtime.js")).setLocale("fa",{persist:false});await document.fonts.ready;});
await page.locator('#mobileAppNavigation [data-dashboard-route="modules"]').click();
await page.locator('#mobileModules [data-dashboard-route="climate"]').click();
await page.locator('#climateV4 [data-cl-action="online"]').click();
const chat=page.locator('.cl-free-chat');
await chat.waitFor();await page.waitForTimeout(600);await page.screenshot({path:"../chat-final.png"});
console.log(await chat.innerText(),await page.evaluate(()=>navigator.deviceMemory));

const assert=require("node:assert/strict");
const box=chat.locator("textarea"),modes=chat.locator(".cl-ai-modes button");
assert.equal(await modes.nth(2).isDisabled(),true);
assert.equal(await chat.locator('summary').isVisible(),true);
for(const lang of ["en","de","es","nl","zh","fa"]){
 await page.evaluate(async lang=>{await (await import("/i18n/runtime.js")).setLocale(lang,{persist:false});},lang);
 assert(!(await chat.innerText()).includes("climate.ai."));
 assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
 console.log(lang,await box.getAttribute('placeholder'));
}
const y=(await page.locator('#climateCloudForm .cl-free-chat + div > h3').boundingBox()).y;
assert(y<550);console.log("analysis top",y);
let posts=0;page.on("request",r=>{if(r.url().includes('aihorde.net')&&r.method()==='POST')posts++});
await box.fill("private draft");await modes.nth(1).click();
await page.waitForFunction(()=>!document.querySelector('.cl-free-chat textarea').readOnly);
console.log("availability",await chat.locator('[role=status]').textContent());
assert.equal(await box.inputValue(),"");
await box.fill("do not transmit");await box.press('Enter');assert.equal(posts,0);
await modes.first().click();assert.equal(await box.inputValue(),"private draft");
await chat.locator('summary').click();await chat.locator('input[type=file]').setInputFiles('../model.gguf');
await chat.locator('summary').click();await box.press('Enter');await chat.locator('.cl-compose button:visible').click();
assert.equal(await box.inputValue(),"private draft");assert.equal(await chat.locator('[role=log] p').count(),0);
console.log("cancel and consent PASS");
await page.route("**/vendor/inference/infer.js",r=>r.abort());
await box.press("Enter");
await page.waitForFunction(()=>!document.querySelector('.cl-free-chat textarea').readOnly);
assert.match(await chat.locator('[role=status]').textContent(),/نصب نیست/);
assert.equal(posts,0);console.log("missing runtime PASS");
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
