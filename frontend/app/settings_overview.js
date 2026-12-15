import { workspaceHelp } from "./workspace_help.js";
import { storageGet, storageSet } from "./storage.js";
import { settingsTranslations, translateSettings } from "../i18n/settings_messages.js";
import { isLocalRuntime } from "../runtime/client.js";
import { WORLD } from "./land_layers.js";

const layout = "<svg class=\"symbols\" aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\"><defs><symbol id=\"st-search\" viewBox=\"0 0 24 24\"><circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"m16 16 5 5\"/></symbol><symbol id=\"st-bell\" viewBox=\"0 0 24 24\"><path d=\"M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20h4\"/></symbol><symbol id=\"st-user\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"7\" r=\"4\"/><path d=\"M4 21v-2a8 8 0 0 1 16 0v2z\"/></symbol><symbol id=\"st-factory\" viewBox=\"0 0 24 24\"><path d=\"M3 21V10l7-4v7l6-4v12zM16 21h5V3h-5v6M6 17h2m4 0h2m4-10h3\"/></symbol><symbol id=\"st-plc\" viewBox=\"0 0 24 24\"><rect x=\"5\" y=\"5\" width=\"14\" height=\"14\" rx=\"2\"/><path d=\"M8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3m14-8h3m-3 4h3m-3 4h3M9 10h6v4H9z\"/></symbol><symbol id=\"st-bluetooth\" viewBox=\"0 0 24 24\"><path d=\"m6 6 12 12-6 4V2l6 4L6 18\"/></symbol><symbol id=\"st-lock\" viewBox=\"0 0 24 24\"><rect x=\"5\" y=\"10\" width=\"14\" height=\"11\" rx=\"2\"/><path d=\"M8 10V7a4 4 0 0 1 8 0v3m-4 4v3\"/></symbol><symbol id=\"st-drop\" viewBox=\"0 0 24 24\"><path d=\"M12 2C8 8 4 11 4 16a8 8 0 0 0 16 0c0-5-4-8-8-14Z\"/></symbol><symbol id=\"st-flask\" viewBox=\"0 0 24 24\"><path d=\"M9 3h6m-5 0v7L4 20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1l-6-10V3M7 16h10\"/></symbol><symbol id=\"st-gauge\" viewBox=\"0 0 24 24\"><path d=\"M3 18a9 9 0 1 1 18 0M12 15l4-5M6 14l-2-1m16 0-2 1M12 6v2\"/><circle cx=\"12\" cy=\"16\" r=\"1\"/></symbol><symbol id=\"st-temp\" viewBox=\"0 0 24 24\"><path d=\"M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Z M12 9v8\"/></symbol><symbol id=\"st-leaf\" viewBox=\"0 0 24 24\"><path d=\"M3 21c4-7 9-12 17-17M5 17C0 7 11 4 21 3c0 10-4 19-16 14Z\"/></symbol><symbol id=\"st-layers\" viewBox=\"0 0 24 24\"><path d=\"m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5\"/></symbol><symbol id=\"st-volume\" viewBox=\"0 0 24 24\"><path d=\"M4 4h16l-2 17H6zM8 9h4m-3 4h4m-3 4h4\"/></symbol><symbol id=\"st-wave\" viewBox=\"0 0 24 24\"><path d=\"M2 13h5l3-9 4 16 3-7h5\"/></symbol><symbol id=\"st-tank\" viewBox=\"0 0 24 24\"><ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5v14c0 4 18 4 18 0V5M3 12c0 4 18 4 18 0\"/></symbol><symbol id=\"st-pump\" viewBox=\"0 0 24 24\"><rect x=\"5\" y=\"6\" width=\"14\" height=\"12\" rx=\"2\"/><path d=\"M2 9h3v6H2zM19 9h3v6h-3M8 9v6m4-6v6m4-6v6M7 18v3m10-3v3M4 21h16\"/></symbol><symbol id=\"st-valve\" viewBox=\"0 0 24 24\"><path d=\"m4 8 8 4-8 4zm16 0-8 4 8 4zM12 12V3M7 3h10M1 12h3m16 0h3\"/></symbol><symbol id=\"st-fan\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 12c-8-1-8-7-3-7 2 0 3 4 3 7Zm0 0c7-4 11 1 7 4-2 1-5-1-7-4Zm0 0c1 8-5 10-7 5-1-2 3-4 7-5Z\"/></symbol><symbol id=\"st-auto\" viewBox=\"0 0 24 24\"><path d=\"M21 10a9 9 0 0 0-16-5L2 8m0-5v5h5m-4 6a9 9 0 0 0 16 5l3-3m0 5v-5h-5\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></symbol><symbol id=\"st-hand\" viewBox=\"0 0 24 24\"><path d=\"M8 13V5a2 2 0 0 1 4 0v6-2a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v5a6 6 0 0 1-6 6h-2c-2 0-4-2-7-6l-2-3a2 2 0 0 1 3-2z\"/></symbol><symbol id=\"st-alert\" viewBox=\"0 0 24 24\"><path d=\"M12 3 2 21h20ZM12 9v5m0 3v1\"/></symbol><symbol id=\"st-chev\" viewBox=\"0 0 24 24\"><path d=\"m9 5 7 7-7 7\"/></symbol><symbol id=\"st-home\" viewBox=\"0 0 24 24\"><path d=\"m3 11 9-8 9 8v10h-6v-6H9v6H3z\"/></symbol><symbol id=\"st-modules\" viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/></symbol><symbol id=\"st-map\" viewBox=\"0 0 24 24\"><path d=\"m8 10 6-6 6 6-6 6zM5 7l4 4-4 4-4-4zM15 17l4-4 4 4-4 4zM9 15l-4 4m-2 2 2-2m4 0-4-4\"/><path d=\"M4 20a6 6 0 0 0 6-6\"/></symbol><symbol id=\"st-report\" viewBox=\"0 0 24 24\"><path d=\"M3 21h18M5 17v-6h3v6m3 0V7h3v10m3 0V3h3v14\"/></symbol><symbol id=\"st-gear\" viewBox=\"0 0 24 24\"><path d=\"m10 3-1 3-3 1-3 3 2 3-1 3 3 3 3-1 3 3 3-2 3-1 1-4-2-3 1-3-3-2-3 1z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></symbol><symbol id=\"st-doc\" viewBox=\"0 0 24 24\"><path d=\"M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h8\"/></symbol><symbol id=\"st-ruler\" viewBox=\"0 0 24 24\"><path d=\"M3 16 16 3l5 5L8 21zM8 12l3 3m1-7 3 3m1-7 3 3\"/></symbol><symbol id=\"st-lang\" viewBox=\"0 0 24 24\"><path d=\"M3 5h11M8 3v2m-4 3q2 6 8 9m-1-12q-1 7-8 11M13 21l4-10 4 10m-6-4h4\"/></symbol><symbol id=\"st-shield\" viewBox=\"0 0 24 24\"><path d=\"M12 2 3 6v6c0 5 5 8 9 10 4-2 9-5 9-10V6zM8 12l3 3 5-6\"/></symbol><symbol id=\"st-cloud\" viewBox=\"0 0 24 24\"><path d=\"M6 18a4 4 0 0 1-1-8 7 7 0 0 1 13-1 4 4 0 0 1 0 9M12 22V12m-4 4 4-4 4 4\"/></symbol><symbol id=\"st-sync\" viewBox=\"0 0 24 24\"><path d=\"M20 8a8 8 0 0 0-14-3L3 8m0-5v5h5M4 16a8 8 0 0 0 14 3l3-3m0 5v-5h-5\"/></symbol><symbol id=\"st-users\" viewBox=\"0 0 24 24\"><circle cx=\"10\" cy=\"7\" r=\"3\"/><path d=\"M3 21v-3a7 7 0 0 1 14 0v3M17 4a3 3 0 0 1 0 6m2 4q3 1 3 6\"/></symbol><symbol id=\"st-tool\" viewBox=\"0 0 24 24\"><path d=\"m14 4 3 3 4-4a7 7 0 0 1-8 10l-8 8-3-3 8-8a7 7 0 0 1 4-6z\"/></symbol><symbol id=\"st-history\" viewBox=\"0 0 24 24\"><path d=\"M3 11a9 9 0 1 1 2 7M3 4v7h7m2-5v7l4 2\"/></symbol><symbol id=\"st-download\" viewBox=\"0 0 24 24\"><path d=\"M12 3v12m-5-5 5 5 5-5M3 17v4h18v-4\"/></symbol><symbol id=\"st-wifi\" viewBox=\"0 0 24 24\"><path d=\"M2 8q10-8 20 0M5 12q7-6 14 0m-11 4q4-3 8 0M12 20h.1\"/></symbol><symbol id=\"st-palette\" viewBox=\"0 0 24 24\"><path d=\"M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 1-4c-2-2 0-3 2-3h2c5 0 2-11-7-11z\"/><circle cx=\"7\" cy=\"10\" r=\"1\"/><circle cx=\"12\" cy=\"7\" r=\"1\"/><circle cx=\"17\" cy=\"9\" r=\"1\"/></symbol><symbol id=\"st-scale\" viewBox=\"0 0 24 24\"><path d=\"M4 4h16v16H4zM8 16 16 8M11 8h5v5M8 11v5h5\"/></symbol><symbol id=\"st-info\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 10v7m0-11h.1\"/></symbol><symbol id=\"st-check\" viewBox=\"0 0 24 24\"><path d=\"m5 12 5 5L20 7\"/></symbol><symbol id=\"st-bank\" viewBox=\"0 0 24 24\"><path d=\"M5 3h14l-1 4 3 5v9H3v-9l3-5zM6 7h12m-6 11c-5-1-5-6 0-5 5-3 7 0 0 5z\"/></symbol><symbol id=\"st-globe\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><ellipse cx=\"12\" cy=\"12\" rx=\"4\" ry=\"9\"/><path d=\"M3 12h18\"/></symbol><symbol id=\"st-monitor\" viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"13\" rx=\"2\"/><path d=\"M8 21h8m-4-4v4\"/></symbol></defs></svg><section class=\"hero\"><div class=\"hero-badge\"><svg class=\"ic\"><use href=\"#st-gear\"/></svg></div><div><h1>Settings</h1><p>System, devices, users &amp; preferences</p></div><svg class=\"hero-art\" viewBox=\"0 0 240 100\" preserveAspectRatio=\"xMidYMid slice\" aria-hidden=\"true\"><defs><linearGradient id=\"st-leaf1\" x1=\"0\" y1=\"1\" x2=\"1\" y2=\"0\"><stop stop-color=\"var(--ag-surface)\"/><stop offset=\".4\" stop-color=\"color-mix(in srgb, var(--ag-green) 48%, var(--ag-surface))\"/><stop offset=\".8\" stop-color=\"var(--ag-green)\"/><stop offset=\"1\" stop-color=\"var(--ag-text)\"/></linearGradient><linearGradient id=\"st-metal2\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"var(--ag-text)\"/><stop offset=\".3\" stop-color=\"color-mix(in srgb, var(--ag-cyan) 25%, var(--ag-surface))\"/><stop offset=\".6\" stop-color=\"var(--ag-border)\"/><stop offset=\"1\" stop-color=\"var(--ag-background)\"/></linearGradient><radialGradient id=\"st-ring\"><stop stop-color=\"var(--ag-background)\"/><stop offset=\".72\" stop-color=\"color-mix(in srgb, var(--ag-cyan) 22%, var(--ag-surface))\"/><stop offset=\"1\" stop-color=\"var(--ag-cyan)\"/></radialGradient><radialGradient id=\"st-dew\"><stop stop-color=\"var(--ag-text)\" stop-opacity=\".9\"/><stop offset=\".4\" stop-color=\"var(--ag-text)\" stop-opacity=\".5\"/><stop offset=\"1\" stop-color=\"var(--ag-surface)\" stop-opacity=\".7\"/></radialGradient></defs><path d=\"M132 100Q106 43 51 15M143 100Q143 35 172 12M197 100Q205 48 240 37\" stroke=\"var(--ag-green)\" fill=\"none\" stroke-width=\"3\"/><path d=\"M125 82C80 76 76 26 36 14C87 2 128 21 125 82Z\" fill=\"url(#st-leaf1)\" stroke=\"var(--ag-green)\"/><path d=\"M133 91C136 46 153 15 182 11C178 46 164 78 133 91Z\" fill=\"url(#st-leaf1)\"/><path d=\"M204 97C198 61 216 32 246 30C241 68 232 87 204 97Z\" fill=\"url(#st-leaf1)\"/><g stroke=\"var(--ag-text)\" fill=\"none\" opacity=\".65\"><path d=\"M45 15Q94 36 125 82M74 30l0 16m17-4-2 17m17-2 12-9M141 81l34-65m-28 48 15-8\"/></g><circle cx=\"100\" cy=\"46\" r=\"7\" fill=\"url(#st-dew)\"/><circle cx=\"143\" cy=\"35\" r=\"5\" fill=\"url(#st-dew)\"/><g transform=\"translate(172 57) rotate(12)\"><path id=\"st-gearShape\" d=\"M-8-44H8L11-35 20-31 29-35 40-24 36-15 40-7 49-4V11L40 14 36 22 39 31 28 42 19 37 10 40 7 49H-8L-11 40-20 36-29 40-40 29-35 20-39 11-48 8V-7L-39-11-35-20-39-29-28-40-19-35-11-39Z\" fill=\"url(#st-metal2)\" stroke=\"var(--ag-cyan)\" stroke-width=\"1.2\"/><circle r=\"31\" fill=\"url(#st-ring)\" stroke=\"var(--ag-cyan)\" stroke-width=\"3\"/><path d=\"M-21 19Q-23-17 23-23Q17 13-21 19Z\" fill=\"url(#st-leaf1)\" stroke=\"var(--ag-green)\"/><path d=\"M-24 24Q-1-1 17-17\" fill=\"none\" stroke=\"var(--ag-text)\" stroke-width=\"2\"/></g></svg></section><nav class=\"tabs\" aria-label=\"Settings tabs\" role=\"tablist\"></nav><div id=\"st-panel\" role=\"tabpanel\" class=\"panel\"></div><p class=\"caption\" role=\"status\" id=\"st-status\"></p><template id=\"st-farmArt\"><svg class=\"art\" viewBox=\"0 0 52 55\" aria-hidden=\"true\"><defs><linearGradient id=\"st-farmSky\" x2=\"0\" y2=\"1\"><stop stop-color=\"color-mix(in srgb, var(--ag-cyan) 18%, var(--ag-surface))\"/><stop offset=\"1\" stop-color=\"var(--ag-background)\"/></linearGradient></defs><rect width=\"52\" height=\"55\" fill=\"url(#st-farmSky)\" rx=\"7\"/><path d=\"M0 40h52v15H0z\" fill=\"var(--ag-surface)\"/><path d=\"M4 47V21L25 5l23 16v26z\" fill=\"color-mix(in srgb, var(--ag-green) 12%, var(--ag-surface))\" fill-opacity=\".65\" stroke=\"var(--ag-cyan)\" stroke-width=\"1.5\"/><path d=\"M4 22h44M4 32h44M25 5v42M13 15v32M36 14v33M4 47h44\" fill=\"none\" stroke=\"var(--ag-border)\"/><path d=\"M6 43q4-9 7 0 5-10 8 0 5-11 8 0 5-9 8 0 5-10 8 0\" fill=\"var(--ag-green)\"/></svg></template>";
const tabs = ["General", "Devices", "Connectivity", "System", "About"];
const localKey = "agrinest.settings.preference-backup.v1";
const autoKey = "agrinest.settings.preference-backup-auto.v1";
const preferenceIds = { theme: "themeSelect", locale: "languageSelect", ui_scale: "uiScaleSelect", volume_unit: "configVolumeUnit", solid_dose_unit: "configSolidDoseUnit", liquid_dose_unit: "configLiquidDoseUnit" };
const escapeText = value => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
export function mountSettingsOverview({ i18n, shell, api, settings }) {
  const workspace = document.getElementById("mobileSettings");
  const root = document.createElement("section");
  root.id = "settingsOverview";
  root.innerHTML = layout;
  workspace.prepend(root);
  const preferenceHeading = document.createElement("h2");
  preferenceHeading.id = "settingsPreferenceHeading";
  preferenceHeading.hidden = true;
  root.after(preferenceHeading);
  const $ = selector => root.querySelector(selector);
  const q = id => document.getElementById(id);
  const tr = value => translateSettings(value, i18n.getLocale());
  const ic = name => '<svg class="ic" aria-hidden="true"><use href="#st-' + name + '"/></svg>';
  const arrow = ic("chev");
  const prefs = {};
  let active = "General";
  let preferenceDetail = "overview";
  let openInfo;
  let auto = storageGet(autoKey, false) === true;
  const dialog = document.createElement("dialog");
  dialog.id = "settingsActionDialog";
  dialog.className = "settings-action-dialog";
  dialog.setAttribute("aria-label", "Settings");
  dialog.innerHTML = '<h2></h2><div class="settings-action-body"></div><button type="button" class="btn btn--outline">Close</button>';
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  document.body.append(dialog);
  const body = dialog.querySelector(".settings-action-body");
  function note(title, message, actions = []) {
    dialog.querySelector("h2").textContent = tr(title);
    dialog.setAttribute("aria-label", tr(title));
    dialog.querySelector(":scope > button").textContent = tr("Close");
    const p = document.createElement("p");
    p.textContent = tr(message);
    body.replaceChildren(p);
    for (const [label, fn] of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn--outline";
      button.textContent = tr(label);
      button.addEventListener("click", fn);
      body.append(button);
    }
    openInfo = undefined;
    if (!dialog.open) dialog.showModal();
  }
  function selected(id) {
    const node = q(id);
    return escapeText(node?.selectedOptions?.[0]?.textContent || node?.value || "—");
  }
  function refreshValues() {
    prefs.language = selected("languageSelect");
    prefs.theme = selected("themeSelect");
    prefs.scale = selected("uiScaleSelect");
    prefs.volume = selected("configVolumeUnit");
    prefs.solid = selected("configSolidDoseUnit");
    prefs.liquid = selected("configLiquidDoseUnit");
    prefs.batch = selected("configLiters");
    prefs.history = selected("solverHistoryLimit");
    prefs.version = escapeText(q("appVersion")?.textContent || "—");
    prefs.equipment = selected("stockEquipmentProfile");
    prefs.cultivation = selected("cropFilter-cultivation");
    prefs.substrate = selected("cropFilter-substrates");
    prefs.auto = tr(auto ? "On" : "Off");
  }
function row(icon,label,key,state='',sub=''){return `<button class="row" data-open="${key}">${ic(icon)}<span class="label">${label}${sub?`<small>${sub}</small>`:''}</span>${state?`<span class="state">${state}</span>`:arrow}</button>`}
function card(icon,title,rows,color='#159d46',wide=false){return `<section class="card ${wide?'wide':''}" data-accent="${color}"><h2>${ic(icon)}${title}</h2><div class="rows">${rows.join('')}</div></section>`}
const shortcut=(icon,label,key)=>`<button class="shortcut" data-open="${key}">${ic(icon)}<span>${label}</span>${arrow}</button>`;
const quick=(art,title,subtitle,key)=>`<button data-open="${key}">${art}<span><b>${title}</b><small>${subtitle}</small></span>${arrow}</button>`;
function heading(icon,title,sub){return `<div class="detailhead">${ic(icon)}<div><h2>${title}</h2><small>${sub}</small></div></div>`}
function status(text){return `<div class="statusline">${ic('lock')}<span>${text}</span></div>`}
function facts(a){return `<div class="factgrid">${a.map(([v,l])=>`<div class="fact"><strong>${v}</strong><small>${l}</small></div>`).join('')}</div>`}
function group(cards){return `<div class="groups">${cards.join('')}</div>`}
function general(){return `<div class="quick">${quick($('#st-farmArt').innerHTML,'Farm Profile','—','farm')}${quick(`<span class="bubble">${ic('ruler')}</span>`,'Units',`${prefs.volume} · ${prefs.solid} · ${prefs.liquid}`,'units')}${quick(`<span class="bubble blue">${ic('lang')}</span>`,'Language',prefs.language,'language')}</div>`+group([
card('leaf','Cultivation Type',[row('leaf','Cultivation Type','cultivation',prefs.cultivation),row('layers','Substrate (Coco, Perlite…)','substrate',prefs.substrate)]),
card('layers','System Mode',[row('monitor','Offline (Local)','offline'),row('cloud','Online (Cloud analysis)','online'),row('sync','Hybrid / cloud sync','hybrid',tr('Unavailable'))],'#0ba27d'),
card('users','User & Access',[row('user','Users & roles','users',tr('Unavailable')),row('shield','Permissions','permissions',tr('Unavailable')),row('doc','View saved records','activity')]),
card('bell','Notifications & Alerts',[row('flask','EC / pH review','ecalert'),row('pump','Injection / pump review','pumpalert'),row('temp','Climate readings & alerts','climatealert')],'#d58d08'),
card('tank','Preference backup',[row('sync','Auto backup','autobackup',prefs.auto),row('download','Backup now','backup'),row('history','Restore from backup','restore')],'#04a5a3'),
card('tool','System & Maintenance',[row('gauge','Device calibration','calibration'),row('download','App & database update','update'),row('wave','Diagnostics & test','diagnostics')],'#d48c09'),
card('palette','Display & Accessibility',[row('palette','Theme','theme',prefs.theme),row('scale','UI scale','scale',prefs.scale)],'#7954c5'),
card('flask','Nutrition Defaults',[row('volume','Default batch volume','batch',prefs.batch+' '+prefs.volume),row('history','Solver history limit','history',prefs.history),row('gear','Specialist calculation settings','nutritionExpert'),row('shield','Documented nutrient limits','nutritionLimits'),row('flask','Specialist chemistry evidence','nutritionChemistry')],'#1389b9')
])+`<div class="shortcuts">${shortcut('bank','Fertilizer & Formula Bank','bank')}${shortcut('gauge','Sensor Calibration','calibration')}${shortcut('plc','PLC / IoT Settings','plc')}</div>`}
function devices(){return heading('plc','Devices & instrumentation','Equipment profiles · calibration · sensor evidence')+status('Read-only setup. Physical control requires independent commissioning.')+facts([['12','Max. tank channels'],[prefs.equipment,'Selected profile'],['—','Live readings']])+group([
card('pump','Equipment profiles',[row('doc','Select / create profile','equipment'),row('download','Import / export profile','equipmentio'),row('pump','Pump calibration curve','pumpcurve')]),card('gauge','Sensor calibration',[row('gauge','Flowmeter conversion','flowmeter'),row('flask','EC / pH sensors','sensors'),row('temp','Temperature sensors','sensors'),row('gauge','Verified measurement uncertainty','nutritionUncertainty')],'#008ebf'),card('plc','Controller setup',[row('plc','Register mapping','plc'),row('bluetooth','Gateway binding','gateway'),row('monitor','Live sensor monitor','monitor')],'#754bc5'),card('tank','Tanks & delivery',[row('tank','Tank setup / inventory','tanks'),row('layers','Injection configuration','injection'),row('shield','Safety review','safety')])])}
function connectivity(){return heading('wifi','Connectivity','Local runtime · verified external links')+status('Runtime is selected by the installed build. Network availability is not cloud synchronization.')+'<p class="caption" id="st-network" role="status"></p>'+group([card('monitor','Runtime & network',[row('monitor','Local / offline runtime','offline'),row('wifi','Network status','network'),row('info','API health','health')],'#0794ba'),card('cloud','Online climate analysis',[row('cloud','Available cloud providers','cloudproviders'),row('shield','Data-sharing consent','consent'),row('sync','Cloud sync','hybrid')],'#0a9c65'),card('plc','Wired connection',[row('plc','Modbus TCP / RTU','plc'),row('wave','Connection probe','probe'),row('shield','Read-only permissions','safety')],'#7954c5'),card('bluetooth','Bluetooth gateway',[row('bluetooth','Authenticated binding','gateway'),row('doc','Signed evidence','gateway'),row('history','Recover checkpoint','gateway')],'#168ac8')])}
function system(){return heading('gear','System & Maintenance','Preferences · records · diagnostics')+group([card('palette','Appearance',[row('palette','Theme','theme',prefs.theme),row('scale','UI scale','scale',prefs.scale),row('lang','Language','language',prefs.language)],'#7954c5'),card('ruler','Units & nutrition',[row('ruler','Measurement units','units'),row('volume','Default batch volume','batch',prefs.batch+' '+prefs.volume),row('bank','Solver and formula bank','bank')],'#099fa0'),card('history','History & records',[row('history','Solver history limit','history',prefs.history),row('doc','View saved records','reports'),row('history','Clear solver history','clearhistory')]),card('tank','Preference backup',[row('sync','Auto backup','autobackup',prefs.auto),row('download','Export / backup','backup'),row('history','Restore from backup','restore')],'#0b96ab'),card('tool','Maintenance',[row('wave','Diagnostics & test','diagnostics'),row('download','App & database update','update'),row('gauge','Device calibration','calibration')],'#d58d08'),card('shield','Privacy & safety',[row('shield','Data-sharing consent','consent'),row('lock','Physical control lock','safety'),row('info','Access management','permissions')],'#0a8d50')])}
function about(){return heading('info','About AGRINEST','Smart Farming Platform · NutriLab')+`<section class="card about-card"><div class="about-mark">${ic('leaf')}</div><h2 class="about-title">AGRINEST · NutriLab</h2><p class="caption">One scientific core · multiple platforms</p></section>`+facts([[String(q('languageSelect')?.options.length ?? '—'),'Languages'],[String(q('themeSelect')?.options.length ?? '—'),'Themes'],[prefs.version,'Installed version']])+group([card('info','Application',[row('info','Version & build','version'),row('monitor','Supported platforms','platforms'),row('wave','System diagnostics','diagnostics')],'#078dbd'),card('doc','Documentation',[row('doc','User guide','docs'),row('shield','Licenses & notices','licenses'),row('doc','Security policy','security')],'#0a9d58'),card('globe','Project & support',[row('globe','Project source','project'),row('doc','Report an issue','support'),row('info','Release information','update')],'#7954c5')])}
const panels={General:general,Devices:devices,Connectivity:connectivity,System:system,About:about};
  function localize() {
    const walker = document.createTreeWalker(root, window.NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const value = node.textContent.trim();
      if (Object.prototype.hasOwnProperty.call(settingsTranslations, value)) node.textContent = tr(value);
    }
  }
  function render(tab = active) {
    active = tab;
    refreshValues();
    $(".tabs").innerHTML = tabs.map(name => {
      const current = name === tab;
      return '<button type="button" role="tab" aria-controls="st-panel" id="st-tab-' + name
        + '" tabindex="' + (current ? "0" : "-1") + '" aria-selected="' + current + '" data-tab="' + name + '">' + name + '</button>';
    }).join("");
    $("#st-panel").setAttribute("aria-labelledby", "st-tab-" + tab);
    $("#st-panel").innerHTML = panels[tab]();
    $("#st-status").textContent = "";
    $(".tabs").setAttribute("aria-label", tr("Settings"));
    $(".hero h1").textContent = tr("Settings");
    $(".hero p").textContent = tr("System, devices, users & preferences");
    localize();
    workspaceHelp($("#st-panel"), "settings." + tab, i18n.getLocale(), { inside: true });
    updateNetworkStatus();
  }
  function expose(node) {
    if (!node || node.closest("[hidden], .is-hidden")) return false;
    for (let parent = node; parent; parent = parent.parentElement) {
      if (parent.tagName === "DETAILS") parent.open = true;
    }
    node.scrollIntoView({ block: "nearest", behavior: "instant" });
    if (node.matches("input, select, button, textarea")) node.focus({ preventScroll: true });
    return true;
  }
  function navigate(view, id) {
    if (dialog.open) dialog.close();
    shell.show(view, { scroll: false });
    if (id) window.requestAnimationFrame(() => {
      if (!expose(q(id))) note("Settings", "This control requires its existing workflow prerequisites.");
    });
  }
  const preferencePages = {
    language: ["Language", "languageSelect"],
    theme: ["Theme", "themeSelect"],
    scale: ["UI scale", "uiScaleSelect"],
    units: ["Units", "configVolumeUnit", "configSolidDoseUnit", "configLiquidDoseUnit"],
    batch: ["Default batch volume", "configLiters"],
    history: ["Solver history limit", "solverHistoryLimit", "clearSolverHistory", "solverHistorySettingsStatus"],
    clearhistory: ["Clear solver history", "clearSolverHistory", "solverHistorySettingsStatus"],
  };
  function leaveDetail() {
    preferenceDetail = "overview";
    workspace.dataset.preferenceDetail = "overview";
    root.hidden = false;
    preferenceHeading.hidden = true;
    document.querySelectorAll(".rail-settings-controls > [data-settings-filtered]").forEach(node => {
      node.hidden = false;
      delete node.dataset.settingsFiltered;
    });
  }
  function renderDetail(key = "overview") {
    leaveDetail();
    const page = preferencePages[key];
    if (!page) { render(); return; }
    preferenceDetail = key;
    workspace.dataset.preferenceDetail = key;
    root.hidden = true;
    preferenceHeading.textContent = tr(page[0]);
    preferenceHeading.hidden = false;
    const ids = page.slice(1);
    workspace.querySelectorAll(".rail-settings-controls > *").forEach(node => {
      if (ids.some(id => node.id === id || node.contains(q(id)))) return;
      if (!node.hidden) {
        node.hidden = true;
        node.dataset.settingsFiltered = "true";
      }
    });
  }
  const destinations = {
    farm: ["map"],
    activity: ["reports"], reports: ["reports"],
    ecalert: ["stocks", "stockIndustrialReview"], pumpalert: ["stocks", "stockIndustrialReview"], climatealert: ["climate"],
    calibration: ["stocks", "stockEquipmentProfilesPanel"], equipment: ["stocks", "stockEquipmentProfilesPanel"],
    equipmentio: ["stocks", "stockEquipmentProfilesPanel"], pumpcurve: ["stocks", "stockEquipmentPumpCurve"],
    flowmeter: ["stocks", "stockFlowmeterConversion"], sensors: ["stocks", "stockEquipmentProfilesPanel"],
    plc: ["stocks", "stockWiredConnection"], probe: ["stocks", "stockWiredConnection"],
    gateway: ["stocks", "stockGatewayConnection"], monitor: ["stocks", "stockSensorMonitor"],
    tanks: ["stocks", "stockDetails"], injection: ["stocks", "stockInjectionPanel"],
    safety: ["stocks", "stockIndustrialReview"]
  };
  function snapshot(source) {
    return Object.fromEntries(Object.entries(preferenceIds).map(([key, id]) => {
      const value = source === undefined ? q(id).value : source?.[key];
      if (![...q(id).options].some(option => option.value === String(value))) throw new Error(tr("Unsupported setting: ") + key);
      return [key, key === "ui_scale" ? Number(value) : String(value)];
    }));
  }
  function saveLocalBackup(source) {
    try {
      return storageSet(localKey, { schema: 1, scope: "display-and-units", created: new Date().toISOString(), preferences: snapshot(source) });
    } catch {
      return false;
    }
  }
  function exportBackup() {
    const record = { schema: 1, scope: "display-and-units", created: new Date().toISOString(), preferences: snapshot() };
    const href = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = href;
    a.download = "agrinest-preferences.json";
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  async function restore(record) {
    if (record?.schema !== 1 || record.scope !== "display-and-units" || !record.preferences) throw new Error(tr("Invalid preference backup."));
    const clean = {};
    for (const [key, id] of Object.entries(preferenceIds)) {
      const value = String(record.preferences[key] ?? "");
      if (![...q(id).options].some(option => option.value === value)) throw new Error(tr("Unsupported setting: ") + key);
      clean[key] = key === "ui_scale" ? Number(value) : value;
    }
    if (!window.confirm(tr("Restore display and unit preferences? Scientific records will not be changed."))) return;
    await settings.restoreDisplayPreferences(clean);
    if (dialog.open) dialog.close();
    render();
  }
  function backupPage(key) {
    const explanation = "This backup contains display and measurement-unit preferences only. It does not contain scientific records, equipment credentials or a full database.";
    if (key === "backup") { note("Backup now", explanation, [["Export preferences", exportBackup], ["Save local copy", () => note("Backup now", saveLocalBackup() ? "Local copy saved." : "Storage unavailable.")]]); return; }
    if (key === "autobackup") { note("Auto backup", explanation, [[auto ? "Disable" : "Enable", () => {
      const next = !auto;
      if (next && !saveLocalBackup()) { note("Auto backup", "Storage unavailable."); return; }
      if (!storageSet(autoKey, next)) { note("Auto backup", "Storage unavailable."); return; }
      auto = next;
      dialog.close();
      render();
    }]]); return; }
    note("Restore from backup", explanation, [["Restore local copy", async () => {
      try { await restore(storageGet(localKey, null)); } catch (error) { note("Restore from backup", error.message); }
    }]]);
    const file = document.createElement("input");
    file.type = "file";
    file.accept = ".json,application/json";
    file.setAttribute("aria-label", tr("Import preference backup"));
    file.addEventListener("change", async () => {
      try {
        if (!file.files[0] || file.files[0].size > 65536) throw new Error(tr("Invalid backup size."));
        await restore(JSON.parse(await file.files[0].text()));
      } catch (error) { note("Restore from backup", error.message); }
    });
    body.append(file);
  }
  async function health() {
    note("Diagnostics & test", "Checking the application API…");
    try {
      const value = await api.getJson("/health", tr("Health check failed"));
      if (dialog.open) note("Diagnostics & test", "API: " + String(value.status) + " · " + tr("Version") + ": " + String(value.version));
    } catch (error) { if (dialog.open) note("Diagnostics & test", error.message); }
  }
  const info = {
    offline: ["Offline (Local)", () => isLocalRuntime() ? "Installed build uses the local scientific engine." : "Installed build uses its configured HTTP runtime."],
    network: ["Network status", () => navigator.onLine ? "Browser reports a network connection; service availability is not guaranteed." : "Browser reports offline."],
    hybrid: ["Hybrid / cloud sync", () => "Application-wide cloud synchronization is not implemented. Local data remains local."],
    users: ["Users & roles", () => "Multi-user authentication and role administration are not configured in this build."],
    permissions: ["Permissions", () => "Global role administration is unavailable. Industrial authorization remains subject to the existing validated read-only and commissioning gates."],
    update: ["App & database update", () => tr("Installed version: ") + (q("appVersion")?.textContent || tr("Unknown")) + tr(". Updates use the platform release process.")],
    version: ["Version & build", () => q("appVersion")?.textContent || tr("Unknown")],
    platforms: ["Supported platforms", () => "Android, iOS, Web / PWA, Windows and Linux use the shared scientific core."],
    docs: ["User guide", () => "Project architecture and documentation are maintained in the canonical repository."],
    licenses: ["Licenses & notices", () => "See the project license and third-party notices in the repository."],
    security: ["Security policy", () => "No physical command is issued from Settings. Use the commissioned controller workflow."],
    project: ["Project source", () => "AGRINEST NutriLab · Ali / main."],
    support: ["Report an issue", () => "Use the project issue tracker. No report has been submitted."]
  };
  function updateNetworkStatus() {
    const message = tr(info.network[1]());
    const live = $("#st-network");
    if (live) live.textContent = message;
    if (dialog.open && openInfo === "network") body.querySelector("p").textContent = message;
  }
  window.addEventListener("online", updateNetworkStatus);
  window.addEventListener("offline", updateNetworkStatus);
  function showNetworkStatus() {
    const result = document.createElement("p");
    result.setAttribute("role", "status");
    note("Network status", info.network[1](), [["Check satellite service", async () => {
      const button = body.querySelector("button");
      button.disabled = true;
      result.textContent = tr("Checking satellite service…");
      const controller = new window.AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        const url = new URL(WORLD);
        url.search = "SERVICE=WMS&REQUEST=GetCapabilities";
        const response = await fetch(url, { signal: controller.signal, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" });
        if (!response.ok || !response.headers.get("content-type")?.includes("xml")) throw new Error();
        const xml = new window.DOMParser().parseFromString(await response.text(), "application/xml");
        if (xml.documentElement.localName !== "WMS_Capabilities") throw new Error();
        result.textContent = tr("Satellite service responded.");
      } catch {
        result.textContent = tr("Satellite service could not be reached.");
      } finally {
        window.clearTimeout(timeout);
        button.disabled = false;
      }
    }]]);
    openInfo = "network";
    body.append(result);
  }
  const projectUrl = "https://github.com/hydrobuddyor2-maker/Ali";
  const documentation = {
    docs: projectUrl + "/blob/main/README.md",
    licenses: projectUrl + "/blob/main/LICENSE",
    security: projectUrl + "/blob/main/SECURITY.md",
    project: projectUrl,
    support: projectUrl + "/issues",
    update: projectUrl + "/releases"
  };
  function open(key) {
    if (preferencePages[key]) {
      shell.show("settings", { detail: key, scroll: false });
      if (!expose(q(preferencePages[key][1]))) note("Settings", "The selected control is unavailable in this workspace.");
      return;
    }
    if (["online", "cloudproviders", "consent"].includes(key)) {
      if (dialog.open) dialog.close();
      shell.show("climate", { detail: "online" });
      return;
    }
    if (key === "cultivation" || key === "substrate") {
      // The nutrition workspace owns bank choices. Never set an unvalidated value.
      shell.show("nutrition", { detail: key === "substrate" ? "substrates" : "cultivation" });
      return;
    }
    const nutritionEvidenceRoutes = { nutritionExpert: "advanced", nutritionLimits: "nutrientLimits", nutritionChemistry: "chemistry", nutritionUncertainty: "inventory" };
    if (Object.prototype.hasOwnProperty.call(nutritionEvidenceRoutes, key)) {
      shell.show("nutrition", { detail: nutritionEvidenceRoutes[key] });
      return;
    }
    if (key === "bank") {
      note("Fertilizer & Formula Bank", "Choose the original editor or nutrient formula workflow.", [["Fertilizer bank", () => { dialog.close(); shell.show("nutrition", { detail: "fertilizer" }); }], ["Formula bank", () => { dialog.close(); shell.show("nutrition", { detail: "formula" }); }]]);
      return;
    }
    if (destinations[key]) { navigate(...destinations[key]); return; }
    if (["backup", "restore", "autobackup"].includes(key)) { backupPage(key); return; }
    if (key === "health" || key === "diagnostics") { void health(); return; }
    if (key === "network") { showNetworkStatus(); return; }
    if (info[key]) {
      const [title, message] = info[key];
      note(title, message());
      openInfo = key;
      const href = documentation[key];
      if (href) {
        const link = document.createElement("a");
        link.href = href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = tr("Open resource");
        body.append(link);
      }
    }
  }
  root.addEventListener("click", event => {
    const tab = event.target.closest("[data-tab]");
    if (tab) { render(tab.dataset.tab); $('.tabs [aria-selected="true"]').focus({ preventScroll: true }); return; }
    const row = event.target.closest("[data-open]");
    if (row) open(row.dataset.open);
  });
  root.addEventListener("keydown", event => {
    if (!event.target.matches("[data-tab]") || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : (tabs.indexOf(active) + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    render(tabs[index]);
    $('.tabs [aria-selected="true"]').focus();
  });
  document.addEventListener("change", event => {
    if (!Object.values(preferenceIds).includes(event.target.id) && !["configLiters", "solverHistoryLimit", "stockEquipmentProfile"].includes(event.target.id)) return;
    if (preferenceDetail === "overview") render();
  });
  document.addEventListener("agrinest:preferences-saved", event => {
    if (auto && !saveLocalBackup(event.detail ?? null) && shell.isActive("settings")) {
      note("Auto backup", "Storage unavailable.");
    }
    if (preferenceDetail === "overview" && shell.isActive("settings")) render();
  });
  i18n.onLocaleChange(() => {
    if (preferenceDetail === "overview") render();
    else preferenceHeading.textContent = tr(preferencePages[preferenceDetail][0]);
  });
  renderDetail();
  return { refresh: render, renderDetail, leaveDetail };
}
