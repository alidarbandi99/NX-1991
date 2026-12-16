import { downloadBlob } from "../download.js";
import { createButton } from "../dom.js";
import { textReportPdf } from "../report_export.js";
import { nutritionBlocks } from "./nutrition_report_content.js";
export function addNutritionReportActions({ commands, text, model, i18n, notifications, current, copyLabel }) {
  function button(key,label,action) {
    const control = createButton("btn btn--outline", label);
    control.dataset.nutritionReport = key;
    control.addEventListener("click",async()=>{
      if(!current())return;
      try{await action(control);}
      catch(error){if(current())notifications.reportError(error);}
    });
    commands.append(control);
  }
  button("pdf",i18n.t("solver.farmer.downloadPdf"),async control=>{
    control.disabled=true;
    try{
      const blob=await textReportPdf(text,i18n.getLocale(),model ? nutritionBlocks(model) : undefined);
      if(!current())return;
      downloadBlob(blob, "agrinest-nutrilab-nutrition-report.pdf");
    }finally{if(current())control.disabled=false;}
  });
  button("copy",copyLabel,()=>notifications.copyText(text));
}
