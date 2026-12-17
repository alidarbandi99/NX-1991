# AGRINEST NutriLab — نقشه مادر اختصاصی تغذیه

شناسه: NUT-MASTER-01 | نسخه: 1.0 | تاریخ: 2026-12-16
مرجع: Ali/main؛ مبنای بررسی: 8a97adb2839ef216f4e83c152b4b9cf24c778df4

این سند قرارداد دائمی مالکیت، طراحی و توسعه تغذیه است، نه برنامه موازی بازسازی. قواعد ایمنی و علمی AGENTS.md و سند مادر فعلی همچنان نافذند. پذیرش ایستای معماری با پذیرش عملکردی، عددی، بصری و سخت‌افزاری یکسان نیست.

## ۱. مرز و مسیر اصلی

ورودی آب تغذیه، انتخاب کود و فرمول، هدف عناصر و تنظیمات → اعتبارسنجی و نرمال‌سازی واحدها → هسته علمی و حل‌گر مشترک → نتیجه و بررسی علمی → گزارش کشاورز یا انتخاب صریح مسیر مستقیم/مخازن/صنعتی → بررسی آماده‌سازی، تزریق و ایمنی → گزارش و تاریخچه. هیچ انتخاب رابط کاربری یا نتیجه حل‌گر به تنهایی مجوز فرمان فیزیکی نیست.

## ۲. نقشه مالکیت سورس موجود

مسیرها نسبت به ریشه مخزن‌اند. پیشوندهای * خانواده فایل‌های موجود هستند، نه دستور ساخت پوشه یا موتور جدید. مالکیت دقیق نمادها از سورس، import graph و REVIEWED_OWNERS در ممیز استخراج می‌شود.

| مسئولیت | محل مرجع |
|---|---|
| محاسبه و موازنه | src/horticalc/nutrition/nutrition_calculation.py، core.py، solution_inventory.py |
| شیمی، تبدیل و EC | src/horticalc/nutrition/chemistry.py، nutrient_conversion.py، solution_chemistry.py، solution_equilibrium.py، ec.py، units.py |
| حل‌گر و راهبردها | src/horticalc/solver*.py، priority_solver.py، recommendation*.py |
| آب و RO تغذیه | src/horticalc/nutrition/nutrition_water.py، water_evidence.py، measured_water.py؛ frontend/app/nutrition_water*.js و water.js |
| بانک کود و فرمول | data/nutrition/fertilizers.csv، tests/fixtures/catalogue-evidence/greenhouse_catalogue_manifest.json، data/nutrient_solutions/؛ src/horticalc/nutrition/data_io.py، nutrient_profiles.py، material_quality.py، fertilizer_migration.py |
| آماده‌سازی و مخازن | src/horticalc/stock*.py؛ frontend/app/industrial/stocks.js، stock_*.js، farmer_stock_settings.js |
| تزریق، PLC و پایش | src/horticalc/injection*.py، industrial*.py، modbus_read.py، windows_ble.py؛ api/industrial.py؛ frontend/app/industrial_*.js، injection_*.js، nutrition_industrial.js |
| قرارداد ورودی و انتقال | api/nutrition_payload.py، api/app.py؛ frontend/app/nutrition/nutrition_request.js، solver_payload.js، api.js؛ frontend/runtime/client.js |
| مسیر و رابط تغذیه | frontend/app/nutrition/nutrition_routes.js، nutrition_overview.js، nutrition_banks.js، solver.js، solver_*.js، nutrition_*.js؛ frontend/index.html |
| گزارش و تاریخچه | frontend/app/nutrition_report_*.js، farmer_report*.js، solver_printable.js، history.js، report_export.js؛ src/horticalc/nutrition/solver_history.py، snapshot_identity.py |
| ذخیره‌سازی مشترک | frontend/app/storage.js، browser_catalogue_storage.js؛ src/horticalc/workspace_sync.py؛ قراردادهای ذخیره موجود |
| طراحی و زبان | frontend/styles/agrinest-palette.css، frontend/app/typography.js، formatting.js، dom.js؛ frontend/i18n/runtime.js، catalogs.js، nutrition*.js، industrial_ui*.js، industrial_form_*.js |
| ممیزی و شواهد | scripts/audit_nutrition_architecture.py، scripts/nutrition_source_reviews.json، tests/test_nutrition_architecture_audit.py، tests/test_nutrition_architecture_ownership.py |

مالکیت مشترک به معنای مالکیت اختصاصی تغذیه نیست؛ تغییر قرارداد مشترک نیازمند بررسی مصرف‌کنندگان دیگر است. مسیر بازنشسته archive/page-codes در main نگهداری نمی‌شود؛ تاریخچه طرح از Git بازیابی می‌شود و نباید runtime دوم ایجاد کند. قواعد اختصاصی دکمه‌های حل‌گر و ستون سقف کود در frontend/app/nutrition/solver-base.css قرار دارند.

## ۳. قرارداد طراحی و UI

- منبع یگانه رنگ و تایپوگرافی: agrinest-palette.css و توکن‌های --ag-*. فونت فارسی Vazirmatn و لاتین Inter مطابق تعریف مرکزی. گزارش، PDF و canvas از typography.js استفاده کنند.
- CSS اختصاصی مانند nutrition-overview.css، nutrition-atlas-skin.css، stocks.css، industrial-overview.css و industrial-atlas-skin.css فقط چیدمان و وضعیت محلی را تعریف کند؛ رنگ و فونت مستقل یا کپی توکن ممنوع.
- هدر، ناوبری پنج‌تایی موبایل، shell، دیالوگ، دکمه، ورودی، آیکن، جهت متن و اجزای DOM از سیستم موجود. هندسه ناوبری ثابت؛ RTL/LTR، صفحه باریک، عریض، زوم، صفحه‌کلید و safe area رعایت شود.
- ترجمه شش زبان fa/en/de/es/nl/zh با کلیدهای کاتالوگ و runtime موجود؛ متن ثابت، پیام پویا و placeholder در همه زبان‌ها بررسی شود. داده علمی و شناسه‌ها ترجمه یا تغییر داده نشوند.
- ظاهر تأییدشده حفظ شود؛ بازطراحی عمده منوط به تأیید مالک. همه کنترل‌ها واقعی و متصل به مسیر معتبر باشند؛ عکس صفحه جایگزین HTML/CSS/SVG اجرایی نیست.

## ۴. قرارداد علمی و مرز بین ماژول‌ها

- ۸۸ هدف غذایی و ۷۹ رکورد بانک کودِ خط مبنا حفظ شوند؛ توسعه بانک فقط با هویت، ترکیب، واحد، منبع و مهاجرت معتبر. شمارش ثابت مانع افزودن مصوب نیست.
- یک موتور علمی؛ رابط و API آداپتورند. معادلات، تلورانس‌ها، شواهد آب، جرم/بار، حلالیت و محدودیت‌ها دور زده نشوند. مقدار مجهول صفر نیست.
- انتقال خاک و بافت فقط اختیاری، خاموش در حالت پیش‌فرض و با داده معتبر طبق AGENTS.md. آزمایشگاه مستقل آب و اقلیم به حل‌گر، مخازن یا PLC فرمان/داده علمی ارسال نکنند.
- فرمان صنعتی، راه‌اندازی مجدد خودکار، تغییر interlock یا عبور از commissioning بدون مجوز مستقل ممنوع. وضعیت آزمایشی، خواندنی و فیزیکی تفکیک شود.

## ۵. قانون الزام‌آور جلوگیری از پراکندگی

قبل از ساخت هر فایل، کلاس، تابع، مسیر API، کلید ترجمه یا مؤلفه، مالک موجود و همه مصرف‌کنندگان را با جستجوی سورس و AST بیاب. قابلیت جدید در مالک موجود افزوده شود؛ تفکیک فایل تنها با دلیل روشن، بدون مالکیت موازی، همراه با import/API معتبر و به‌روزرسانی همین سند و ممیزی. نه انتقال کور، نه حذف صرفاً به دلیل نبود import، نه کپی موتور، بانک، UI، رنگ، فونت یا ترجمه. شواهد مالکیت را فقط پس از بررسی واقعی به‌روز کن؛ تغییر شمارنده یا استثنا برای سبز کردن ممیزی ممنوع.

## ۶. دروازه پذیرش توسعه

۱. HEAD زنده و دامنه تغییر را ثبت کن؛ AGENTS.md و این سند را بخوان. خط مبنا را قبل از تغییر تهیه کن.
۲. دستور read-only ممیزی: python scripts/audit_nutrition_architecture.py --frontend-ast --output /tmp/nutrition-after.json ؛ در صورت نبود وابستگی‌ها محدودیت را اعلام کن. برای مقایسه --compare-baseline /tmp/nutrition-before.json اضافه کن.
۳. موارد حل‌نشده، مالکیت تکراری، import نامعتبر، چرخه جدید، خطای AST، شواهد منقضی، نقص بانک و ترجمه را بررسی کن. هدف صفر نقص معماری جدید؛ نامزدها با شواهد واقعی تعیین تکلیف شوند.
۴. آزمون‌های متمرکز و سپس python scripts/test.py طبق دستور مالک؛ پذیرش عددی، مرورگر، شش زبان، گزارش، ذخیره و کنترل صنعتی متناسب با تغییر. اگر CI یا ساخت به تعویق افتاد، صریحاً گزارش کن؛ موفقیت فرضی ممنوع.
۵. diff محدود، کامیت قابل برگشت روی main، بدون force push. HEAD مورد انتظار را کنترل کن؛ در تغییر هم‌زمان، از HEAD جدید شروع و تغییرات دیگران را حفظ کن. نسخه کتابخانه فقط checkpoint غیرمرجع با SHA مشخص است؛ آرشیو قدیمی جایگزین نسخه جدید نشود.

## ۷. پرامپت دائمی توسعه‌دهنده / ChatGPT Work

ROLE: Principal Nutrition Architect, AGRINEST NutriLab. Work only on hydrobuddyor2-maker/Ali main. Read AGENTS.md and docs/NUTRITION-MASTER-ARCHITECTURE-FA.md before any nutrition design or code change. Inventory the live source and existing owner for every requested feature. Extend that owner; reuse the central scientific engine, banks, API contracts, storage, palette, typography, UI shell and six-language catalogue. Never create parallel ownership or move/delete code merely to satisfy counts. Preserve verified equations, user data, 88 baseline targets, fertilizer identities and all industrial safety gates. Respect climate and independent laboratory boundaries. Do not edit climate or shared infrastructure for a nutrition-only request; if a shared change is unavoidable, document impact and obtain scope approval. Run baseline and post-change architecture audits, review every candidate with evidence, execute authorized regression checks, and report exact counts, failures and limitations. Commit only scoped changes to current main with a verified parent; never force push. Preserve concurrent commits. Update this living module contract when ownership changes; record the exact commit and matching checkpoint. Do not claim 100% functional acceptance from a static audit. Stop only at verified completion or a genuine blocker, never at an invented success.

## ۸. جایگاه در معماری آینده

این سند مرجع اختصاصی تغذیه است. پس از تثبیت هر ماژول، سند اختصاصی همان ماژول ایجاد شود. نقشه جامع کل نرم‌افزار پس از تکمیل نقشه‌های ماژولی، با حل تعارض‌ها و مالکیت زیرساخت مشترک، تدوین می‌شود. در این تغییر هیچ بازسازی اقلیم یا تغییر اجرایی انجام نمی‌شود. الزام خودکار CI این قرارداد مرحله‌ای جداگانه است و هنوز فعال نشده است.

## قرارداد انتقال نسخه و مالکیت پوشه‌ها

هسته در src/horticalc/nutrition و مصرف‌کنندهٔ مهندسی در src/horticalc/industrial قرار دارند. حل‌گر solve_recipe_data تنها مرجع فرمول‌بندی است. بازسازی جرم جریان، تحلیل محلول و تصحیح آب حامل در مسیر قبلی خود باقی می‌مانند. کد جدید باید از همان مالک استفاده کند. درگاه‌های assay_v1، equilibrium_v1 و analysis_v1 نام‌های مشخص علمی را بدون پیاده‌سازی دوباره عرضه می‌کنند. قواعد اعتبارسنجی، واحدها و خطاهای مرجع در این درگاه‌ها ثابت‌اند.

NutritionRecipeV1 نمای جداشده برای بازبینی تحویل است. شناسهٔ طرح، مدل حل‌گر، نام و مقدار اقلام، لیتر، گرم، اهداف و مقادیر حاصل بر حسب میلی‌گرم بر لیتر در صورت وجود در دادهٔ حل‌گر و اثرانگشت محتوایی را نگه می‌دارد. تابع read با اثرانگشت مورد انتظار دادهٔ تازه می‌سازد. نسخهٔ پشتیبانی‌نشده، اثرانگشت نامنطبق، مقدار نامعتبر و واحد ناسازگار با ValueError رد می‌شوند. این قرارداد به‌تنهایی گواه تصویب علمی یا مجوز اجرا نیست. بازبینی صنعت باید هویت ماده و تمام محدودیت‌های تحویل را مستقل کنترل کند. تغییر نتیجه باید شواهد پیشین را از اعتبار بیندازد. قرارداد کامل تأیید کاربر و اتصال اثرانگشت مستقل در پذیرش نهایی بررسی شود.

مدل‌های HTTP در api/nutrition/payload_v1.py و api/industrial/payload_v1.py هستند. api/nutrition_payload.py نام‌های قبلی را برای سازگاری عرضه می‌کند. مسیرهای رابط frontend/app/nutrition و frontend/app/industrial هستند. ترجمهٔ تشخیص صنعت در frontend/i18n/industrial/industrial_labels_v1.js از تابع ترجمهٔ مشترک استفاده می‌کند. نمونه‌های خاک و بافت به طور پیش‌فرض وارد حل نمی‌شوند. soil_diagnostic_context_v1 فقط سطرهای همخوان با روش و بدون تعارض را تحویل می‌دهد. tissue_diagnostic_context_v1 پس از اعتبارسنجی، مرجع، منبع و سطرها را جدا می‌کند. این داده‌ها فقط برای اولویت تشخیصی هستند.

فایل‌های سبک هر حوزه در همان پوشهٔ رابط کاربری قرار می‌گیرند. محتوای زبان در frontend/i18n/nutrition و frontend/i18n/industrial نگهداری می‌شود و تابع اجرای ترجمه در frontend/i18n/runtime.js مشترک است. تغییر مسیرها نباید شناسهٔ کلیدها، ترتیب بارگذاری سبک‌ها، نام علمی بانک، جهت چیدمان یا فضای ذخیره‌سازی را تغییر دهد.

### پیوند محاسبهٔ دستی به آماده‌سازی

پاسخ محاسبه، فیلد calculation_identity را همراه شمارهٔ طرح ۱ و اثرانگشت SHA-256 ورودی‌های حل‌شده می‌دهد. رابط محاسبه همین شناسه را همراه نسخهٔ مستقل از فرم در درخواست آماده‌سازی می‌فرستد. اگر فرمول، آب، درصد اختلاط، مشخصات مؤثر مواد مصرفی، بانک جرم مولی یا نسخهٔ موتور عوض شود، مسیر برنامه‌ریزی پیش از تولید برنامه با پاسخ ۴۰۹ و کلید stock.stale متوقف می‌شود. درخواست‌های قدیمی فاقد این فیلد فقط از کنترل‌های قبلی بهره می‌برند. این شناسه مجوز کار با تجهیزات نیست.

واحد مقدار مصرف بر اساس نوع ماده تعیین می‌شود. نام تاریخی فیلد grams به تنهایی واحد را تعیین نمی‌کند. مادهٔ جامد با گرم و مادهٔ مایع با میلی‌لیتر منتقل می‌شود. شناسهٔ مشخصات و واحد هر ماده در شواهد نسخهٔ حل‌گر ثبت می‌شوند. بخش config_v1 تنها تنظیمات و مهاجرت داده را در اختیار تغذیه می‌گذارد تا خواندن پروفایل نیازمند راه‌اندازی نشست تزریق نباشد.

### مرز گزارش تغذیه و چاپ

مالک نام علمی و تجاری ماده، واحد مصرف، اتصال ماده به مقدار و ترتیب محتوای نسخه، frontend/app/nutrition/nutrition_report_content.js است. سازندهٔ گزارش تغذیه از ردیف‌های اصلی و اطلاعات همان نسخه استفاده می‌کند. برای چاپ، nutritionBlocks عنوان‌ها، متن‌ها و سلول‌های مستقل را به ترتیب آماده می‌کند. برچسب چندخطی یک ماده کنار مقدار همان ماده می‌ماند. موتور چاپ عمومی دادهٔ آماده را صفحه‌بندی می‌کند و به بانک کود، حل‌گر و کنترلر تغذیه دسترسی ندارد. متن ساده و گزارش جدولی همچنان مسیرهای مشترک خروجی هستند.

### مرز سازگاری و آماده‌سازی نسخهٔ ۱

خواندن و اجرای نسخهٔ فایل در `src/horticalc/nutrition/core.py` انجام می‌شود. `horticalc.core` فقط نام‌های قبلی را بازصادر می‌کند. مسیر بانک فعال `data/nutrition/fertilizers.csv` است. پروفایل‌های آب، فرمول و داده‌های کاربر مسیر قبلی خود را دارند.

کنترلر صنعت از createPreparationSourceV1 تصویر جداگانهٔ نسخه، اهداف و آب را می‌گیرد. انتقال تغییر دوز اسید فقط با انتخاب کاربر و در کنترلر تغذیه انجام می‌شود. مسیر /stock-solutions/plan برای درخواست‌های جدید preparation_version برابر ۱ و شناسهٔ محاسبه می‌خواهد. نبودن یا تغییر شناسه خطای ۴۰۹ و نسخهٔ ناشناخته خطای اعتبارسنجی می‌دهد. پاسخ preparation_review شامل نسخه، اثرانگشت ورودی، زمان بررسی و execution برابر false است. مشتری پیش از نمایش، شناسه را با محاسبهٔ جاری تطبیق می‌دهد. این شواهد به هیچ تجهیزی مجوز عمل نمی‌دهند.
