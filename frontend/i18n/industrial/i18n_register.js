import "./settings_navigation.js";
import "./private_interface_labels.js";
import { columns } from "../locale_columns.js";
import { registerMessages, registerLazyMessages } from "../runtime.js";
import { loadIndustrialBank } from "./catalog.js";
let preparing;
export const prepareCatalog = () => preparing ??= registerLazyMessages(loadIndustrialBank, 0);

// Former generic interface layer; its owner registers it with the original priority.
const ownerInterfaceCaptions = {
  "industrial.ui.Check the solution inputs": [
    "Check the solution inputs",
    "ورودی‌های محلول را بررسی کنید",
    "Lösungsdaten prüfen",
    "Revisar los datos de la solución",
    "Controleer de oplossingsgegevens",
    "请检查溶液参数"
  ]
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(Object.entries(ownerInterfaceCaptions).map(([key,values]) => [key,values[index]]))])),30);
const simulationLabels = {
 export:['Download CSV','دانلود CSV','CSV herunterladen','Descargar CSV','CSV downloaden','下载 CSV'],
 result:['Result','نتیجه','Ergebnis','Resultado','Resultaat','结果'],
 yes:['Yes','بله','Ja','Sí','Ja','是'],
 no:['No','خیر','Nein','No','Nee','否'],
 accepted:['Accepted','پذیرفته شد','Akzeptiert','Aceptado','Geaccepteerd','已接受'],
 communication_lost:['Communication lost','قطع ارتباط','Kommunikation verloren','Comunicación perdida','Verbinding verbroken','通信中断'],
 invalid_sample_interval:['Invalid sample interval','فاصله نمونه نامعتبر','Ungültiges Messintervall','Intervalo inválido','Ongeldig meetinterval','采样间隔无效'],
 title:['Manual pH simulation','شبیه‌سازی دستی pH','Manuelle pH-Simulation','Simulación manual de pH','Handmatige pH-simulatie','手动 pH 模拟'],
 notice:['No hardware commands; calibration unverified','بدون فرمان سخت‌افزاری؛ کالیبراسیون تأیید نشده','Keine Hardwarebefehle; Kalibrierung ungeprüft','Sin comandos físicos; calibración no verificada','Geen hardwarecommando’s; kalibratie niet geverifieerd','无硬件指令；校准未验证'],
 target:['Target pH','pH هدف','Ziel-pH','pH objetivo','Doel-pH','目标 pH'],
 gap:['Maximum interval (s)','حداکثر فاصله (ثانیه)','Maximalintervall (s)','Intervalo máximo (s)','Maximaal interval (s)','最大间隔（秒）'],
 elapsed:['Elapsed time (s)','زمان سپری‌شده (ثانیه)','Verstrichene Zeit (s)','Tiempo transcurrido (s)','Verstreken tijd (s)','经过时间（秒）'],
 ph:['Observed pH','pH مشاهده‌شده','Beobachteter pH','pH observado','Gemeten pH','观测 pH'],
 communication:['Communication OK','ارتباط سالم','Kommunikation OK','Comunicación correcta','Communicatie OK','通信正常'],
 start:['New session','جلسه جدید','Neue Sitzung','Nueva sesión','Nieuwe sessie','新会话'],
 next:['Add observation','افزودن مشاهده','Beobachtung hinzufügen','Añadir observación','Observatie toevoegen','添加观测'],
 stop:['Stop','توقف','Stopp','Detener','Stoppen','停止'],
 invalid:['Invalid input','ورودی نامعتبر','Ungültige Eingabe','Entrada inválida','Ongeldige invoer','输入无效'],
 ready:['Simulation ready','شبیه‌سازی آماده','Simulation bereit','Simulación lista','Simulatie gereed','模拟就绪'],
 stopped:['Simulation stopped','شبیه‌سازی متوقف شد','Simulation gestoppt','Simulación detenida','Simulatie gestopt','模拟已停止'],
 failed:['Simulation failed','خطای شبیه‌سازی','Simulation fehlgeschlagen','Error de simulación','Simulatie mislukt','模拟失败'],
 error:['pH deviation','اختلاف pH','pH-Abweichung','Desviación de pH','pH-afwijking','pH 偏差']
};
registerMessages(Object.fromEntries(columns.map((locale,index)=>[locale,Object.fromEntries(Object.entries(simulationLabels).map(([key,values])=>['industrial.sim.'+key,values[index]]))])),30);
const executionLabels={
topology:['Injection configuration','آرایش تزریق','Dosierkonfiguration','Configuración de inyección','Doseerconfiguratie','注入配置'],
direct:['Direct injection','تزریق مستقیم','Direkte Dosierung','Inyección directa','Directe injectie','直接注入'],
ab:['Tanks A and B','مخازن A و B','Tanks A und B','Tanques A y B','Tanks A en B','A 和 B 储罐'],
twelve:['12 independent tanks','۱۲ مخزن مستقل','12 unabhängige Tanks','12 tanques independientes','12 onafhankelijke tanks','12 个独立储罐'],
title:['Injection rehearsal (no hardware)','آزمون تزریق (بدون سخت‌افزار)','Dosierprobe (ohne Hardware)','Prueba de inyección (sin hardware)','Doseertest (zonder hardware)','注入演练（无硬件）'],run:['Run rehearsal','اجرای آزمون','Probe starten','Ejecutar prueba','Test uitvoeren','运行演练'],error:['Rehearsal failed','آزمون ناموفق','Probe fehlgeschlagen','Prueba fallida','Test mislukt','演练失败']};
registerMessages(Object.fromEntries(columns.map((locale,index)=>[locale,Object.fromEntries(Object.entries(executionLabels).map(([key,values])=>['industrial.execution.'+key,values[index]]))])),30);

const reportLabels={pdf:['Download PDF','دانلود PDF','PDF herunterladen','Descargar PDF','PDF downloaden','下载 PDF'],print:['Print report','چاپ گزارش','Bericht drucken','Imprimir informe','Rapport afdrukken','打印报告'],failed:['Report export failed','خطا در خروجی گزارش','Berichtsexport fehlgeschlagen','Error al exportar informe','Rapportexport mislukt','报告导出失败']};
registerMessages(Object.fromEntries(columns.map((locale,index)=>[locale,Object.fromEntries(Object.entries(reportLabels).map(([key,values])=>['industrial.report.'+key,values[index]]))])),30);

const handoffLabels={
 title:["Numeric file review","بازبینی فایل عددی","Numerische Datei prüfen","Revisión de archivo numérico","Numeriek bestand beoordelen","数值文件审核"],
 file:["Select JSON file","انتخاب فایل JSON","JSON-Datei auswählen","Seleccionar archivo JSON","JSON-bestand selecteren","选择 JSON 文件"],
 review:["Review values","بازبینی مقادیر","Werte prüfen","Revisar valores","Waarden beoordelen","审核数值"],
 notice:["Temporary preview only. Nothing is saved or applied.","فقط پیش‌نمایش موقت؛ هیچ داده‌ای ذخیره یا اعمال نمی‌شود.","Nur temporäre Vorschau; nichts wird gespeichert oder angewendet.","Solo vista temporal; no se guarda ni aplica nada.","Alleen tijdelijk voorbeeld; niets wordt opgeslagen of toegepast.","仅临时预览；不会保存或执行任何操作。"],
 preview:["Operator review required; no execution authorized.","بازبینی اپراتور لازم است؛ مجوز اجرا صادر نشده.","Bedienerprüfung erforderlich; keine Ausführung freigegeben.","Revisión del operador obligatoria; ejecución no autorizada.","Beoordeling door operator vereist; geen uitvoering toegestaan.","需要操作员审核；未授权执行。"],
 invalid:["File or review response is invalid.","فایل یا پاسخ بازبینی نامعتبر است.","Datei oder Prüfantwort ungültig.","Archivo o respuesta de revisión no válida.","Ongeldig bestand of beoordelingsantwoord.","文件或审核响应无效。"],
 carrier:["Carrier water","آب حامل","Trägerwasser","Agua portadora","Draagwater","载体水"],
 direct:["Direct channel","کانال مستقیم","Direkter Kanal","Canal directo","Direct kanaal","直接通道"]
};
registerMessages(Object.fromEntries(columns.map((locale,index)=>[locale,Object.fromEntries(Object.entries(handoffLabels).map(([key,values])=>["industrial.handoff."+key,values[index]]))])),30);

const volumeLabels={
 carrier:["Carrier water volume (L)","حجم آب حامل (لیتر)","Trägerwasservolumen (L)","Volumen de agua portadora (L)","Draagwatervolume (L)","载体水体积（升）"],
 dose:["Required batch volume (L)","حجم لازم برای نوبت (لیتر)","Benötigtes Chargenvolumen (L)","Volumen requerido por lote (L)","Vereist batchvolume (L)","所需批次体积（升）"],
 final:["Final solution","محلول نهایی","Endlösung","Solución final","Eindoplossing","最终溶液"],
 carrierFlow:["Carrier water","آب حامل","Trägerwasser","Agua portadora","Draagwater","载体水"],
 useProfile:["Use selected validated profile","استفاده از پروفایل معتبر انتخاب‌شده","Ausgewähltes validiertes Profil verwenden","Usar perfil validado seleccionado","Geselecteerd gevalideerd profiel gebruiken","使用选定的已验证配置"],
 failed:["Review failed; check the numerical inputs and equipment profile.","بازبینی ناموفق؛ ورودی‌های عددی و پروفایل تجهیزات را بررسی کنید.","Prüfung fehlgeschlagen; Zahlenwerte und Geräteprofil prüfen.","Revisión fallida; comprobar los datos numéricos y el perfil del equipo.","Beoordeling mislukt; controleer de getallen en het apparatuurprofiel.","审核失败；请检查数值输入与设备配置。"]
};
registerMessages(Object.fromEntries(columns.map((locale,index)=>[locale,Object.fromEntries(Object.entries(volumeLabels).map(([key,values])=>["industrial.volume."+key,values[index]]))])),30);

const controlLabels = {
 "volume.reserve":["Remaining pump capacity","ظرفیت باقی‌مانده پمپ‌ها","Förderreserve","Capacidad restante","Resterende capaciteit","剩余泵容量"],
 "volume.total":["Total pump demand","مجموع دبی لازم پمپ‌ها","Gesamtförderbedarf","Caudal requerido total","Totaal vereist debiet","泵总需求"],
 "volume.first":["First empty tank at required flow","اولین مخزن خالی‌شونده در دبی لازم","Zuerst leerer Tank","Primer tanque vacío","Eerste lege tank","最先耗尽的储罐"],
 "volume.incomplete":["Missing inventory","موجودی نامشخص","Fehlende Bestandsdaten","Existencias sin indicar","Onbekende voorraad","缺少库存"],
 "volume.shortage":["Batch shortage","کسری این نوبت","Fehlmenge","Déficit del lote","Tekort","本批缺口"],
 "process.conversion":["Transmitter signal review","محاسبه pH، EC و دما از سیگنال حسگر","Signalprüfung","Revisión de señal","Signaalcontrole","变送器信号复核"],
 "process.load":["Load selected sensors","دریافت حسگرهای پروفایل انتخابی","Sensoren laden","Cargar sensores","Sensoren laden","加载传感器"],
 "process.linear":["Manual review only. I confirm linear scaling to the declared endpoints. EC is on the transmitter basis.","فقط بررسی دستی؛ تأیید می‌کنم مقیاس سیگنال بین دو سر بازه ثبت‌شده خطی است. مبنای دمایی EC همان مبنای فرستنده است.","Nur manuell. Lineare Skalierung bestätigt. EC gemäß Messumformer.","Solo revisión manual. Confirmo escala lineal. CE según el transmisor.","Handmatige controle. Lineaire schaal bevestigd. EC volgens zender.","仅手动复核。确认线性量程，EC 以变送器为准。"],
 "process.missing":["Select a profile with analog process sensors.","پروفایل دارای حسگر فرایندی آنالوگ انتخاب کنید.","Profil mit Analogsensoren wählen.","Seleccione sensores analógicos.","Kies analoge sensoren.","选择模拟传感器配置。"],
 "process.targets":["Optional monitoring targets · read only","هدف‌های اختیاری پایش · فقط خواندنی","Optionale Sollwerte · nur Anzeige","Objetivos opcionales · solo lectura","Optionele streefwaarden · alleen lezen","监测目标（可选，只读）"],
 "process.targetDelta":["Outlet − target","خروجی منهای هدف","Ausgang − Soll","Salida − objetivo","Uitlaat − doel","出口 − 目标"],
 "process.inletDelta":["Outlet − inlet","خروجی منهای ورودی","Ausgang − Eingang","Salida − entrada","Uitlaat − inlaat","出口 − 入口"],
 "execution.expansion":["24 tanks · planning only","۲۴ مخزن · فقط محاسبه ظرفیت","24 Tanks · nur Planung","24 tanques · solo planificación","24 tanks · alleen planning","24 罐 · 仅规划"],
 "execution.addStep":["Add step","افزودن مرحله","Schritt hinzufügen","Añadir paso","Stap toevoegen","添加步骤"],
 "execution.removeStep":["Remove step","حذف مرحله","Schritt löschen","Eliminar paso","Stap verwijderen","删除步骤"],
 "execution.cancel":["Discard rehearsal result","لغو و پاک‌کردن نتیجه تمرین","Simulation verwerfen","Descartar simulación","Simulatie wissen","丢弃模拟结果"],
 "volume.observed":["Observed flow (L/h)","دبی مشاهده‌شده (لیتر بر ساعت)","Istfluss (L/h)","Caudal observado (L/h)","Gemeten debiet (L/h)","实测流量（升/小时）"],
 "volume.limit":["Shared pump limit (L/h)","سقف دبی همزمان پمپ‌ها (لیتر بر ساعت)","Gemeinsame Fördergrenze (L/h)","Límite conjunto (L/h)","Gezamenlijke limiet (L/h)","总流量上限（升/小时）"],
 "volume.range":["Calibrated final flow range","بازه دبی نهایی کالیبره","Kalibrierter Endfluss","Rango final calibrado","Gekalibreerd einddebiet","校准后的最终流量范围"],
 "volume.balance":["Stock after batch","مانده مخزن پس از نوبت","Restbestand","Saldo tras el lote","Restvoorraad","批次后余量"],
 "volume.runtime":["Stock runtime","زمان کار با موجودی فعلی","Vorratslaufzeit","Autonomía","Looptijd","可运行时间"],
 "volume.snapshot":["Signed gateway snapshot · read only","تصویر ثبت‌شده درگاه امضاشده · فقط خواندنی","Signierter Gateway-Stand · nur Lesen","Registro firmado · solo lectura","Ondertekende momentopname · alleen lezen","已签名网关快照 · 只读"]
};
registerMessages(Object.fromEntries(columns.map((locale,i)=>[locale,Object.fromEntries(Object.entries(controlLabels).map(([key,row])=>["industrial."+key,row[i]]))])),30);
const evidenceLabels={
  estimate:["Estimate","برآورد","Schätzung","Estimación","Schatting","估计"],
  observed:["Observed","مشاهده‌شده","Beobachtet","Observado","Gemeten","观测值"],
  traceTitle:["Session • EC25, receipts and acid","جلسهٔ صنعتی • EC، رسید و بازخورد اسید","Sitzung • EC und Säure","Sesión • CE y ácido","Sessie • EC en zuur","会话 • EC 和酸"],
  traceHelp:["Select a saved profile. Import VolumeReviewRequest JSON with session or trace, including profile_fingerprint but omitting profile. Simulation only.","پروفایل ذخیره‌شده را انتخاب کنید. فایل JSON از نوع VolumeReviewRequest با جلسه یا توالی مشاهدات و profile_fingerprint را بدون فیلد profile وارد کنید. فقط شبیه‌سازی.","Profil wählen. VolumeReviewRequest mit profile_fingerprint ohne profile. Nur Simulation.","Seleccione perfil. VolumeReviewRequest con profile_fingerprint sin profile. Solo simulación.","Kies profiel. VolumeReviewRequest met profile_fingerprint zonder profile. Alleen simulatie.","选择配置。导入含 profile_fingerprint 且不含 profile 的 VolumeReviewRequest。仅模拟。"],
  readback:["Readback","بازخوانی","Rücklesung","Lectura de retorno","Teruglezing","回读"],
  observation:["Manual EC25 and flow review","بررسی دستی EC در ۲۵ درجه و دبی","EC25 und Durchfluss prüfen","Revisar CE25 y caudal","EC25 en debiet controleren","手动检查 EC25 与流量"],
  observationHelp:["Select a manual profile and paste ObservationReview JSON without profile or fingerprint. Set mode_settings.industrial_review to true. No execution.",
    "پروفایل دستی را انتخاب و JSON مشاهدات ObservationReview را بدون پروفایل و اثرانگشت وارد کنید. مقدار mode_settings.industrial_review باید true باشد. فقط بررسی، بدون اجرا.",
    "Manuelles Profil wählen. ObservationReview JSON ohne Profil und Fingerabdruck, mode_settings.industrial_review=true. Keine Ausführung.",
    "Perfil manual. JSON ObservationReview sin perfil ni huella, mode_settings.industrial_review=true. Sin ejecución.",
    "Handmatig profiel. ObservationReview JSON zonder profiel of vingerafdruk, mode_settings.industrial_review=true. Geen uitvoering.",
    "选择手动配置，粘贴不含配置和指纹的 ObservationReview JSON，mode_settings.industrial_review=true。仅供审核。"]
};
registerMessages(Object.fromEntries(columns.map((locale,i)=>[locale,Object.fromEntries(Object.entries(evidenceLabels).map(([key,row])=>["industrial."+key,row[i]]))])),30);
