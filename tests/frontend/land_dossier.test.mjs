import test from "node:test";
import assert from "node:assert/strict";
import {dossierRecords,comparableRasters,comparisonDelta} from "../../frontend/app/atlas/land_dossier.js";
const field={field_id:"A",name:"old",box:[0,0,.1,.1],use:"open",crop:"pepper"};
test("dossier follows stable identity across name and geometry revisions, comparison does not",()=>{
  const selected={field,data:null};
  const current={field:{...field,name:"new"},data:{kind:"raster"}};
  const changed={field:{...field,box:[0,0,.2,.2]},data:{kind:"raster"}};
  const other={field:{...field,field_id:"B"},data:{kind:"raster"}};
  const crop={field:{...field,crop:"tomato"},data:{kind:"raster"}};
  assert.equal(dossierRecords([current,changed,other,crop],selected).length,3);
  assert.deepEqual(comparableRasters([current,changed,other,crop],selected),[current.data]);
});
test("change is only available for adequate chronological comparable observations",()=>{
  const a={date:"2025-01-01",quality:"adequate",value:.2};
  const b={date:"2025-01-02",quality:"adequate",value:.4};
  assert.equal(comparisonDelta(a,b),.2);
  assert.equal(comparisonDelta(b,a),null);
  assert.equal(comparisonDelta(a,{...b,quality:"limited"}),null);
});
