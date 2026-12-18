import { downloadBlob } from "../download.js";
import { createButton } from "../dom.js";
import { localeDirection } from "../../i18n/runtime.js";
import { makeTextPagesPdf } from "./nutrition_report_pdf.js";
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
  const filename = "agrinest-nutrilab-nutrition-report.pdf";
  let pdf;
  const getPdf = () => pdf ??= makeTextPagesPdf(text,localeDirection(i18n.getLocale()) === "rtl",model ? nutritionBlocks(model) : undefined, i18n.getLocale()).catch(error => { pdf = undefined; throw error; });
  button("pdf",i18n.t("solver.farmer.downloadPdf"),async control=>{
    control.disabled=true;
    try{
      const blob=await getPdf();
      if(!current())return;
      downloadBlob(blob, filename, {attach:true});
    }finally{if(current())control.disabled=false;}
  });
  if (typeof navigator.share === "function" && typeof navigator.canShare === "function" && typeof File === "function" &&
      navigator.canShare({files:[new File([""],filename,{type:"application/pdf"})]})) {
    button("share",i18n.t("solver.farmer.sharePdf"),async control=>{
      control.disabled=true;
      try {
        const blob=await getPdf();
        if (!current()) return;
        const file=new File([blob],filename,{type:"application/pdf"});
        if (navigator.canShare({files:[file]})) await navigator.share({files:[file]});
        else downloadBlob(blob,filename,{attach:true});
      } catch(error) {
        if (error?.name !== "AbortError") throw error;
      } finally { if(current()) control.disabled=false; }
    });
  }
  button("copy",copyLabel,()=>notifications.copyText(text));
}

export function downloadNutritionText(text) {
  if (typeof text !== "string" || !text.trim()) return;
  downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), "agrinest-nutrilab-nutrition-report.txt");
}
