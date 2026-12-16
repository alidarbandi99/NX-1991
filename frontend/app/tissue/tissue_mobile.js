import { numberFormatter } from "../formatting.js";
import { byId as q } from "../element_lookup.js";
import { workspaceHelp } from "../workspace_help.js";
import { renderTissueOverviewCharts, tissueChartModel } from "./tissue_visuals.js";
import { bindTabNavigation } from "../gestures.js";

const elements = ["N", "P", "K", "Ca", "Mg", "Fe", "Zn", "B"];
const tabs = ["overview", "analysis", "diagnosis", "history"];
const icon = name => '<svg class="dash-icon" aria-hidden="true"><use href="#home-' + name + '"></use></svg>';
const label = key => '<span data-i18n="tissue.' + key + '"></span>';
const action = (key, name, route, cls = "") => '<button type="button" class="' + cls + '" data-tm-action="' + route + '">' + (name ? icon(name) : "") + label(key) + '</button>';
const art = '<svg class="tm-art" viewBox="0 0 210 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="tm-leaf" x2=".7" y2="1"><stop stop-color="var(--ag-green)"/><stop offset=".5" stop-color="color-mix(in srgb, var(--ag-green) 35%, var(--ag-surface))"/><stop offset="1" stop-color="var(--ag-surface)"/></linearGradient><linearGradient id="tm-fade"><stop stop-color="var(--ag-background)"/><stop offset=".4" stop-color="var(--ag-background)" stop-opacity=".85"/><stop offset=".8" stop-color="var(--ag-background)" stop-opacity="0"/></linearGradient></defs><rect width="210" height="100" fill="color-mix(in srgb, var(--ag-green) 15%, var(--ag-surface))"/><path d="M96 108C89 46 134 3 197 -8C199 51 171 93 105 105Z" fill="url(#tm-leaf)" stroke="var(--ag-green)" stroke-width="1.3"/><g fill="none" stroke="var(--ag-text)" stroke-linecap="round"><path d="M101 108Q147 47 193 -2" stroke-width="1.6"/><path d="M121 82Q109 57 116 40M133 68Q127 42 134 25M148 51Q143 26 154 11M164 32Q165 12 174 4M121 82Q149 78 166 61M133 68Q161 65 178 48M148 51Q178 44 189 29M164 32Q183 27 192 13" opacity=".9"/></g><path d="M170 100Q184 73 210 60V100Z" fill="color-mix(in srgb, var(--ag-green) 35%, var(--ag-surface))"/><path d="M119 12H109Q103 12 103 18V28M186 12H196Q202 12 202 18V28M103 72V82Q103 88 109 88H119M202 72V82Q202 88 196 88H186" stroke="var(--ag-text)" stroke-width="3" fill="none" opacity=".85"/><rect width="210" height="100" fill="url(#tm-fade)"/></svg>';
const barAxes = '<svg viewBox="0 0 160 110" aria-hidden="true"><g fill="none" stroke="var(--ag-border)"><path d="M22 10V90H151"/><path d="M22 30H151M22 60H151" stroke-dasharray="3 3"/></g><g fill="var(--ag-muted)" font-size="var(--ag-type-size-9px)" text-anchor="middle">' + ["N","P","K","Ca","Mg","Fe"].map((k,i) => '<text x="' + (33+i*22) + '" y="104">'+k+'</text>').join("") + '</g></svg>';
const radarAxes = '<svg viewBox="0 0 160 110" aria-hidden="true"><g fill="none" stroke="var(--ag-border)"><path d="M80 8 125 34 125 82 80 108 35 82 35 34ZM80 25 110 42 110 74 80 91 50 74 50 42ZM80 42 94 50 94 66 80 74 66 66 66 50ZM80 8V108M35 34 125 82M125 34 35 82"/></g></svg>';

export function mountTissueMobile({ i18n, getState, onNavigate, onBack, onChoose, onRetry }) {
  const root = q("plantTissueDialog");
  const mobile = () => document.documentElement.dataset.uiLayout === "mobile";
  const t = key => i18n.t("tissue." + key);
  const hero = document.createElement("div");
  hero.className = "tm-only tm-hero";
  hero.innerHTML = art + '<div class="tm-hero-icon">'+icon("leaf")+'</div><div><h2>'+label("mobileTitle")+'</h2><p>'+label("mobileSubtitle")+'</p></div>';
  const nav = document.createElement("nav");
  nav.className = "tm-only tm-tabs";
  nav.innerHTML = tabs.map((key,i) => '<button type="button" data-tm-tab="'+key+'">'+label(["overview","analysisSection","mobileDiagnosis","history"][i])+'</button>').join("");
  root.prepend(hero, nav);
  bindTabNavigation(nav, "[data-tm-tab]");
  const dash = document.createElement("div");
  dash.className = "tm-only tm-dashboard";
  dash.innerHTML = '<div class="tm-status"><span id="tmSampleStatus"></span>'+action("mobileSources","layers","diagnosticBank","tm-link")+'</div><div class="tm-stats">'+["mobileSamples","cropCount","mobileLastTest","mobileClassified"].map((key,i)=>'<div>'+icon(["flask","sprout","reports","layers"][i])+label(key)+'<strong data-tm-stat="'+i+'">—</strong></div>').join("")+'</div><div class="tm-pair tm-charts"><article class="tm-card"><header><h3>'+label("mobileNutrients")+'</h3><button type="button" data-tm-action="bars" class="tm-info" aria-label="Information">ⓘ</button></header><div id="tmBars" class="tm-chart"></div><small>'+label("referenceBands")+'</small></article><article class="tm-card"><header><h3>'+label("mobileRadar")+'</h3><button type="button" data-tm-action="radar" class="tm-info" aria-label="Information">ⓘ</button></header><div id="tmRadar" class="tm-chart"></div><small class="tm-legend">'+label("mobileReference")+' · '+label("mobileSample")+'</small></article></div><article class="tm-card"><header><h3>'+label("mobileKey")+' <small>'+label("mobileMidpoint")+'</small></h3>'+action("mobileDetails","","elements","tm-link")+'</header><div class="tm-elements">'+elements.map(k=>'<button type="button" data-tm-element="'+k+'"><b>'+k+'</b><strong>—</strong></button>').join("")+'</div></article><div class="tm-pair"><article class="tm-card"><h3>'+icon("sprout")+label("mobileDiagnosis")+'</h3><div id="tmDiagnosis"></div></article><article class="tm-card"><h3>'+icon("focus")+label("mobileRecommendation")+'</h3><div id="tmAdvice"></div></article></div><button type="button" class="tm-balance" data-tm-action="balance">'+icon("layers")+'<span><b>'+label("mobileBalance")+'</b><small id="tmBalance"></small></span><span>›</span></button><div class="tm-actions">'+action("mobileNew","flask","new")+action("historyCompare","compare","history")+action("mobileReport","reports","report")+'</div>';
  root.insertBefore(dash, q("tissueOverview"));
  const picker = document.createElement("section");
  picker.id = "tissueBankPage";
  picker.className = "tm-bank-page";
  picker.setAttribute("aria-labelledby","tmBankTitle");
  picker.hidden=true;
  root.append(picker);
  const bankKinds={diagnosticBank:"diagnostic",profileBank:"profiles",wueBank:"wue"};
  const infoKinds={barsInfo:"referencePercentNote",radarInfo:"referenceRadarNote"};
  let tab = "overview";
  const pane = (node, value) => { if (node) node.dataset.tmPane = value; };
  const original = q("tissueOverview");
  pane(original,"diagnosis");
  pane(q("tissueOverviewTitle"),"never");
  pane(original.querySelector(".tissue-overview-grid"),"never");
  pane(q("tissueSampleCard"),"diagnosis");
  pane(q("tissueDiagnosticSummary"),"diagnosis");
  pane(q("tissueEditSample"),"diagnosis");
  pane(q("tissueAddResult"),"never");
  pane(q("tissueReferenceOpen"),"never");
  pane(original.querySelector(":scope > .actions"),"never");
  pane(q("tissueMode").closest("label"),"analysis");
  pane(q("tissueScope"),"analysis");
  pane(q("tissueProfilePanel"),"analysis");
  pane(q("tissueCommercialPanel"),"analysis");
  pane(q("tissueDiagnosisPanel"),"analysis diagnosis history");
  const history = q("tissueHistoryTitle").closest("section");
  for (const child of q("tissueDiagnosisPanel").children) {
    pane(child,child === history || child.contains(q("tissueSavedDiagnosis")) ? "history" : child.contains(q("tissueDiagnosisLoad")) ? "diagnosis history" : "analysis");
  }
  for(const id of ["tissueDiagnosisSave","tissueDiagnosisUpdate"]) pane(q(id),"diagnosis");
  for(const id of ["tissueDiagnosisLoad","tissueDiagnosisDuplicate","tissueDiagnosisDelete"]) pane(q(id),"history");
  pane(q("tissueTable").previousElementSibling,"analysis");
  pane(q("tissueTable"),"analysis");
  pane(q("tissueCalculate").parentElement,"analysis diagnosis");
  for(const id of ["tissueCalculate","tissueReset"]) pane(q(id),"analysis");
  for(const id of ["tissueCompare","tissueClearCompare","tissueExport"]) pane(q(id),"diagnosis");
  pane(q("tissueStatus"),"analysis diagnosis history");
  pane(q("tissueComparisons"),"diagnosis");
  pane(q("tissueDiagnosisReport"),"diagnosis");
  pane(q("tissueReportDownloadActions"),"diagnosis");
  pane(q("tissueNutritionEnabled").closest(".water-flow"),"diagnosis");
  const legacyNav = root.querySelector(":scope > nav.actions");
  pane(legacyNav,"never");
  pane(root.querySelector(".tissue-section-nav"),"never");
  pane(q("plantTissueTitle"),"never");
  const bankButtons=[];
  for(const [id,key,labelKey] of [["tissueDiagnosisReference","diagnosticBank","mobileSources"],["tissueProfile","profileBank","mobileProfiles"],["tissueWueReference","wueBank","mobileWue"]]){
    const button=document.createElement("button");button.type="button";button.className="tm-field-bank";button.dataset.tmAction=key;q(id).after(button);bankButtons.push({button,labelKey});
  }
  const refLabel=q("tissueDiagnosisReference").closest("label").querySelector("span");
  const retry = document.createElement("button");
  retry.type = "button"; retry.className = "tm-only tm-retry"; retry.dataset.tmAction = "retry";
  dash.append(retry);
  const emptyDiagnosis=document.createElement("section");
  emptyDiagnosis.className="tm-only tm-card tm-empty-diagnosis";
  pane(emptyDiagnosis,"diagnosis");
  emptyDiagnosis.innerHTML='<p>'+label("mobileAwaiting")+'</p>'+action("analysisSection","flask","analysis");
  q("tissueDiagnosisReport").before(emptyDiagnosis);
  const newHistory=document.createElement("div");
  newHistory.className="tm-only tm-history-actions";pane(newHistory,"history");
  newHistory.innerHTML=action("mobileNew","flask","new");
  q("tissueDiagnosisPanel").before(newHistory);
  function translate(node) { node.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = i18n.t(el.dataset.i18n); }); }
  function emptyChart(target, axes) {
    target.innerHTML = axes + '<span class="tm-empty"></span>';
    target.lastElementChild.textContent = t("mobileNoData");
  }
  function renderCharts(model) {
    emptyChart(q("tmBars"),barAxes); emptyChart(q("tmRadar"),radarAxes);
    renderTissueOverviewCharts(q("tmBars"),q("tmRadar"),model,t,v=>numberFormatter(i18n.getLocale(),{maximumFractionDigits:1}).format(v));
  }
  function renderDiagnosis(result, model) {
    const d = q("tmDiagnosis"), advice = q("tmAdvice");
    d.replaceChildren(); advice.replaceChildren();
    const line = (target, value) => { const p = document.createElement("p"); p.textContent=value; target.append(p); };
    if (!result?.rows) { line(d,t("mobileAwaiting")); line(advice,t("mobileAwaiting")); return; }
    line(d,t("sufficient") + ": " + model.counts.sufficient + "/" + model.classified);
    for (const k of ["below","above","toxicity"]) if (model.counts[k]) line(d,t(k)+": "+model.counts[k]);
    const actions = result.rows.filter(r => result.priorities.includes(r.element) || r.action === "resample");
    for (const row of actions.slice(0,3)) line(advice,row.element+" · "+t(row.action));
    if (!actions.length) line(advice,t("noPriority"));
  }
  function render() {
    translate(hero); translate(nav); translate(dash); translate(emptyDiagnosis); translate(newHistory);
    if(mobile())refLabel.textContent=[t("cropLabel"),t("stageLabel"),t("organLabel")].join(" · ");
    const state = getState(), model = tissueChartModel(state.result?.rows);
    const values = ["tissueOverviewSamples","tissueOverviewCrops","tissueOverviewDate","tissueOverviewMeasured"];
    dash.querySelectorAll("[data-tm-stat]").forEach((node,i)=>{node.textContent=state.ready ? q(values[i]).textContent : "—";});
    q("tmSampleStatus").textContent = state.result?.rows ? (q("tissueDiagnosisName").value || t("analyzed")) : state.result ? t("analyzed") : t("mobileNoSample");
    dash.querySelectorAll("[data-tm-element]").forEach(node=>{
      const point=model.points.find(p=>p.element===node.dataset.tmElement);
      node.querySelector("strong").textContent=point ? numberFormatter(i18n.getLocale(),{maximumFractionDigits:1}).format(point.value)+"%" : "—";
    });
    emptyDiagnosis.hidden=Boolean(state.result);
    renderCharts(model); renderDiagnosis(state.result,model);
    q("tmBalance").textContent=state.result?.rows ? ["dris","cnd"].map(k=>k.toUpperCase()+": "+(state.result[k]?.available?t("analyzed"):t(state.result[k]?.reason||"mobileNoNorm"))).join(" · ") : t("mobileNoNorm");
    dash.querySelector('[data-tm-action="report"]').disabled=!state.result;
    dash.querySelector('[data-tm-action="new"]').disabled=!state.ready;
    retry.hidden=state.ready; retry.textContent=t("mobileRetry");
    for(const button of dash.querySelectorAll('[data-tm-action$="Bank"]'))button.disabled=!state.ready;
    for(const {button,labelKey} of bankButtons){button.textContent=t(labelKey);button.disabled=!state.ready;}
  }
  function show(next) {
    tab=tabs.includes(next)||bankKinds[next]||infoKinds[next]?next:"overview";
    const bankPage=Boolean(bankKinds[tab]||infoKinds[tab]);
    root.toggleAttribute("data-tm-bank",bankPage);picker.hidden=!bankPage;
    root.dataset.tmTab=tab;
    nav.querySelectorAll("button").forEach(b=>{if(b.dataset.tmTab===tab)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
    root.querySelectorAll("[data-tm-pane]").forEach(node=>node.toggleAttribute("data-tm-visible",node.dataset.tmPane.split(" ").includes(tab)));
    if (mobile()) {
      root.closest(".workspace")?.scrollTo({top:0,behavior:"instant"});
      root.closest(".app-shell")?.scrollTo({top:0,behavior:"instant"});
    }
    render();
    if(bankKinds[tab])selectBank(bankKinds[tab]);
    else if(infoKinds[tab]){picker.replaceChildren();const title=document.createElement("h2");title.id="tmBankTitle";title.textContent=t("mobileDetails");const note=document.createElement("p");note.textContent=t(infoKinds[tab]);picker.append(title,note);}
    else workspaceHelp(nav, "tissue." + tab, i18n.getLocale());
  }
  function route(next) { if (onNavigate && next!==tab) onNavigate(next); else show(next); }
  function focus(id) { const node=q(id); node?.scrollIntoView({block:"center"}); node?.focus({preventScroll:true}); }
  function selectBank(kind) {
    picker.dataset.navigationKey=kind;
    const state=getState();
    const records=kind==="diagnostic"?state.references:kind==="profiles"?state.profiles:state.wue;
    picker.replaceChildren();
    const title=document.createElement("h2");title.id="tmBankTitle";title.textContent=t({diagnostic:"mobileSources",profiles:"mobileProfiles",wue:"mobileWue"}[kind]);picker.append(title);
    const search=document.createElement("input");search.type="search";search.placeholder=t("mobileSearch");search.setAttribute("aria-label",t("mobileSearch"));picker.append(search);
    const filters=document.createElement("div");filters.className="tm-bank-switch";picker.append(filters);
    function filter(key,titleKey) {
      const select=document.createElement("select");select.setAttribute("aria-label",t(titleKey));select.add(new window.Option(t("mobileAll")+" · "+t(titleKey),""));
      for(const v of [...new Set(records.map(r=>r[key]).filter(Boolean))])select.add(new window.Option(t(v),v));
      select.addEventListener("change",populate);filters.append(select);return select;
    }
    const crop=filter("crop","cropLabel"), stage=filter("stage","stageLabel");
    const list=document.createElement("div");list.className="tm-bank-list";picker.append(list);
    function populate(){
      list.replaceChildren();const term=search.value.trim().toLocaleLowerCase();
      records.forEach((record,index)=>{
        const title=record.label_en ? (i18n.getLocale()==="fa"&&record.label_fa?record.label_fa:record.label_en) : record.name || [record.crop,record.stage,record.organ].filter(Boolean).map(t).join(" · ");
        const source=record.source || "";
        const text=[title,source,record.id,record.crop,record.stage,record.organ,record.cultivar].filter(Boolean).join(" ").toLocaleLowerCase();
        if((crop.value&&record.crop!==crop.value)||(stage.value&&record.stage!==stage.value)||!text.includes(term))return;
        const button=document.createElement("button");button.type="button";const b=document.createElement("b");b.textContent=title;button.append(b);
        if(source){const s=document.createElement("small");s.textContent=source;button.append(s);}
        const selected=kind==="diagnostic"?q("tissueDiagnosisReference").value===record.id:kind==="wue"?q("tissueWueReference").value===record.id:q("tissueProfile").value===(index<state.factoryCount?"f:"+index:"u:"+(index-state.factoryCount));
        button.setAttribute("aria-pressed",String(selected));button.onclick=()=>{onChoose(kind,record,index);onBack();};list.append(button);
      });
      if(!list.children.length){const p=document.createElement("p");p.textContent=t("mobileNoResults");list.append(p);}
    }
    search.addEventListener("input",populate);populate();
  }
  function openBanks(kind="diagnostic"){route({diagnostic:"diagnosticBank",profiles:"profileBank",wue:"wueBank"}[kind]||"diagnosticBank");}
  picker.addEventListener("keydown",event=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();if(!event.repeat)onBack();}});
  function handleAction(key) {
    if(bankKinds[key]){route(key);return;}
    if(key==="retry"){void onRetry();return;}
    if(key==="bars"||key==="radar"){route(key+"Info");return;}
    if(key==="new"){q("tissueNewSample").click();route("analysis");return;}
    if(key==="history"){route("history");return;}
    if(key==="analysis"){route("analysis");return;}
    if(key==="elements"){route("analysis");focus("tissueTable");return;}
    route("diagnosis");focus("tissueDiagnosisReport");
  }
  root.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button)return;
    if(button.dataset.tmTab)route(button.dataset.tmTab);
    else if(button.dataset.tmAction)handleAction(button.dataset.tmAction);
    else if(button.dataset.tmElement){route("analysis");const input=root.querySelector('[data-tissue-element="'+button.dataset.tmElement+'"]');input?.scrollIntoView({block:"center"});input?.focus();}
  });
  i18n.onLocaleChange(() => { show(tab); });
  show("overview");
  return {render,show,route,mobile,openBanks};
}
