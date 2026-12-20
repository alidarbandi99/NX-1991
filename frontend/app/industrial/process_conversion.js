import { diagnosticLabel } from "./industrial_display.js";
import { industrialReportActions } from "./industrial_report_actions.js";
import { formatLocalizedNumber } from "../formatting.js";

// Operator-entered transmitter signals. The output is never a live observation.
export function processConversion({getProfile,t,getLocale}) {
  const panel=document.createElement("details");
  const label=key=>t("industrial.process."+key);
  const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
  const title=el("summary",label("conversion"));
  const load=el("button",label("load"));
  load.type="button";load.className="btn btn--outline";
  const fields=el("div",""),out=el("pre","");
  fields.className="industrial-execution-channels";
  out.style.whiteSpace="pre-wrap";
  out.setAttribute("role","status");
  const confirm=document.createElement("input");
  confirm.type="checkbox";
  const acknowledgement=el("label","");
  acknowledgement.append(confirm,label("linear"));
  let report=null;
  const actions=industrialReportActions({t,getLocale,readText:()=>report,title:()=>label("conversion"),filename:"process-signal-review"});
  function clear(){
    report=null;
    out.textContent="";
    actions.refresh();
  }
  function close(){
    clear();
    fields.replaceChildren();
    confirm.checked=false;
    confirm.disabled=true;
    confirm.onchange=null;
  }
  load.onclick=()=>{
    close();
    const profile=getProfile();
    const sensors=Object.entries(profile?.chemistry_module?.sensors??{}).filter(([,s])=>["4-20mA","0-10V"].includes(s.interface));
    if(!sensors.length){out.textContent=label("missing");return;}
    const rows=[];
    confirm.disabled=false;
    const evaluate=()=>{
      clear();
      if(!confirm.checked)return;
      if(JSON.stringify(profile)!==JSON.stringify(getProfile())){close();out.textContent=t("monitor.changed");return;}
      const fmt=x=>formatLocalizedNumber(x,getLocale(),{maximumFractionDigits:5});
      const lines=[label("linear"),profile.profile_id];
      const values=new Map();
      for(const {key,sensor,input,min,max,unit} of rows){
        if(!input.validity.valid){out.textContent=t("industrial.sim.invalid");return;}
        if(input.value==="")continue;
        const raw=input.valueAsNumber;
        const fraction=(raw-min)/(max-min);
        const value=sensor.minimum+(sensor.maximum-sensor.minimum)*fraction;
        if(!Number.isFinite(value)||fraction<0||fraction>1){out.textContent=t("industrial.sim.invalid");return;}
        values.set(key,value);
        lines.push([diagnosticLabel(t,"sensor",key),sensor.sensor_id,sensor.calibration_reference,
          fmt(raw)+(min===4?" mA":" V"),fmt(value)+" "+unit].join(" · "));
      }
      if(!values.size)return;
      for(const [key,unit] of [["ph","pH"],["temperature","°C"],["ec","mS/cm"]]){
        if(values.has(key)&&values.has(key+"_inlet"))
          lines.push(label("inletDelta")+" · "+fmt(values.get(key)-values.get(key+"_inlet"))+" "+unit);
      }
      report=lines.join("\n");
      out.textContent=report;
      actions.refresh();
    };
    confirm.onchange=evaluate;
    for(const [key,sensor] of sensors){
      const [min,max]=sensor.interface==="4-20mA"?[4,20]:[0,10];
      const unit=key.startsWith("ph")?"pH":key.startsWith("ec")?"mS/cm":"°C";
      const field=el("label",[diagnosticLabel(t,"sensor",key),sensor.sensor_id,sensor.interface].join(" · "));
      const input=document.createElement("input");
      input.type="number";input.step="any";input.min=String(min);input.max=String(max);
      input.oninput=evaluate;
      field.append(input);fields.append(field);rows.push({key,sensor,input,min,max,unit});
    }
  };
  panel.append(title,load,acknowledgement,fields,out,actions.panel);
  panel.addEventListener("toggle",()=>{if(!panel.open)close();});
  close();
  return {panel,close};
}
