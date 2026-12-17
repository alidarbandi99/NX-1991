import test from "node:test";
import assert from "node:assert/strict";
import { limitColumns } from "../../frontend/app/soil/soil_report_document.js";
test("separates exact numerical limits and inclusive boundaries into three report columns",()=>{
  const bands=[{status:"low",upper:25,inclusive:false},{status:"adequate",upper:50,inclusive:true},{status:"high",upper:null,inclusive:false}];
  assert.deepEqual(limitColumns(bands,String,b=>b.status),["< 25","≥ 25 · ≤ 50","> 50"]);
  assert.deepEqual(limitColumns([],String,b=>b.status),["—","—","—"]);
});
