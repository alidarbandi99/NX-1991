// Compact controls use existing form values and event contracts; the original selects
// remain the authoritative banks. No duplicated scientific data or extra workflow pages.
export const ATLAS_NUMBER_LIMITS=Object.freeze({
  landWest:[-180,180],landEast:[-180,180],landSouth:[-85,85],landNorth:[-85,85],
  landLon:[-180,180],landLat:[-84,84],landRadius:[10,20000],landMaxCloud:[0,100]
});
const BANKS=["atlasRecords","landUse","landCrop-bank","landYear","landLayer","landSort","landScene","landIndex","landProperty","landDepth","landStatistic","landRecords"];
const el=(tag,content)=>{const node=document.createElement(tag);if(content!==undefined)node.textContent=content;return node;};
export function mountAtlasInputEditors({i18n,parseAssayInput}){
  const root=document.getElementById("mobileAtlas"),t=k=>i18n.t("land."+k);
  const dialog=el("dialog");dialog.id="atlasCompactEditor";dialog.className="atlas-compact-dialog";dialog.setAttribute("aria-labelledby","atlasCompactTitle");
  const title=el("h3");title.id="atlasCompactTitle";
  const body=el("div"),close=el("button");close.type="button";close.className="atlas-compact-close";
  dialog.append(title,body,close);root.append(dialog);
  close.addEventListener("click",()=>dialog.close());
  dialog.addEventListener("agrinest:dialog-replay",event=>event.preventDefault());
  const label=input=>input.closest("label")?.querySelector("span")?.textContent||input.getAttribute("aria-label")||input.closest("label")?.firstChild?.textContent||t("field");
  function show(input){
    title.textContent=label(input);close.textContent=i18n.t("tissue.close");body.replaceChildren();dialog.showModal();
  }
  function commit(input,value){
    if(dialog.open)dialog.close();input.value=value;input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}));
  }
  function numeric(input){
    if(dialog.open)return;
    const pair=[["landLon","landLat"],["landWest","landSouth"],["landEast","landNorth"]].find(ids=>ids.includes(input.id));
    const originals=pair?pair.map(id=>document.getElementById(id)):[input];
    show(input);
    const form=el("form"),note=el("p"),apply=el("button",t("atlasConfirm"));
    const fields=originals.map(original=>{
      const wrapper=el("label",label(original)),value=el("input");
      value.inputMode="decimal";value.dir="ltr";value.value=original.value;value.setAttribute("aria-label",label(original));
      wrapper.append(value);form.append(wrapper);return {original,value};
    });
    apply.type="submit";note.setAttribute("role","status");
    form.append(note,apply);body.append(form);fields.find(item=>item.original===input).value.focus();
    form.addEventListener("submit",event=>{
      event.preventDefault();
      const values=[];
      for(const {original,value} of fields){
        const n=parseAssayInput(value.value),[min,max]=ATLAS_NUMBER_LIMITS[original.id];
        if(!Number.isFinite(n)||n<min||n>max){note.textContent=label(original)+" · "+t("invalidBounds")+" ("+min+" … "+max+")";value.focus();return;}
        values.push(n);
      }
      dialog.close();
      fields.forEach(({original},i)=>{original.value=String(values[i]);});
      for(const {original} of fields){
        original.dispatchEvent(new Event("input",{bubbles:true}));
        original.dispatchEvent(new Event("change",{bubbles:true}));
      }
    });
  }
  function choose(labelText,options,onSelect,manualInput){
    if(dialog.open)return;
    title.textContent=labelText;close.textContent=i18n.t("tissue.close");body.replaceChildren();dialog.showModal();
    if(manualInput)manualEntry(manualInput);
    const list=el("div");list.className="atlas-bank-list";
    for(const option of options){
      const button=el("button",option.textContent);button.type="button";button.disabled=Boolean(option.disabled);
      button.dataset.atlasChoice=option.value;
      button.setAttribute("aria-pressed",String(Boolean(option.selected)));
      button.addEventListener("click",()=>{dialog.close();onSelect(option.value);});list.append(button);
    }
    if(!options.length)list.append(el("p",t("empty")));
    if (options.length>8) {
      const search=el("input"),empty=el("p",i18n.t("home.noSearchResults"));
      search.type="search";
      search.placeholder=i18n.t("home.search");
      search.setAttribute("aria-label",search.placeholder);
      empty.hidden=true;
      search.addEventListener("input",()=>{
        const term=search.value.trim().toLocaleLowerCase();
        for(const item of list.children) item.hidden=!item.textContent.toLocaleLowerCase().includes(term);
        empty.hidden=Boolean(list.querySelector("button:not([hidden])"));
      });
      body.append(search,empty);
    }
    body.append(list);(list.querySelector('button[aria-pressed="true"]:not(:disabled)')||list.querySelector("button:not(:disabled)"))?.focus();
  }
  function manualEntry(input){
    const form=el("form"),value=el("input"),apply=el("button",t("atlasConfirm"));
    value.value=input.value;value.maxLength=input.maxLength;value.setAttribute("aria-label",label(input));
    apply.type="submit";form.append(value,apply);body.append(form);
    form.addEventListener("submit",event=>{event.preventDefault();commit(input,value.value.trim());});
  }
  function cropBank(input){
    if(dialog.open)return;
    const picker=document.getElementById("landCrop-bank");
    if(!picker)return;
    choose(label(input),Array.from(picker.options).filter(o=>o.value),value=>commit(picker,value),input);
  }
  function bank(input,onSelect){
    if(input.disabled)return;
    choose(label(input),Array.from(input.options),onSelect|| (value=>commit(input,value)));
  }
  for(const id of Object.keys(ATLAS_NUMBER_LIMITS)){
    const input=document.getElementById(id);
    input?.addEventListener("pointerdown",event=>event.preventDefault());
    input?.addEventListener("click",()=>numeric(input));
    input?.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();numeric(input);}});
  }
  const crop=document.getElementById("landCrop");
  crop?.addEventListener("pointerdown",event=>event.preventDefault());
  crop?.addEventListener("click",()=>cropBank(crop));
  crop?.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();cropBank(crop);}});
  const isBank=input=>input?.matches("select")&&(BANKS.includes(input.id)||Boolean(input.closest("#landOutput")));
  // Delegate so dynamically rendered report, comparison and dossier banks use the same compact UI.
  root.addEventListener("pointerdown",event=>{
    const input=event.target.closest("select");
    if(!isBank(input)||input.disabled||event.button!==0)return;
    event.preventDefault();bank(input);
  });
  root.addEventListener("keydown",event=>{
    const input=event.target.closest("select");
    if(!isBank(input)||!["Enter"," "].includes(event.key))return;
    event.preventDefault();bank(input);
  });
  function source(data){
    if(dialog.open)return;
    title.textContent=t("atlasSource");close.textContent=i18n.t("tissue.close");body.replaceChildren();
    let url;
    try { url=new URL(data.source); } catch { url=null; }
    if(url?.protocol!=="https:"||url.username||url.password){
      body.append(el("p",data.provider||data.kind||"—"),el("p",data.retrieved||"—"));
      dialog.showModal();
      return;
    }
    const link=el("a",url.hostname);link.href=url.href;link.target="_blank";link.rel="noopener noreferrer";
    const address=el("p",url.href);
    address.dir="ltr";
    address.className="atlas-source-address";
    body.append(link,address,el("p",data.scene?.datetime||data.retrieved||"—"));
    dialog.showModal();link.focus();
  }
  return {bank,choose,source,close:()=>{if(dialog.open)dialog.close();}};
}
