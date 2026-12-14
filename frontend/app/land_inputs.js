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
  const dialog=el("dialog");dialog.className="atlas-compact-dialog";dialog.setAttribute("aria-labelledby","atlasCompactTitle");
  const title=el("h3");title.id="atlasCompactTitle";
  const body=el("div"),close=el("button");close.type="button";close.className="atlas-compact-close";
  dialog.append(title,body,close);root.append(dialog);
  close.addEventListener("click",()=>dialog.close());
  const mobile=()=>document.documentElement.dataset.uiLayout==="mobile";
  const label=input=>input.closest("label")?.querySelector("span")?.textContent||input.getAttribute("aria-label")||input.closest("label")?.firstChild?.textContent||t("field");
  function show(input){
    title.textContent=label(input);close.textContent=i18n.t("tissue.close");body.replaceChildren();dialog.showModal();
  }
  function commit(input,value){
    if(dialog.open)dialog.close();input.value=value;input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}));
  }
  function numeric(input){
    if(dialog.open||!mobile())return;
    show(input);
    const form=el("form"),value=el("input"),note=el("p"),apply=el("button",t("atlasConfirm"));
    value.inputMode="decimal";value.dir="ltr";value.value=input.value;value.setAttribute("aria-label",title.textContent);
    apply.type="submit";note.setAttribute("role","status");
    form.append(value,note,apply);body.append(form);value.focus();
    form.addEventListener("submit",event=>{
      event.preventDefault();
      const n=parseAssayInput(value.value),[min,max]=ATLAS_NUMBER_LIMITS[input.id];
      if(!Number.isFinite(n)||n<min||n>max){note.textContent=t("invalidBounds")+" ("+min+" … "+max+")";return;}
      commit(input,String(n));
    });
  }
  function choose(labelText,options,onSelect){
    if(dialog.open)return;
    title.textContent=labelText;close.textContent=i18n.t("tissue.close");body.replaceChildren();dialog.showModal();
    const list=el("div");list.className="atlas-bank-list";
    for(const option of options){
      const button=el("button",option.textContent);button.type="button";button.disabled=Boolean(option.disabled);
      button.dataset.atlasChoice=option.value;
      button.setAttribute("aria-pressed",String(Boolean(option.selected)));
      button.addEventListener("click",()=>{dialog.close();onSelect(option.value);});list.append(button);
    }
    if(!options.length)list.append(el("p",t("empty")));
    body.append(list);(list.querySelector('button[aria-pressed="true"]:not(:disabled)')||list.querySelector("button:not(:disabled)"))?.focus();
  }
  function bank(input,onSelect){
    if(input.disabled)return;
    choose(label(input),Array.from(input.options),onSelect|| (value=>commit(input,value)));
  }
  for(const id of Object.keys(ATLAS_NUMBER_LIMITS)){
    const input=document.getElementById(id);
    input?.addEventListener("click",()=>numeric(input));
  }
  const isBank=input=>input?.matches("select")&&(BANKS.includes(input.id)||Boolean(input.closest("#landOutput")));
  // Delegate so dynamically rendered report, comparison and dossier banks use the same compact UI.
  root.addEventListener("pointerdown",event=>{
    const input=event.target.closest("select");
    if(!isBank(input)||!mobile()||input.disabled||event.button!==0)return;
    event.preventDefault();bank(input);
  });
  root.addEventListener("keydown",event=>{
    const input=event.target.closest("select");
    if(!isBank(input)||!mobile()||!["Enter"," "].includes(event.key))return;
    event.preventDefault();bank(input);
  });
  return {bank,choose,close:()=>{if(dialog.open)dialog.close();}};
}
