# دفتر ثبت اجرای AGRINEST تا صفر — وضعیت اولیه V43
**مرجع دستور:** [AGRINEST-MISSION-TO-ZERO-FA.md](https://github.com/hydrobuddyor2-maker/Ali/blob/main/AGRINEST-MISSION-TO-ZERO-FA.md) (نسخه یکسان در همین شاخه). مرجع سورس بررسی‌شده V43، Main `8718454d4653b4a16fab7f4dcc537ca079448445`.
- مبنای Stage4 همین چت: 3,501,726 بایت؛ SHA-256 `3986e03b3052ea5cf2dfab814d18ca63ff2d967c970905651edc36f572c8ead3`.
- V43: 3,491,768 بایت؛ SHA-256 `ffa2ca4b4eece793e208a26c3c26fc9947142de5ba4d3e4cc3bf590120abbfb9`؛ Library `libfile_5f53ea97d2c481918017a206c25cb568`؛ 746/746 فایل Main و ZIP و بازخوانی Library یکسان. 10 بسته V34–V43؛ 113 فایل نسبت به Stage4 تغییر کرده.
- 144 Python و 310 JavaScript syntax بدون خطا؛ 76 فایل archived JavaScript روی snapshot دقیق Main، 229 مورد، 186 pass، 43 fail؛ نرخ pass 81.22% **نه درصد تکمیل**. [شواهد کامل](V43-NODE-TESTS.log)، [syntax](V43-SOURCE-CHECKS.log). pytest موجود نبود؛ Python/API/UI/PDF/bench/build علمی جامع و حذف بلوک اجرا نشده. خطاهای مسیر/harness و خطاهای واقعی باید تفکیک شوند؛ هنوز 43 شکست بسته نشده.
- 54 دروازه با مخرج ثابت: CLOSED = 2 (3.70%)؛ IMPLEMENTED — NOT YET VERIFIED = 23؛ OPEN = 29؛ باقی‌مانده بدون پذیرش = 52 (96.30%). **این نرخ بسته‌شدن دروازه‌هاست، نه درصد زمان یا برآورد حجم تغییر.** معیار سخت‌گیرانه جدید جایگزین برآورد کلی مراحل است.
- آخرین دستور مالک: رفع 43 شکست به‌عنوان اولویت فوری، تست‌های معتبر بدون تضعیف؛ ساخت APK در پایان. این گزارش outcome اولیه است و با هر اصلاح واقعی باید به‌روز شود.

| ID | مالک | وضعیت | شواهد واقعی/باقی‌مانده |
|---|---|---|---|
| G01 | BASE — تطبیق مبنا | CLOSED | Stage4: 742 مسیر؛ 715 یکسان، 27 اختلاف بررسی‌شده با HEAD c31c1098…؛ V43 برابر 746 فایل Main 8718454d… و بازخوانی Library. |
| G02 | BASE — حفظ سابقه | OPEN | تغییرات Stage4 حفظ شد؛ بررسی بندبه‌بند نهایی تمام سوابق و مصرف‌کننده‌ها باقی است. |
| G03 | BASE — انجماد علمی و بانک‌ها | CLOSED | git diff a8cce02..325e3e3 در data/، recipes/، src/horticalc/nutrition/ و فایل‌های farmer_report/nutrition_report خالی؛ 79 سطر CSV، 103 YAML. |
| G04 | BASE — منابع معماری و Claude | OPEN | AGENTS، نقشه مادر، 9 نقشه، دو پرامپت و تصویر Claude بررسی شده؛ سایر تصاویر/گزارش‌های اصلی Claude باید با مالک تطبیق داده شوند. |
| G05 | NUTRITION — موتور واحد علمی | OPEN | علم و بانک‌ها دست‌نخورده؛ اثبات هم‌ارزی/مسیرهای متعدد و بسته‌شدن تمام موارد لازم است. |
| G06 | NUTRITION — مالکیت علمی و API | OPEN | بخشی از API و state اصلاح شد؛ ممیزی متمرکز همه ارجاعات هنوز بسته نیست. |
| G07 | NUTRITION — موارد دقیق تصویر Claude | IMPLEMENTED — NOT YET VERIFIED | V34: panel/combobox و CSS و omit_absent_result منتقل؛ primitiveهای واقعاً عمومی حفظ؛ نام CSS در Stage4 صحیح بود. بررسی تمام مصرف و خروجی‌ها باقی است. |
| G08 | NUTRITION — تمام state و فرم‌ها | OPEN | V34/V36 بخشی از مالکیت رابط؛ ارزیابی تمام state/کنترل‌ها و عملکرد لازم. |
| G09 | NUTRITION — آب مستقل | OPEN | هیچ پل جدید افزوده نشده؛ اثبات مسیر ورودی آب و غیاب تماس زنده لازم. |
| G10 | NUTRITION — ورود خاک و برگ | IMPLEMENTED — NOT YET VERIFIED | V38 frontend/runtime/data_contract.js و soil_workspace.js، plant_tissue.js، batch_credit_contract.js: export شکسته اصلاح؛ آزمون مستقل UI/contract/حذف هنوز لازم. |
| G11 | NUTRITION — استقلال صنعت | OPEN | عدم ایجاد پل جدید در V43؛ ردیابی موجود و اثبات حذف‌پذیری لازم. |
| G12 | NUTRITION — آماده‌سازی و خطر | OPEN | فایل‌های علمی منجمد؛ مسیرهای کنترل و صحت گزارش/مخازن نیازمند آزمون. |
| G13 | NUTRITION — گزارش کشاورز | OPEN | فایل‌های گزارش از Stage4 بدون تغییر؛ شکست‌های archived farmer report و gating نیازمند بررسی منشأ، نه تغییر طراحی. |
| G14 | NUTRITION — PDF و ذخیره | IMPLEMENTED — NOT YET VERIFIED | V43 solver_rendering.js نبود سهم pH را صفر مصنوعی نشان نمی‌دهد؛ اشتراک PDF Stage4 محفوظ؛ تست PDF/تاریخچه باقی. |
| G15 | WATER — مالکیت آزمایشگاه آب | OPEN | تغییرات Stage4 و V35/V41 متن و مسیر محفوظ؛ آزمون Water و شکست‌های water_lab_analytics و catalogs باز. |
| G16 | SOIL — مالکیت آزمایشگاه خاک | IMPLEMENTED — NOT YET VERIFIED | V38 export JSON ساختاری اصلاح؛ soil_context، soil_lab_samples و تست حذف باز. |
| G17 | TISSUE — مالکیت برگ/بافت | IMPLEMENTED — NOT YET VERIFIED | V38 export JSON اصلاح؛ tissue_context و حذف فیزیکی و گزارش باقی. |
| G18 | INDUSTRIAL — صنعت مستقل و ایمن | OPEN | V35/V40 captions و تنظیمات به مالک؛ تست‌های industrial_routes/translation/equipment_profile/injection و C1–C16 باقی. |
| G19 | CLIMATE — اقلیم واقعی | IMPLEMENTED — NOT YET VERIFIED | V39/V43 تاریخ/ساعت و coverage مفقود اصلاح، migration DEMO در Stage4؛ بررسی همه منابع/محور و آزمایشات اقلیم باقی. |
| G20 | ATLAS — اطلس مستقل و کاربردی | IMPLEMENTED — NOT YET VERIFIED | V39 atlas_location_picker/raster_view/raster/terrain: وضعیت ذخیره، layer انتخابی، بارگذاری lazy؛ رفتار مرورگر و persistence باقی. |
| G21 | DASHBOARD — داشبورد مستقل | IMPLEMENTED — NOT YET VERIFIED | V35/V36 owner templates برای tiles و navigation، status خصوصی؛ آزمون کارت/غیاب هر مالک باقی. |
| G22 | SETTINGS — تنظیمات مستقل | IMPLEMENTED — NOT YET VERIFIED | V36/V40 headless display preferences، کارت‌ها و facts از owner declarations؛ آزمون حذف و کنترل‌ها باقی. |
| G23 | SHELL — پوسته/CLI | IMPLEMENTED — NOT YET VERIFIED | Stage4 CLI manifest glob؛ V35/V36 dynamic workspace schema2 و lazy و V40 hooks؛ آزمون deep link و حذف لازم. |
| G24 | PUBLIC — هشت خدمت | OPEN | panel منتقل؛ دیگر primitiveهای واقعی حفظ؛ همه مصرف‌کنندگان و ownership/cycle هنوز نیازمند بررسی. |
| G25 | PUBLIC — قرارداد نسخه‌دار | IMPLEMENTED — NOT YET VERIFIED | V38 numericDocument و بخش Python موجود؛ export schema قدیمی حفظ؛ تست نسخه/invalid/actual independent import باقی. |
| G26 | PUBLIC — ترجمه شش زبان | IMPLEMENTED — NOT YET VERIFIED | V35/V40/V42 owner catalogs، lazy existing split banks; شکست‌های nutrition/industrial/water/locale باید رفع شوند؛ فایل مشترک چندزبانه هنوز eager. |
| G27 | PUBLIC — گرافیک | IMPLEMENTED — NOT YET VERIFIED | V34 چهار icon ویژه به Nutrition منتقل؛ بررسی همه 28 ارجاع و SVG/کاربرد نهایی باقی. |
| G28 | PUBLIC — پالت/فونت | OPEN | Stage4 بخشی از token خصوصی؛ V41 جهت CSS اصلاح؛ بررسی remaining CSS و تست PDF typography باز. |
| G29 | PUBLIC — امنیت و persistence | OPEN | V37 cache checksum، Stage4 durability؛ archived persistence test شکست دارد؛ security/storage بررسی واقعی لازم. |
| G30 | UI — جهت و ظاهر | IMPLEMENTED — NOT YET VERIFIED | V41 runtime.applyDocumentLocale، CSS و html dir=ltr، حذف قواعد mirroring. تست 6 زبان/عرض‌ها هنوز لازم. |
| G31 | UI — ناوبری و عملکرد | OPEN | V35/V36 delegated nav و loading و V39/V41 اصلاحات مشخص؛ تست مرورگر کلی باز. |
| G32 | UI — اعداد و مقادیر | IMPLEMENTED — NOT YET VERIFIED | V36 formatLocalizedNumber؛ V39/V43 تاریخ، coverage و pH غایب؛ همه نمایشگرها و PDF باید کنترل شوند. |
| G33 | UI — کنترل‌ها و پلتفرم‌ها | OPEN | کنترل‌ها حذف نشده؛ بررسی دکمه/پلتفرم و screen parity باز. |
| G34 | GUARD — ابزار مالکیت دائمی | IMPLEMENTED — NOT YET VERIFIED | سه تغییر محلی manager.py، ownership.json، build_offline_web.py؛ بقیه بررسی، commit ابزار مستقل و pin/restore لازم. |
| G35 | GUARD — آزمون حذف ماژول‌ها | OPEN | removal-plan موجود 11 سناریو؛ اجرا نشده؛ تکمیل و آزمون owner absence الزامی. |
| G36 | GUARD — نقشه و نظارت | OPEN | master و AGENTS V40/V41 به‌روز؛ 9 نقشه و pin/restore جدید و گزارش نهایی نیازمند به‌روزرسانی. |
| G37 | PERF — نمایش اولیه | IMPLEMENTED — NOT YET VERIFIED | V35/V36 firstPaintPreview/showStartupSurfaces؛ V39 API bank lazy؛ تست زمان/حذف/dashboard metadata reconciliation باقی. |
| G38 | PERF — HTML/CSS/controller lazy | IMPLEMENTED — NOT YET VERIFIED | V35/V36/V40/V42 owner schema2، lazy mount و stylesheet timeout؛ تست owner first navigation و fallback باقی. |
| G39 | PERF — بسته‌های علمی | IMPLEMENTED — NOT YET VERIFIED | V35 optional package declaration و V39 defer bank؛ broader wheels startup و native/iOS/cache durability آزمون نشده. |
| G40 | PERF — آفلاین و کش | IMPLEMENTED — NOT YET VERIFIED | V37 verified hash reuse در SW؛ builder تغییر محلی؛ باید pin/packaging هماهنگ و offline update/reopen آزمون شود. |
| G41 | PERF — بسته بندی | OPEN | Atlas vendor lazy بخشی انجام؛ independent bundle/minify/source packaging/guard metafile هنوز کامل نیست. |
| G42 | PERF — ترجمه lazy کامل | IMPLEMENTED — NOT YET VERIFIED | V42 per-language Nutrition/Industrial split bank lazy و async setLocale؛ سایر بانک‌های مشترک eager؛ failureهای locale/locale tests باید triage و اصلاح شوند. |
| G43 | PERF — شاخص‌ها | IMPLEMENTED — NOT YET VERIFIED | performance.mark در main/science_modules/local_engine موجود؛ ارتباط worker/iOS و اندازه‌گیری واقعی باز. |
| G44 | VERIFY — 43 شکست آزمون JS | OPEN | 76 فایل archived Node، 229 نتیجه: 186 موفق، 43 ناموفق. log کامل در reports؛ نقص واقعی هنوز untriaged. |
| G45 | VERIFY — گراف معماری | OPEN | فقط بررسی‌های موضعی اجرا شده؛ full graph و حذف لازم. |
| G46 | VERIFY — Python و API | OPEN | 144 Python و 310 JS syntax بدون خطا؛ pytest در محیط نبود؛ Python/API comprehensive اجرا نشده. |
| G47 | VERIFY — UI و ترجمه | OPEN | آزمون واقعی مرورگر/PDF/زبان هنوز اجرا نشده؛ 43 شکست Node در G44. |
| G48 | VERIFY — رگرسیون علمی ثابت | OPEN | فقط هش منجمد در G03؛ numerical regression اجرا نشده. |
| G49 | VERIFY — کمپین علمی | OPEN | اجرا نشده؛ باید بعد از رفع نقص‌های معماری و با runner معتبر. |
| G50 | VERIFY — ساخت و APK | OPEN | APK، iOS و build اجرا نشده؛ Main با skip ci ثبت شد تا release ناخواسته نشود. |
| G51 | VERIFY — Benchmark و CI نهایی | OPEN | هدف 3s هنوز اندازه‌گیری نشده؛ CI نهایی اجرا نشده. |
| G52 | FINAL — Sweep و مالکیت نهایی | OPEN | V43 partial; بررسی متمرکز و اثبات نهایی لازم. |
| G53 | FINAL — همسانی و حفظ کار | IMPLEMENTED — NOT YET VERIFIED | V43 Main/Library byte-for-byte برابر؛ به‌روزرسانی بعدی باید تکرار شود؛ سیاست mandatory؛ نهایی هنوز باز. |
| G54 | FINAL — پذیرش صفر | OPEN | ماموریت تکمیل نشده؛ V43 صرفاً checkpoint معتبر. |

## 43 شکست اولیه Node (همگی باز؛ هیچ نتیجه آزمون تغییر نکرده)
- JS-01: tests/frontend/acid_feedback_controls.test.mjs (62.633317ms)
- JS-02: tests/frontend/api_errors.test.mjs (87.7072ms)
- JS-03: tests/frontend/browser_catalogue_storage.test.mjs (88.282144ms)
- JS-04: calculator report receives result and water context without constructing a controller (1.013373ms)
- JS-05: tests/frontend/climate_engineering_messages.test.mjs (57.201005ms)
- JS-06: tests/frontend/climate_ui_messages.test.mjs (53.928058ms)
- JS-07: tests/frontend/crop_profile_filters.test.mjs (54.879452ms)
- JS-08: tests/frontend/equipment_profile_storage.test.mjs (55.299968ms)
- JS-09: tests/frontend/farmer_dose_report.test.mjs (69.754911ms)
- JS-10: direct report uses exact dose and general sequence, not invented pH (5.460761ms)
- JS-11: measured pH and missing pH have distinct guidance; verified recipe has final checks (0.60116ms)
- JS-12: Persian preparation quantities and grouped unused tanks are practical without changing canonical dose (1.201187ms)
- JS-13: tank-specific acid and pH guidance distinguishes zero, missing and calculated treatment; draft has no dosing steps (1.092824ms)
- JS-14: tests/frontend/farmer_report.test.mjs (63.760032ms)
- JS-15: legacy target tolerance is advisory in display, without granting application permission (1.978843ms)
- JS-16: four-column summary and seven-column detail show the same engine values (2.272198ms)
- JS-17: comparison exposes localized ion names without changing canonical symbols or amounts (1.411195ms)
- JS-18: tests/frontend/formatting.test.mjs (67.835877ms)
- JS-19: the structured locale registry owns formula labels without inventing translated names (2.360652ms)
- JS-20: tests/frontend/industrial_routes.test.mjs (49.64289ms)
- JS-21: tests/frontend/industrial_translation.test.mjs (53.68163ms)
- JS-22: tests/frontend/injection_draft_storage.test.mjs (52.948336ms)
- JS-23: tests/frontend/laboratory_boundaries.test.mjs (66.625216ms)
- JS-24: only audited immutable GETs skip the local database persistence barrier (1.232865ms)
- JS-25: independent nutrition vector symbols use the central scientific font (1.061075ms)
- JS-26: nutrition workspace and guide use the central catalog in all six languages (1.973836ms)
- JS-27: nutrition translation aliases and missing keys use central runtime (0.298201ms)
- JS-28: tests/frontend/platform_layout.test.mjs (57.418594ms)
- JS-29: the optional override registry never changes a source title outside Persian (1.010339ms)
- JS-30: tests/frontend/soil_context.test.mjs (58.082448ms)
- JS-31: tests/frontend/soil_lab_samples.test.mjs (67.137837ms)
- JS-32: solver payload retains zero targets and omits inactive fixed amounts (0.312042ms)
- JS-33: zero nitrogen form targets reach the domain objective selection (0.107833ms)
- JS-34: declared nutrient limits retain zeros and reject invalid or reversed ranges (0.320975ms)
- JS-35: tests/frontend/solver_history.test.mjs (82.723665ms)
- JS-36: declared pH role is retained only for positive fixed doses (0.314135ms)
- JS-37: recommendation exposes priced alternatives and their costs per cubic meter (0.586457ms)
- JS-38: tests/frontend/stocks.test.mjs (79.951361ms)
- JS-39: tests/frontend/tissue_context.test.mjs (74.53105ms)
- JS-40: PDF reports derive their locale font from the canonical CSS tokens (1.075377ms)
- JS-41: tests/frontend/water_lab_analytics.test.mjs (63.420993ms)
- JS-42: one language form and unique workspace anchors survive layout changes (3.695641ms)
- JS-43: water laboratory workspace and report captions use all six shared catalogs (9.150383ms)

**چارچوب هر تغییر بعدی:** شناسه | owner | file | function | actual change | commit / test | remaining risk | verification pending. شواهد دقیق هر شکست در log و نتیجه اجراهای بعدی فقط این شاخه. هیچ log یا تست به Main منتقل نشود.

## ثبت توقف و ادامه — V46 (۱۹ دسامبر ۲۰۲۶)
- Main: `de25cb5ba6b7f32773c7f8662f643b8aa970cc71`؛ tree: `9f4de993fd62a1f35d0835780fb7f160573764b8`
- Library: AGRINEST-MAIN-FINAL-V46.zip، شناسه `libfile_df7f0fc232e081919d7f6f02218ec0fd`؛ SHA256 `f65b25c5dfd4db02eef26254cc60010feb70265a567aef8438201a06e546f046`؛ 3,502,538 بایت؛ 748 فایل با هش Git یکسان و بازخوانی بایت‌به‌بایت تأیید شد.
- مبنا همان فایل ارسال‌شده Stage4 است، نه نسخه قدیمی دیگر. V45: بازیابی صادرکننده خصوصی ترجمه صنعتی، بدون import استاتیک جدید. اجرای بدون تغییر آزمون تاریخی: Stage4 و V45 هر دو 234 آزمون، 189 موفق، 45 شکست.
- اجرای همان مجموعه پس از آماده‌سازی واقعی کاتالوگ مالکان (اسکریپت فقط در محیط آزمون): 234 آزمون، 196 موفق، 38 شکست. هیچ assert تغییر نکرد. وضعیت V45 است؛ نتیجه کامل V46 هنوز اجرا نشده.
- V46: `frontend/app/nutrition/solver_payload.js`، تابع `buildSolvePayload`: پارامتر نام نمونه آب به تابع صحیح منتقل شد؛ چهار آزمون قبلاً شکست‌خورده اکنون موفق؛ 8/9 آزمون متمرکز solver_config و solver_setup موفق، یکی مربوط به fixture ترجمه قدیمی باقی مانده. تغییر در فرمول علمی وجود ندارد.
- V46: `frontend/i18n/nutrition/display_labels.js` و `frontend/app/nutrition/profiles.js`: عناوین فرمول از کاتالوگ مالک و رجیستری ساختاری بارگذاری می‌شوند. آزمون تاریخی هنوز تعداد 88 را انتظار دارد؛ شمار واقعی عناوین فارسی 103 است و حذف آن‌ها ممنوع است. آزمون override موفق؛ اسکریپت پورت معماری نیازمند قرار دادن فایل ابزار به‌صورت جداگانه است.
- کل اقدامات اصلاحی در سورس ذخیره شده‌اند. 54 دروازه الزام‌آور بدون کاهش باقی‌اند. درصد قطعی کار با این نتایج قابل محاسبه نیست و ادعای صفر شکست ممنوع است. پس از ادامه: اصلاح واقعی موارد باز، مهاجرت fixture و قرارداد آزمون‌های تاریخی بدون تضعیف assert، اجرای کامل آزمون‌ها، سپس ساخت APK و تحویل artifact.
