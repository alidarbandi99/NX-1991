const { Window } = await import(process.env.HAPPY_DOM_MODULE || 'happy-dom');
import fs from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const frontend=pathToFileURL(process.cwd()+'/'+(process.env.SOURCE_DIR||'verify')+'/frontend/');
const win=new Window({url:'https://agrinest.local/',settings:{disableJavaScriptEvaluation:true,disableJavaScriptFileLoading:true,disableCSSFileLoading:true}});
win.happyDOM.setWindowSize({width:390,height:844});
win.document.write(await fs.readFile(new URL('index.html',frontend),'utf8'));
Object.assign(globalThis,{window:win,document:win.document,localStorage:win.localStorage,sessionStorage:win.sessionStorage,
 MutationObserver:win.MutationObserver,CustomEvent:win.CustomEvent,HTMLElement:win.HTMLElement,HTMLDialogElement:win.HTMLDialogElement});
globalThis.fetch=async input=>new Response(await fs.readFile(fileURLToPath(String(input))),{status:200});
const {mountStartupNavigation,mountDiscoveredWorkspaces}=await import(new URL('app/science_modules.js',frontend));
const manifest=JSON.parse(await fs.readFile(new URL('workspace-startup.json',frontend),'utf8'));
assert.ok(manifest.domains.includes('industrial'));
mountStartupNavigation(manifest);
await mountDiscoveredWorkspaces(['dashboard']);
const count=()=>win.document.querySelectorAll('#mobileModules .dash-module-card[data-route-view="industrial"]').length;
assert.equal(count(),1);
const cards=[...win.document.querySelectorAll('#mobileModules .dash-module-card')];
assert.equal(cards.length,8);
assert.ok(cards.every(x=>x.dataset.routeView));
mountStartupNavigation(manifest);
assert.equal(count(),1);
await mountDiscoveredWorkspaces(['industrial']);
assert.equal(count(),1);
assert.ok(win.document.querySelector('#industrialWorkspace'));
const {translate}=await import(new URL('i18n/runtime.js',frontend));
for(const locale of ['en','fa','de','es','nl','zh']){
 const key=cards.find(x=>x.dataset.routeView==='industrial').querySelector('[data-i18n]').dataset.i18n;
 assert.notEqual(translate(locale,key),key);
}
console.log('PASS actual generated manifest -> actual dashboard DOM: '+cards.length+' cards, exactly one Industrial card before and after industrial workspace mount; Persian and all 6 locale captions.');
console.log(cards.map(x=>x.dataset.routeView).join(' | '));
process.exit(0);
