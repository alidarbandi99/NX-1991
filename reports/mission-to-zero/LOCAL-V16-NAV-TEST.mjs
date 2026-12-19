import assert from 'node:assert/strict';
const {mountStartupNavigation}=await import('../../frontend/app/science_modules.js');
let ready=false, inserted=0, declarations=0;
const slot={dataset:{ownerSlot:'module-directory'},parentElement:{children:[]},before(f){inserted+=f.children.length;}};
const anchor={before(){declarations++;}};
function template(){const child={dataset:{}};const frag={children:[child]};const item={dataset:{ownerTarget:'module-directory',ownerOrder:'70'},content:frag,remove(){}};return {dataset:{},setAttribute(){},set innerHTML(v){},content:{querySelectorAll(q){return q.includes('context')?[]:[item];}}};}
globalThis.document={querySelector(q){return q.includes('discovered')?anchor:null;},querySelectorAll(q){return ready?[slot]:[];},createElement:template};
const m={schema:2,domains:['industrial'],owners:{industrial:{declaration:{'data-module-name':'industrial'},navigation:['card']}}};
mountStartupNavigation(m);assert.equal(inserted,0);ready=true;mountStartupNavigation(m);assert.equal(inserted,1);mountStartupNavigation(m);assert.equal(inserted,1);assert.equal(declarations,1);console.log('PASS delayed slot, retry, no duplicate declaration/card');
