import test from "node:test";
import assert from "node:assert/strict";
import { farmerPreparationLines } from "../../frontend/app/farmer_preparation_report.js";
const t = (key, params) => params ? key + ":" + Object.values(params).join(" ") : key;
test("tank allocations and acid estimates remain visible without authorizing an unverified recipe", () => {
  const plan = { mode: "multi", settings: { tanks: { A: {}, B: {}, L: {} } },
    tanks: [{ id: "A", liters: 10, dose_ml: 200, ingredients: [{ name: "KNO3", stock_amount: 50, unit: "g" }] }],
    ingredients: [{ name: "KNO3", assignment: "A" }],
    delivery: { manual_ph: { A: { measured_ph: 6 } }, irrigation_acid: { status: "estimated", chemical: "HNO3", target_ph: 5.8, estimated_product_ml: 12 } } };
  const text = farmerPreparationLines(plan, t, false).join("\n");
  for (const value of ["prepDraft", "prepTank:A", "unusedTankList:B, L", "KNO3 | 50 g", "prepMeasuredPh: 6", "prepTargetPh: 5.8", "HNO3", "12 mL"]) assert.ok(text.includes(value), value);
  assert.ok(!text.split("\n").includes(t("solver.farmer.prepSequence")),"unverified recipe cannot include executable sequence");
});
test("direct report uses exact dose and general sequence, not invented pH", () => {
  const text = farmerPreparationLines({ mode: "direct", ingredients: [{ name: "KNO3", assignment: "separate", recipe_amount: 50, unit: "g" }] }, t, true).join("\n");
  assert.ok(text.includes("KNO3 | 50 g"));
  assert.ok(text.includes("prepSequence"));
  assert.ok(text.includes("prepUnknownPh"));
});

test("measured pH and missing pH have distinct guidance; verified recipe has final checks", () => {
  const plan = { mode: "direct", delivery: { manual_ph: { direct: { measured_ph: 6 } } } };
  const text = farmerPreparationLines(plan, t, true).join("\n");
  assert.ok(text.includes("prepMeasuredPh: 6"));
  assert.ok(text.includes("prepRecheckPh"));
  assert.ok(!text.includes("prepUnknownPh"));
  assert.ok(text.includes("prepCheckBeforeUse"));
  assert.ok(!farmerPreparationLines(plan, t, false).join("\n").includes("prepCheckBeforeUse"));
});

test("verified stock report uses engine capacity and withdrawal ratios, not a sum of tanks",()=>{
  const translate=(key,params={})=>key+" "+Object.values(params).join(" ");
  const plan={mode:"ab",complete:true,settings:{tanks:{A:{},B:{}}},tanks:[{id:"A",liters:1000,dose_l_per_final_m3:10,capacity_final_m3:100,ingredients:[]},{id:"B",liters:500,dose_l_per_final_m3:20,capacity_final_m3:25,ingredients:[]}],delivery:{preparation:{limiting_stock_final_m3:25}}};
  const text=farmerPreparationLines(plan,translate,true).join("\n");
  assert.ok(text.includes("prepSetYield 25 m³ (25,000 L)"));
  assert.ok(text.includes("prepTankYield 100 m³ (100,000 L)"));
  assert.ok(text.includes("prepTankWithdrawal 100 L 10 m³ (10,000 L)"));
  assert.ok(text.includes("prepTankWithdrawal 100 L 5 m³ (5,000 L)"));
  assert.ok(!farmerPreparationLines(plan,translate,false).join("\n").includes("prepTankWithdrawal"));
  assert.ok(!farmerPreparationLines({...plan,complete:false},translate,true).join("\n").includes("prepTankWithdrawal"));
});

test("Persian preparation quantities and grouped unused tanks are practical without changing canonical dose", async()=>{
  const {farmerPreparationSection}=await import("../../frontend/app/farmer_preparation_report.js");
  const {translate}=await import("../../frontend/i18n/runtime.js");
  const plan={mode:"multi",settings:{tanks:{A:{},B:{},C:{}}},tanks:[{id:"A",liters:1000,factor:100,
    ingredients:[{name:"KNO₃",unit:"g",stock_amount:38486.795}]}]};
  const section=farmerPreparationSection(plan,(k,p)=>translate("fa",k,p),false,{locale:"fa"});
  const tank=section.children.find(child=>child.scope==="A");
  assert.match(tank.title,/۱٬۰۰۰ لیتر/);
  assert.match(tank.rows[0][1],/۳۸٫۴۹ کیلوگرم/);
  assert.equal(tank.rowMeta[0].amount,38486.795);
  assert.match(section.children.find(child=>child.key==="unusedTanks").title,/B، C/);
});

test("sub-milligram dose remains present and has a practical weighing warning",async()=>{
  const {farmerPreparationSection}=await import("../../frontend/app/farmer_preparation_report.js");
  const section=farmerPreparationSection({mode:"direct",ingredients:[{name:"CuSO4",assignment:"separate",recipe_amount:0.000047476559,unit:"g"}]},t,false);
  const direct=section.children.find(child=>child.scope==="direct");
  assert.equal(direct.rowMeta[0].amount,0.000047476559);
  assert.match(direct.rows[0][1],/µg/);
  assert.ok(direct.lines.includes(t("solver.farmer.traceDoseNote")));
});

test("tank-specific acid and pH guidance distinguishes zero, missing and calculated treatment; draft has no dosing steps",async()=>{
  const {farmerPreparationSection}=await import("../../frontend/app/farmer_preparation_report.js");
  const plan={mode:"multi",settings:{tanks:{A:{},B:{},C:{}}},tanks:["A","B","C"].map(id=>({id,liters:1000,ingredients:[]})),delivery:{manual_ph:{
    A:{measured_ph:6,water_treatment:{status:"estimated",chemical:"HNO3",estimated_product_ml:0}},
    B:{water_treatment:{status:"estimated",chemical:"HNO3",estimated_product_ml:12}},
  }}};
  const get=(verified,id)=>farmerPreparationSection(plan,t,verified).children.find(x=>x.scope===id);
  assert.ok(get(false,"A").children[0].lines.includes(t("solver.farmer.prepAcidZero")));
  assert.ok(get(false,"A").children[0].lines.includes(t("solver.farmer.prepPhNotApproval")));
  assert.ok(get(false,"B").children[0].lines.includes(t("solver.farmer.prepAcidPlanned")));
  assert.ok(get(false,"C").children[0].lines.includes(t("solver.farmer.prepAcidNotSelected")));
  assert.equal(get(false,"B").children.some(x=>x.key==="tankSteps"),false);
  assert.ok(get(true,"B").children.find(x=>x.key==="tankSteps").lines.includes(t("solver.farmer.prepStepAcid")));
  assert.ok(!get(true,"C").children.find(x=>x.key==="tankSteps").lines.includes(t("solver.farmer.prepStepAcid")));
  assert.ok(farmerPreparationSection(plan,t,true).children.some(x=>x.key==="storage"));
});
