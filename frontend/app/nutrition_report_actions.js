import { makeWaterReportPdf } from "./water_lab_pdf.js";
export function addNutritionReportActions({ commands, text, model, i18n, notifications, current, copyLabel }) {
  function button(key,label,action) {
    const control=document.createElement("button");
    control.type="button";
    control.className="btn btn--outline";
    control.dataset.nutritionReport=key;
    control.textContent=label;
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
      const blob=await makeWaterReportPdf(text,i18n.getLocale()==="fa",model);
      if(!current())return;
      const url=window.URL.createObjectURL(blob),link=document.createElement("a");
      link.href=url;
      link.download="agrinest-nutrilab-nutrition-report.pdf";
      link.click();
      window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
    }finally{if(current())control.disabled=false;}
  });
  button("copy",copyLabel,()=>notifications.copyText(text));
}
