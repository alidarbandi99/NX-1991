import test from "node:test";
import assert from "node:assert/strict";
import { jpegPagesPdf } from "../../frontend/app/nutrition/nutrition_report_pdf.js";
import { stiffChart, piperChart, usslChart } from "../../frontend/app/water/water_lab_charts.js";

// A minimal DOM double checks coordinates and missing-data behavior, not browser rendering.
function svgDocument() {
  return {createElementNS(_ns, tag) {
    return Object.assign(new globalThis.EventTarget(), {tag, attrs:{}, children:[], setAttribute(k,v) {this.attrs[k]=String(v);}, append(node) {this.children.push(node);}});
  }};
}

test("Stiff, Piper and USSL use the analytical data rather than fixed drawings", () => {
  const previous=globalThis.document;globalThis.document=svgDocument();
  try {
    const groups={cations:[4,2,4],anions:[4,2,4],cation_percent:[40,20,40],anion_percent:[40,20,40]};
    const stiff=stiffChart(groups,String);
    const changed=stiffChart({...groups,cations:[2,2,4]},String);
    assert.notEqual(stiff.children.find(n=>n.tag==="polygon").attrs.points,changed.children.find(n=>n.tag==="polygon").attrs.points);
    const piper=piperChart(groups);
    assert.equal(piper.children.filter(n=>n.tag==="circle").length,3);
    const ussl=usslChart({status:"exact",EC:1.32,SAR:2.03});
    const dot=ussl.children.find(n=>n.tag==="circle");
    assert.ok(Math.abs(Number(dot.attrs.cx)-(40+290*Math.log10(13.2)/Math.log10(50)))<1e-8);
    assert.equal(stiffChart(null,String),null);
    assert.equal(piperChart(null),null);
    assert.equal(usslChart({status:"outside_domain"}),null);
  } finally {globalThis.document=previous;}
});

test("PDF export builds all pages with byte-accurate cross references", async () => {
  const pdf=jpegPagesPdf([{width:2,height:2,jpeg:new Uint8Array([255,216,255,217])},{width:2,height:2,jpeg:new Uint8Array([255,216,255,217])}]);
  assert.equal(pdf.type,"application/pdf");
  const data=await pdf.arrayBuffer();const txt=new globalThis.TextDecoder("latin1").decode(data);
  assert.match(txt,/^%PDF-1\.4/);assert.match(txt,/\/Count 2/);
  const xref=Number(txt.match(/startxref\n(\d+)/)[1]);
  assert.equal(txt.slice(xref,xref+4),"xref");
  const lines=txt.slice(xref).split("\n");
  for(let i=1;i<=8;i++) {const offset=Number(lines[i+2].slice(0,10));assert.equal(txt.slice(offset,offset+`${i} 0 obj`.length),`${i} 0 obj`);}
});

test("empty Stiff overview has axes without fabricated data polygon; populated has six real vertices", () => {
  const previous=globalThis.document;globalThis.document=svgDocument();
  try {
    const empty=stiffChart(null,String,true);
    assert.ok(empty.children.some(n=>n.tag==="line"));
    assert.ok(!empty.children.some(n=>n.tag==="polygon"||n.tag==="circle"));
    const filled=stiffChart({cations:[4,2,4],anions:[4,2,4]},String,true);
    assert.equal(filled.children.filter(n=>n.tag==="circle").length,6);
  } finally {globalThis.document=previous;}
});
