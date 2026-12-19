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
  // Current owner design: a twofold excess over a legacy numerical target is a presentation flag
  // (review plus a visible notice), never a new agronomic bound; application stays refused.
  const excess=fixture(250), status=farmerReportStatus(excess,t);
  assert.equal(status.state,"review");
  assert.deepEqual(status.gross.map(row=>row.key),["K"]);
  assert.ok(status.notices.some(line=>line.startsWith("solver.farmer.largeExcessNotice")));
  assert.equal(excess.delivery_checks.can_apply,false);
});
test("summary table and alignment chart show the same engine values",()=>{
  const [summary,alignment]=farmerComparisonSections(fixture(101),t,"fa");
  const row=summary.rows.find(row=>row[0]==="K");
  assert.deepEqual(row,["K","۱۰۰","۲۰","۱۰۱","۰","۱"]);
  assert.equal(summary.headers.length,6);
  assert.equal(alignment.key,"alignment");assert.equal(alignment.headers.length,2);
  const ratio=alignment.ratios.find(item=>item.label==="K");
  assert.ok(Math.abs(ratio.percent-101)<1e-9);
  assert.equal(ratio.exact,true);
});

test("comparison exposes localized ion names without changing canonical symbols or amounts",async()=>{
  const {translate}=await import("../../frontend/i18n/runtime.js");
  const baseline=farmerComparisonSections(fixture(101),t,"fa")[0].rows.find(row=>row[0]==="K").slice(1);
  for(const locale of ["fa","en","de","es","nl","zh"]){
    const [summary]=farmerComparisonSections(fixture(101),(key,p,o)=>translate(locale,key,p,o),locale);
    const i=summary.rows.findIndex(row=>row[0]==="K");
    assert.ok(summary.rowLabels[i]&&!summary.rowLabels[i].includes("solver.farmer."));
    if(locale==="fa"){assert.equal(summary.rowLabels[i],"پتاسیم");assert.deepEqual(summary.rows[i].slice(1),baseline);}
  }
});
