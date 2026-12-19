// Owner-declared settings navigation; no scientific state or API dependency.
import { registerMessages } from "../runtime.js";
import { columns } from "../locale_columns.js";
const captions = {
  "Authenticated binding": [
    "اتصال احراز هویت‌شده",
    "Authentifizierte Bindung",
    "Vinculación autenticada",
    "Geauthenticeerde koppeling",
    "身份验证绑定"
  ],
  "Bluetooth gateway": [
    "درگاه بلوتوث",
    "Bluetooth-Gateway",
    "Pasarela Bluetooth",
    "Bluetooth-gateway",
    "蓝牙网关"
  ],
  "Connection probe": [
    "آزمون اتصال",
    "Verbindungsprüfung",
    "Prueba de conexión",
    "Verbindingstest",
    "连接探测"
  ],
  "Controller setup": [
    "تنظیم کنترل‌کننده",
    "Steuerung einrichten",
    "Configurar controlador",
    "Controller instellen",
    "控制器配置"
  ],
  "EC / pH sensors": [
    "حسگرهای EC / pH",
    "EC- / pH-Sensoren",
    "Sensores EC / pH",
    "EC- / pH-sensoren",
    "EC / pH 传感器"
  ],
  "Equipment profiles": [
    "پروفایل تجهیزات",
    "Geräteprofile",
    "Perfiles de equipos",
    "Apparaatprofielen",
    "设备配置"
  ],
  "Flowmeter conversion": [
    "تبدیل داده فلومتر",
    "Durchflussmesser-Umrechnung",
    "Conversión de caudalímetro",
    "Debietmeterconversie",
    "流量计换算"
  ],
  "Gateway binding": [
    "اتصال درگاه",
    "Gateway-Bindung",
    "Vinculación de pasarela",
    "Gateway-koppeling",
    "网关绑定"
  ],
  "Import / export profile": [
    "ورود / خروج پروفایل",
    "Profil importieren / exportieren",
    "Importar / exportar perfil",
    "Profiel importeren / exporteren",
    "导入 / 导出配置"
  ],
  "Injection configuration": [
    "تنظیم تزریق",
    "Dosierkonfiguration",
    "Configuración de inyección",
    "Injectieconfiguratie",
    "注入配置"
  ],
  "Live readings": [
    "قرائت‌های زنده",
    "Live-Messwerte",
    "Lecturas en vivo",
    "Live-metingen",
    "实时读数"
  ],
  "Live sensor monitor": [
    "پایش زنده حسگرها",
    "Live-Sensormonitor",
    "Monitor de sensores en vivo",
    "Live-sensormonitor",
    "实时传感器监控"
  ],
  "Max. tank channels": [
    "حداکثر کانال مخزن",
    "Max. Tankkanäle",
    "Máx. canales de tanque",
    "Max. tankkanalen",
    "最大储罐通道数"
  ],
  "Pump calibration curve": [
    "منحنی کالیبراسیون پمپ",
    "Pumpenkalibrierkurve",
    "Curva de calibración de bomba",
    "Pompkalibratiecurve",
    "泵校准曲线"
  ],
  "Read-only permissions": [
    "مجوز فقط خواندنی",
    "Leseberechtigungen",
    "Permisos de solo lectura",
    "Leesrechten",
    "只读权限"
  ],
  "Read-only setup. Physical control requires independent commissioning.": [
    "تنظیمات فقط خواندنی است. کنترل فیزیکی نیازمند راه‌اندازی مستقل است.",
    "Nur-Lese-Konfiguration. Physische Steuerung erfordert separate Inbetriebnahme.",
    "Configuración de solo lectura. El control físico requiere puesta en marcha independiente.",
    "Alleen-lezen. Fysieke besturing vereist afzonderlijke inbedrijfstelling.",
    "只读配置。物理控制需要独立调试验收。"
  ],
  "Recover checkpoint": [
    "بازیابی نقطه کنترل",
    "Prüfpunkt wiederherstellen",
    "Recuperar punto de control",
    "Controlepunt herstellen",
    "恢复检查点"
  ],
  "Register mapping": [
    "نگاشت رجیسترها",
    "Registerzuordnung",
    "Asignación de registros",
    "Registertoewijzing",
    "寄存器映射"
  ],
  "Safety review": [
    "بررسی ایمنی",
    "Sicherheitsprüfung",
    "Revisión de seguridad",
    "Veiligheidscontrole",
    "安全审查"
  ],
  "Select / create profile": [
    "انتخاب / ایجاد پروفایل",
    "Profil wählen / erstellen",
    "Seleccionar / crear perfil",
    "Profiel kiezen / maken",
    "选择 / 创建配置"
  ],
  "Selected profile": [
    "پروفایل انتخاب‌شده",
    "Ausgewähltes Profil",
    "Perfil seleccionado",
    "Geselecteerd profiel",
    "所选配置"
  ],
  "Sensor calibration": [
    "کالیبراسیون حسگر",
    "Sensorkalibrierung",
    "Calibración de sensores",
    "Sensorkalibratie",
    "传感器校准"
  ],
  "Signed evidence": [
    "شواهد امضاشده",
    "Signierte Nachweise",
    "Evidencia firmada",
    "Ondertekend bewijs",
    "签名证据"
  ],
  "Tank setup / inventory": [
    "تنظیم مخزن / موجودی",
    "Tankkonfiguration / Bestand",
    "Configuración / inventario de tanques",
    "Tankinstellingen / voorraad",
    "储罐设置 / 库存"
  ],
  "Tanks & delivery": [
    "مخازن و انتقال",
    "Tanks & Förderung",
    "Tanques y suministro",
    "Tanks en toevoer",
    "储罐与输送"
  ],
  "Temperature sensors": [
    "حسگرهای دما",
    "Temperatursensoren",
    "Sensores de temperatura",
    "Temperatuursensoren",
    "温度传感器"
  ],
  "Wired connection": [
    "اتصال سیمی",
    "Kabelverbindung",
    "Conexión por cable",
    "Bekabelde verbinding",
    "有线连接"
  ]
};
registerMessages(Object.fromEntries(columns.map((locale,index) => [locale,Object.fromEntries(
  Object.entries(captions).map(([key, translations]) => ["settingsUi." + key, index === 0 ? key : translations[index - 1]])
)])),20);
