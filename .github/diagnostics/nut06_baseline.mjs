import fs from "node:fs";
import {buildPracticalFarmerDocument, farmerDocumentText} from "../../frontend/app/nutrition/solver_printable.js";
import {createUnitService} from "../../frontend/app/units.js";
import {translate} from "../../frontend/i18n/runtime.js";
const read = name => JSON.parse(fs.readFileSync("/tmp/nut06/"+name+".json","utf8"));
const result=read("result"), input=read("input"), fertilizerCatalogue=read("catalogue");
for (const locale of ["fa","en"]) {
  const t=(key, params, options)=>translate(locale,key,params,options);
  const doc=buildPracticalFarmerDocument({result,t,units:createUnitService(),fertilizerCatalogue,locale,liters:input.liters});
  const report=farmerDocumentText(doc);
  fs.writeFileSync("/tmp/nut06/report-"+locale+".txt",report);
  fs.writeFileSync("/tmp/nut06/document-"+locale+".json",JSON.stringify(doc,null,2));
  console.log("NUT06 REPORT "+locale+"\n"+report);
}
