// Structured view of the same model used for farmer report exports.
function el(tag,text,cls) {
  const node=document.createElement(tag);
  if(text!=null) node.textContent=String(text);
  if(cls) node.className=cls;
  return node;
}
function renderTable(section) {
  const wrap=el("div",null,"nutrition-report-table-wrap");
  const table=el("table",null,"nutrition-report-table");
  if(section.key==="comparison") table.dataset.farmerNutrientComparison="";
  const head=table.createTHead().insertRow();
  for(const label of section.headers){const th=el("th",label);th.scope="col";head.append(th);}
  const body=table.createTBody();
  for(const values of section.rows){
    const row=body.insertRow();
    values.forEach((value,i)=>{
      const cell=el(i===0&&section.key==="comparison"?"th":"td",value);
      if(cell.tagName==="TH") cell.scope="row";
      if((section.key==="comparison"&&i>0)||(section.key==="doses"&&i>=2)) cell.className="nutrition-report-number";
      row.append(cell);
    });
  }
  wrap.append(table);
  return wrap;
}
export function renderFarmerReportSection(parent,section,locale) {
  const expandable=["warnings","science"].includes(section.key);
  const block=el(expandable?"details":"section",null,"nutrition-report-section");
  block.dir=locale==="fa"?"rtl":"ltr";
  block.append(el(expandable?"summary":"h4",section.title));
  if(expandable) block.open=section.key==="warnings";
  if(section.headers&&section.rows?.length) block.append(renderTable(section));
  for(const line of section.lines||[]) block.append(line?el("p",line):el("div",null,"nutrition-report-spacer"));
  parent.append(block);
}
export function renderFarmerDocument(root,doc,locale) {
  root.replaceChildren();
  root.dir=locale==="fa"?"rtl":"ltr";
  root.lang=locale;
  root.append(el("h3",doc.title));
  if(doc.notices.length){
    const notice=el("div",null,"nutrition-report-notice");
    notice.setAttribute("role","status");
    for(const text of doc.notices) notice.append(el("p",text));
    root.append(notice);
  }
  root.append(el("p",doc.context));
  for(const section of doc.sections) renderFarmerReportSection(root,section,locale);
}
