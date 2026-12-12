// Compact, printable laboratory report. All thresholds and classifications come from the API.
const words={
 en:["Standard test","Irrigation water report","Reported ions only; missing ions are not assumed zero.","General Royan limits; crop and FAO criteria remain separate.","Sodium absorption ratio","Reported-ion charge balance","Calcium + magnesium","Not rated"],
 fa:["آزمایش معمول آب","گزارش تجزیه و تفسیر آب","تعادل بر اساس یون‌های گزارش‌شده؛ مقادیر گزارش‌نشده صفر فرض نشده‌اند.","حدود عمومی رویان؛ معیارهای تخصصی محصول و فائو مستقل هستند.","نسبت جذب سدیم","تعادل بار یون‌های گزارش‌شده","کلسیم و منیزیم","بدون طبقه‌بندی"],
 de:["Standardanalyse","Bewässerungswasserbericht","Nur gemessene Ionen; fehlende Werte sind nicht null.","Royan-Richtwerte; FAO- und Kulturgrenzen bleiben separat.","Natriumadsorptionsverhältnis","Ionenbilanz der Messwerte","Calcium und Magnesium","Nicht bewertet"],
 es:["Análisis estándar","Informe de agua de riego","Solo iones medidos; los ausentes no son cero.","Límites Royan; los criterios FAO y del cultivo son independientes.","Relación de adsorción de sodio","Balance de iones medidos","Calcio y magnesio","Sin clasificación"],
 nl:["Standaardanalyse","Irrigatiewaterrapport","Alleen gemeten ionen; ontbrekende waarden zijn niet nul.","Royan-grenzen; FAO- en gewascriteria blijven apart.","Natriumadsorptieverhouding","Ladingsbalans gemeten ionen","Calcium en magnesium","Niet beoordeeld"],
 zh:["常规检测","灌溉水检测报告","仅计算实测离子；未测数据不视为零。","Royan一般限值；作物和FAO标准独立。","钠吸附比","实测离子电荷平衡","钙与镁","未评级"]
};
export function waterDocumentWords(locale){
 return Object.fromEntries(["standard","title","partial","scope","sar","balance","hardness","unrated"].map((k,i)=>[k,(words[locale]||words.en)[i]]));
}
function node(tag,text,cls){
 const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;
}
const good=new Set(["none","usual","non_saline","adequate","within_trace_max","rsc_low"]);
const caution=new Set(["moderate","low","acidic","alkaline","outside_usual","rsc_marginal","trace_limit_unresolved"]);
const bad=new Set(["severe","high","saline","restriction","above_trace_max","rsc_high"]);
const tone=status=>good.has(status)?"ok":caution.has(status)?"low":bad.has(status)?"high":"neutral";
function statusText(status,o){
 const codes={non_saline:"non_saline",saline:"saline",low:"low",adequate:"adequate",high:"high",acidic:"acidic",alkaline:"alkaline"};
 return codes[status]?o.i18n.t("science.rating_"+codes[status]):o.statusLabel(status);
}
function rangeCells(row,o){
 const cols=[[],[],[]];
 if(!row)return ["—","—","—"];
 if(row.maximum!==undefined)return ["—","≤ "+o.display(row.maximum)+" "+row.unit,"> "+o.display(row.maximum)+" "+row.unit];
 if(row.usual_range)return ["< "+o.display(row.usual_range[0]),row.usual_range.map(o.display).join("–")+" "+row.unit,"> "+o.display(row.usual_range[1])];
 for(let i=0;i<(row.bands||[]).length;i++){
  const band=row.bands[i],prev=row.bands[i-1];
  const index=good.has(band.status)?1:bad.has(band.status)?2:0;
  const interval=[prev?(prev.inclusive?"> ":"≥ ")+o.display(prev.max):"",band.max===null?"":(band.inclusive?"≤ ":"< ")+o.display(band.max)].filter(Boolean).join(" · ");
  cols[index].push(interval+" "+row.unit);
 }
 return cols.map(x=>x.join("\n")||"—");
}
function measuredValue(row,report,o){
 const original=report.reported_measurements?.[row.key];
 const primary=o.display(original?.value??row.value)+" "+(original?.unit||row.unit);
 const eq=report.analytics.ions_meq_L[row.key];
 if(!Number.isFinite(eq))return primary;
 return original?.unit==="meq/L"?primary+"\n"+o.display(row.value)+" "+row.unit:primary+"\n"+o.display(eq)+" meq/L";
}
function reportRows(report,o,labels){
 const byKey=new Map(report.results.map(r=>[r.key,r]));
 for(const r of report.laboratory_report?.rows||[])byKey.set(r.key,r);
 const rows=report.measurements.map(row=>({key:row.key,label:o.fieldLabel(row.key),value:measuredValue(row,report,o),rating:byKey.get(row.key)}));
 for(const key of ["Ca_Mg","SAR","RSC","ECw_iran_historical"]){
  const row=byKey.get(key);
  if(row&&!rows.some(r=>r.key===key))rows.push({key,label:key==="Ca_Mg"?labels.hardness:key==="SAR"?labels.sar:o.fieldLabel(key),value:o.display(row.value)+" "+row.unit,rating:row});
 }
 return rows;
}
function table(root,rows,o,labels){
 const el=node("table",undefined,"soil-lab-report-table");
 const head=el.createTHead().insertRow();
 for(const key of ["tissue.element","science.soilReportValue","science.soilReportLow","science.soilReportTarget","science.soilReportHigh","science.labStatus"]){const heading=key==="science.soilReportLow"?(advisory[o.i18n.getLocale()]||advisory.en)[0]:o.i18n.t(key);head.append(node("th",heading));}
 const body=el.createTBody();
 for(const row of rows){
  const tr=body.insertRow(),status=row.rating?.status;
  tr.dataset.tone=tone(status);tr.dataset.element=row.key;
  const values=[row.label,row.value,...rangeCells(row.rating,o),status?statusText(status,o):labels.unrated];
  for(const value of values)tr.insertCell().textContent=value;
 }
 const wrap=node("div",undefined,"sl-table-scroll");wrap.append(el);root.append(wrap);
}
const advisory={
 fa:["محدودیت متوسط / کمبود","غلظت بی‌کربنات می‌تواند باعث رسوب کربنات و گرفتگی قطره‌چکان شود. قلیائیت و نیاز واقعی اسید با آزمایش مشخص شود.","سدیم و SAR نیازمند بررسی بافت خاک، نفوذپذیری، زهکشی و کیفیت آب هستند؛ اصلاح‌کننده بدون بررسی خاک تجویز نشود.","مجموع کلسیم و منیزیم پایین است؛ تعادل کاتیون‌ها و خطر سدیمی‌شدن خاک بررسی شود.","کلراید بالا برای محصولات حساس محدودیت دارد؛ انتخاب محصول و روش آبیاری متناسب باشد.","سولفات بالا در بار نمکی آب مؤثر است؛ شوری خاک و زه‌آب پایش شود.","شوری آب نیازمند بررسی تحمل محصول و مدیریت زهکشی و آبشویی است.","pH خارج از محدوده مطلوب عمومی است؛ قلیائیت و ظرفیت بافری قبل از اصلاح بررسی شود.","تعادل بار یون‌های اندازه‌گیری‌شده نیازمند بررسی مجدد برگه آزمایش است.","نتایج در حدود عمومی مطلوب قرار دارند؛ کیفیت آب و شوری خاک دوره‌ای پایش شود."],
 en:["Moderate restriction / low","Bicarbonate may promote carbonate deposits and emitter clogging. Test alkalinity and acid demand before correction.","Review soil texture, infiltration, drainage and water quality for sodium and SAR; do not prescribe amendments without soil evidence.","Combined calcium and magnesium are low; check cation balance and sodicity risk.","Elevated chloride restricts sensitive crops; adapt crop and irrigation method.","Elevated sulfate contributes to salt load; monitor soil and drainage salinity.","Review crop tolerance, drainage and leaching for elevated salinity.","pH is outside the general target; check alkalinity and buffering before correction.","Review the laboratory data for the measured-ion charge balance.","General limits are met; monitor water quality and soil salinity periodically."],
 de:["Mittlere Einschränkung / niedrig","Hydrogencarbonat kann Ablagerungen fördern; Alkalinität und Säurebedarf prüfen.","Bei Natrium und SAR Bodenart, Infiltration und Drainage prüfen; keine Bodenhilfsstoffe ohne Bodendaten.","Calcium und Magnesium zusammen sind niedrig; Kationenbilanz prüfen.","Erhöhtes Chlorid schränkt empfindliche Kulturen ein.","Erhöhtes Sulfat erhöht die Salzlast; Boden und Drainage überwachen.","Salztoleranz, Drainage und Auswaschung prüfen.","pH außerhalb des allgemeinen Ziels; Alkalinität und Pufferung prüfen.","Laborbefund zur Ionenbilanz prüfen.","Allgemeine Grenzwerte eingehalten; Wasser und Boden regelmäßig überwachen."],
 es:["Restricción moderada / bajo","El bicarbonato puede provocar depósitos; comprobar alcalinidad y demanda de ácido.","Revisar textura, infiltración y drenaje por sodio y SAR; no aplicar correctores sin datos del suelo.","Calcio y magnesio combinados bajos; revisar balance catiónico.","El cloruro elevado limita cultivos sensibles.","El sulfato elevado aumenta la carga salina; vigilar suelo y drenaje.","Revisar tolerancia, drenaje y lavado de sales.","pH fuera del objetivo general; comprobar alcalinidad y amortiguación.","Revisar el informe de laboratorio por el balance iónico.","Se cumplen límites generales; vigilar agua y suelo periódicamente."],
 nl:["Matige beperking / laag","Bicarbonaat kan afzetting veroorzaken; bepaal alkaliniteit en zuurbehoefte.","Controleer bodemtextuur, infiltratie en drainage bij natrium en SAR; geen bodemverbeteraars zonder bodemgegevens.","Calcium en magnesium samen zijn laag; controleer de kationenbalans.","Verhoogd chloride beperkt gevoelige gewassen.","Verhoogd sulfaat draagt bij aan zoutbelasting; controleer bodem en drainage.","Controleer gewastolerantie, drainage en uitspoeling.","pH buiten algemeen doel; controleer alkaliniteit en buffering.","Controleer het laboratoriumrapport op de ionenbalans.","Algemene grenzen worden gehaald; controleer water en bodem periodiek."],
 zh:["中度限制 / 偏低","碳酸氢盐可能引起沉积；处理前测定碱度和需酸量。","针对钠和SAR检查土壤质地、入渗与排水；无土壤依据不施改良剂。","钙镁合计偏低；检查阳离子平衡与钠化风险。","氯离子偏高会限制敏感作物。","硫酸根偏高会增加盐负荷；监测土壤与排水。","检查作物耐盐性、排水与淋洗。","pH超出一般目标；处理前检查碱度与缓冲能力。","核查实测离子平衡及实验室报告。","符合一般限值；定期监测水质及土壤盐分。"]
};
function royanAdvice(report,locale){
 const lab=report.laboratory_report;
 if(!lab?.reference||!lab.rows.length)return [];
 const words=advisory[locale]||advisory.en, statuses=new Map(lab.rows.map(r=>[r.key,r.status]));
 const flagged=key=>["moderate","severe","low","high","saline","acidic","alkaline"].includes(statuses.get(key));
 const tests=[flagged("HCO3"),flagged("Na")||flagged("SAR"),statuses.get("Ca_Mg")==="low",flagged("Cl"),flagged("SO4"),flagged("ECw"),flagged("pH"),lab.balance?.status==="review"];
 const notes=tests.flatMap((flag,i)=>flag?[words[i+1]]:[]);
 return notes.length?notes:[words[9]];
}
function summary(root,report,rows,o,labels){
 const lab=report.laboratory_report;
 const parts=rows.filter(r=>r.rating).map(r=>r.label+": "+statusText(r.rating.status,o));
 root.append(node("h3",o.i18n.t("science.labSummary"),"soil-doc-heading"),node("p",parts.join("؛ ")+".","soil-doc-text"));
 if(lab?.balance){
  const b=lab.balance;
  root.append(node("p",labels.balance+": "+o.display(b.cations)+" / "+o.display(b.anions)+" meq/L · "+o.display(b.percent)+"%","soil-doc-text"));
  if(!b.complete)root.append(node("p",labels.partial,"soil-doc-note"));
 }
 if(lab?.reference)root.append(node("p",labels.scope,"soil-doc-note"));
}
export function renderWaterDocument(root,report,input,o){
 const labels=waterDocumentWords(o.i18n.getLocale());
 root.classList.add("soil-report-document");
 root.replaceChildren(node("h2","Agrinest NutriLab","soil-doc-brand"),node("h3",labels.title,"soil-doc-title"));
 const meta=node("section",undefined,"soil-doc-meta");
 const fields=[[o.tr("sample"),input.name],[o.t("caption.sampleId"),input.id],[o.tr("source"),input.source],[o.tr("date"),input.date],[o.i18n.t("science.soilIssueDate"),new Intl.DateTimeFormat(o.i18n.getLocale()).format(o.reportDate)],[o.t("use"),o.t(input.use)]];
 for(const [label,value] of fields){const field=node("p",undefined,"soil-doc-field");field.append(node("strong",label+": "),node("span",value||"—"));meta.append(field);}
 root.append(meta);
 const rows=reportRows(report,o,labels);
 table(root,rows,o,labels);summary(root,report,rows,o,labels);
 root.append(node("h3",o.i18n.t("science.recommendations"),"soil-doc-heading"));
 for(const advice of new Set([...royanAdvice(report,o.i18n.getLocale()),...o.guidance]))root.append(node("p",advice,"soil-doc-advice"));
 if(report.conflicts.length)root.append(node("p",o.t("conflict")+" "+report.conflicts.map(o.fieldLabel).join(", "),"soil-doc-note"));
 if(report.results.some(r=>r.maximum!==undefined))root.append(node("p",o.t("traceScope"),"soil-doc-note"));
 const sources=[...new Set(report.results.map(r=>r.source).filter(Boolean))];
 if(sources.length)root.append(node("p",o.t("reference")+": "+sources.join(" · "),"soil-doc-note"));
}
