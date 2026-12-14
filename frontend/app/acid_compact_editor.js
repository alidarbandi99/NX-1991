import { parseAssayInput } from "./formatting.js";

const words = {
  en:["Acid type","Current water pH","Water alkalinity (mg/L as CaCO₃)","Desired water pH","Product concentration (% by weight)","Product density (g/mL)","Water temperature (°C)","Temperature evidence","Preparation water (L)","Measured alkalinity (meq/L)","Desired remaining alkalinity (meq/L)","Enter a value","Choose a value","Confirm","Cancel","Enter a valid number or leave blank.","Select the exact value on the product label; these are numerical choices, not verified product assays.","Optional","More details"],
  fa:["نوع اسید","pH فعلی آب آبیاری","قلیائیت آب (mg/L بر مبنای CaCO₃)","pH موردنظر آب","غلظت اسید روی برچسب محصول (درصد وزنی)","چگالی اسید روی برچسب محصول (گرم بر میلی‌لیتر)","دمای آب (°C)","روش تعیین دما","حجم آب آماده‌سازی (لیتر)","قلیائیت فعلی آب (میلی‌اکی‌والان بر لیتر)","قلیائیت مطلوب پس از اسیدزنی (میلی‌اکی‌والان بر لیتر)","عدد را وارد کنید","انتخاب کنید","تأیید","انصراف","عدد معتبر وارد کنید یا کادر را خالی بگذارید.","عدد دقیق روی برچسب محصول را انتخاب کنید؛ این فهرست، آنالیز تأییدشده محصولات نیست.","اختیاری","جزئیات تخصصی"],
  de:["Säuretyp","Aktueller Wasser-pH","Alkalinität (mg/L als CaCO₃)","Gewünschter Wasser-pH","Produktkonzentration (Gewichts-%)","Produktdichte (g/mL)","Wassertemperatur (°C)","Temperaturquelle","Ansatzwasser (L)","Gemessene Alkalinität (meq/L)","Gewünschte Restalkalinität (meq/L)","Wert eingeben","Wert wählen","Bestätigen","Abbrechen","Gültige Zahl eingeben oder leer lassen.","Genauen Etikettwert wählen; Zahlen sind keine verifizierten Produktanalysen.","Optional","Fachdetails"],
  es:["Tipo de ácido","pH actual del agua","Alcalinidad (mg/L como CaCO₃)","pH deseado del agua","Concentración del producto (% en peso)","Densidad (g/mL)","Temperatura del agua (°C)","Origen de temperatura","Agua de preparación (L)","Alcalinidad medida (meq/L)","Alcalinidad residual deseada (meq/L)","Introducir valor","Elegir valor","Confirmar","Cancelar","Introduzca un número válido o deje vacío.","Elija el valor exacto de la etiqueta; los números no son análisis de productos verificados.","Opcional","Detalles técnicos"],
  nl:["Zuurtype","Huidige pH van water","Alkaliniteit (mg/L als CaCO₃)","Gewenste water-pH","Productconcentratie (gewichts-%)","Dichtheid (g/mL)","Watertemperatuur (°C)","Temperatuurbron","Bereidingswater (L)","Gemeten alkaliniteit (meq/L)","Gewenste restalkaliniteit (meq/L)","Waarde invoeren","Waarde kiezen","Bevestigen","Annuleren","Voer een geldig getal in of laat leeg.","Kies de exacte etiketwaarde; dit zijn geen geverifieerde productanalyses.","Optioneel","Technische details"],
  zh:["酸类型","当前水 pH","碱度（mg/L，以 CaCO₃ 计）","目标水 pH","产品浓度（质量百分比）","密度（g/mL）","水温（°C）","温度来源","配制用水（L）","实测碱度（meq/L）","目标剩余碱度（meq/L）","输入数值","选择数值","确认","取消","输入有效数字或留空。","选择标签上的准确数值；这些数值不是经验证的产品分析。","可选","技术详情"],
};
const indices={chemical:0,measured_ph:1,alkalinity_mg_l_as_caco3:2,target_ph:3,concentration_wt_percent:4,density_g_ml:5,water_temperature_c:6,water_temperature_source:7,water_liters:8,alkalinity_meq_l:9,residual_meq_l:10};
const phChoices=Array.from({length:21},(_,i)=>(5+i/10).toFixed(1));
const assayChoices=[...Array.from({length:99},(_,i)=>String(i+1)),"99.5","100"];
const el=(tag,cls="",text="")=>{const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;};
const makeButton=(cls,text)=>{const b=el("button",cls,text);b.type="button";return b;};

// Progressive enhancement: original fields and their handlers remain authoritative.
// Scientific/industrial workspace retains its direct form.
export function installCompactAcidFields(section, {locale, rules={}, preparation=false}={}) {
  const w=words[locale]||words.en;
  const entries=[];
  const fields=[...section.querySelectorAll("label > input, label > select, :scope > select")];
  for(const field of fields){
    const key=field.dataset.acidWaterField||field.dataset.acidField||field.dataset.preparationAcidField||
      (field.dataset.acidBank?"chemical":field.dataset.acidEditorKey);
    if(!key)continue;
    const original=field.closest("label")||field;
    const title=field.dataset.compactTitle||w[indices[key]]||original.textContent.trim()||field.getAttribute("aria-label")||key;
    const optional=!preparation&&["density_g_ml","water_temperature_c","water_temperature_source"].includes(key);
    const card=el("div","acid-field-card");
    card.dataset.acidEditor=key;
    if(optional)card.dataset.acidOptional="true";
    original.before(card);
    original.classList.add("acid-field-source");
    const trigger=makeButton("acid-field-trigger","");
    trigger.dataset.acidEdit=key;
    trigger.setAttribute("aria-haspopup","dialog");
    const caption=el("span","acid-field-caption",title+(optional?" · "+w[17]:""));
    const value=el("strong","acid-field-value");
    const arrow=el("span","acid-field-arrow","⌄");arrow.setAttribute("aria-hidden","true");
    trigger.append(caption,value,arrow);
    card.append(original,trigger);
    const choice=field.tagName==="SELECT";
    function sync(){
      const selected=choice?field.selectedOptions[0]?.textContent:field.value;
      value.textContent=field.value?(selected||field.value):(choice?w[12]:w[11]);
      trigger.disabled=field.disabled;
      trigger.setAttribute("aria-label",title+" · "+value.textContent);
      trigger.setAttribute("aria-invalid",field.getAttribute("aria-invalid")||"false");
    }
    function open(){
      if(field.disabled)return;
      const dialog=el("dialog","acid-edit-dialog");
      dialog.setAttribute("aria-label",title);
      dialog.append(el("h3","acid-edit-title",title));
      const viewport=window.visualViewport;
      let stopViewport=()=>{};
      const close=()=>{
        stopViewport();
        if(dialog.open)dialog.close();
        dialog.remove();
        if(trigger.isConnected)trigger.focus({preventScroll:true});
      };
      const commit=raw=>{
        if(!choice&&raw.trim()){
          const number=parseAssayInput(raw);
          if(!Number.isFinite(number)||(rules[key]&&!rules[key](number))){error.textContent=w[15];return;}
          raw=String(number);
        }
        if(!field.isConnected){close();return;}
        field.value=raw;
        field.dispatchEvent(new window.Event(choice?"change":"input",{bubbles:true}));
        sync();close();
      };
      const error=el("p","acid-edit-error");error.setAttribute("aria-live","polite");
      let edit;
      const values=choice?[...field.options].map(o=>[o.value,o.textContent,o.disabled]):
        key==="target_ph"?phChoices.map(x=>[x,x,false]):key==="concentration_wt_percent"?assayChoices.map(x=>[x,x+"%",false]):[];
      dialog.dataset.editorKind = values.length ? "choice" : "number";
      if(key==="concentration_wt_percent")dialog.append(el("p","hint",w[16]));
      if(values.length){
        const list=el("div","acid-edit-bank");
        for(const [raw,label,disabled] of values){
          const button=makeButton("acid-edit-choice",label);
          button.dataset.acidChoice=raw;
          button.disabled=disabled;
          button.setAttribute("aria-pressed",String(choice?field.value===raw:field.value!==""&&Number(field.value)===Number(raw)));
          button.addEventListener("click",()=>commit(raw));
          list.append(button);
        }
        dialog.append(list);
      }
      if(!choice){
        edit=document.createElement("input");edit.type="text";edit.inputMode="decimal";edit.value=field.value;
        edit.className="input-field";edit.dataset.acidManual="true";edit.setAttribute("aria-label",title);
        edit.placeholder=w[11];
        dialog.append(edit,error);
      }
      const actions=el("div","acid-edit-actions");
      const cancel=makeButton("btn btn--outline",w[14]);cancel.dataset.acidCancel="true";
      cancel.addEventListener("click",close);actions.append(cancel);
      if(edit){
        const confirm=makeButton("btn btn--solver-primary",w[13]);confirm.dataset.acidConfirm="true";
        confirm.addEventListener("click",()=>commit(edit.value));actions.append(confirm);
        edit.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();commit(edit.value);}});
      }
      dialog.append(actions);
      dialog.addEventListener("keydown",event=>{if(event.key==="Escape")event.stopPropagation();});
      dialog.addEventListener("cancel",event=>{event.preventDefault();close();});
      dialog.addEventListener("click",event=>{
        if(event.target!==dialog)return;
        const bounds=dialog.getBoundingClientRect();
        if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)close();
      });
      section.append(dialog);
      dialog.showModal();
      if(edit&&!values.length){
        // The Android keyboard can shrink the visual viewport without changing
        // the layout viewport. Center the small editor in the remaining area.
        if(viewport){
          const syncViewport=()=>{
            if(!dialog.isConnected||!dialog.open){stopViewport();return;}
            const scale=dialog.offsetWidth ? dialog.getBoundingClientRect().width/dialog.offsetWidth : 1;
            if(!Number.isFinite(scale)||scale<=0)return;
            dialog.style.setProperty("--acid-visible-center",((viewport.offsetTop+viewport.height/2)/scale)+"px");
            dialog.style.setProperty("--acid-visible-height",(viewport.height/scale)+"px");
          };
          stopViewport=()=>{
            viewport.removeEventListener("resize",syncViewport);
            viewport.removeEventListener("scroll",syncViewport);
          };
          viewport.addEventListener("resize",syncViewport);
          viewport.addEventListener("scroll",syncViewport);
          dialog.addEventListener("close",stopViewport,{once:true});
          syncViewport();
        }
        edit.focus({preventScroll:true});
      }
      else {
        const selected=dialog.querySelector('.acid-edit-choice[aria-pressed="true"]');
        const first=dialog.querySelector(".acid-edit-choice:not([disabled])");
        (selected||first)?.focus({preventScroll:true});
        if(selected)selected.scrollIntoView({block:"nearest"});
      }
    }
    trigger.addEventListener("click",open);
    field.addEventListener("input",sync);field.addEventListener("change",sync);
    entries.push(sync);sync();
  }
  return ()=>entries.forEach(sync=>sync());
}
