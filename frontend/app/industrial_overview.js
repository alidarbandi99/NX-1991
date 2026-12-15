import { workspaceHelp } from "./workspace_help.js";
// Approved industrial overview: a navigation and evidence adapter only.
// The existing stocks, session, equipment and monitor controllers own all calculations and safety gates.
const overviewMarkup = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"0\" height=\"0\" class=\"ia-symbol-definitions\" aria-hidden=\"true\"><defs>\n<symbol id=\"ia-search\" viewBox=\"0 0 24 24\"><circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"m16 16 5 5\"/></symbol><symbol id=\"ia-bell\" viewBox=\"0 0 24 24\"><path d=\"M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20h4\"/></symbol><symbol id=\"ia-user\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"7\" r=\"4\"/><path d=\"M4 21v-2a8 8 0 0 1 16 0v2z\"/></symbol><symbol id=\"ia-factory\" viewBox=\"0 0 24 24\"><path d=\"M3 21V10l7-4v7l6-4v12zM16 21h5V3h-5v6M6 17h2m4 0h2m4-10h3\"/></symbol><symbol id=\"ia-plc\" viewBox=\"0 0 24 24\"><rect x=\"5\" y=\"5\" width=\"14\" height=\"14\" rx=\"2\"/><path d=\"M8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3m14-8h3m-3 4h3m-3 4h3M9 10h6v4H9z\"/></symbol><symbol id=\"ia-bluetooth\" viewBox=\"0 0 24 24\"><path d=\"m6 6 12 12-6 4V2l6 4L6 18\"/></symbol><symbol id=\"ia-lock\" viewBox=\"0 0 24 24\"><rect x=\"5\" y=\"10\" width=\"14\" height=\"11\" rx=\"2\"/><path d=\"M8 10V7a4 4 0 0 1 8 0v3m-4 4v3\"/></symbol><symbol id=\"ia-drop\" viewBox=\"0 0 24 24\"><path d=\"M12 2C8 8 4 11 4 16a8 8 0 0 0 16 0c0-5-4-8-8-14Z\"/></symbol><symbol id=\"ia-flask\" viewBox=\"0 0 24 24\"><path d=\"M9 3h6m-5 0v7L4 20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1l-6-10V3M7 16h10\"/></symbol><symbol id=\"ia-gauge\" viewBox=\"0 0 24 24\"><path d=\"M3 18a9 9 0 1 1 18 0M12 15l4-5M6 14l-2-1m16 0-2 1M12 6v2\"/><circle cx=\"12\" cy=\"16\" r=\"1\"/></symbol><symbol id=\"ia-temp\" viewBox=\"0 0 24 24\"><path d=\"M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Z M12 9v8\"/></symbol><symbol id=\"ia-leaf\" viewBox=\"0 0 24 24\"><path d=\"M3 21c4-7 9-12 17-17M5 17C0 7 11 4 21 3c0 10-4 19-16 14Z\"/></symbol><symbol id=\"ia-layers\" viewBox=\"0 0 24 24\"><path d=\"m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5\"/></symbol><symbol id=\"ia-volume\" viewBox=\"0 0 24 24\"><path d=\"M4 4h16l-2 17H6zM8 9h4m-3 4h4m-3 4h4\"/></symbol><symbol id=\"ia-wave\" viewBox=\"0 0 24 24\"><path d=\"M2 13h5l3-9 4 16 3-7h5\"/></symbol><symbol id=\"ia-tank\" viewBox=\"0 0 24 24\"><ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5v14c0 4 18 4 18 0V5M3 12c0 4 18 4 18 0\"/></symbol><symbol id=\"ia-pump\" viewBox=\"0 0 24 24\"><rect x=\"5\" y=\"6\" width=\"14\" height=\"12\" rx=\"2\"/><path d=\"M2 9h3v6H2zM19 9h3v6h-3M8 9v6m4-6v6m4-6v6M7 18v3m10-3v3M4 21h16\"/></symbol><symbol id=\"ia-valve\" viewBox=\"0 0 24 24\"><path d=\"m4 8 8 4-8 4zm16 0-8 4 8 4zM12 12V3M7 3h10M1 12h3m16 0h3\"/></symbol><symbol id=\"ia-fan\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 12c-8-1-8-7-3-7 2 0 3 4 3 7Zm0 0c7-4 11 1 7 4-2 1-5-1-7-4Zm0 0c1 8-5 10-7 5-1-2 3-4 7-5Z\"/></symbol><symbol id=\"ia-auto\" viewBox=\"0 0 24 24\"><path d=\"M21 10a9 9 0 0 0-16-5L2 8m0-5v5h5m-4 6a9 9 0 0 0 16 5l3-3m0 5v-5h-5\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></symbol><symbol id=\"ia-hand\" viewBox=\"0 0 24 24\"><path d=\"M8 13V5a2 2 0 0 1 4 0v6-2a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v5a6 6 0 0 1-6 6h-2c-2 0-4-2-7-6l-2-3a2 2 0 0 1 3-2z\"/></symbol><symbol id=\"ia-alert\" viewBox=\"0 0 24 24\"><path d=\"M12 3 2 21h20ZM12 9v5m0 3v1\"/></symbol><symbol id=\"ia-chev\" viewBox=\"0 0 24 24\"><path d=\"m9 5 7 7-7 7\"/></symbol><symbol id=\"ia-home\" viewBox=\"0 0 24 24\"><path d=\"m3 11 9-8 9 8v10h-6v-6H9v6H3z\"/></symbol><symbol id=\"ia-modules\" viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/></symbol><symbol id=\"ia-map\" viewBox=\"0 0 24 24\"><path d=\"m8 10 6-6 6 6-6 6zM5 7l4 4-4 4-4-4zM15 17l4-4 4 4-4 4zM9 15l-4 4m-2 2 2-2m4 0-4-4\"/><path d=\"M4 20a6 6 0 0 0 6-6\"/></symbol><symbol id=\"ia-report\" viewBox=\"0 0 24 24\"><path d=\"M3 21h18M5 17v-6h3v6m3 0V7h3v10m3 0V3h3v14\"/></symbol><symbol id=\"ia-gear\" viewBox=\"0 0 24 24\"><path d=\"m10 3-1 3-3 1-3 3 2 3-1 3 3 3 3-1 3 3 3-2 3-1 1-4-2-3 1-3-3-2-3 1z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></symbol><symbol id=\"ia-doc\" viewBox=\"0 0 24 24\"><path d=\"M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h8\"/></symbol>\n</defs></svg><div class=\"main\"><section class=\"hero\"><div class=\"hero-badge\"><svg class=\"ic\"><use href=\"#ia-factory\"/></svg></div><div><h1>Industrial Automation<br>&amp; Control</h1><small>PLC · Tanks · Pumps · Injection · Safety</small></div><svg class=\"hero-art\" viewBox=\"0 0 220 100\" preserveAspectRatio=\"xMaxYMid slice\" aria-hidden=\"true\"><defs><linearGradient id=\"ia-glass\" x2=\"0\" y2=\"1\"><stop stop-color=\"color-mix(in srgb, var(--ag-cyan) 14%, var(--ag-surface))\"/><stop offset=\"1\" stop-color=\"color-mix(in srgb, var(--ag-green) 12%, var(--ag-surface))\"/></linearGradient><linearGradient id=\"ia-metal\"><stop stop-color=\"var(--ag-border)\"/><stop offset=\".45\" stop-color=\"var(--ag-surface)\"/><stop offset=\"1\" stop-color=\"var(--ag-muted)\"/></linearGradient><linearGradient id=\"ia-pumpbody\"><stop stop-color=\"color-mix(in srgb, var(--ag-cyan) 30%, var(--ag-surface))\"/><stop offset=\".5\" stop-color=\"var(--ag-cyan)\"/><stop offset=\"1\" stop-color=\"var(--ag-background)\"/></linearGradient></defs><rect width=\"220\" height=\"100\" fill=\"url(#ia-glass)\"/><g stroke=\"var(--ag-border)\" stroke-width=\"1.5\" fill=\"none\"><path d=\"M8 98V26L90 2l122 24v72M30 98V20M70 98V8M114 98V8M158 98V15M198 98V24M8 48h204M8 70h204M90 2v96M8 26l82 12 122-12M45 15l45 23 55-25\"/></g><g fill=\"color-mix(in srgb, var(--ag-green) 40%, var(--ag-surface))\"><path d=\"M0 94q15-24 26 0 12-30 27 0 15-22 26 0 15-25 28 0 12-27 24 0 13-27 28 0 14-24 28 0 10-23 27 0v8H0z\"/></g><path d=\"M60 28h152v11M92 28v21m43-21v21m43-21v21\" fill=\"none\" stroke=\"color-mix(in srgb, var(--ag-amber) 35%, var(--ag-surface))\" stroke-width=\"7\" stroke-linejoin=\"round\"/><path d=\"M60 26h152v11M92 26v21m43-21v21m43-21v21\" fill=\"none\" stroke=\"var(--ag-amber)\" stroke-width=\"4\" stroke-linejoin=\"round\"/><g id=\"ia-p\"><rect x=\"79\" y=\"44\" width=\"26\" height=\"28\" rx=\"5\" fill=\"url(#ia-pumpbody)\" stroke=\"color-mix(in srgb, var(--ag-cyan) 20%, var(--ag-surface))\"/><path d=\"M84 49v17m5-17v17m5-17v17m5-17v17\" stroke=\"var(--ag-cyan)\"/><rect x=\"86\" y=\"70\" width=\"12\" height=\"8\" rx=\"2\" fill=\"var(--ag-border)\"/><rect x=\"78\" y=\"78\" width=\"28\" height=\"16\" rx=\"4\" fill=\"url(#ia-metal)\"/><path d=\"M73 87h5m28 0h7\" stroke=\"color-mix(in srgb, var(--ag-blue) 24%, var(--ag-surface))\" stroke-width=\"5\"/></g><use href=\"#ia-p\" x=\"43\"/><use href=\"#ia-p\" x=\"86\"/><path d=\"M66 94h140\" stroke=\"var(--ag-muted)\" stroke-width=\"3\"/></svg></section>\n<div class=\"status\"><button class=\"connection\" data-open=\"plc\"><svg class=\"ic\"><use href=\"#ia-plc\"/></svg><div><strong>PLC Connection</strong><span class=\"sub\"><i class=\"dot\"></i>Not verified</span></div></button><button class=\"connection bluetooth\" data-open=\"ble\"><svg class=\"ic\"><use href=\"#ia-bluetooth\"/></svg><div><strong>Bluetooth / Gateway</strong><span class=\"sub\"><i class=\"dot\"></i>Not verified</span></div></button></div>\n<div class=\"lockbar\"><svg class=\"ic\"><use href=\"#ia-lock\"/></svg>Read-only · Physical control locked<span>No live data</span></div>\n<div class=\"grid3\" id=\"ia-gauges\"></div><div class=\"env\"><button data-open=\"monitor\"><svg class=\"ic warm\"><use href=\"#ia-temp\"/></svg>— °C</button><button data-open=\"climate\"><svg class=\"ic\"><use href=\"#ia-drop\"/></svg>— % RH</button><button data-open=\"climate\"><svg class=\"ic fresh\"><use href=\"#ia-leaf\"/></svg>VPD —</button><button data-open=\"monitor\"><svg class=\"ic\"><use href=\"#ia-gauge\"/></svg>Quality —</button></div>\n<section><div class=\"section-head\"><svg class=\"ic\"><use href=\"#ia-layers\"/></svg><h2>Injection Method</h2><button data-open=\"session\">Not selected <svg class=\"ic\"><use href=\"#ia-chev\"/></svg></button></div><div class=\"methods\" id=\"ia-methods\"></div></section>\n<section><div class=\"section-head\"><svg class=\"ic\"><use href=\"#ia-tank\"/></svg><h2>Tanks &amp; Pumps</h2><button data-open=\"tanks\">Up to 12 · View all <svg class=\"ic\"><use href=\"#ia-chev\"/></svg></button></div><div class=\"tank-grid\" id=\"ia-tanks\"></div></section>\n<div class=\"operation\"><button data-open=\"automatic\"><svg class=\"ic\"><use href=\"#ia-lock\"/></svg>Automatic · locked</button><button data-open=\"manual\"><svg class=\"ic\"><use href=\"#ia-hand\"/></svg>Manual review</button></div>\n<section><div class=\"section-head\"><svg class=\"ic\"><use href=\"#ia-pump\"/></svg><h2>Pumps &amp; Valves</h2><button data-open=\"equipment\">Details <svg class=\"ic\"><use href=\"#ia-chev\"/></svg></button></div><div class=\"devices\" id=\"ia-devices\"></div></section>\n<div class=\"tools\"><button data-open=\"recipe\"><svg class=\"ic\"><use href=\"#ia-doc\"/></svg>Recipe</button><button data-open=\"monitor\"><svg class=\"ic\"><use href=\"#ia-gauge\"/></svg>Live monitor</button><button data-open=\"equipment\"><svg class=\"ic\"><use href=\"#ia-gear\"/></svg>Equipment</button></div>\n<button class=\"alert\" data-open=\"safety\"><svg class=\"ic\"><use href=\"#ia-alert\"/></svg><strong>Safety &amp; Interlocks</strong><span>Status unverified</span><svg class=\"ic\"><use href=\"#ia-chev\"/></svg></button>\n<p class=\"preview\" role=\"status\" id=\"ia-routeNotice\"></p></div>";
const stopMarkup = "<div class=\"stop-wrap\"><button class=\"stop\" disabled aria-describedby=\"ia-estop-note\"><svg class=\"ic\"><use href=\"#ia-hand\"/></svg><div><strong>EMERGENCY STOP</strong><small id=\"ia-estop-note\">No verified control channel</small></div></button></div>";
const labels = {
  "Industrial Automation": ["اتوماسیون صنعتی", "Industrieautomation", "Automatización industrial", "Industriële automatisering", "工业自动化"],
  "& Control": ["و کنترل", "& Steuerung", "y control", "& besturing", "与控制"],
  "PLC · Tanks · Pumps · Injection · Safety": ["PLC · مخازن · پمپ‌ها · تزریق · ایمنی", "PLC · Tanks · Pumpen · Dosierung · Sicherheit", "PLC · Tanques · Bombas · Inyección · Seguridad", "PLC · Tanks · Pompen · Injectie · Veiligheid", "PLC · 储罐 · 泵 · 注入 · 安全"],
  "PLC Connection": ["اتصال PLC", "PLC-Verbindung", "Conexión PLC", "PLC-verbinding", "PLC 连接"],
  "Bluetooth / Gateway": ["بلوتوث / درگاه", "Bluetooth / Gateway", "Bluetooth / pasarela", "Bluetooth / gateway", "蓝牙 / 网关"],
  "Not verified": ["تأیید نشده", "Nicht verifiziert", "Sin verificar", "Niet geverifieerd", "未验证"],
  "Verified reading": ["قرائت معتبر", "Verifizierte Messung", "Lectura verificada", "Geverifieerde meting", "已验证读数"],
  "Read-only · Physical control locked": ["فقط خواندنی · کنترل فیزیکی قفل", "Nur Lesen · Steuerung gesperrt", "Solo lectura · Control bloqueado", "Alleen lezen · Besturing vergrendeld", "只读 · 物理控制锁定"],
  "No live data": ["بدون داده زنده", "Keine Live-Daten", "Sin datos en vivo", "Geen livegegevens", "无实时数据"],
  "Measured data": ["داده اندازه‌گیری‌شده", "Messdaten", "Datos medidos", "Meetgegevens", "实测数据"],
  "Flow": ["دبی", "Durchfluss", "Caudal", "Debiet", "流量"],
  "Target": ["هدف", "Ziel", "Objetivo", "Doel", "目标"],
  "Total": ["مجموع", "Gesamt", "Total", "Totaal", "总计"],
  "Quality": ["کیفیت", "Qualität", "Calidad", "Kwaliteit", "质量"],
  "Injection Method": ["روش تزریق", "Dosierverfahren", "Método de inyección", "Injectiemethode", "注入方式"],
  "Not selected": ["انتخاب نشده", "Nicht gewählt", "Sin seleccionar", "Niet gekozen", "未选择"],
  "Proportional": ["تناسبی", "Proportional", "Proporcional", "Proportioneel", "比例式"],
  "L/m³ ratio": ["نسبت لیتر بر مترمکعب", "L/m³-Verhältnis", "Relación L/m³", "L/m³-verhouding", "L/m³ 比例"],
  "Volumetric": ["حجمی", "Volumetrisch", "Volumétrico", "Volumetrisch", "定量式"],
  "Dose / irrigation": ["دوز هر آبیاری", "Dosis/Bewässerung", "Dosis/riego", "Dosis/bewatering", "每次灌溉剂量"],
  "EC-based": ["بر مبنای EC", "EC-basiert", "Por CE", "EC-gestuurd", "EC 控制"],
  "Target EC": ["EC هدف", "Ziel-EC", "CE objetivo", "Doel-EC", "目标 EC"],
  "Combined": ["ترکیبی", "Kombiniert", "Combinado", "Gecombineerd", "组合式"],
  "Formula · EC · pH": ["فرمول · EC · pH", "Formel · EC · pH", "Fórmula · CE · pH", "Formule · EC · pH", "配方 · EC · pH"],
  "Tanks & Pumps": ["مخازن و پمپ‌ها", "Tanks & Pumpen", "Tanques y bombas", "Tanks & pompen", "储罐与泵"],
  "Up to 12 · View all": ["تا ۱۲ · نمایش همه", "Bis 12 · Alle", "Hasta 12 · Ver todos", "Tot 12 · Alles", "最多 12 · 查看全部"],
  "View all": ["نمایش همه", "Alle", "Ver todos", "Alles", "查看全部"],
  "Slot": ["جایگاه", "Platz", "Posición", "Positie", "槽位"],
  "Tank": ["مخزن", "Tank", "Tanque", "Tank", "储罐"],
  "Dose": ["دوز", "Dosis", "Dosis", "Dosis", "剂量"],
  "Planned": ["برنامه‌ریزی‌شده", "Geplant", "Planificado", "Gepland", "计划值"],
  "Automatic · locked": ["خودکار · قفل", "Automatik · gesperrt", "Automático · bloqueado", "Automatisch · vergrendeld", "自动 · 锁定"],
  "Manual review": ["بررسی دستی", "Manuelle Prüfung", "Revisión manual", "Handmatige controle", "手动审查"],
  "Pumps & Valves": ["پمپ‌ها و شیرها", "Pumpen & Ventile", "Bombas y válvulas", "Pompen & kleppen", "泵与阀门"],
  "Details": ["جزئیات", "Details", "Detalles", "Details", "详情"],
  "Main pump": ["پمپ اصلی", "Hauptpumpe", "Bomba principal", "Hoofdpomp", "主泵"],
  "Injection pump": ["پمپ تزریق", "Dosierpumpe", "Bomba de inyección", "Injectiepomp", "注入泵"],
  "Mixing pump": ["پمپ همزن", "Mischpumpe", "Bomba mezcladora", "Mengpomp", "混合泵"],
  "Irrigation valve": ["شیر آبیاری", "Bewässerungsventil", "Válvula de riego", "Irrigatieklep", "灌溉阀"],
  "Unknown": ["نامشخص", "Unbekannt", "Desconocido", "Onbekend", "未知"],
  "Recipe": ["نسخه غذایی", "Rezept", "Receta", "Recept", "配方"],
  "Live monitor": ["پایش زنده", "Live-Monitor", "Monitor en vivo", "Live-monitor", "实时监测"],
  "Equipment": ["تجهیزات", "Geräte", "Equipos", "Apparatuur", "设备"],
  "Safety & Interlocks": ["ایمنی و قفل‌ها", "Sicherheit & Verriegelung", "Seguridad y bloqueos", "Veiligheid & vergrendeling", "安全与联锁"],
  "Status unverified": ["وضعیت تأیید نشده", "Status ungeprüft", "Estado sin verificar", "Status niet geverifieerd", "状态未验证"],
  "EMERGENCY STOP": ["توقف اضطراری", "NOT-HALT", "PARADA DE EMERGENCIA", "NOODSTOP", "紧急停止"],
  "No verified control channel": ["کانال کنترل تأیید نشده", "Kein verifizierter Steuerkanal", "Sin canal de control verificado", "Geen geverifieerd besturingskanaal", "无已验证控制通道"],
  "Complete a valid stock plan first.": ["ابتدا برنامه معتبر مخزن را تکمیل کنید.", "Zuerst einen gültigen Tankplan erstellen.", "Complete primero un plan válido.", "Maak eerst een geldig tankplan.", "请先完成有效的储罐方案。"],
  "Review prerequisites": ["بررسی پیش‌نیازها", "Voraussetzungen prüfen", "Revisar requisitos", "Vereisten controleren", "查看前提条件"],
  "Back to industrial overview": ["بازگشت به نمای صنعتی", "Zur Industrieübersicht", "Volver al resumen industrial", "Terug naar industrieel overzicht", "返回工业概览"]
};
const localeIndex = { fa: 0, de: 1, es: 2, nl: 3, zh: 4 };
export function mountIndustrialOverview({ panel, i18n, onNavigate }) {
  const root = document.createElement("section");
  root.id = "industrialOverview";
  root.innerHTML = overviewMarkup;
  panel.prepend(root);
  const dock = document.createElement("div");
  dock.id = "industrialStopDock";
  dock.innerHTML = stopMarkup;
  panel.append(dock);

const icon=n=>`<svg class="ic" aria-hidden="true"><use href="#ia-${n}"/></svg>`;
const metrics=[['EC','drop','dS/m','ec'],['pH','flask','pH','ph'],['Flow','gauge','m³/h','flow']];
root.querySelector('#ia-gauges').innerHTML=metrics.map(([n,i,u,c])=>`<button class="metric ${c}" data-open="monitor" aria-label="${n}, no measured data"><div class="label">${icon(i)}${n}</div><div class="dial"><svg viewBox="0 0 100 52"><defs><linearGradient id="ia-g-${c}" x1="0" y1="0" x2="1" y2="0"><stop stop-color="var(--soft)"/><stop offset=".48" stop-color="var(--accent)"/><stop offset="1" stop-color="var(--soft)"/></linearGradient></defs><path d="M9 46 A41 41 0 0 1 91 46" fill="none" stroke="url(#ia-g-${c})" stroke-width="9" stroke-linecap="round"/></svg><strong>—</strong></div><span class="sub">${u} · ${c==='flow'?'Total —':'Target —'}</span></button>`).join('');
const methods=[['Proportional','L/m³ ratio','drop','proportional'],['Volumetric','Dose / irrigation','volume','fixed_session'],['EC-based','Target EC','wave','target_ec'],['Combined','Formula · EC · pH','layers','hybrid']];
root.querySelector('#ia-methods').innerHTML=methods.map(([n,s,i,k])=>`<button class="method" data-open="${k}">${icon(i)}<strong>${n}</strong><small>${s}</small></button>`).join('');
root.querySelector('#ia-tanks').innerHTML=['A','B','C','D'].map((l,i)=>`<button class="tank" data-open="tanks" data-channel="${l}" aria-label="Tank ${l}"><div class="tank-top"><svg viewBox="0 0 30 43" aria-hidden="true"><path d="M10 2h10v6H10z" fill="var(--ag-border)" stroke="var(--ag-muted)"/><rect x="3" y="8" width="24" height="33" rx="5" fill="var(--ag-surface)" stroke="var(--ag-muted)" stroke-width="1.4"/><rect x="6" y="12" width="18" height="25" rx="3" fill="var(--ag-background)" stroke="var(--tank)" stroke-width="1.7"/><rect x="8" y="14" width="14" height="4" rx="1.5" fill="var(--tank)"/><path d="M8 35h14" stroke="var(--tank)" stroke-width="1.5"/><path d="M8 20h4m-4 6h4m-4 6h4" stroke="var(--tank)" stroke-width="1.2" opacity=".8"/></svg><div><strong>Slot ${i+1}</strong><span class="letter">${l}</span><span class="reading">—</span></div></div><small>Dose — L/h</small><div class="bar"></div></button>`).join('');
root.querySelector('#ia-devices').innerHTML=[['Main pump','pump'],['Injection pump','pump'],['Mixing pump','fan'],['Irrigation valve','valve']].map(([n,i])=>`<button class="device" data-open="equipment">${icon(i)}<strong>${n}</strong><small>Unknown</small></button>`).join('');

  const back = document.createElement("button");
  back.type = "button";
  back.id = "industrialOverviewBack";
  back.className = "btn btn--outline";
  root.after(back);
  let detailGroup = "";
  let detailTarget = null;
  let prerequisiteMissing = false;
  function resetDetail() {
    detailGroup = "";
    detailTarget = null;
    prerequisiteMissing = false;
    panel.removeAttribute("data-industrial-detail");
    for (const element of panel.querySelectorAll("[data-industrial-hidden]")) element.removeAttribute("data-industrial-hidden");
    workspaceHelp(back, "", i18n.getLocale());
    detailNotice.hidden = true;
  }
  const detailNotice = document.createElement("p");
  detailNotice.className = "hint";
  detailNotice.hidden = true;
  detailNotice.setAttribute("role", "status");
  back.after(detailNotice);
  function focusDetail(node, preparation = false) {
    detailTarget = node;
    if (document.documentElement.dataset.uiLayout !== "mobile") return;
    let branch = node;
    while (branch.parentElement && branch.parentElement !== panel) branch = branch.parentElement;
    if (branch.parentElement !== panel) return;
    panel.dataset.industrialDetail = preparation ? "preparation" : "tool";
    const output = document.getElementById("stockOutput");
    for (const child of panel.children) {
      const common = child === back || child === dock || child === detailNotice
        || child.classList.contains("workspace-detail-help") || child.classList.contains("block-heading")
        || child.id === "stockStatus";
      const prepChild = preparation && child !== root && child !== dock && child.id !== "stockSensorMonitor";
      child.toggleAttribute("data-industrial-hidden", !(common || prepChild || child === branch));
    }
    for (const child of output.children) {
      const active = preparation ? child.id !== "stockInjectionPanel" : branch !== output || child === node || child.contains(node);
      child.toggleAttribute("data-industrial-hidden", !active);
    }
  }
  back.addEventListener("click", () => {
    resetDetail();
    root.scrollIntoView({ block: "start" });
  });
  const originalText = [];
  for (const section of [root, dock]) {
    const walker = document.createTreeWalker(section, window.NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (labels[node.textContent.trim()]) originalText.push([node, node.textContent.trim()]);
    }
  }
  const tr = value => labels[value]?.[localeIndex[i18n.getLocale()]] ?? value;
  const number = value => Number.isFinite(value) ? new Intl.NumberFormat(i18n.getLocale(), {maximumFractionDigits: 2}).format(value) : "—";
  const setText = (selector, value) => { const node = root.querySelector(selector); if (node) node.textContent = value; };
  const lookup = id => document.getElementById(id);
  const routes = {
    plc: "stockWiredConnection", ble: "stockGatewayConnection", monitor: "stockSensorMonitor",
    session: "stockSessionPreview", tanks: "stockDetails", equipment: "stockEquipmentProfilesPanel",
    safety: "stockIndustrialReview", automatic: "stockIndustrialReview", manual: "stockObservationForm",
    recipe: "stockContext", proportional: "stockSessionMode", fixed_session: "stockSessionMode",
    target_ec: "stockSessionMode", hybrid: "stockSessionMode"
  };
  let plan = null;
  let observation = null;
  function showNode(node) {
    for (let parent = node; parent && parent !== panel; parent = parent.parentElement) {
      if (parent.tagName === "DETAILS") parent.open = true;
    }
    node.scrollIntoView({ block: "start", behavior: "instant" });
    if (node.matches("input, select, button, textarea")) node.focus({preventScroll: true});
  }
  function showRoute(key, channel) {
    if (key === "climate" || key === "recipe") { onNavigate(key === "recipe" ? "nutrition" : "climate"); return; }
    detailGroup = ["plc", "ble", "monitor"].includes(key) ? "monitor" : key === "tanks" ? "preparation" : "session";
    workspaceHelp(back, "industrial." + detailGroup, i18n.getLocale());
    const node = lookup(routes[key]);
    const hidden = node?.closest("[hidden]");
    if (!node || hidden) {
      prerequisiteMissing = true;
      detailNotice.hidden = false;
      detailNotice.textContent = tr("Complete a valid stock plan first.");
      setText("#ia-routeNotice", detailNotice.textContent);
      const context = lookup("stockDetails");
      if (context) {
        focusDetail(context, true);
        showNode(context);
      }
      return;
    }
    prerequisiteMissing = false;
    detailNotice.hidden = true;
    if (node.id === "stockSessionMode" && [...node.options].some(option => option.value === key)) {
      node.value = key;
      node.dispatchEvent(new window.Event("change", { bubbles: true }));
    }
    const target = channel ? panel.querySelector('[data-tank="' + channel + '"]') : node;
    const destination = target && !target.closest("[hidden]") ? target : node;
    focusDetail(destination, key === "tanks");
    showNode(destination);
    setText("#ia-routeNotice", "");
    refreshMode();
  }
  root.addEventListener("click", event => {
    const button = event.target.closest("[data-open]");
    if (button) showRoute(button.dataset.open, button.dataset.channel);
  });
  panel.addEventListener("change", event => {
    if (event.target.id === "stockSessionMode") refreshMode();
  });
  function refreshMode() {
    const select = lookup("stockSessionMode");
    const mode = select && !select.closest("[hidden]") && plan?.complete ? select.value : null;
    const methods = root.querySelectorAll(".method");
    for (const method of methods) {
      const selected = method.dataset.open === mode;
      method.classList.toggle("selected", selected);
      method.setAttribute("aria-pressed", String(selected));
    }
    const button = root.querySelector('[data-open="session"]');
    const chosen = Array.from(methods).find(method => method.dataset.open === mode);
    if (button) {
      const text = chosen ? chosen.querySelector("strong").textContent : tr("Not selected");
      button.firstChild.textContent = text + " ";
    }
  }
  function updatePlan(next) {
    plan = next;
    const actual = new Map((plan?.tanks || []).map(tank => [tank.id, tank]));
    for (const tile of root.querySelectorAll(".tank")) {
      const channel = tile.dataset.channel;
      const tank = actual.get(channel);
      tile.querySelector("strong").textContent = tr(tank ? "Tank" : "Slot") + " " + channel;
      // Inventory and requested pump rate are plan evidence, never measured tank levels.
      const available = tank?.available_liters;
      tile.querySelector(".reading").textContent = Number.isFinite(available) ? number(available) + " L" : "—";
      tile.querySelector("small").textContent = tr("Planned") + " " + number(tank?.required_injection_flow_l_per_h) + " L/h";
      tile.setAttribute("aria-label", tr(tank ? "Tank" : "Slot") + " " + channel);
    }
    const all = root.querySelector('.section-head [data-open="tanks"]');
    all.firstChild.textContent = plan ? plan.tanks.length + " · " + tr("View all") + " " : tr("Up to 12 · View all") + " ";
    refreshMode();
  }
  function updateObservation(next) {
    observation = next;
    const valid = row => row?.status === "valid" && row.quality === "good" && Number.isFinite(row.value);
    const process = name => {
      const row = observation?.process_observations?.[name];
      return valid(row) ? row.value : null;
    };
    const mainMeter = observation?.meters?.main;
    const flow = mainMeter?.status === "valid" && mainMeter.quality === "good" ? mainMeter.flow_m3_h : null;
    const total = mainMeter?.counter_status === "calculated_from_counter" && mainMeter.counter?.quality === "good" ? mainMeter.counter_volume_m3 : null;
    for (const [name, value, unit, sub] of [["ec", process("ec"), "dS/m", tr("Target") + " —"], ["ph", process("ph"), "pH", tr("Target") + " —"], ["flow", flow, "m³/h", tr("Total") + " " + number(total)]]) {
      setText(".metric." + name + " .dial strong", number(value));
      setText(".metric." + name + " .sub", unit + " · " + sub);
      root.querySelector(".metric." + name).setAttribute("aria-label", name + " " + number(value) + " " + unit);
    }
    const temperature = root.querySelector(".env button");
    temperature.lastChild.textContent = number(process("temperature")) + " °C";
    const source = observation?.source ?? "";
    for (const [key, active] of [["plc", Boolean(source && !source.startsWith("signed_gateway"))], ["ble", source.startsWith("signed_gateway")]]) {
      const button = root.querySelector('[data-open="' + key + '"]');
      button.querySelector(".sub").lastChild.textContent = tr(active ? "Verified reading" : "Not verified");
      button.querySelector(".dot").classList.toggle("verified", active);
    }
    setText(".lockbar span:last-child", tr(observation ? "Measured data" : "No live data"));
  }
  function refreshLocalized() {
    for (const [node, original] of originalText) node.textContent = tr(original);
    back.textContent = tr("Back to industrial overview");
    workspaceHelp(back, detailGroup ? "industrial." + detailGroup : "", i18n.getLocale());
    if (prerequisiteMissing) detailNotice.textContent = tr("Complete a valid stock plan first.");
    if (detailTarget && !panel.contains(detailTarget)) resetDetail();
    updatePlan(plan);
    updateObservation(observation);
  }
  refreshLocalized();
  return { updatePlan, updateObservation, refreshLocalized, resetDetail };
}
