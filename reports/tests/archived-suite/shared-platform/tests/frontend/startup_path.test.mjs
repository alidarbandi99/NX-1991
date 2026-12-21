import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createShellController } from "../../frontend/app/shell.js";
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function fixture() {
  function element() {
    const classes = new Set(), attrs = new Map();
    return { dataset: {}, scrollTop: 0, hidden: false, children: [],
      classList: { toggle(k, b) { if (b) classes.add(k); else classes.delete(k); }, add(k) { classes.add(k); }, contains(k) { return classes.has(k); } },
      setAttribute(k,v) { attrs.set(k,v); }, removeAttribute(k) { attrs.delete(k); }, toggleAttribute(k,b) { if(b)attrs.set(k,"");else attrs.delete(k); },
      addEventListener() {}, scrollTo() {}, append(n) { this.children.push(n); } };
  }
  const main=element(), workspace=element(), directory=element(), list=element(), root=element();
  const back=element(), version=element(), body=element();
  main.querySelector=() => workspace; directory.querySelector=() => list;
  const nodes={".app-shell":main,"#workspaceDirectory":directory,"#workspaceBack":back,"#appVersion":version};
  const document={documentElement:root, body, querySelector:q=>nodes[q]??null, querySelectorAll:()=>[], createElement:element, addEventListener(){}};
  const history={state:null, entries:0, replaceState(s){this.state=s;}, pushState(s){this.state=s;this.entries++;}};
  const window={ history, getComputedStyle:()=>({getPropertyValue:()=>""}), addEventListener(){}, MutationObserver:class{observe(){}}, scrollTo(){}, setTimeout(){} };
  globalThis.document=document;globalThis.window=window;
  const delayed=deferred();
  let active=false, activations=0;
  const home={ routes:{dashboard:["dashboard","dashboard",null,{label:"home.title",home:true,top:true}],modules:["modules","modules"]}, get ready(){return active;}, activate(){activations++;return delayed.promise.then(()=>{active=true;});}};
  let openOther;const other={routes:{industrial:["industrial","industrial",null,{label:"home.automation",top:true}]}, get ready(){return !!openOther;}, activate(){openOther=true;return Promise.resolve();}};
  const shell=createShellController({i18n:{t:k=>k},workspaces:[home,other],onError:e=>{throw e;}});
  return {shell,main,directory,list,history,back,delayed,home,get activations(){return activations;}};
}
test("interactive startup directory, including Modules, does not await private home or API", async ()=>{
  const f=fixture();
  f.shell.mount({deferHome:true});
  assert.equal(f.main.dataset.workspace,"workspace-directory");
  assert.equal(f.directory.classList.contains("is-hidden"),false);
  assert.deepEqual(f.list.children.map(n=>n.dataset.routeView),["dashboard","industrial"]);
  assert.equal(f.activations,0);
  assert.equal(f.shell.show("modules"),true);
  assert.equal(f.activations,0);
  assert.equal(await f.shell.show("industrial"),true);
  assert.equal(f.main.dataset.workspace,"industrial");
  assert.equal(f.shell.showInitialHome(),false);
  f.delayed.resolve();
  assert.equal(f.main.dataset.workspace,"industrial");
});
test("automatic home replaces temporary history only when still at startup",async()=>{
  const f=fixture();f.shell.mount({deferHome:true});
  const opening=f.shell.showInitialHome();
  assert.equal(f.main.dataset.workspace,"workspace-directory");
  f.delayed.resolve();
  assert.equal(await opening,true);
  assert.equal(f.main.dataset.workspace,"dashboard");
  assert.equal(f.history.entries,0);
  assert.equal(f.history.state.agrinestWorkspace.depth,0);
});
test("navigation wins even while automatic home activation is pending", async()=>{
  const f=fixture();f.shell.mount({deferHome:true});
  const opening=f.shell.showInitialHome();
  await f.shell.show("industrial");
  f.delayed.resolve();assert.equal(await opening,false);
  assert.equal(f.main.dataset.workspace,"industrial");
});
test("startup initiates private work and API only after interactive shell marker",()=>{
  const s=readFileSync(new URL("../../frontend/app/main.js",import.meta.url),"utf8");
  const marker=s.indexOf('mark("agrinest:shell-interactive")');
  assert.ok(marker>0);
  for(const later of ["eager.map(owner => owner.start())", "const liveMetadata = Promise.all", ".map(owner => owner.bootstrap())"])assert.ok(s.indexOf(later)>marker,later);
  assert.ok(s.indexOf("shell.mount({ version: info?.version, deferHome: true })")<marker);
  assert.ok(s.lastIndexOf("finishStartupSurfaces();", marker) > 0);
  assert.ok(s.lastIndexOf("finishStartupSurfaces();", marker) < marker);
  assert.ok(s.indexOf("const homeResults = await homes") > s.indexOf("eager.map(owner => owner.start())"));
});
