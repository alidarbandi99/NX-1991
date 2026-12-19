import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleId,referenceScale,identifySamples,saveSample,waterHistorySeries,searchWaterSamples,waterSourceKey} from '../../frontend/app/water/water_lab_display.js';
test('unique stable sample identifiers at generation',()=>{const ids=Array.from({length:100},sampleId);assert.equal(new Set(ids).size,100);assert.match(ids[0],/^WL-[A-F0-9]{32}$/);});
test('reference range retains real thresholds and marker',()=>{const r=referenceScale({value:7.46,usual_range:[6.5,8.4]});assert.equal(r.segments[1].tone,'good');assert.ok(r.position>r.segments[1].start&&r.position<r.segments[1].end);});
test('maximum and reverse infiltration bands',()=>{assert.equal(referenceScale({value:4,maximum:2}).segments[1].tone,'bad');assert.equal(referenceScale({value:.2,bands:[{max:.3,status:'severe'},{max:.7,status:'moderate'},{max:null,status:'none'}]}).segments[0].tone,'bad');});
test('no invented numeric bars for censored or missing reference values',()=>{assert.equal(referenceScale({value:'<0.1',maximum:2}),null);assert.equal(referenceScale({value:2}),null);});
test('legacy samples migrate once, duplicate IDs repaired; edits update original',()=>{const rows=identifySamples([{name:'old'},{name:'next',id:'existing'},{name:'duplicate',id:'existing'}]);assert.equal(new Set(rows.map(r=>r.id)).size,3);assert.deepEqual(identifySamples(rows),rows);const edited={...rows[0],name:'edited'};assert.equal(saveSample(rows,edited).length,3);assert.equal(saveSample(rows,edited)[0].name,'edited');});

test('water trends only use actual dated values from the same source; preserve zero and gaps',()=>{
  const rows=[
    {id:'a',source:'Well A',date:'2026-03-01',measurements:{Ca:10,Na:0}},
    {id:'b',source:' well a ',date:'2026-03-03',measurements:{Ca:'<0.1',Na:5}},
    {id:'c',source:'Well A',date:'2026-03-04',measurements:{Ca:20}},
    {id:'d',source:'Well B',date:'2026-03-02',measurements:{Ca:30}},
    {id:'e',source:'Well A',date:'2026-02-30',measurements:{Ca:40}},
    {id:'f',source:'',date:'2026-03-02',measurements:{Ca:50}}
  ];
  assert.equal(waterSourceKey(rows[1]),'well a');
  assert.deepEqual(waterHistorySeries(rows,'well a',['Ca','Na','K']).map(s=>[s.key,s.points.map(p=>p.value)]),[['Ca',[10,null,20]],['Na',[0,5,null]]]);
  assert.deepEqual(waterHistorySeries(rows,'',['Ca']),[]);
  assert.deepEqual(searchWaterSamples(rows,'well b').map(r=>r.index),[3]);
});
