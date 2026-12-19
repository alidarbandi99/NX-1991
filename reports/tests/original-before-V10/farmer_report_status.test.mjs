import test from "node:test";
import assert from "node:assert/strict";
import {farmerReportStatus,farmerComparisonSections} from "../../frontend/app/nutrition/solver_printable.js";
const t=(key,p={})=>key+" "+Object.values(p).join(" ");
function fixture(value,basis="legacy_target_tolerance"){
  return {targets_mg_per_l:{K:100},nutrient_diagnostics:{feasibility:{application_status:"draft_only",constraint_checks:{K:{basis}}}},
    delivery_checks:{can_apply:false,blocking_reasons:["delivered_target_outside_bounds"],delivered_bound_violations_mg_per_l:{K:value-100}},
    delivery_plan:{complete:true,exportable:true,final_solution:{water_elements_verified_mg_per_l:{K:20},water_elements_mg_per_l:{K:20},
      fertilizer_elements_mg_per_l:{K:value-20},final_elements_verified_mg_per_l:{K:value},elements_mg_per_l:{K:value}}}};
}
test("legacy target tolerance is advisory in display, without granting application permission",()=>{
  const result=fixture(101);
  assert.equal(farmerReportStatus(result,t).state,"review");
  assert.equal(result.delivery_checks.can_apply,false);
  assert.equal(farmerReportStatus(fixture(101,"declared"),t).state,"blocked");
  assert.equal(farmerReportStatus(fixture(250),t).state,"blocked");
});
test("four-column summary and seven-column detail show the same engine values",()=>{
  const [summary,details]=farmerComparisonSections(fixture(101),t,"fa");
  const row=summary.rows.find(row=>row[0]==="K");
  const detail=details.rows.find(row=>row[0]==="K");
  assert.deepEqual(row,["K","۱۰۰","۲۰","۱۰۱"]);
  assert.deepEqual(row.slice(1),[detail[1],detail[2],detail[4]]);
  assert.equal(summary.headers.length,4);assert.equal(details.headers.length,7);
});

test("comparison exposes localized ion names without changing canonical symbols or amounts",async()=>{
  const {translate}=await import("../../frontend/i18n/runtime.js");
  for(const locale of ["fa","en","de","es","nl","zh"]){
    const [summary,details]=farmerComparisonSections(fixture(101),(key,p,o)=>translate(locale,key,p,o),locale);
    const i=summary.rows.findIndex(row=>row[0]==="K");
    assert.ok(summary.rowLabels[i]&&!summary.rowLabels[i].includes("solver.farmer."));
    assert.equal(summary.rowLabels[i],details.rowLabels[i]);
    assert.deepEqual(summary.rows[i].slice(1),[details.rows[i][1],details.rows[i][2],details.rows[i][4]]);
    if(locale==="fa")assert.equal(summary.rowLabels[i],"پتاسیم");
  }
});
