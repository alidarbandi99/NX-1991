const { Window } = await import(process.env.HAPPY_DOM_MODULE || 'happy-dom');
import fs from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const frontend=pathToFileURL(process.cwd()+'/'+(process.env.SOURCE_DIR || 'verify')+'/frontend/');
const win=new Window({url:'https://agrinest.local/',settings:{disableJavaScriptEvaluation:true,disableJavaScriptFileLoading:true,disableCSSFileLoading:true,disableIframePageLoading:true}});
win.happyDOM.setWindowSize({width:390,height:844});
win.document.write(await fs.readFile(new URL('index.html',frontend),'utf8'));
Object.assign(globalThis,{window:win,document:win.document,localStorage:win.localStorage,sessionStorage:win.sessionStorage,
  MutationObserver:win.MutationObserver,CustomEvent:win.CustomEvent,HTMLElement:win.HTMLElement,HTMLDialogElement:win.HTMLDialogElement,
  matchMedia:win.matchMedia.bind(win),getComputedStyle:win.getComputedStyle.bind(win),requestAnimationFrame:win.requestAnimationFrame.bind(win),cancelAnimationFrame:win.cancelAnimationFrame.bind(win)});
Object.defineProperty(globalThis,'navigator',{value:win.navigator,configurable:true});
let dashboardRequested=false, apiRequested=false;
const originalFetch=globalThis.fetch;
globalThis.fetch=async (input,opts={})=>{
  const url=String(input?.url??input);
  if(url.startsWith('file:')){
    if(url.endsWith('/dashboard/workspace.html')) {dashboardRequested=true;return new Promise(()=>{});}
    return new Response(await fs.readFile(fileURLToPath(url)),{status:200});
  }
  apiRequested=true;return new Promise(()=>{});
};
const start=performance.now();
await import(new URL('app/main.js',frontend));
for(let i=0;i<100&&!performance.getEntriesByName('agrinest:shell-interactive').length;i++)await new Promise(r=>setTimeout(r,20));
const mark=performance.getEntriesByName('agrinest:shell-interactive')[0];
if(process.env.EXPECT_BASELINE==='1'){assert.equal(mark,undefined);console.log('BASELINE: shell still not interactive after '+Math.round(performance.now()-start)+'ms with dashboard held.');process.exit(0);}
assert.ok(mark,'shell interactive marker');
assert.equal(win.document.querySelector('.app-shell').dataset.workspace,'workspace-directory');
assert.equal(win.document.querySelector('.app-shell').inert,false);
assert.ok(!win.document.documentElement.hasAttribute('data-booting'));
let links=[...win.document.querySelectorAll('#workspaceDirectory nav button')];
console.log('links:',links.map(b=>b.dataset.routeView+':'+b.textContent).join(' | '));
assert.equal(links.length,9);
assert.ok(links.every(button=>button.textContent && !button.textContent.includes('.')));
assert.ok(links.some(button=>button.dataset.routeView==='industrial'));
assert.ok(mark.startTime-start<2000,'simulated shell startup deadline');
for(let i=0;i<100&&!dashboardRequested;i++)await new Promise(r=>setTimeout(r,20));
assert.ok(dashboardRequested);
assert.equal(win.document.querySelector('.app-shell').dataset.workspace,'workspace-directory');
const modules=win.document.querySelector('#mobileAppNavigation [data-route-view="modules"]');
modules.click();
assert.equal(win.document.querySelector('.app-shell').dataset.workspace,'workspace-directory');
console.log('PASS actual main.js + generated metadata + actual DOM model, 9 routes, shell interactive after '+Math.round(mark.startTime-start)+'ms (private dashboard held indefinitely, API pending='+apiRequested+').');
process.exit(0);
