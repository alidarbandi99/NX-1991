import { translate } from "../i18n/runtime.js";

// Laboratory competence and sample handling: ISO/IEC 17025 and ISO 5667-3.
// Irrigation test scope: Penn State AASL, complete irrigation water test.
export const nutritionGuideTitle = locale => translate(locale, "nutritionGuide.title");
export function renderNutritionGuide(body, locale, t) {
  const w = ["title","beforeLabHeading","beforeLab","parametersHeading","parameters","unknownWarning","workflowHeading","water","ro","cropAndFormula","fertilizer","pricesAndFixedDoses","preparationAndAcid","waterTreatment","reviewCalculation","saveReport","acidSafety"].map(key => translate(locale, "nutritionGuide." + key));
  const el = (tag, cls, value) => { const item = document.createElement(tag); item.className=cls; if(value) item.textContent=value; return item; };
  const guide=el("article","nutrition-guide");
  guide.dir=locale==="fa"?"rtl":"ltr";
  guide.lang=locale;
  const lab=el("section","nutrition-guide-lab");
  const l = ["heading","sampling","properties","macro","micro","salinity","supplementary","reportEvidence"].map(key => translate(locale, "nutritionGuide.lab." + key));
  const v = ["properties","macro","micro","salinity","supplementary"].map(key => translate(locale, "nutritionGuide.values." + key));
  lab.append(el("h3","nutrition-guide-heading",w[1]),el("p","",w[2]),el("h4","nutrition-guide-subtitle",l[0]),el("p","",l[1]),el("h4","nutrition-guide-subtitle",w[3]));
  const list=el("dl","nutrition-guide-checklist");
  v.forEach((value,i)=>{const group=el("div","nutrition-guide-checklist-row");group.append(el("dt","",l[i+2]),el("dd","",value));list.append(group);});
  lab.append(list,el("p","",l[7]),el("p","nutrition-guide-warning",w[5]));
  guide.append(lab,el("h3","nutrition-guide-heading",w[6]));
  const groups=[["water"],["ro"],["cultivation","substrates","crop","stage","method","formula"],["fertilizer"],["economics","overrides"],["method","prepAcid"],["water"],["targets","checks","calculate"],["report","history","output"]];
  groups.forEach((keys,i)=>{
    const section=el("section","nutrition-guide-step");
    const heading=el("h4","nutrition-guide-step-title");
    heading.append(el("span","nutrition-guide-number",new Intl.NumberFormat(locale).format(i+1)),el("span","",keys.map(t).join(" · ")));
    section.append(heading,el("p","",w[7+i]));
    guide.append(section);
  });
  guide.append(el("p","nutrition-guide-warning",w[16]));
  body.append(guide);
}
