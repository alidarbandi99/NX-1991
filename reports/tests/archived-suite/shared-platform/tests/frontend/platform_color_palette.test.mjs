import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const css=readFileSync(new URL("../../frontend/styles/agrinest-palette.css",import.meta.url),"utf8");
const catalogue=readFileSync(new URL("../../frontend/app/dashboard/module-catalogue.css",import.meta.url),"utf8");
const token=name=>css.match(new RegExp("--ag-"+name+":\\s*(#[0-9a-f]{6});","i"))?.[1];
const rgb=x=>x.slice(1).match(/../g).map(c=>parseInt(c,16)/255);
const luminance=rgb=>rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
test("central screen palette and all eight unique module accent colors meet text contrast",()=>{
 const colors=["sage","earth","sky","lavender","mint","slate","aqua","sun"].map(k=>token("accent-"+k));
 assert.ok(colors.every(Boolean));assert.equal(new Set(colors).size,8);
 for(const name of ["text","muted"]){for(const bg of ["background","surface","input"])assert.ok(ratio(rgb(token(name)),rgb(token(bg)))>=4.5,name+" on "+bg);}
 for(const c of colors){
   const tinted=rgb(token("surface")).map((v,i)=>.9*v+.1*rgb(c)[i]);
   assert.ok(ratio(rgb(c),tinted)>=4.5,c);
   assert.ok(ratio(rgb(token("muted")),tinted)>=4.5,c);
 }
 for(const name of ["sage","earth","sky","lavender","mint","slate","aqua","sun"])assert.ok(catalogue.includes("var(--ag-accent-"+name+")"),name);
 assert.match(catalogue,/\.dash-module-teal\s*\{[^}]*--module-ink:\s*var\(--ag-accent-mint\)/);
});
test("nonsemantic identity colors do not overwrite existing safety and print state tokens",()=>{
 for(const [name,value] of Object.entries({green:"#8FBEA9","green-soft":"#8FBEA9","green-bright":"#8DEB55",amber:"#DDB580","amber-bright":"#F2B563",danger:"#E79391","danger-bright":"#F47D7D","danger-strong":"#E66C78","danger-strong-bright":"#FF4D5E","danger-deep":"#A91229","paper-low":"#92500b","paper-high":"#a21b22"}))
  assert.equal(token(name)?.toLowerCase(),value.toLowerCase(),name);
});
