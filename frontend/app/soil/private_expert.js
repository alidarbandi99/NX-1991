// The inputs are copied from this report. Alternative samples are never persisted.
export function expertPanel(root, expert, sample, api, locale, history=[]) {
  if (locale!=="fa" || !expert || !sample) return;
  const panel=document.createElement("details");
  const add=(tag,text)=>{
    const node=document.createElement(tag);node.textContent=text;panel.append(node);return node;
  };
  add("summary","تحلیل تخصصی و مقایسه سناریوها");
  for(const line of expert.report_fa)add("p",line);
  const input=add("input","");
  input.placeholder="پرسش درباره همین نمونه";input.maxLength=1000;
  input.setAttribute("aria-label",input.placeholder);
  const previous=add("select","");
  previous.setAttribute("aria-label","نمونه پیشین برای مقایسه");
  previous.append(new window.Option("بدون مقایسه با نمونه پیشین",""));
  history.forEach((s,i)=>{if(s.input)previous.append(new window.Option(s.name||String(i+1),String(i)));});
  previous.hidden=previous.options.length===1;
  const select=add("select","");
  select.setAttribute("aria-label","شاخص سناریو");
  const option=(name,key)=>{
    const node=document.createElement("option");node.textContent=name;node.value=key;select.append(node);
  };
  option("بدون تغییر فرضی","");
  const values=sample.data.measurements;
  for(const key of Object.keys(values)){
    const row=expert.evidence[key];
    if(row && Number.isFinite(values[key].value) && values[key].unit===row.unit)option(key+" ("+row.unit+")",key);
  }
  const value=add("input","");value.type="number";value.step="any";value.disabled=true;
  value.placeholder="مقدار فرضی";value.setAttribute("aria-label",value.placeholder);
  select.addEventListener("change",()=>{value.disabled=!select.value;value.value="";});
  const precision=add("input","");
  precision.type="number";precision.min="0";precision.step="any";precision.disabled=true;
  precision.placeholder="خطای مطلق آزمایش، اختیاری";
  precision.setAttribute("aria-label",precision.placeholder);
  const unit=add("span","");
  select.addEventListener("change",()=>{
    const row=expert.evidence[select.value];
    precision.value="";precision.disabled=!row;
    unit.textContent=row?"واحد خطا "+row.unit:"";
  });
  const send=add("button","بررسی");send.type="button";
  const reset=add("button","گفت‌وگوی جدید");reset.type="button";
  const out=add("p","");out.style.whiteSpace="pre-wrap";out.setAttribute("role","status");
  let session=null;
  reset.addEventListener("click",()=>{session=null;previous.value="";precision.value="";precision.disabled=true;unit.textContent="";input.value="";value.value="";select.value="";value.disabled=true;out.textContent="";});
  send.addEventListener("click",async()=>{
    if(send.disabled)return;
    const body={sample,question:input.value.trim()||"اولویت و مقایسه",session};
    if(previous.value!=="")body.previous=history[Number(previous.value)].input;
    if(select.value && precision.value!==""){
      if(!(precision.valueAsNumber>=0)){out.textContent="خطای مطلق باید نامنفی باشد.";return;}
      body.errors={[select.value]:precision.valueAsNumber};
    }
    if(select.value && (value.value!==""||!body.errors)){
      if(!Number.isFinite(value.valueAsNumber)){out.textContent="مقدار فرضی را وارد کنید.";return;}
      body.scenario=JSON.parse(JSON.stringify(sample));
      body.scenario.data.measurements[select.value].value=value.valueAsNumber;
    }
    send.disabled=reset.disabled=true;
    try{
      const answer=await api.postJson("/soil-test/expert-question",body,"خطا در بررسی نمونه");
      if(!panel.isConnected)return;
      session=answer.session;out.textContent=answer.answer_fa;
    }catch(error){out.textContent=error.message;}finally{send.disabled=reset.disabled=false;}
  });
  input.addEventListener("keydown",event=>{if(event.key==="Enter"&&!event.isComposing){event.preventDefault();send.click();}});
  root.append(panel);
}
