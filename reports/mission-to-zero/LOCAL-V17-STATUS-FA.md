# V17 — بسته اصلاحی پیش از انتقال به Main | ۲۰ دسامبر ۲۰۲۶

## هویت و مبنا
- Main زنده خوانده شد: `859f93eea06a3a16df040d90bbc881f0b587a3ef`؛ tree `a4be7f93dbbe1f42967f36e4aa8f0fcf52a3f19d`.
- مبنای کار محلی: AGRINEST-local-V16-C16-final-audit.zip، SHA-256 `8db9c090ca0a2f85a2e3b4b3dde00f8f044e729a648ad5173af58f188f682577`؛ نسخه ۲ Library. هیچ تغییر remote انجام نشد و این ZIP یک checkpoint پیش از انتقال است.
- تطبیق Git blob SHA-1 کل فایل‌ها در V16 با Main: 8 فایل محصول جدید، 30 فایل محصول تغییرکرده، صفر فایل محصول حذف‌شده. گزارش‌ها: 54 اضافه، 30 تغییر، 1 غایب. V17 پنج فایل runtime از V16 را تغییر داد؛ هویت محتوایی فایل‌های محصول (به‌جز سند مأموریت) در [هش‌ها](LOCAL-V17-PRODUCT-HASHES.json)، SHA-256 فایل manifest: `306c8733f312c500e805710ec009a75cb25dc242eee9b74cdb1fb4e2f26d1def`.
- 166 فایل داده/recipes/هسته علمی تغذیه، 139 فایل frontend/API/ترجمه تغذیه نسبت به V16 بایت‌به‌بایت ثابت. فرمول، ضریب، گزارش کشاورز و علم کالیبراسیون تغییر نکرد.

## اصلاح واقعی؛ مالک صنعت
| مسیر | نقص و اقدام |
|---|---|
| frontend/app/industrial/injection_execution_view.js | رابط قبلی فقط A/B داشت، درحالی‌که API direct و A-L را می‌پذیرفت. انتخاب سه آرایش، ورودی مستقل تا 12 مخزن، اعتبارسنجی، جلوگیری از انتشار پاسخ دیررس پس از تغییر آرایش یا مقدار، تطبیق ترتیب کانال، تأییدیه و بازخوانی ثبات با setpoint و توقف، گزارش از شواهد معتبر. |
| frontend/app/industrial/manual_acid_simulation.js | جلوگیری از انتشار پاسخ ناسازگار با داده ارسال‌شده، تأیید session/source/target/تعداد ردیف/مقادیر و وضعیت؛ گزارش توقف دستی یا خروج از صفحه به‌روز می‌شود؛ هیچ فرمان فیزیکی. |
| frontend/app/industrial/report-visuals.css | چیدمان منعطف 1/2/12 کنترل با CSS خصوصی، توکن رنگ و فونت مرکزی. |
| frontend/i18n/industrial/i18n_register.js | برچسب انتخاب آرایش و سه حالت در شش زبان، ثبت در بانک تخصصی مرکزی. |
| src/horticalc/industrial/injection_execution.py | ورودی setpoint عددی سخت‌گیرانه، رد بولین/رشته، رد مخلوط direct و کانال‌های مخزن در یک rehearsal؛ همان dispatcher و virtual PLC، نه موتور موازی. |

## شواهد آزمون
محیط Python 3.12.16، FastAPI 0.141.1، Pydantic 2.13.4، Node 24.24.0؛ TestClient واقعی، بدون pytest. اجرا از پوشه محصول با PYTHONPATH=src:. و PYTHONDONTWRITEBYTECODE=1. آزمون‌های JS آرشیوی در کپی disposable به tests/frontend منتقل شدند؛ فایل ابزار پین‌شده ownership.json فقط در scripts/architecture-manager کپی موقت بازیابی شد، هش Git blob آن `065c0fdff2f3b36e07feac50474dec4dc7f1693d` و revision `2fc9d98be45c198c84e01d3f938bba09a116fbd8`.

| دسته | کل | موفق | شکست | رد/لغو | شواهد |
|---|---:|---:|---:|---:|---|
| C16 FastAPI واقعی (TestClient؛ virtual PLC) | 33 | 33 | 0 | 0 | [لاگ](LOCAL-V17-C16-API.log) / [runner](LOCAL-V17-C16-API.py) |
| UI خصوصی C16، DOM mock؛ نه مرورگر | 5 | 5 | 0 | 0 | [لاگ](LOCAL-V17-C16-UI-MOCK.log) / [runner](LOCAL-V17-C16-UI-MOCK.mjs) |
| API آب/اقلیم/داشبورد/پوسته و امنیت | 23 | 23 | 0 | 0 | [لاگ](LOCAL-V17-PLATFORM-API.log) / [runner](LOCAL-V17-PLATFORM-API.py) |
| حذف فیزیکی در کپی مستقل، اجرای FastAPI و OpenAPI و HTML/manifest | 20 | 20 | 0 | 0 | [لاگ](LOCAL-V17-REMOVAL-API.log) / [runner](LOCAL-V17-REMOVAL-API.py) |
| حذف فیزیکی / اسکن import ایستا (نه رفتار مرورگر) | 9 | 9 | 0 | 0 | [لاگ](LOCAL-V17-REMOVAL-STATIC.log) |
| Node آرشیوی کامل با ownership.json پین‌شده | 332 | 317 | 15 | 0 | [لاگ](LOCAL-V17-NODE.log) |
| syntax ایستا | 468 | 468 | 0 | 0 | [لاگ](LOCAL-V17-SYNTAX.log)؛ 155 Python AST و 313 JS غیر vendor |

20 سناریو حذف: 9 بلوک کامل جداگانه، 9 UI جداگانه، فقط Nutrition باقی، هر 9 حذف؛ rebuild فقط manifest در کپی موقت. API/HTML/health/units/openapi همه HTTP 200؛ فهرست مالکان باقی‌مانده دقیقاً مطابق حذف. برای Climate، climate_core نیز حذف شد؛ برای Nutrition پوشه data/nutrition و data/nutrient_solutions و recipes نیز حذف شدند. این آزمون، عملیات علمی تک‌تک APIها یا مرورگر/UX را جایگزین نمی‌کند.

آزمون API صنعتی: direct، A/B، 12 کانال در 3 گام و 12 کانال تک‌به‌تک؛ تأیید و reset مجازی به صفر؛ رد ورودی/مجوز نادرست، توقف ارتباط و زمان، توقف دستی. هیچ دستگاه واقعی متصل یا فرمان فیزیکی ارسال نشده. برای آب SAR نمونه 0.723 با تلورانس 0.001 و حفظ Trace/zero؛ هیچ عدد هدف تغییر نکرد.

## شکست‌های هنوز باز و علت
1) industrial_standalone_boundary.test.mjs: الزام تاریخی نبودن acid_feedback_view.js و injection_draft_storage.js با بازگردانی V12 ناسازگار است. هر دو در محصول V16 حاضرند، هیچ مصرف‌کننده runtime ندارند؛ acid_feedback_view از getter رسید قدیمی استفاده می‌کند و payload آن در endpoint فعلی 422 می‌گیرد. شبیه‌سازی فعال مستقل و بدون getter رسید قدیمی است؛ فایل‌های قدیمی و آزمون‌هایشان برای حفظ قابلیت و تصمیم مهاجرت حذف/تضعیف نشدند. بسته‌شدن این مورد نیازمند تعیین تکلیف واقعی قرارداد/قابلیت، نه حذف assertion است.
2) 14 شکست در preparation_boundary_v1 پس از بازیابی ابزار پین‌شده، قبلاً SKIP بودند. 10 مسیر غایب و 4 export غایب؛ این اختلاف‌ها با معماری کنونی باید تک‌به‌تک به قرارداد مجاز جدید یا نقص واقعی منتسب و ابزار بیرونی اصلاح شوند. عدم تطابق ابزار، دلیل قطعی برای خرابی runtime نیست. هیچ wrapper قدیمی یا پل ممنوع به‌خاطر سبز شدن آزمون ساخته نشد.
- not ok 168 - retired Nutrition-fed industrial views stay absent and no industrial source consumes nutrition inputs
- not ok 236 - published bindings in frontend/app/tissue/nutrition_context_v1.js
- not ok 237 - published bindings in frontend/app/soil/nutrition_context_v1.js
- not ok 239 - published bindings in frontend/app/atlas/read_v1.js
- not ok 241 - published bindings in frontend/app/industrial/settings_v1.js
- not ok 242 - published bindings in frontend/app/industrial/report_v1.js
- not ok 243 - published bindings in frontend/app/industrial/bounds_v1.js
- not ok 244 - published bindings in frontend/i18n/industrial/industrial_labels_v1.js
- not ok 246 - published bindings in frontend/app/settings/settings_routes.js
- not ok 247 - published bindings in frontend/app/climate/index.js
- not ok 249 - published bindings in frontend/app/soil/soil_atlas_history.js
- not ok 250 - published bindings in frontend/app/industrial/industrial_routes.js
- not ok 251 - published bindings in frontend/app/atlas/land_fields_v1.js
- not ok 252 - published bindings in frontend/app/water/dossier_v1.js
- not ok 253 - published bindings in frontend/app/tissue/dossier_v1.js

## وضعیت معیارهای مأموریت
G01/G03 قبلاً CLOSED بودند و حفاظت مبنا و علم دوباره کنترل شد. G18/G21/G23/G26/G29/G35/G44/G46/G47 پیشرفت شواهد دارند، اما بدون پذیرش کامل هیچ معیار تازه CLOSED اعلام نمی‌شود؛ مخرج 54 محفوظ. 2 CLOSED از 54، نه درصد پیاده‌سازی یا کیفیت. پرونده G44 هنوز باز؛ نتیجه قبلی 312 موفق/1 شکست/1 SKIP با بازگردانی ابزار به 317 موفق/15 شکست/0 SKIP تبدیل شد. تفاوت مخرج ناشی از اجرای واقعی آزمون‌های قبلاً skip شده است.

موانع: Chromium موجود فقط launcher بدون binary؛ Playwright launch با خطای exec not found، بنابراین مرورگر واقعی (رنگ، فونت، LTR شش زبان، PDF و APK)، pytest آرشیوی جامع، worker/Pyodide، commissioning، چهار الگوریتم علمی تزریق/کالیبراسیون و بنچمارک اجرا یا تأیید نشدند. سه آرایش مخزن دستی با چهار حالت کنترلی علمی یکی نیستند. فایل‌های گزارش/آزمون در reports باقی ماندند. مین و شاخه reports زنده فقط خوانده شده‌اند؛ انتقال بعدی باید با حفظ HEAD و بدون force push/CI انجام شود.
