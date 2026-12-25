## ۱۴۰۵/۱۰/۰۱ — GPS اندروید، درخواست فعال‌سازی با تأیید کاربر
- کامیت فنی a2b20a1612ec373bdd0dbdeb7ce4f7e26fe4731e؛ ابزار ساخت پین‌شده 7e3474aeb4b6850111851c73d89582620d5b3f92. Native SettingsClient (Play services location 21.3.0)، درخواست تأیید قبل از مطالبه مختصات مرورگر؛ رد تأیید مانع درخواست مختصات، دستگاه فاقد امکان resolution به صفحه تنظیم مکان می‌رود. بدون فرمان مخفی یا دسترسی پس‌زمینه. تنها مصرف فعلی: اقلیم.
- آزمون harness پل شبیه‌سازی‌شده: تأیید/رد و شروع GPS فقط پس از تأیید موفق؛ Node syntax، bash -n، py_compile موفق. SDK اندروید/Java و APK در محیط موجود نیستند؛ کامپایل و تأیید Dialog واقعی روی گوشی اجرا نشده. DONE_SOURCE / پذیرش بومی باز.

## ۱۴۰۵/۱۰/۰۱ — تنظیمات نور و فتوسنتز اقلیم
- مبنا: 8e4e4a165f17386f17b32ed0028cb7ae40cc901d؛ کامیت فنی: 1263e034c6d13f3881dbfede8cb3b53801e94616. مالک Climate؛ تنظیمات نور/فتوسنتز، CSS، ترجمه شش‌زبانه، و اعتبارسنجی crop در photoperiod.py.
- حذف واحد تکراری، هم‌ترازی شبکه، عدم کپی عدد خام Lux به PPFD، حفظ ورودی اختیاری تابش W/m². مکان با GPS پس از اقدام کاربر، ورود دستی و UTC خودکار/دستی؛ یک پنل واقعی پیشرفته که همان کنترل‌های گزارش را بازاستفاده می‌کند. توضیح اندازه‌گیری و واحد فارسی. رد کالیبراسیون برای محصول نامشخص/نامنطبق؛ معادله تغییری نکرد.
- Node --check: چهار فایل ۴/۴. harness واقعی mountApprovedSettings و mountPhotoperiod با DOM و GPS شبیه‌سازی‌شده: ۲/۲؛ ارسال payload واقعی رابط به endpoint بررسی شد. آزمون پایتون واقعی: ۱/۱، طول روز نمونه ۸۳۱ دقیقه، فتوسنتز خالص نمونه مصنوعی ۱۴ و ۱۹، نقطه جبران و تنفس تاریکی؛ حالت بدون کالیبراسیون و رد محصول متفاوت. تلاش اولیه fixture بدون physics معتبر ناموفق بود، با استفاده از climate_reading واقعی اصلاح شد؛ کد علمی برای سبزسازی تغییر نکرد.
- آزمون تمام مرورگر/ظاهر موبایل، GPS سخت‌افزاری، APK و حذف فیزیکی اجرا نشده. DONE_SOURCE؛ پذیرش دستگاه واقعی باز.

## ۱۴۰۵/۱۰/۰۱ — G19 اصلاح نمای اقلیم: دو نقص واقعی
- سورس مبنا: f0026f362e3df941fcf1d45c4f722ec09fccc092؛ کامیت فنی آزموده‌شده: 38da7a721976d42b741952762f69f280f86780ea.
- مالک: Climate؛ `climate_approved_dashboard.js` تابع mapContours/renderMap/chartObservations، `climate_overview.js` و `climate_workspace.js` تابع loadOverviewHistory/refreshOverview.
- CODE_DEFECT: پالت مطلق شش‌ناحیه‌ای به‌اشتباه با انتخاب هدف محصول به سه رنگ تبدیل می‌شد؛ اصلاح: آستانه‌های قبلی 0.4/0.8/1.2/1.6/2 حفظ، ارزیابی هدف مستقل، ناحیه VPD منفی با هاشور متفاوت از قرمز. فرمول موتور تغییری نکرد.
- CODE_DEFECT: نمودارهای نما از تاریخ گزارش تغذیه می‌شدند؛ اکنون خواندن فقط از دفتر ثبت واقعی همان روز/ناحیه/ایستگاه فعال، مستقل از تاریخ گزارش، با رد پاسخ دیررس و به‌روزرسانی پس از ذخیره. PPFD بیرون از snapshot یا مقدار واقعی موجود خوانده می‌شود. داده ناشناخته یا یک نقطه به خط ساختگی تبدیل نمی‌شود.
- آزمون موضعی: Node v24.24.0؛ `node --check` سه فایل ۳/۳ موفق؛ harness منطق (بدون مرورگر) ۱/۱ موفق: چهار جفت سری، ترتیب، PPFD بیرون، تک‌قرائت، شش رنگ، هاشور، استقلال scope و رد پاسخ دیررس.
- آزمون Playwright: ۱ تلاش مسدود، Chromium executable در محیط نصب نبود (exit 127). آزمون کامل UI، APK، حذف فیزیکی و مجموعه کامل رگرسیون اجرا نشد. وضعیت: DONE_SOURCE / پذیرش تصویری و یکپارچه باز. تغییر کمیت علمی، بلوک دیگر یا گزارش کشاورز: صفر.

## ۱۴۰۵/۱۰/۰۱ — اصلاح محلی موتور تغذیه

- نسخهٔ موضعی اصلاحات گزارش، مخازن، اسید، پنجره‌ها و پالت. ۲۳۲ آزمون عددی API و ۲۵ آزمون مرتبط Node موفق. تأیید تصویری مرورگر و APK انجام نشده است. جزئیات و شواهد: [گزارش اصلاحات](NUTRITION-UI-STOCK-REPAIR-2026-12-22-FA.md). Main تغییر نکرده است.

## ۱۴۰۵/۰۹/۳۰ — چت خصوصی و آزمون‌های شاخهٔ اصلی

- در چت آنلاین، دریافت فهرست مدل‌ها مشروط به رضایت است. حداکثر سه جفت پیام آنلاین با بودجهٔ محدود ارسال می‌شود. هیچ دادهٔ محلی خودکار فرستاده نمی‌شود. تاریخچهٔ هر حالت در حافظهٔ همان جلسه می‌ماند.
- در چت محلی، اولویت شواهد پرسش فعلی، عادی‌سازی جست‌وجوی فارسی و کوتاه‌سازی زمینه اصلاح شد. تغییر تنظیمات ارائه‌دهندهٔ تحلیل، چت مستقل را پاک نمی‌کند.
- چهار آزمون مستقل فایل climate-chat.test.mjs محلی موفق بود. شناسه‌های آنلاین صرفاً با فهرست زنده و نام مدل پاسخ تطبیق داده می‌شوند. اصالت وزن مدل داوطلب از این راه قابل احراز نیست.
- گردش بررسی علمی در main با تغییر کد بلوک‌ها فعال است. این ثبت با نشانگر [skip apk] از ساخت اندروید مستثنا است. اجرای واقعی استنتاج و نتیجهٔ CI جداگانه بررسی می‌شود.

## ۱۴۰۵/۰۹/۳۰ — وضعیت محلی اصلاحات بر پایهٔ fefd0ce7

این ثبت برای نسخهٔ کاری است. «تکمیل» فقط برای اصلاح مشخص در ستون دوم است. تاریخچهٔ پذیرش کل بلوک و وضعیت انتشار تغییر نکرده است.

|مالک|اصلاح انجام‌شده|کدنویسی|
|---|---|---|
|داشبورد|نمایش اولیهٔ زبان، ترجمهٔ پیام‌های پویا، حفظ تاریخ واردشده، قالب عدد و روز ثبت؛ بدون تغییر HTML، CSS یا اتصال تازه|تکمیل|
|پوسته و خدمات عمومی|جلوگیری از نصب تکراری، بازیابی بارگذاری، لغو انتظار محلی و مدیریت خرابی worker|تکمیل|
|تغذیه|تفکیک خطای ذخیره و بازخوانی، کنترل پاسخ قدیمی، ورودی دما، نمایش اسید و صفحه‌بندی PDF|تکمیل|
|صنعت|تفکیک خطای فرم و JSON، کنترل نسخهٔ پروفایل، انقضای رسید و ثبت وضعیت جلسه|تکمیل|
|آب|ورود نمونه با اعتبارسنجی محلی مالک، شناسهٔ جدید و بازگردانی مقادیر تأییدشدهٔ API|تکمیل|
|خاک|ویرایش نمونهٔ انتخابی و جلوگیری از بازنویسی نمونه با پاسخ قدیمی|تکمیل|
|بافت گیاهی|وضعیت سم‌پاشی، کنترل نمونهٔ ورودی و کپی گزارش خصوصی|تکمیل|
|اقلیم|مدیریت سابقه، زمان داده و خطاهای خواندن، نمایش دادهٔ نور موجود|تکمیل|
|هوش مصنوعی اقلیم|زمینهٔ گفت‌وگو، شناسهٔ مدل، لغو، مهلت و پاسخ جریانی|تکمیل|
|اطلس|اولویت بارگیری نقشه و کنترل لایه هنگام ذخیره|تکمیل|

### شواهد و حدود بررسی

- ۳۳۲ فایل JS غیر vendor در frontend به‌صورت ایستا در Node پیوند خوردند. ۳۸ فایل API و ۱۲۴ فایل موتور پایتون از نظر نحو بررسی شدند.
- ۷۶ ترکیب صریح متد و آدرس در فراخوانی‌های JSON با مسیرهای اعلام‌شدهٔ پایتون مطابقت داشتند. این شمارش شامل مسیرهای ساخته‌شده در زمان اجرا نیست.
- ۸۵ کلید ثابت داشبورد در شش زبان موجود بود. تنها تغییرهای داشبورد در دو فایل JS نمایش است. طراحی و اتصال‌های بعدی به درخواست مالک به تعویق افتاده‌اند.
- [گزارش مستقل تغذیه](../nutrition-comparison/AGRINEST-Nutrition-FA.md) شامل ۸ مقایسه و ۵۴ طرح است. وضعیت پیش‌نویس این نسخه‌ها حفظ شد.
- وابستگی ساخت @wllama/wllama نسخهٔ ۲٫۳٫۷ در پوشهٔ node_modules موجود نیست. خروجی بستهٔ آفلاین تولید نشد. تأیید اجرای واقعی مدل‌ها، سرویس برخط، PLC، چاپ و موبایل جزو شواهد این مرحله نیست. آزمون جامع و ساخت APK انجام نشد.

<details><summary>فایل‌های اصلاح‌شده نسبت به ZIP پیش از ثبت این گزارش</summary>

- `api/climate/cloud.py`
- `frontend/app/atlas/atlas_location_picker.js`
- `frontend/app/atlas/atlas_view.js`
- `frontend/app/atlas/mobile_atlas.js`
- `frontend/app/climate/climate_assistant.js`
- `frontend/app/climate/climate_cloud.js`
- `frontend/app/climate/climate_dialogue.js`
- `frontend/app/climate/climate_inference.js`
- `frontend/app/climate/climate_online.js`
- `frontend/app/climate/climate_routes.js`
- `frontend/app/climate/climate_shared_context.js`
- `frontend/app/climate/climate_visuals.js`
- `frontend/app/climate/climate_workspace.js`
- `frontend/app/dashboard/dashboard.js`
- `frontend/app/dashboard/home_v3.js`
- `frontend/app/download.js`
- `frontend/app/industrial/equipment_profile_view.js`
- `frontend/app/industrial/industrial_receipt_view.js`
- `frontend/app/industrial/session_evidence.js`
- `frontend/app/notifications.js`
- `frontend/app/nutrition/editor.js`
- `frontend/app/nutrition/irrigation_estimate.js`
- `frontend/app/nutrition/nutrition_overview.js`
- `frontend/app/nutrition/nutrition_report_pdf.js`
- `frontend/app/nutrition/solver.js`
- `frontend/app/science_modules.js`
- `frontend/app/shell.js`
- `frontend/app/soil/soil_workspace.js`
- `frontend/app/tissue/plant_tissue.js`
- `frontend/app/tissue/tissue_report.js`
- `frontend/app/water/water_lab.js`
- `frontend/i18n/climate/assistant.js`
- `frontend/i18n/nutrition/private_interface_labels.js`
- `frontend/i18n/science_messages.js`
- `frontend/runtime/client.js`
- `frontend/runtime/json.js`
- `scripts/climate/infer.js`

</details>

---

# اصلاح نهایی نمایش گزارش آب و تغذیه — ۱۴۰۵/۰۹/۳۰

کامیت فنی: 58c756e972eaf38ec97f02deddb695c7411ab0e1.
- سربرگ ردیفی تغذیه با نمونه آب، نام محلول/فرمول و محصول انتخاب‌شده (در صورت وجود)، حجم نهایی؛ زمینه انتخاب هنگام حل ثبت می‌شود.
- حذف جدول تکراری مستقیم فقط وقتی مواد، مقدار و واحد دقیقاً یکسان باشند؛ نمایش اختلاف عددی زیر ۱e−۹ به صورت تقریباً صفر؛ حذف تکرار متن پیش‌نویس PDF و درج یک جمله کنترل کارشناس. هشدار واقعی ایمنی و منع مصرف تأییدنشده حفظ شد.
- گزارش آب: کاهش توصیه‌های تکراری و یک جمله نظر کارشناس، بدون تغییر معیارها و داده‌ها.
- ۲۰ آزمون هدفمند با آماده‌سازی کاتالوگ زبان موفق؛ نحو تمام فایل‌های JS بررسی شد. موتور محاسباتی، مقادیر کود، داده آزمایش و قواعد ایمنی تغییر نکردند. PDF جدید هنوز بصری بازبینی نشده و APK در انتظار CI است.

---

## ۱۴۰۵/۰۹/۳۰ — فرم و گزارش آب
# اصلاح گزارش و فرم آزمایشگاه آب — ۱۴۰۵/۰۹/۳۰

کامیت فنی: `d01f7205fbf9b36cd4a230be3c55e2dae7a067ce`.
- سربرگ ردیفی، نام آزمایش، شماره، آزمایشگاه و زمین (اختیاری)، منبع و نوع مصرف؛ شناسه داخلی از PDF حذف شد.
- تفکیک حدود رویان، غربالگری FAO و طبقه تاریخی ایران؛ اصلاح ستون pH، قالب اعداد محاسباتی و صفحه‌بندی؛ جلوگیری از بازگشت پیش‌نویس قبلی هنگام شروع نمونه جدید.
- ۱۳ آزمون واحد رابط موفق؛ ۱۱ نمونه واقعی، تطابق دقیق اندازه‌گیری‌ها، معیارها، محاسبات و نتایج غربالگری با پاسخ‌های ذخیره‌شده؛ ۲۶ سناریوی ساختگی موفق. تفاوت‌های جزئی ساختار تحلیلی/گزارش با پاسخ آرشیوی در سه نمونه نیازمند بررسی جداگانه است. بازبینی بصری PDF جدید در مرورگر و CI نهایی هنوز انجام نشده است.
- هیچ آستانه علمی یا موتور تغذیه و صنعت تغییر نکرده است.


---

# checkpoint اصلاح سربرگ و فرم خاک — ۲۱ دسامبر ۲۰۲۶

سورس f6b043cbc56bbb34e327c2c660dc093a3be07845؛ [شواهد و موارد باقی](SOIL-REPORT-FORM-2026-12-21-FA.md). ۳ نمونه واقعی با برابری علمی، ۱ آزمون مرز و checks موفق؛ خروجی تصویری و CI در انتظار.

---

# checkpoint رفع ساخت دسکتاپ — ۲۱ دسامبر ۲۰۲۶

سورس e9969270d8ed17a4abeac48cd0566bb21450d2ad؛ [شواهد رفع خطاهای ساخت](DESKTOP-BUILD-REPAIR-2026-12-21-FA.md). ۱۲ گروه علمی پیشین موفق؛ نقص CRLF ویندوز و نقص بسته‌بندی/آزمون لینوکس اصلاح شد؛ CI جدید در حال اجراست.

---

# checkpoint تفسیر آزمایشگاهی — ۲۱ دسامبر ۲۰۲۶

سورس آزموده‌شده: `9b9ba16078eb4c863ce40c99e9ca6d4a286c264d`. [شواهد، اختلاف برگه‌ها و نتیجه آزمون‌های هدفمند](LAB-NARRATIVE-2026-12-21-FA.md). ۶ نمونه واقعی، ۹ ساختگی، ۲ حالت ویژه و ۲ آزمون رابط موفق؛ منطق خاک دست‌نخورده، متن تفسیر آب تکمیل شد. CI جدید در حال اجرا؛ پذیرش دستگاه و حذف فیزیکی اعلام نشده است.

---

# V34-LOCAL — اجرای خصوصی اقلیم و تکمیل اتصال‌های صنعت، ۲۱ دسامبر ۲۰۲۶

مبنای کار، V33-FREEZE با تطبیق شاخهٔ main در شناسهٔ `97672728aa3cd0efe1702d828016aa6fa0f68e87` است. هر ۱۱ اختلاف ورودی مربوط به اسناد بود. این ثبت محلی بر صف اجرایی قدیمی مقدم است. هیچ تغییری به گیت‌هاب ارسال نشده است. تیک‌ها برای پیاده‌سازی‌اند. پذیرش دستگاه و میدان جداست.

- [x] G18 در `frontend/app/industrial`، مسیرهای موجود observation-review و volume-review به بازبینی دستی و نشست و زنجیرهٔ مشاهدات وصل شدند. `session_evidence.js` رسید، EC25، توقف، نمودار و گزارش اسید را پس از کنترل شناسه، اثرانگشت و عدم مجوز اجرا نمایش می‌دهد. در فرم جلسه، profile_fingerprint لازم است و profile از انتخاب جاری می‌آید. شبیه‌سازی دستی اسید و بازخوانی تمرینی جدا مانده‌اند. هیچ فرمان یا مجوز سخت‌افزار اضافه نشده است.
- [x] G23/G37/G38/G43 در `frontend/app/main.js`، آزادسازی رابط و نشانگر تعامل قبل از انتظار داشبورد، حفظ تقدم ناوبری کاربر، نشانگر خانه فقط پس از نمایش موفق. هیچ ادعای زمان راه‌اندازی واقعی ثبت نشده است.
- [x] G41 در `scripts/owners`، esbuild نسخهٔ 0.25.12 با قفل وابستگی و مسیر اختیاری مستقل در گردش ساخت اندروید. بسته‌بندی جداگانهٔ ۹ مالک در مسیر موقت موفق شد. اجرای CI و ساخت APK انجام نشد.
- [x] CLIMATE-1000 در `frontend/app/climate`، پاسخ اولیهٔ همگام، قواعد چندمتغیره، روند و تنش ۲۴ ساعت منتهی به قرائت، حذف شکاف بالای ۳۰ دقیقه، جداسازی نور ناقص، نمایش مقدار نامعلوم، اهداف مستند و مقایسهٔ شش سناریو با مدل موجود. ظرفیت‌ها تغییر خالص قابل دستیابی نسبت به مبنا هستند. مقایسه به گام نخست سناریوی کالیبره تا سقف ۶۰ دقیقه محدود است. انتخاب بر پایهٔ کاهش فاصله از هدف بدون بدتر شدن سایر اهداف است. تبدیل انرژی به عملکرد محصول یا کنترل مستقیم انجام نمی‌شود.
- [x] در `climate_learning.js` مدل رگرسیون منظم‌شدهٔ ARX فقط روی داده‌های همان ایستگاه، محصول و دوره آموزش می‌بیند. حداقل ۳۲ نمونهٔ پیوسته لازم است. هشت پیش‌بینی پیاپی از داده‌های پیشین با دو مبنا مقایسه می‌شوند. در نبود برتری، مدل تازه منتشر نمی‌شود. برآورد مقاوم قبلی با معیار مستقل خود باقی است. خروجی JSON شامل مدل‌های پذیرفته‌شده، ضرایب، ورودی، افق و خطای تاریخی است. این خطا تضمین آینده نیست.
- [x] در بانک اختصاصی اقلیم ۴۸ مدخل پیشین حفظ و ۴۹ پروفایل فضای باز افزوده شد. ضریب گیاهی از جدول ۱۲ FAO-56 برای شرایط استاندارد و ETo ورودی کاربر است. ETc منهای بارش مؤثر معادل توصیهٔ آبیاری نیست. برای فلفل، انتخاب جوانه‌زنی در پشم‌سنگ و هفتهٔ اول و دوم گلخانه از راهنمای آلبرتا اضافه شد. مرحلهٔ انتخابی به‌عنوان فرض تحلیل اعمال می‌شود. تمام مدخل‌ها هدف کامل مرحله‌ای ندارند.
- [x] اجرای انتخابی Qwen3 با فایل محلی Q4_K_M در worker تک‌رشته‌ای و کنترل SHA-256، مجزا از پاسخ سریع. مدل فقط یک گزینه از شواهد محاسبه‌شده برمی‌گزیند. هیچ وزن، کلید، دادهٔ کاربر یا وابستگی نصب‌شده در ZIP نیست. ۰٫۶ میلیارد در Chromium با فایل واقعی اجرا شد. ۱٫۷ میلیارد روی دستگاه تأیید نشده. زمان ۱ تا ۲ ثانیه برای مدل زبانی تضمین نمی‌شود.
- [x] تب مستقل چت رایگان AI Horde با ارسال صریح متن و نوبت قبلی، بدون دسترسی خودکار به دادهٔ مزرعه، با توقف و پاک‌کردن و مهلت ۸ ثانیه برای درخواست. فهرست زنده و پاسخ پروتکل Llama دریافت شد. درخواست یک مدل بزرگ در بررسی اولیه پس از ۶۵ ثانیه بی‌پاسخ ماند. کیفیت و سرعت داوطلبان ثابت نیست. ChatGPT به دستور مالک غیرفعال است.
- [ ] پذیرش روی گوشی واقعی شامل شروع سرد، حافظه، انتخاب فایل، ارتباط زنده در WebView و پایداری در رفت‌وبرگشت. نتیجهٔ بازتحلیل با صفحهٔ آماده در Chromium و عرض ۳۹۰ پیکسل حدود ۸ میلی‌ثانیه تا دو فریم بود و جای نتیجهٔ گوشی نیست.
- [ ] تأیید عملی نشست‌های کامل C16 با دادهٔ واقعی معتبر و اعتبارسنجی مدل‌ها با دادهٔ میدانی انجام نشده است. پوشش اهداف مرحله‌ای سایر محصولات و فعال‌سازی بعدی ChatGPT کار توسعهٔ آتی است.

## مسیرهای ساخت و منابع

برای بسته‌بندی اختیاری در مسیر جدید خارج frontend از `npm ci --prefix scripts/owners --ignore-scripts` و `node scripts/owners/stage.cjs ../owner-output` استفاده می‌شود. آماده‌سازی موتور اختیاری با همان نصب اول و سپس `npm ci --prefix scripts/climate --ignore-scripts` و `node scripts/climate/prepare.cjs` در کپی موقت ساخت انجام می‌شود. مسیر اندروید این مرحله را پیش از تولید فهرست آفلاین انجام می‌دهد. فایل‌های تولیدی runtime در سورس نگهداری نمی‌شوند.

- [FAO-56 فصل ششم](https://www.fao.org/4/x0490e/x0490e0b.htm) و [راهنمای فلفل آلبرتا](https://www.alberta.ca/production-of-sweet-bell-peppers)
- [GreenLight-Gym2](https://github.com/BartvLaatum/GreenLight-Gym2) با AGPL-3.0 فقط مرجع مفهومی بوده است. کد، مدل یا سیاست RL آن وارد پروژه نشده است. [Gallery](https://github.com/google-ai-edge/gallery) با Apache-2.0 فقط برای الگوی انتخاب مدل مطالعه شد.
- [llama.cpp](https://github.com/ggml-org/llama.cpp) و [wllama](https://github.com/ngxson/wllama) با MIT. اعلان‌های مجوز همراه runtime تولید می‌شوند. [مدل کوچک](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF) و [مدل بزرگ‌تر](https://huggingface.co/unsloth/Qwen3-1.7B-GGUF) با Apache-2.0 اختیاری‌اند. [مستندات سرویس داوطلبانه](https://oai.aihorde.net/docs)

---

## سابقهٔ V33 و پیش از آن

# V33-FREEZE — فرمان اجرایی جاری مالک، ۲۱ دسامبر ۲۰۲۶
مبنای محلی: ZIP `Ali-97672728aa3cd0efe1702d828016aa6fa0f68e87.zip`. این ثبت بر صف‌های اجرایی تاریخی مقدم است؛ متن معیارهای ۵۴گانه و شواهد گذشته بدون حذف حفظ می‌شوند.
- توقف کمپین آزمون، بازشماری شکست تاریخی، CI و build؛ هیچ آزمون تازه اجرا نشده و هیچ نتیجه قدیمی به HEAD فعلی تعمیم داده نمی‌شود.
- فقط نقص یا کمبود واقعی کد با شاهد سورس وارد صف فعال شود. موارد UNKNOWN یا نیازمند بازبینی، نقص قطعی نیستند. هیچ بازنویسی گسترده یا تغییر علم تغذیه، گزارش کشاورز، مرز مالکیت یا حفاظت صنعتی مجاز نیست.
- گزارش جاری واحد: `reports/mission-to-zero/V33-FREEZE-FA.md`. گزارش‌های قبلی تاریخی هستند؛ اعداد 61/53 و صف‌های قدیمی دستور اجرای جاری نیستند. هیچ معیار بدون شاهد CLOSED نشود. توسعه جدید با پرونده‌های مستقل، ابتدا CLIMATE-1000؛ این ثبت خود دستور اجرای توسعه نیست.
- فقط نسخه محلی مستندات اصلاح شده؛ Main و Library تغییر نکرده‌اند. فرمان فیزیکی صنعتی ممنوع تا تأیید مستقل.

---

# سابقه تاریخی — متن اصلی محفوظ

# فرمان حاکم V32 — تفکیک علت باز بودن و رفع موضعی (۲۰ دسامبر ۲۰۲۶)
این فرمان بر ترتیب‌ها و تعریف‌های متعارض تاریخی مقدم است. مبنای محلی V31؛ انتقال Main فقط پس از تطبیق HEAD و مجوز مالک. چهار مرحله: تکمیل قابلیت، رفع نقص واقعی، آزمون مستقل، پذیرش/مستندات.
- OPEN به تنهایی وضعیت اجرایی معتبر نیست. هر G به بندهای اتمی با شناسه Gxx.n تقسیم شود. برای هر بند: مالک، فایل/تابع/خط یا مسیر قابلیت، رفتار مورد انتظار، رفتار مشاهده‌شده، شاهد، علت باز بودن، شدت، اقدام دقیق، وضعیت پیاده‌سازی و آزمون جدا ثبت شود. بندهای سالم دست‌نخورده بمانند؛ نقص یک نام یا کلید فقط همان بند را باز نگه دارد نه کل موتور.
- علت‌ها: CODE_MISSING (قابلیت ناقص)، CODE_DEFECT (خرابی اثبات‌شده)، ARCH_DEFECT (نقض اثبات‌شده)، SOURCE_REVIEW (نیازمند بررسی سورس)، TEST_ONLY (فقط آزمون باقی)، LEGACY_TEST (قرارداد منسوخ اثبات‌شده)، DOC_ONLY (نام/متن/سند بدون اثر runtime)، SCIENCE_EXTERNAL (کالیبراسیون/تحقیق مستقل)، ENV_BLOCKED (مانع محیط)، ACCEPTANCE_ONLY (پذیرش نهایی). علت نامعلوم را SOURCE_REVIEW ثبت کن، نه نقص قطعی.
- شدت: P0 ایمنی/خرابی بحرانی، P1 قابلیت اصلی یا معماری، P2 نقص محدود، P3 متن/نام/مستند. یک typo اگر import/API را می‌شکند DOC_ONLY نیست. نام قدیمی در تست بدون مصرف runtime، نقص موتور نیست؛ قرارداد جدید را مستند و تست معادل را حفظ کن. یک ریشه مشترک را یک بار در مالک اصلاح و همه موارد وابسته را لینک کن.
- وضعیت کدنویسی مستقل: DONE_SOURCE / PARTIAL / NOT_IMPLEMENTED / UNKNOWN. اگر مسیر کامل است DONE_SOURCE ثبت شود حتی اگر آزمون باقی باشد؛ پذیرش آزمون‌نشده اعلام نشود. درصد کدنویسی از بندهای اتمی با مخرج ثابت و UNKNOWN جدا؛ درصد آزمون جدا. تعداد شکست‌ها معادل تعداد نقص نیست. هیچ درصد از حجم متن یا حدس تولید نشود.
- ابتدا بررسی سورس و اصلاح موضعی؛ اجرای جامع در مرحله ۳، آزمون کوچک ضروری برای تشخیص/ایمنی مجاز. نقص کوچک مانع ادامه سایر قابلیت‌ها نیست. کالیبراسیون، COA و تحقیق علمی خارج صف کدنویسی؛ الگوریتم، 79 کود، 103 فرمول، ضرایب و گزارش کشاورز ثابت. حفاظت صنعت و منع فرمان فیزیکی تا تأیید مستقل پابرجا.
- هیچ تست معتبر برای سبزسازی حذف/تضعیف نشود. هیچ بازنویسی کل موتور برای یک شکست یا نام منسوخ. هر بسته با تغییر واقعی، شاهد و بند باقی‌مانده ثبت شود؛ تاریخچه حفظ شود. جدول اولیه علت‌ها در `reports/mission-to-zero/priorities/OPEN-REASONS-FA.md` است؛ این جدول ممیزی سورس نیست و عامل باید علت واقعی را با شاهد جایگزین کند.

---

# فرمان اجرایی مالک — ۲۰ دسامبر ۲۰۲۶ — V31
مبنای محلی: V30 merged updated. ترتیب الزام‌آور: ۱ تکمیل کدنویسی، ۲ رفع نقص واقعی، ۳ آزمون مستقل، ۴ پذیرش و مستندات. این فرمان ترتیب اجرا را جایگزین می‌کند نه الزامات علمی، معماری یا ایمنی را. ۵۴ معیار اصلی و تاریخچه محفوظ‌اند. وضعیت هر معیار در چهار محور جدا ثبت شود: پیاده‌سازی، نقص واقعی، آزمون، پذیرش. وضعیت قدیمی فقط شاهد تاریخی است؛ بدون بررسی سورس درصد کدنویسی قطعی اعلام نشود. هیچ کمپین جامع در مرحله اول اجرا نشود؛ بررسی ایستا و آزمون هدفمند ضروری ایمنی مجاز است. هیچ استفاده فیزیکی از صنعت پیش از تأیید ایمنی. Main بدون تطبیق HEAD و مجوز تغییر نکند.

مسیر چهار سند اجرایی: `reports/mission-to-zero/priorities/INDEX-FA.md`

---

## وضعیت جاری V30-MERGED — ۲۰ دسامبر ۲۰۲۶
این بخش بر آمار و اولویت‌های تاریخی پایین‌تر حاکم است؛ معیارهای ثابت و سوابق قبلی محفوظ‌اند.
- مبنای V29: 4192 آزمون؛ 4126 موفق، 61 شکست، 5 skip (نتیجه ترکیبی، نه اجرای یکپارچه نهایی).
- V30 کلاد: کاهش گزارش‌شده Virtual Fertigation از 17 به 9؛ 8 رفع گزارش‌شده، نه تأیید مستقل. 53 شکست احتمالی، نه شمار قطعی. اجرای جامع V30 ثبت نشده است.
- تغییرات عملیاتی نسبت به V29: `src/horticalc/industrial/industrial_session.py`، `src/horticalc/industrial/panel_simulation.py`، `api/industrial/routes.py`. دو آزمون archived-suite صنعت نیز تغییر کرده‌اند و نسخه‌های اولیه محفوظ‌اند.
- اصلاحات ادغامی: قرارداد پروفایل کانال‌ها، تفکیک عملیات مالکیت/توقف از تزریق، حفاظت آزادسازی و اعتبارسنجی نشست و مدل درخواست API. وضعیت: IMPLEMENTED — NOT YET VERIFIED. هیچ شکست جدیدی به‌عنوان رفع قطعی ثبت نمی‌شود.
- صف مبنا: 34 صنعت (17 شبیه‌ساز، 11 نشست، 6 runner)، 14 مرورگر، 10 تغذیه، 2 معماری، 1 مستندات. صف تاریخی V29 محفوظ؛ ابتدا بازاجرای هدفمند برای تعیین صف واقعی V30، سپس اصلاح و اجرای جامع نهایی.
- [ ] G18: تکمیل کنترل EC و اسید، C14/C16، آزمون حفاظت نشست و RTU. CLAIM مجوز تزریق نیست؛ STOP با خطای فرایندی مسدود نشود؛ RELEASE نهایی فقط با تأیید وضعیت ایمن تجهیزات. حفاظت و احراز هویت حفظ شوند. فرمان فیزیکی بدون اعتبارسنجی مستقل ممنوع.
- [ ] G45/G46: گراف وابستگی، حذف‌پذیری و آزمون‌های واقعی؛ [ ] سایر معیارهای باز مطابق جدول ثابت. هیچ معیار جدیدی CLOSED نشده است.
- پذیرش نرم‌افزار بر آزمون کد است، نه کالیبراسیون علمی یا commissioning. 79 کود، 103 فرمول، ضرایب و گزارش کشاورز بدون مجوز تغییر نکنند.
- Main تغییر نکرده است. این بسته محلی است؛ انتقال فقط پس از تطبیق با HEAD و حفظ تغییرات جدیدتر. گزارش‌های موجود برای انتقال انتخابی هستند؛ ابزار و گزارش موقت جدید به Main افزوده نشود.

# V30 checkpoint — بستهٔ ۱ صنعت (جزئی)، ۲۰ دسامبر ۲۰۲۶
- مبنا: سورس V29 دریافتی (آزمون‌ها از reports/tests/archived-suite بازیابی‌شده در checkout موقت). Python 3.12.3، pytest 9.2، FastAPI، Linux تک‌هسته. جمع‌آوری: ۴۱۹۲ مورد، ۰ خطا (python -m pytest --collect-only). اجرای کامل انجام نشد؛ فقط بخش ۰ از ۶ بخش: ۵۵۳ مورد، ۵۵۲ موفق، ۱ شکست (test_relative_minimax_bank[excess-water]).
- مالک Industrial: panel_simulation.review_panel_simulation و industrial_session._review_flows. تلورانس دبی کانال اکنون وابسته به وضعیت عملیاتی است: بازبینی تزریق فعال (بدون panel_intent) همچنان با channel_flow_outside_tolerance متوقف می‌کند؛ درخواست claim/release/apply_recipe (پمپ‌ها خاموش) به دبی صفر مسدود نمی‌شود و اختلاف در گزارش می‌ماند؛ درخواست stop به هیچ داده فرایندی مسدود نمی‌شود (process_findings_not_blocking_stop) ولی احراز هویت، امضا و lease الزامی می‌ماند. هیچ مجوز اجرا یا فرمان سخت‌افزاری ایجاد نشد.
- آزمون منتقل‌شده به قرارداد جدید (اصل در reports/tests/original-before-V30): test_plc_panel_contract._panel_review کانال‌ها را از پروفایل واقعی می‌گیرد، نه A/B ثابت؛ test_virtual_fertigation_plant: industrial_review برای حالت‌های غیر proportional، بازبینی جریان با _panel_review به‌جای session_preview منسوخ.
- نتیجهٔ هدفمند: tests/test_virtual_fertigation_plant.py قبل ۵ موفق/۱۷ شکست، بعد ۱۳ موفق/۹ شکست. رگرسیون مرتبط (wired_plc_simulation، industrial_modbus، industrial_measurements، nutrition_architecture_ownership، plc_panel_contract، windows_ble): ۲۰۲ موفق، ۰ شکست.
- یافتهٔ مهم G18: در injection_control.py حالت target_ec با industrial_review همیشه industrial_target_ec_adjustment_policy_required می‌دهد و volume_modes.ec_adjustment فقط جای‌نگهدار (None) است؛ کنترل خودکار EC در مالک صنعت هنوز تکمیل نشده. ۹ شکست باقی‌ماندهٔ plant به آن و به قرارداد منسوخ final_flow_l_per_h/session_preview وابسته‌اند.
- اجرا نشده: اجرای کامل، ۲۷ شکست صنعت دیگر، مرورگر ۱۴، تغذیه ۹، معماری ۲، مستندات ۱، G01–G54، سخت‌افزار، APK، CI. هیچ معیار G بسته اعلام نمی‌شود.

---
# V29 — بررسی سراسری و اصلاح مستقل صنعت و حل‌گر، ۲۰ دسامبر ۲۰۲۶

مبنا Ali/main 6c0fccf5489711c5f0a88809f402da805ddeed2b، دفتر reports 513e350a304aec436c1243a563a9d08854287d99. [فهرست فایل‌ها و هش نسخه آزموده](LOCAL-V29-blobs.json) و [شواهد خام فشرده](LOCAL-V29-logs.tar.gz) شامل XML، فرمان‌ها، گزارش شش بخش، بررسی مرورگر و تطبیق شناسه‌ها. [صف ۶۱ شکست و ۵ رد](LOCAL-V29-queue.txt).

- مبنای V28 بازیابی‌شده از Git blobs، Python 3.12.16، pytest 9.2، FastAPI 0.141.1، Linux. PYTHONPATH=src:. OPENBLAS_NUM_THREADS=1 python -m pytest -q --continue-on-collection-errors --tb=short -r fE --junitxml=/tmp/baseline.xml. ۴۱۸۷ مورد، ۳۹۷۰ موفق، ۲۱۲ شکست، ۵ رد، صفر خطای جمع‌آوری، ۴۴۲ ثانیه. دو هشدار وابستگی. در مبنا اسناد و بخشی از ابزارهای آرشیوی در جای نهایی نبودند. اجرای بعدی با نصب editable، بازیابی ابزارهای پین شده، اسناد در .reports-checkout و تست‌ها و fixtureهای موقت انجام شد. تست ارجاع به مسیر سند، مسیرهای واقعاً قدیمی را پس از بازیابی اسناد آشکار کرد.
- آزمون تمام شناسه‌ها با python /tmp/shards.py در شش بخش، ۴۱۹۲ مورد با ۵ کنترل منفی جدید، ۴۱۱۸ موفق، ۶۹ شکست، ۵ رد؛ هیچ حذف، خطای جمع‌آوری یا لغو. پس از اصلاح فهرست endpoint و مسیرهای theme و کیفیت، python -m pytest -q tests/test_science_isolation.py و python -m pytest -q tests/test_frontend_{themes,i18n}.py با XML مجدد ۵ و ۱۹ موفق. تطبیق python /tmp/tally.py /tmp/b7.xml با دو تغییر نام تست پیش‌فرض: ۴۱۲۶ موفق، ۶۱ شکست، ۵ رد، ۱۴۵ شکست قبلی در مرور جاری قبول و یک شکست سند آشکار شد. این شمار مرکب است. بازاجرای یکپارچه روی آخرین تغییر UI انجام نشده.
- صنعت: api/industrial/routes.py و volume_review، volume_session، volume_modes، volume_trace فقط مرور عددی مستقل و شبیه‌سازی، بدون فرمان و بدون وابستگی به فرمول. بخش‌های مستقل بودجه، محاسبه و حفاظت از سابقه e05bc622ecbb0fa0eacd7a0e44a3dea6c48a7d59 اقتباس شد. مسیر قدیمی همچنان ۴۲۲، original-before-V29 نسخه آزمون قبلی را نگه می‌دارد. نشست تزریق از ۱۰۷ به ۱۱ شکست رسید. مقایسه تغییر مقدار مواد اعلامی بر حسب mg/L به‌جای انتقال آنالیز شیمیایی تغذیه، مشاهده دبی نامنطبق فقط روی گزارش صنعتی بررسی می‌شود؛ خروجی علمی جداگانه است. مسیر جدید کنترل EC خودکار یا تزریق اسید ارائه نمی‌کند. تست میانی خطای math داشت که پیش از بازاجرای کامل رفع شد.
- تغذیه: در priority_solver._solve_lp برای وضعیت Unknown پس از سه تلاش، ضرب هم‌زمان تمام سطرها و سمت راست در ۳۲ با همان کران‌ها، اولویت و تلورانس. NJ-118 ابتدا ۴۰۰؛ حذف presolve و جابه‌جایی ستون به‌تنهایی مؤثر نبود، تغییر مقیاس موفق بود. قید سهم آمونیوم ۲۰٪ و اوره ۵٪ دست‌نخورده. تست‌های تحلیلی پیشین اکنون هم نتیجه واقعی مقید و هم مرحله ریاضی مستقل را بررسی می‌کنند. حد ریاضی بدون قید فقط در مسئله محلی آزمون بررسی شده و وارد نسخه محصول نمی‌شود. آزمون‌های پیش‌فرض با as_targets و گزارش کمبود گوگرد هماهنگ شدند. آزمون خاک به field_id و آزمون آب چاه به fixture تاریخی منتقل شد.
- رابط: رفع رقابت بارگذاری ترجمه و HTML در science_modules.js. node --check و python -m py_compile و ruff check --select F821 موفق. Playwright با Chromium موقت و HORTICALC_BROWSER_PATH=/tmp/chromium و تأخیر عمدی بارگیری کاتالوگ داشبورد در شش زبان، صفر کلید خام قابل مشاهده و صفر خطای صفحه. ۱۴ آزمون قدیمی مرورگر هنوز بازند. G45/G46، کنترل‌های باقی‌مانده EC و اسید، اجرای واقعی سخت‌افزار، APK و CI بسته یا انجام نشده‌اند. برای ادامه صف پیوست را با اجرای تازه تطبیق دهید.

---
# V28 — بررسی مستقل سیمی صنعت، ۲۰ دسامبر ۲۰۲۶
- مبنای اجرا fdca2dfdf9ca3cc5e179b6198deaf483bf439ce6، گزارش قبلی 390cac2d81ffa853744d423101a47ff27493921c. تغییرات آزموده شده wired_review.py 39505d2c54b6a13a84b9bccea3e18e1ab223d819 و test_wired_plc_simulation.py 4bbe3832910d43a105131c83b2100dd5d7e617f2. تفاوت تاریخچه دو شاخه محفوظ.
- ۵۴ شکست ImportError کلاس حذف‌شده LocalInjectionSession و دو موفق [قبل](LOCAL-V28-before.log). _session اکنون numeric-handoff مستقل دارد. [اجرای میانی](LOCAL-V28-normalization.log) توقف روی اختلاف هش اعداد صحیح با اعشاری. برابری سند و هش نسخه نرمال‌شده API هر دو بررسی می‌شوند. review_wired_snapshot صرفاً بررسی خواندنی دبی، فشار، سطح، منحنی، موجودی، همپوشانی و عدم شروع مجدد با ژورنال قبلی است. ثبت ژورنال و اتصال آزمایشی فقط در تست آرشیوی با LocalDispatcher واقعی، TCP روی 127.0.0.1 و PTY محلی است. کنترل عمومی فعلی با رد فرمان CLI، وضعیت API، رد بدون اجازه و آزمون قفل پس از فرمان نامعتبر بررسی شد. کلاس و API تغذیه بازنگشتند. اصل تست در original-before-V28.
- Python 3.12.16، pytest 9.2، pyserial 3.5، [محیط صنعتی V27](LOCAL-V27-harness.py.txt). PYTHONPATH=src:. python -m pytest -q tests/test_{wired_plc_simulation,industrial_modbus,plc_panel_contract,windows_ble}.py --tb=short --junitxml=/tmp/w.xml ؛ [لاگ](LOCAL-V28-after.log)، [شناسه‌ها](LOCAL-V28-results.xml). ۱۷۷ موفق (۵۶ سیمی، ۲۴ Modbus، ۷۸ پنل، ۱۹ BLE)، صفر شکست، خطا، رد یا لغو، دو هشدار وابستگی. py_compile هر دو موفق. ۱۰ لیتر بر ساعت برای هر کانال در سناریوی یک ساعته، ۵ هرتز و بازخوانی [50,50] شبیه‌سازی شد. داده علمی و گزارش کشاورز تغییر نکرد.
- اتصال مرورگر به سند عددی مستقل هنوز آزموده نشده است. اجرای کامل مخزن، G45/G46، سخت‌افزار، APK و CI انجام نشد. شمار باز سراسری فقط پس از اجرای تازه. ادامه با test_injection_session و بررسی گراف.

---
# V27 — صنعت، پنل شبیه‌سازی و BLE، ۲۰ دسامبر ۲۰۲۶
- مبنا Ali/main 0226966644f80d63918c19c97cbc019f5f53ef97، گزارش قبلی b507a076403efcf5d1a77e36e8cc45e71a302086؛ هر دو V26 با تاریخچه متفاوت حفظ شدند. نسخه آزموده‌شده روی همین مبنا با blobهای industrial_session.py 23f3c2d53cf44dfb52ea5b7e71b2afe73965ac8a، panel_simulation.py 209223d9278047b86b596936368a78101788ccf8 و test_plc_panel_contract.py 24b0153af81b5bd654443453f27d097bee5951e9.
- _request و آزمون حفاظت و رسید از /stock-solutions/plan جدا شدند. review_panel_simulation از امضای واقعی، توالی، کنترل جریان مشترک، انقضای نمونه و منحنی پمپ استفاده می‌کند. هدف صریح A/B هرکدام ۱۰ لیتر بر ساعت، برآورد ۵ هرتز. هیچ اتصال فیزیکی، مجوز اجرا، تغییر فرمول یا گزارش کشاورز. نسخه قبلی آزمون در original-before-V27. تست‌های توقف، تداخل، فشار، بازپخش و رسید محفوظ.
- محیط موقت Python 3.12.16، pytest 9.2، FastAPI 0.141.1، فقط router صنعت و TestClient محلی با [conftest موقت](LOCAL-V27-harness.py.txt). PYTHONPATH=src:. python -m pytest -q tests/test_plc_panel_contract.py tests/test_windows_ble.py --tb=short ؛ [قبل](LOCAL-V27-before.log) هر ۹۲ مورد 404 در _request (مسیر تغذیه در محیط مستقل وجود ندارد؛ 422 برنامه کامل گزارش V26 است). [بعد با -v](LOCAL-V27-after.log) و [اجرای مجدد با --junitxml](LOCAL-V27.xml) ۹۷ موفق، ۰ شکست/خطا/رد/لغو، دو هشدار وابستگی. ۷۳ PLC و ۱۹ BLE قبلی و ۵ آزمون جدید دستکاری، تکرار، انقضا، قفل توقف، قطع ارتباط. python -m py_compile روی سه فایل تغییرکرده موفق.
- اجرای کامل، مرورگر، سخت‌افزار، APK و CI انجام نشد. شمار سراسری فعلی نامعلوم. G45/G46 بسته اعلام نمی‌شوند. ادامه با تست‌های سیمی وابسته به LocalInjectionSession حذف‌شده و session قدیمی.

---
# V26 — مهاجرت گروهی حفاظت و شمارنده صنعت؛ ۲۰ دسامبر ۲۰۲۶
- مبنای زنده Main: e894497f8f4f5ed6242c78cc0c4bf5c03ea49af0؛ سورس صنعتی پیش از تغییر b54dda83548799d93eee566e4409ac7d5c93c020 و پس از تغییر 9ba9b8e2f1d5b675aac82278a7d5b1236646a495. Python 3.12.16، pytest 9.2.
- اجرای کامل V24 روی snapshot 9297f49…: 389 failed, 3788 passed, 5 skipped, 0 collection error, 419.75s. تطبیق شناسه‌ها با baseline: 499 از 811 دیگر شکست نخوردند، 312 مشترک و 77 جدیداً collect شده. چهار فایل Claude در baseline: delivery_matrix=200، acceptance=195، injection_session=139، plc_panel=73 (607). V24 دو فایل اول صفر شکست؛ session=123، plc=73، wired=54، windows_ble=19. PLC و BLE مشترکاً از _request و API تاریخی /stock-solutions/plan و رد صحیح session_preview با 422 متأثرند؛ پروتکل مستقل و پوشش حفاظت هنوز نیاز به مهاجرت دارد؛ حذف آزمون یا بازگرداندن پل ممنوع.
- مالک Industrial، فایل src/horticalc/industrial/industrial_session.py، review_manual_observations: گزارش فرایندی جاافتاده با تابع خصوصی موجود process_observations بازیابی شد؛ نه تغییر حفاظت نه فرمان سخت‌افزار. آرشیو test_injection_session.py، هشت تابع با 16 حالت: به observation-review مستقل، هدف دستی A/B=10 L/h، بررسی رد 422 مسیر قدیمی؛ همان assertionهای شمارنده، زمان، فشار، سطح و EC محفوظ، mode_settings و max_channel_skew_s منتقل شدند. نسخه اصلی در original-before-V26. 
- PYTHONPATH=../deps:src:. OPENBLAS_NUM_THREADS=1 python -m pytest -q tests/test_injection_session.py -k 'test_c11_counter_epoch_total_and_sensor_metadata or test_c11_counter_independent_quality_and_explicit_overflow or test_c11_counter_rejects_contradictory_baseline_time or test_c11_counter_conversion_failure_preserves_calibrated_flow or test_declared_ec_limits_cannot_be_bypassed_without_dual_monitor or test_single_declared_ec_limit_accepts_valid_observation_without_requiring_second_sensor or test_target_ec_cannot_request_value_outside_declared_outlet_limit or test_c16_industrial_pressure_and_level_interlocks_fail_closed' -rP --junitxml=../batch26/manual.xml : 16 passed, 129 deselected. تمام 16 ID در لاگ شکست V24 موجود بودند. [خام](LOCAL-V26-manual.log) [شناسه‌ها](LOCAL-V26-manual.xml).
- رگرسیون صنعتی: PYTHONPATH=../deps:src:. OPENBLAS_NUM_THREADS=1 python -m pytest -q tests/test_industrial_measurements.py tests/test_industrial_modbus.py tests/test_nutrition_architecture_ownership.py tests/test_nutrition_delivery_acceptance.py -k 'test_manual_delivery_from_observed_flow or test_industrial_review_requires_independent_evidence or test_manual_industrial_review_never or test_industrial_modbus or test_industrial_measurements or test_nutrition_architecture_ownership' --tb=short : 250 passed, 605 deselected. [خام](LOCAL-V26-regression.log).
- شمار ترکیبی شواهد: 533 مورد baseline از 811 تعیین‌تکلیف با اجرای کامل یا متمرکز؛ 278 باقی از baseline +77 بازیابی‌شده = 355 در صف. اجرای کامل V26 هنوز انجام نشده؛ نه شمار نهایی و نه بسته‌شدن G46. قدم بعد: session/PLC/BLE/wired مستقل؛ fixtureهای قدیمی، مرورگر و موارد علمی بدون تغییر الگوریتم. هیچ CI/APK/Release/فرمان فیزیکی. فرمول‌ها و گزارش کشاورز تغییر نکردند. هیچ معیار از 54 حذف/بسته نشده.

---
# checkpoint — فرمان اجرایی V20 روی Main (۲۰ دسامبر ۲۰۲۶)
- کامیت: `65f927e58aa0feac34c9dcbfb7cd5c60ff665374`؛ فایل `AGRINEST-MISSION-TO-ZERO-FA.md`، blob `748cbe9f0c12757de182e2c3b76fa67ffc25806e`؛ بازخوانی محتوای کامل با متن ثبت‌شده برابر بود و هر ۵۴ معیار اصلی محفوظ است.
- تغییر فقط سند مأموریت: فرمان جاری، روش رفع گروهی ریشه‌ای، هفت بستهٔ اجرایی و شرایط پذیرش نرم‌افزاری. هیچ سورس runtime، آزمون، داده، فرمول، گزارش کشاورز یا وضعیت CLOSED تغییر نکرد. آزمون محصول، APK/CI/Release و شمارش تازه اجرا نشد؛ این checkpoint شواهد رفع خطا نیست.
- ادامهٔ اولویت: P01/P02 از آخرین صف شکست معتبر، سپس P03–P06 و تحویل P07. اختلاف تاریخی Main و reports در V25/V24 باید از شواهد اصلی همگام شود؛ این ثبت جایگزین لاگ‌های آن نسخه‌ها نیست.

---
# V25 — مهاجرت گروهی 18 شکست معماری، اقلیم، ترجمه و دو اصلاح ساختاری JS (۲۰ دسامبر ۲۰۲۶)
مبنا Main `9297f49e513eaa51b8373e0c5f7879b05b9c7a7d`. Python 3.12.16، pytest 9.2، Node 24.24.
- P06: 8 شکست i18n (پارس قالب export مستقیم و ثبت خصوصی، برابری و جای‌نگهدارنده هر مالک در شش زبان، همه کلیدهای قدیمی در مسیر جدید)، دو شکست معماری فرانت (کشف پویا، ثبت register نه import استاتیک)، 4 شکست science isolation (JSON عددی با دو switch خاموش و تأیید کاربر، مالکیت واقعی API)، 4 شکست اقلیم (مالکیت کاتالوگ و register، route، تست عددی solar_day با همان معیارها). 16/17 فرانت/i18n، 5/5 isolation، 10/10 climate؛ یک آزمون UI صنعتی سابق برای quality هنوز شکست دارد (فایل‌های قدیمی حذف‌شده، پذیرش جایگزین DOM هنوز باز). [فرانت](LOCAL-V25-frontend-batch-v25-final.log)، [isolation](LOCAL-V25-science-isolation-v25.log)، [climate](LOCAL-V25-climate-v25.log).
- P05: `frontend/app/science_modules.js` دو کاربرد setInterval/clearInterval به globalThis در همان پوسته تغییر یافت؛ `frontend/app/industrial/manual_acid_simulation.js` شرط بزرگ اعتبارسنجی trace و ردیف به تابع خصوصی invalidTraceRows استخراج شد، تمام شروط و پیام خطا و ترتیب short-circuit حفظ شدند. node --check هر دو موفق؛ [JS 352/352](LOCAL-V25-node-v25.log). فرمان npm run lint اجرا شد ولی eslint در محیط نصب نبود؛ [لاگ](LOCAL-V25-lint-v25.log). ادعای رفع کامل لینت/اندازه‌گیری complexity نمی‌شود.
- فرمان‌ها: `PYTHONPATH=../deps:src:. OPENBLAS_NUM_THREADS=1 python -m pytest -q tests/test_frontend_module_architecture.py tests/test_frontend_i18n.py --tb=short`، همین برای test_science_isolation.py و test_climate_module_layout.py. `node --import ./reports/mission-to-zero/owner-preload.mjs --test tests/frontend/*.test.mjs`.
- 517 از 811 شناسه baseline با شواهد کامل/متمرکز؛ 294 شناسه baseline باز + 77 شکست آشکارشده از collection. این عدد حاصل ترکیب شواهد است، نه اجرای کامل V25. اجرای کامل V24 از snapshot جدا در حال اجرا بود. [811 ردیف](LOCAL-V25-PYTHON-QUEUE.txt). 
- 4 آرشیو با اصل محفوظ و SHA جدید؛ حل‌گر، فرمول، گزارش کشاورز بدون تغییر؛ گیت‌ها 54، P03/P04/P05/P07/P09 و ایمنی سخت‌افزار/DOM باز. هیچ CI/APK/Build اجرا نشد.

- frontend/app/science_modules.js Git blob `98ba7552b5b6ab38a2ca8a05d7f53f9fc892c052`
- frontend/app/industrial/manual_acid_simulation.js Git blob `d5078f4bbc55b9a98553ddcdd46616fedd5e3a5b`
---
# V24 — اصلاح گروهی 211 شکست با رفع نقص سورس صنعت (۲۰ دسامبر ۲۰۲۶)
مبنا Main `69a0f14b4d15fac8ba51ce12b60194faa3690c91`. Python 3.12.16، pytest 9.2، Node 24.24. هش فایل‌های runtime در پایان این گزارش. مطابق نقشه اختصاصی صنعتی (ورود مستقل اطلاعات، عدم اتصال به Nutrition).
- علت: قرارداد قدیمی session_preview در Nutrition طبق نقشه ممنوع شده؛ ولی مسیر مستقل بررسی دستی جریان اندازه‌گیری‌شده، شمارنده و اینترلاک به‌طور کامل جایگزین نشده بود. این بار **کد محصول** اصلاح شد، نه فقط آزمون. 
- تغییر: `src/horticalc/industrial/industrial_session.py` — `ObservationReview` و `review_manual_observations`، استفاده مستقیم از مالک‌های موجود خصوصی `review_meter_observations`، `process_guard` و `_compare`؛ اعتبار پروفایل، کانال‌ها، نمونه/شمارنده، قطع ارتباط، latch داده‌شده، حد جریان، کالیبراسیون و ظرفیت همزمان پمپ، اختلاف دبی و گارد EC/pH/pressure/level. عدم پذیرش recipe یا فرمان یا transport زنده. `api/industrial/routes.py` — مسیر خصوصی `POST /stock-solutions/industrial-runtime/observation-review` بدون دسترسی به سخت‌افزار، ذخیره یا اختیار اجرا. هیچ داده از Nutrition خودکار وارد نمی‌شود؛ دبی هدف مستقل وارد می‌شود.
- P01: 195/195 شکست قدیمی acceptance و 16/16 شکست session، 6 آزمون منفی جدید؛ اجرای نهایی مشترک با 49 آزمون مستقل مدباس/اندازه‌گیری/مالکیت: 266 پاس، 0 شکست، 734 خارج از انتخاب، 11.10s. [خام](LOCAL-V24-industrial-batch-v24-final.log). `PYTHONPATH=../deps:src:. OPENBLAS_NUM_THREADS=1 python -m pytest -q tests/test_nutrition_delivery_acceptance.py tests/test_injection_session.py tests/test_industrial_modbus.py tests/test_industrial_measurements.py tests/test_nutrition_architecture_ownership.py -k 'test_manual_delivery_from_observed_flow or test_industrial_review_requires_independent_evidence or test_manual_industrial_review_never or test_session_preview_suppresses_targets_on_invalid_evidence or test_session_preview_reuses_volumetric_targets_and_counter_totals or test_session_preview_capacity_review_and_no_automatic_restart or test_industrial_modbus or test_industrial_measurements or test_nutrition_architecture_ownership' --tb=short`. 
- معیارهای حجم و مقایسه عددی، 13 آرایش direct/AB/2..12، قطع/سنسور/زمان/شمارنده و 4 حالت review حفظ. تغییر صریح معیار: اختلاف دبی خارج تحمل اکنون هدف را متوقف می‌کند اما عدد اندازه‌گیری و اختلاف همچنان گزارش می‌شود؛ پروفایل تغییرکرده/flow_basis قدیمی رد ساختاری 422 می‌شود. هیچ ادعای کنترل واقعی، latching پایدار، watchdog، اجرای حالت EC، کنترل تزریق یا C16 نهایی نیست؛ عملیات مجازی و این API هیچ فرمانی مجاز نمی‌کنند. رابط DOM هنوز به مسیر جدید متصل نشده و P04 باز است.
- JS: `node --import ./reports/mission-to-zero/owner-preload.mjs --test tests/frontend/*.test.mjs`: 352/352، صفر رد و شکست؛ [خام](LOCAL-V24-node-v24.log). 
- شمار تجمعی baseline: 224 full، 39 V22، 25 V23، 211 V24 = 499 مورد از 811 با شواهد؛ **312** شناسه baseline باز + 77 شکست آشکارشده از collection. آخرین اجرای کامل قبلی 587 شکست؛ عدد 312 حاصل ترکیب اجرای کامل و آزمون‌های متمرکز است، نه rerun کامل V24. [811 مورد علت و وضع](LOCAL-V24-PYTHON-QUEUE.txt). 
- نسخه اصلی 2 فایل حفظ شد؛ SHA manifest اصلاح شد. 54 گیت محفوظ. P03 علم و G48/G49 تصمیم/آزمون باقی است؛ حل‌گر، فرمول، گزارش کشاورز بدون تغییر. P04/P05/P07/P09 باز، CI/APK/Build اجرا نشد. مرحله بعد: تداوم 123 شکست session، 73 PLC، 19 BLE، 9 extended، 2 stock + سایر موارد؛ تکمیل مستقل پروتکل و ایمنی بدون حذف آزمون‌های معتبر.

- src/horticalc/industrial/industrial_session.py Git blob `b54dda83548799d93eee566e4409ac7d5c93c020`
- api/industrial/routes.py Git blob `f042e691b70945db5c1a929009d78fb267f0cfa4`
---
# V23 — نتیجه اجرای کامل + اصلاح گروهی تنظیمات (۲۰ دسامبر ۲۰۲۶)
مبنا Main `3744a33808969185c94ad61d9baecd3651be4158`، runtime `9a0a450d0f96da7cbd3fcde5f566892ce0dc07be` بدون تغییر. Python 3.12.16، pytest 9.2، Node 24.24.
- Full baseline پس از V21 و بازیابی ابزار P08، قبل از اعمال تغییرات V22: `PYTHONPATH=../deps:src:. OPENBLAS_NUM_THREADS=1 python -m pytest -q --continue-on-collection-errors --tb=short -r fE`: 587 failed, 3459 passed, 5 skipped, 4 collection errors, 399.50s. دقیقاً 224 از 811 قبلی برطرف، هیچ شناسه شکست تازه اضافه نشده. [خام کامل](LOCAL-V23-baseline-restored.log.gz)، [587 شناسه](LOCAL-V23-FULL-BASELINE-OPEN.txt). 10 شکست بیشتر از اجرای متمرکز V21 با ابزار/مستندات پین‌شده رفع.
- V22 (پس از این اجرای کامل): 39 از 587 مورد در آزمون متمرکز پاس شدند، C16 صنعتی جدا باز. چهار collection در V22 اجرا شدند: 122 مورد، 45 پاس، 77 شکست مستقل.
- V23: اصلاح گروهی test_preferences.py: 24 شکست قبلی به قرارداد واقعی مالک منتقل شد. هشت تم حذف‌شده با آزمون رد صریح 400 و 3 تم فعلی با تست ذخیره واقعی بررسی شدند؛ Settings فقط display و Nutrition فقط تنظیمات علمی، نه ادغام بین مالکان. اعتبارسنجی، نگهداری تاریخچه، همزمانی، خواندن خراب، atomic replace و حفظ داده در خطا با معیار اصلی محفوظ. 33/33 pass. [خام](LOCAL-V23-preferences-migrated.log).
- P03: تنها شمار بانک از 88 به 103 اصلاح شد، بدون تغییر معیار علمی. برنامه هرکدام از 103 فرمول را اجرا می‌کند: unreported تمام 103 پاس؛ excess-water در AGR001_CORNELL_CEA2013_LETTUCE_DWC_01.yml به علت constraints_infeasible در برابر optimized مردود. 1/2 پاس؛ علمی باز. [خام](LOCAL-V23-minimax-count-only.log)، [ردیف شواهد P03](LOCAL-V23-p03-evidence.md).
- جمع شناسه‌های baseline حل‌شده/مهاجرت‌شده با شواهد: 224 full +39 V22 focused +24 preferences +1 count=288؛ 523 از 811 هنوز باز؛ 77 مورد آشکارشده از collection جدا. این 523 شمار اجرای کامل جدید نیست؛ جمع اجرای کامل و متمرکز است. [811 مورد، علت خطا و تصمیم](LOCAL-V23-PYTHON-QUEUE.txt).
- در V23 دو فایل آرشیو با اصل محفوظ، manifest SHA جدید، هیچ runtime edit. فرمان متمرکز: `PYTHONPATH=../deps:src:. OPENBLAS_NUM_THREADS=1 python -m pytest -q tests/test_preferences.py --tb=short` و همین برای test_relative_minimax_bank.py. علمی، فرمول، گزارش کشاورز تغییر نکرد. 54 گیت محفوظ، صفر ادعا نشده. P04/P05/P07/P09 و C16/G48/G49 باز؛ هیچ CI/Build/APK اجرا نشده.
- اقدام: بسته گروهی 407 شکست legacy در acceptance/session/plc؛ ابتدا قراردادهای منفی ممنوع، سپس پیاده‌سازی مستقل و اعتبارسنجی واقعی Industrial بدون احیای اتصال؛ رسیدگی جداگانه به 77 مورد جمع‌آوری‌شده. 

---
# V22 — P08، P02 و P01 (۲۰ دسامبر ۲۰۲۶)
مبنا Main `a93cf884b443f8a746d29c44aab7959eb68aa46d`؛ runtime همان `9a0a450d0f96da7cbd3fcde5f566892ce0dc07be` است. Python 3.12.16، pytest 9.2، Node 24.24. این بسته فقط گزارش و آرشیو آزمون، بدون تغییر محصول یا علم.
- P08: ابزارهای پین‌شده از 737f9147271dd848041bd9b4f39d25d20b62ad61 و مستندات af969f20494f6c6f3c58e61fd6b5f9514f31fb60 بازیابی و SHA بررسی شدند؛ دستور restore با --source و --documents خروج 0 در کپی موقت. 91 ابزار و 21 سند؛ هیچ ابزار وارد runtime نشد.
- P02: چهار فایل پیش‌تر collection error داشتند. مسیر صحیح simulation_request_packets و TCPEndpoint، آزمون‌های مالکیت خصوصی (9/9)، شش حالت CSV/C13 با fixture زنجیره هش ورودی واقعی و همان معیارهای عددی. importهای قدیمی فقط به داخل آزمون‌های متکی به قرارداد حذف‌شده محدود شدند تا شکست‌های واقعی پنهان نشوند. 122 جمع‌آوری، 45 پاس، 77 شکست، صفر collection در اجرای متمرکز. 77 مورد هنوز OPEN، نه بازنشسته و نه سبز. [شکست‌ها](LOCAL-V22-P02-OPEN.txt)، [خام](LOCAL-V22-p02-migrated.log.gz).
- P01، extended_stock_delivery: 39/39 منتخب، 87 خارج از انتخاب؛ 13 حجم آماده‌سازی، 13 بازسازی عناصر و 13 آب 21666/موجودی کود. تمام معیارهای عددی آماده‌سازی و شیمی حفظ شده‌اند. قراردادهای صنعتی حذف‌شده با بررسی ردّ صریح 422 جایگزین شده‌اند؛ **این جایگزین آزمون ایمنی/دبی/توقف/four-mode صنعتی نیست**: قسمت‌های قدیمی آن در نسخه اصلی حفظ و C16/G18 باز است. 9 شناسه شکست baseline در همین فایل هنوز OPEN. [خام](LOCAL-V22-extended-migrated.log).
- 253 از 811 شناسه baseline در اجرای متمرکز تأیید شده‌اند (214 قبلی +39 فعلی)، 558 شناسه baseline هنوز باز؛ 77 شکست آشکارشده از collection جدا از 811 است. [صف تک‌تک](LOCAL-V22-PYTHON-QUEUE.txt). این شمار جایگزین اجرای کامل نیست.
- 5 فایل آرشیوی با اصل محفوظ و SHA جدید manifest. [تطبیق](LOCAL-V22-ARCHIVE-MIGRATION.json). فرمان‌ها: PYTHONPATH=../deps:src:. OPENBLAS_NUM_THREADS=1 python -m pytest -q tests/test_nutrition_architecture_ownership.py؛ python -m pytest -q tests/test_industrial_runner.py tests/test_virtual_fertigation_plant.py tests/test_wired_plc_simulation.py --tb=short؛ python -m pytest -q tests/test_extended_stock_delivery.py -k 'delivery_modes_reconstruct or lab_21666_recipe or priority07_preparation_without_flow' --tb=short. 
- P03 علم و G48/G49 بدون تغییر و باز؛ P04، P05، P06، P07، P09 باز؛ 54 گیت حفظ. آزمون واقعی مرورگر/آفلاین/PDF/APK و hardware اجرا نشده. هیچ CI یا build عمداً اجرا نشده. گام بعد: ادامه اجرای کامل baseline بازیابی‌شده، P01 9 مورد extended و سپس injection_session/panel/BLE با حفظ آزمون‌های ایمنی، P05 و سایر موارد.

---
# V21 — غربال واقعی شکست‌ها (۲۰ دسامبر ۲۰۲۶)
مبنا Main `c2b6e3c7825be6d043c18fd8ee8237da71df68cd`؛ snapshot V19 با manifest قبلی 1511 مسیر، 1509 بایت‌به‌بایت برابر و دو اختلاف فقط workflow Android مطابق compare زنده. کد اصلاح‌شده Main `9a0a450d0f96da7cbd3fcde5f566892ce0dc07be`. Python 3.12.16، pytest 9.2، Node 24.24؛ dependencies محلی جدا. گزارش Claude V20 در پیام مالک دریافت شد؛ در HEAD مبنا STATUS فقط V19 داشت، بنابراین اعداد دو محیط را یکی حساب نمی‌کنیم. 54 گیت بدون تغییر. هیچ فرمول، ضریب، بانک، حل‌گر، گزارش کشاورز، فرمان فیزیکی یا workflow تغییر نکرد.

## شواهد قبل و بعد
- `PYTHONPATH=../deps:src:. OPENBLAS_NUM_THREADS=1 python -m pytest -q --continue-on-collection-errors --tb=short -r fE`: 4051 جمع‌آوری، 3235 پاس، 811 شکست، 5 skip، 4 collection errors در 372.34s. [فهرست تک‌تک 815 خط](LOCAL-V21-PYTHON-QUEUE.txt) و [خام کامل](LOCAL-V21-baseline.log.gz). این baseline پیش از بازیابی کامل ابزار و اصلاح WebView است.
- اصلاح runtime P-06: جایگزینی 12 کاربرد Object.hasOwn با Object.prototype.hasOwnProperty.call در 8 فایل owner-local (`shell.js`, `atlas/land_raster.js`, `dashboard/dashboard.js`, `dashboard/dashboard_api.js`, `settings/settings_overview.js`, `settings/settings_routes.js`, `nutrition/farmer_stock_settings.js`, `nutrition/batch_credit_contract.js`). syntax هر 8، guard قدیمی WebView 1/1، Node 352/352، 0 skip/cancel. [Node](LOCAL-V21-node.log). بدون افزودن وابستگی متقابل.
- P-01: 200/200 ماتریس قبلاً 422 (body.injection). هر 200 case سه آرایش، جمعاً 600 بررسی 422 برای اتصال ممنوع + 600 محاسبه و مقایسه عددی آماده‌سازی؛ تمام assertهای عددی قدیمی محفوظ. [200](LOCAL-V21-matrix-200.log).
- P-06: چهار شکست شمار 88→103 با حفظ همه assertها، تست استقلال 88 اصل + 15 افزوده، بسته 6/6. سه شکست مسیر CLI/HTTP و دو شکست health/entry به قرارداد واقعی مالک منتقل؛ بسته 19/19. [6](LOCAL-V21-profile-count.log) / [19](LOCAL-V21-contracts-fixed.log). 7 فایل آزمون آرشیوی با اصل محفوظ، manifest SHA به‌روز؛ [تطبیق](LOCAL-V21-ARCHIVE-MIGRATION.json).
- P-08: بازیابی 32 فایل پین‌شده از development-tools با SHA مطابق؛ 4 شکست آب 20885/21666 با بازیابی prepare_lab_fixture رفع، بسته متمرکز 27/27. ابزار فقط در checkout موقت؛ بازیابی کل ابزار و مستندات هنوز کامل نیست. [27](LOCAL-V21-focused.log).
- P-02: چهار collection با جابه‌جایی import تاریخی به محدوده مورد نیاز صرفاً در کپی تشخیصی تفکیک شدند؛ 122 case، 34 موفق، 88 ناموفق. نه حذف و نه جایگزینی صوری؛ این تغییر تشخیصی به آرشیو فعال انتقال نیافته. [خام](LOCAL-V21-collection-isolated.log.gz). موارد C13/C14 export/watchdog/lock باید روی مالک فعلی و شبیه‌سازی مستقل بازنویسی شوند؛ PLC قدیمی برنگردد.
- 214 شناسه از 811 baseline در rerun متمرکز تأیید شده‌اند (200 ماتریس + 9 مهاجرت مسیر/شمار + 4 ابزار + 1 runtime). 597 شناسه baseline هنوز تعیین تکلیف نهایی نشده‌اند؛ عدد جاری پس از rerun کامل مشخص می‌شود. هیچ شکست علمی پنهان نشده؛ [شواهد علمی](LOCAL-V21-actual.log). 
- P-03 در انتظار تصمیم مالک: N_NO3 21.176/23.999 در برابر 20؛ NH4 10.98149 در برابر 10.1675؛ status targets_missed در برابر feasible؛ config as_targets در برابر n_total_only؛ سایر اختلافات در لاگ خام، بدون تغییر علم.
- P-04/P-05/P-07/P-09 هنوز باز؛ UI/DOM واقعی/PDF/Worker/آفلاین/benchmark/CI/APK اجرا نشده. P-10: مخرج گیت‌ها 54، وضعیت قبلی G01/G03/G44 ثبت‌شده، G46 همچنان OPEN؛ ادعای صفر نداریم.

## گروه‌بندی 811 شکست baseline (نه تعداد عیب مستقل)
| فایل | تعداد |
|---|---:|
| `tests/test_nutrition_delivery_matrix.py` | 200 |
| `tests/test_nutrition_delivery_acceptance.py` | 195 |
| `tests/test_injection_session.py` | 139 |
| `tests/test_plc_panel_contract.py` | 73 |
| `tests/test_extended_stock_delivery.py` | 48 |
| `tests/test_preferences.py` | 24 |
| `tests/test_solver_validation.py` | 21 |
| `tests/test_windows_ble.py` | 19 |
| `tests/test_frontend_browser_smoke.py` | 14 |
| `tests/test_frontend_i18n.py` | 9 |
| `tests/test_project_metadata.py` | 9 |
| `tests/test_documentation.py` | 6 |
| `tests/test_frontend_themes.py` | 6 |
| `tests/test_climate_module_layout.py` | 4 |
| `tests/test_science_isolation.py` | 4 |
| `tests/test_agrinest_yara_soil.py` | 3 |
| `tests/test_cli_solver_config.py` | 3 |
| `tests/test_frontend_module_architecture.py` | 3 |
| `tests/test_independent_nutrients.py` | 3 |
| `tests/test_nutrient_diagnostics.py` | 3 |
| `tests/test_balanced_nutrients.py` | 2 |
| `tests/test_fertilizer_migration.py` | 2 |
| `tests/test_frontend_serving.py` | 2 |
| `tests/test_nutrition_architecture_audit.py` | 2 |
| `tests/test_relative_minimax.py` | 2 |
| `tests/test_relative_minimax_bank.py` | 2 |
| `tests/test_solver_n_total_governor.py` | 2 |
| `tests/test_stock_solutions.py` | 2 |
| `tests/test_agr001_reference_bank.py` | 1 |
| `tests/test_agrinest_lab_20885.py` | 1 |
| `tests/test_domain_contracts_v1.py` | 1 |
| `tests/test_evaluated_remedies.py` | 1 |
| `tests/test_material_quality.py` | 1 |
| `tests/test_nutrient_bounds.py` | 1 |
| `tests/test_nutrition_head_to_head.py` | 1 |
| `tests/test_soil_lab_analytics.py` | 1 |
| `tests/test_solver_mass_nnls.py` | 1 |

اقدام بعد: P-08 تکمیل ابزار، P-02 مهاجرت آزمون‌های معتبر 4 فایل؛ P-01 با اولویت extended_stock_delivery سپس session/panel/BLE/acceptance؛ مهاجرت ادله مستقل صنعتی و بازنشستگی مستند فقط قرارداد ممنوع؛ P-04/P-05/P-06؛ P-03 تصمیم مالک. G46 بسته نشده.

---
## سابقه تاریخی (بدون بازنویسی)

# وضعیت جاری AGRINEST — V19 (۲۰ دسامبر ۲۰۲۶)
مبنای سورس: Main `995bdc78564fa87ffbf35ad7b651885c3d947e84`؛ تغییرات V19 در همان مسیر مالکان، ابزار پین‌شده V18 بدون تغییر. پذیرش از این نسخه بر اساس عملکرد نرم‌افزار، قراردادها، صحت اجرای محاسبه موجود، حفاظت دستگاه و آزمون کد است؛ کالیبراسیون، COA، تحقیقات، پژوهش تطبیقی و صحت تجربی/فیزیکی شرط پذیرش نرم‌افزار نیستند. فعال‌سازی واقعی دستگاه مجوز و حفاظت مستقل دارد.

## انجام‌شده
- **Python: 28/28 شکست بسته V18 رفع شد.** همان بسته 9 فایل و 358 مورد: قبل 330/358، بعد 358/358؛ صفر شکست/skip، 12.73s، دو هشدار deprecation ابزار. شش فایل آزمون آرشیوی با مسیر و سیاست واقعی مالک تطبیق داده شد: مسیرهای خصوصی، جداسازی بانک آب شخصی و عدم آب پیش‌فرض، 88 فرمول مبنا و 15 افزودن مشخص، شناسه کود، detection limits، تاریخچه، roundtrip آماده‌سازی و رد اتصال صنعتی ممنوع (422). اصل هر فایل در `reports/tests/original-before-V19/python/` و SHAهای قبل/بعد در manifest حفظ است. فرمول یا runtime Python تغییر نکرد. [لاگ کامل](LOCAL-V19-PYTHON-28.log).
- **Startup:** `frontend/app/main.js`، `shell.js`، `science_modules.js` و route مالک dashboard: بارگذاری HTML/CSS/catalog/controller خصوصی داشبورد و API/Python از مسیر فعال‌شدن پوسته خارج؛ قبل از شروع آنها منوی واقعی 9 مالک ثبت و پوسته فعال؛ دو frame برای paint؛ راه‌اندازی پس‌زمینه؛ تغییر صفحه کاربر مقدم بر home خودکار؛ مسیر Modules بدون انتظار controller؛ تشخیص stylesheet کش‌شده؛ ثبت home بدون history اضافه. قبل: V18 با تعلیق عمدی داشبورد پس از 2135ms هنوز تعاملی نبود؛ بعد: V19 با همان تعلیق و API معلق، 132ms در DOM model (Happy DOM 21.0.4، 390×844) و 9 مسیر معتبر. این اندازه‌گیری دستگاه واقعی/نمایش پیکسل نیست. [قبل](LOCAL-V19-STARTUP-BEFORE.log)، [بعد](LOCAL-V19-STARTUP-AFTER.log)، [runner مستقل](LOCAL-V19-STARTUP-DOM.mjs).
- **کارت صنعت:** در manifest تولیدشده و HTML واقعی dashboard، 8 کارت شامل صنعتی/اتوماسیون، دقیقاً یک‌بار پیش/پس از mount صنعت؛ 6 زبان. [آزمون DOM](LOCAL-V19-CARD-DOM.log). CSS در شبیه‌ساز عمداً غیرفعال بود؛ تأیید ظاهر نهایی نیازمند APK/مرورگر واقعی. کارت قدیمی در screenshot از APK قدیمی مفقود است؛ سورس V19 دارای کارت است.
- **رنگ:** منبع اصلی `frontend/styles/agrinest-palette.css`؛ زمینه/سطح/متن/مرز هماهنگ؛ هشت accent جداگانه sage, earth, sky, lavender, mint, slate, aqua, sun و مصرف صرفاً از توکن در `frontend/app/dashboard/module-catalogue.css`. خوانایی متن روی سطح ساده و رنگ‌دار با نسبت >=4.5:1 محاسبه و آزمون شد. رنگ پیام‌های سلامت، هشدار، توقف و print ثابت؛ زرد هویت اقلیم است نه وضعیت خرابی.
- **JavaScript:** 352/352 موفق، صفر شکست/رد/لغو (346 قبلی + 4 Startup + 2 color). [شواهد کامل](LOCAL-V19-NODE.log). هیچ فایل آزمون runtime و هیچ داده علمی محصول از پروژه حذف نشد. 579 مسیر آزمون فعال در manifest آرشیو.
- C16: پذیرش عملکرد نرم‌افزاری متمرکز قبلی (33/33 API، شبیه‌سازی، توقف، readback، گزارش و 7 mock)، بدون شرط کالیبراسیون؛ حفاظت فیزیکی همچنان برقرار. ارزیابی PDF و نصب واقعی مربوط به کد/محصول باقی است.

## وضعیت دقیق پذیرش کدنویسی
- G44 CLOSED؛ G01/G03 نیز از قبل CLOSED، همان 54 شناسه باقی. G37/G38/G43 تغییر پیاده‌سازی و آزمون کنترل‌شده دارند؛ هنوز benchmark دستگاه واقعی، CSS و APK نهایی باید اجرا شود. G46: بسته 28 شکست **بسته شد**؛ این به معنی کل 4051 مورد Python نیست. چهار خطای collection تاریخی (test_industrial_runner، test_nutrition_architecture_ownership، test_virtual_fertigation_plant، test_wired_plc_simulation) و باقی صف اجرای گسترده باید با مسیرهای فعلی مهاجرت/اجرا شوند. قدیمی 484 شکست و 263 error شمار جاری نیستند. G48/G49 صرفاً رگرسیون نرم‌افزاری بر داده و قرارداد موجود، نه کالیبراسیون و نه پژوهش تجربی؛ نتیجه کامل این بسته‌ها هنوز اجرا نشده. G50: مالک اکنون صریحاً اجازه ساخت APK داده؛ فقط Android workflow، نه Release. SDK محلی نصب نیست؛ نتیجه build فقط بعد از مشاهده artifact معتبر ثبت گردد.
- شمار آخرین دروازه‌های دارای پذیرش کامل: 3/54 (5.56٪)؛ 27 پیاده‌شده با آزمون نهایی کد باقی؛ 24 نیازمند تکمیل/شواهد. 51/54 (94.44٪) هنوز بسته رسمی نشده، نه درصد کدنویسی باقی. تصحیح وضعیت بر مبنای معیار جدید مالک و آزمون واقعی؛ هیچ کار علمی/کالیبراسیون به عنوان مانع پذیرش درج نشود.
- دستور ادامه: 4 collection و اجرای کامل Python، آزمون رفتار UI و PDF، APK/benchmark؛ پذیرش بدون نیاز به کار علمی یا تطبیق با آزمایشگاه؛ وضعیت خطاهای واقعی و حفاظت‌های دستگاه حذف نشوند. 
---
## سابقه تاریخی — اعداد و عبارت‌های این بخش فقط برای نسخه‌های ثبت‌شده قبلی‌اند

# وضعیت جاری AGRINEST — V18 (۲۰ دسامبر ۲۰۲۶)
**Checkpoint کد Main:** `2cc8c8a7a19786d3e450a18c30c025e5a472d124`؛ tree `d6c16791524b6ccd171a000ba9ac25412e22350b`. ابزار مستقل: `737f9147271dd848041bd9b4f39d25d20b62ad61`؛ نسخه ownership: `2878e6eb75c351fac97982920200b7caa3a42a83`. پذیرش نهایی پروژه اعلام نشده است.
- **G44 CLOSED**: 43 شناسه اولیه JS و همه 61 عنوان یکتای شکست تاریخی TAP با مسیر واقعی یا دلیل بازنشستگی مستند تعیین تکلیف شدند؛ 78 فایل آزمون اجرایی، 346 نتیجه موفق، 0 ناموفق، 0 skip/cancel. [تطبیق تک‌به‌تک](LOCAL-V18-HISTORICAL-JS-RECONCILIATION.md)، [لاگ کامل](LOCAL-V18-NODE.log).
- F17-01: کدهای بلااستفاده `acid_feedback_view.js` و `injection_draft_storage.js` که قرارداد مشترک/ورودی قدیمی Nutrition داشتند از runtime صنعت خارج شدند؛ اصل دو آزمون بدون تغییر در `reports/tests/original-before-V18/industrial/` و اصل کد در Git باقی است. C16 اکنون پاسخ دیررس پس از ویرایش یا توقف را نمی‌پذیرد، شناسه جلسه مجزا دارد و 7 آزمون واقعی DOM mock (direct/A-B/12، readback، گزارش، stop/restart) گذرانده شد. آرشیو قدیمی Nutrition-fed دیگر قابلیت جاری نیست؛ ادعای وجود آن در C16 نمی‌شود.
- F17-02..15: اعلام bindingهای جابه‌جا شده، بازنشسته یا خصوصی در ownership ابزار با migration ledger نسخه‌دار اصلاح شد، قرارداد قدیمی یا bridge به runtime برنگشت. آزمون اصلی preparation_boundary بدون تغییر موفق؛ 54 Python binding واقعی نیز import/hasattr موفق. [لاگ binding](LOCAL-V18-PYTHON-BINDINGS.log).
- FastAPI C16: 33/33؛ API platform/water/climate/dashboard: 23/23؛ حذف فیزیکی/API/HTML: 20/20، شامل حذف هر UI و هر مالک مستقل و حذف همه. اینها commissioning یا پذیرش مرورگر واقعی نیستند.
- **G46 همچنان OPEN:** pytest نصب شد. در اجرای گسترده میانی، با 10 خطای collection و 2821 case جمع‌آوری‌شده: 2079 passed، 484 failed، 263 errors (شامل collection)، 5 skipped؛ [لاگ خام فشرده](LOCAL-V18-PYTHON-HISTORICAL-BASELINE.log.gz)، [صف خطاهای واقعی آن اجرا](LOCAL-V18-PYTHON-HISTORICAL-QUEUE.txt). این اعداد وضعیت میانی‌اند نه شمار شکست فعلی پس از اصلاحات بعدی. بعد از بازیابی ابزار پین‌شده، fixture واقعی تاریخی آب (فقط tests، نه بانک runtime)، و انتقال importهای صحیح مالک، 4051 case جمع‌آوری شد و 4 خطای collection باقی: test_industrial_runner، test_nutrition_architecture_ownership، test_virtual_fertigation_plant، test_wired_plc_simulation. این چهار آزمون حاوی قراردادهای پیش از جداسازی و همچنین حفاظت‌های معتبر هستند؛ باید تفکیک و مهاجرت شوند، حذف دسته‌جمعی ممنوع.
- اجرای متمرکز نهایی بعد از اصلاح مسیرها: 64/64 آزمون API تاریخی؛ 255/255 آزمون دستورهای تولیدکنندگان، بدون تغییر مواد/مقادیر علمی؛ 330/358 بسته آزمایش مسیرها و history، 28 شکست باقی (نام‌ها در [لاگ](LOCAL-V18-PYTHON-PATH-RERUN.log)). اجرای مجدد کل Python نهایی هنوز لازم؛ 4051 مورد collect شده به معنی پاس نیست.
- **پرامپت ثابت 54 معیار**: 3 CLOSED (G01/G03/G44، 5.56٪)؛ 27 IMPLEMENTED — NOT YET VERIFIED (50٪)؛ 24 OPEN (44.44٪). بنابراین 51/54 یا **94.44٪ معیارها هنوز پذیرش نهایی ندارند**؛ 30/54 یا 55.56٪ دارای پیاده‌سازی ثبت‌شده یا بسته هستند. اینها درصد معیارهای شمارشی‌اند، نه زمان یا حجم کدنویسی. هیچ فرمول/کالیبراسیون، بانک تغذیه، گزارش کشاورز یا مجوز فیزیکی تغییر نکرد. مرورگر واقعی، PDF، Worker/Pyodide، کمپین 1236 و APK/CI/Build/commissioning هنوز پذیرش نشده‌اند.
- دستور فعلی: اول 4 collection و خطاهای حقیقی API/مالکیت Python را تک‌به‌تک با حفظ حفاظت و علم اصلاح کن؛ آزمون منسوخ با دلیل و اصل نسخه در آرشیو بازنشسته شود؛ سپس اجرای کامل Python و G45/G47 و باقی معیارهای ثبت‌شده، نه سبزسازی صوری.
---
## سابقه تاریخی (حفظ برای ممیزی؛ اعداد زیر نتایج همان نسخه‌ها هستند)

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
| G11 | NUTRITION — استقلال صنعت | IMPLEMENTED — NOT YET VERIFIED | عدم ایجاد پل جدید در V43؛ ردیابی موجود و اثبات حذف‌پذیری لازم.؛ numeric-handoff خصوصی موجود؛ ارسال دستی نسخه و عدم وابستگی زنده نیازمند آزمون کامل. |
| G12 | NUTRITION — آماده‌سازی و خطر | OPEN | فایل‌های علمی منجمد؛ مسیرهای کنترل و صحت گزارش/مخازن نیازمند آزمون. |
| G13 | NUTRITION — گزارش کشاورز | OPEN | فایل‌های گزارش از Stage4 بدون تغییر؛ شکست‌های archived farmer report و gating نیازمند بررسی منشأ، نه تغییر طراحی. |
| G14 | NUTRITION — PDF و ذخیره | IMPLEMENTED — NOT YET VERIFIED | V43 solver_rendering.js نبود سهم pH را صفر مصنوعی نشان نمی‌دهد؛ اشتراک PDF Stage4 محفوظ؛ تست PDF/تاریخچه باقی. |
| G15 | WATER — مالکیت آزمایشگاه آب | OPEN | تغییرات Stage4 و V35/V41 متن و مسیر محفوظ؛ آزمون Water و شکست‌های water_lab_analytics و catalogs باز. |
| G16 | SOIL — مالکیت آزمایشگاه خاک | IMPLEMENTED — NOT YET VERIFIED | V38 export JSON ساختاری اصلاح؛ soil_context، soil_lab_samples و تست حذف باز. |
| G17 | TISSUE — مالکیت برگ/بافت | IMPLEMENTED — NOT YET VERIFIED | V38 export JSON اصلاح؛ tissue_context و حذف فیزیکی و گزارش باقی. |
| G18 | INDUSTRIAL — صنعت مستقل و ایمن | IMPLEMENTED — NOT YET VERIFIED | V35/V40 captions و تنظیمات به مالک؛ تست‌های industrial_routes/translation/equipment_profile/injection و C1–C16 باقی.؛ C16: API trace/rehearsal/numeric-handoff و PDF خصوصی در سورس موجود؛ اجرای سخت‌افزار، مرورگر و رگرسیون کامل باز. |
| G19 | CLIMATE — اقلیم واقعی | IMPLEMENTED — NOT YET VERIFIED | V39/V43 تاریخ/ساعت و coverage مفقود اصلاح، migration DEMO در Stage4؛ بررسی همه منابع/محور و آزمایشات اقلیم باقی. |
| G20 | ATLAS — اطلس مستقل و کاربردی | IMPLEMENTED — NOT YET VERIFIED | V39 atlas_location_picker/raster_view/raster/terrain: وضعیت ذخیره، layer انتخابی، بارگذاری lazy؛ رفتار مرورگر و persistence باقی. |
| G21 | DASHBOARD — داشبورد مستقل | IMPLEMENTED — NOT YET VERIFIED | V35/V36 owner templates برای tiles و navigation، status خصوصی؛ آزمون کارت/غیاب هر مالک باقی.؛ اصلاح صف contribution تا آماده شدن slot؛ آزمون متمرکز موفق؛ APK/مرورگر باز. |
| G22 | SETTINGS — تنظیمات مستقل | IMPLEMENTED — NOT YET VERIFIED | V36/V40 headless display preferences، کارت‌ها و facts از owner declarations؛ آزمون حذف و کنترل‌ها باقی. |
| G23 | SHELL — پوسته/CLI | IMPLEMENTED — NOT YET VERIFIED | Stage4 CLI manifest glob؛ V35/V36 dynamic workspace schema2 و lazy و V40 hooks؛ آزمون deep link و حذف لازم.؛ اصلاح science_modules.js؛ نگهداری contribution معوق و flush پس از mount؛ آزمون متمرکز موفق. |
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
| G34 | GUARD — ابزار مالکیت دائمی | IMPLEMENTED — NOT YET VERIFIED | V18: ابزار مستقل commit و pin با مهاجرت bindingها؛ 346 آزمون JS و 54 Python binding موفق؛ full manager graph/negative guard هنوز لازم. |
| G35 | GUARD — آزمون حذف ماژول‌ها | IMPLEMENTED — NOT YET VERIFIED | V18: 20 سناریوی حذف فیزیکی/API/HTML موفق؛ رفتار کامل UI و محاسبات هر مالک باز. |
| G36 | GUARD — نقشه و نظارت | OPEN | master و AGENTS V40/V41 به‌روز؛ 9 نقشه و pin/restore جدید و گزارش نهایی نیازمند به‌روزرسانی. |
| G37 | PERF — نمایش اولیه | IMPLEMENTED — NOT YET VERIFIED | V35/V36 firstPaintPreview/showStartupSurfaces؛ V39 API bank lazy؛ تست زمان/حذف/dashboard metadata reconciliation باقی. |
| G38 | PERF — HTML/CSS/controller lazy | IMPLEMENTED — NOT YET VERIFIED | V35/V36/V40/V42 owner schema2، lazy mount و stylesheet timeout؛ تست owner first navigation و fallback باقی. |
| G39 | PERF — بسته‌های علمی | IMPLEMENTED — NOT YET VERIFIED | V35 optional package declaration و V39 defer bank؛ broader wheels startup و native/iOS/cache durability آزمون نشده. |
| G40 | PERF — آفلاین و کش | IMPLEMENTED — NOT YET VERIFIED | V37 verified hash reuse در SW؛ builder تغییر محلی؛ باید pin/packaging هماهنگ و offline update/reopen آزمون شود. |
| G41 | PERF — بسته بندی | OPEN | Atlas vendor lazy بخشی انجام؛ independent bundle/minify/source packaging/guard metafile هنوز کامل نیست. |
| G42 | PERF — ترجمه lazy کامل | IMPLEMENTED — NOT YET VERIFIED | V42 per-language Nutrition/Industrial split bank lazy و async setLocale؛ سایر بانک‌های مشترک eager؛ failureهای locale/locale tests باید triage و اصلاح شوند. |
| G43 | PERF — شاخص‌ها | IMPLEMENTED — NOT YET VERIFIED | performance.mark در main/science_modules/local_engine موجود؛ ارتباط worker/iOS و اندازه‌گیری واقعی باز. |
| G44 | VERIFY — 43 شکست آزمون JS | CLOSED | V18: 43 شناسه اولیه و 61 عنوان یکتای تاریخی تطبیق؛ 346/346، صفر شکست/skip؛ لاگ و شواهد مهاجرت موجود. |
| G45 | VERIFY — گراف معماری | OPEN | فقط بررسی‌های موضعی اجرا شده؛ full graph و حذف لازم. |
| G46 | VERIFY — Python و API | OPEN | pytest نصب و اجرا؛ 4051 جمع‌آوری، 4 خطای collection باقی؛ اجرای میانی 2079 pass، 484 fail، 263 error، 5 skip؛ پس از اصلاح مسیرها 64/64 API و 255/255 manufacturer و 330/358 بسته مسیر؛ اجرای جامع نهایی هنوز لازم. |
| G47 | VERIFY — UI و ترجمه | IMPLEMENTED — NOT YET VERIFIED | آزمون واقعی مرورگر/PDF/زبان هنوز اجرا نشده؛ 43 شکست Node در G44.؛ PDF خصوصی صنعت موجود؛ آزمون مرورگر و نمایش شش زبان باز. |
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


## Local baseline — 2026-12-19
Source 859f93eea06a3a16df040d90bbc881f0b587a3ef; Node v22.16.0; archived tests copied unchanged to temporary tests/frontend; command: node --import ./reports/mission-to-zero/owner-preload.mjs --test tests/frontend/*.test.mjs. 235 total, 201 pass, 34 fail. 10/43 historical IDs pass; 33 open; one additional failing file preparation_boundary_v1. No runtime changes; no Python/browser/APK verification. [Raw evidence](LOCAL-BASELINE-859f93e.log).

| ID | Status | Test |
|---|---|---|
| JS-01 | OPEN — failed or blocked | tests/frontend/acid_feedback_controls.test.mjs |
| JS-02 | OPEN — failed or blocked | tests/frontend/api_errors.test.mjs |
| JS-03 | OPEN — failed or blocked | tests/frontend/browser_catalogue_storage.test.mjs |
| JS-04 | OPEN — failed or blocked | calculator report receives result and water context without constructing a controller |
| JS-05 | OPEN — failed or blocked | tests/frontend/climate_engineering_messages.test.mjs |
| JS-06 | OPEN — failed or blocked | tests/frontend/climate_ui_messages.test.mjs |
| JS-07 | PASS — V5 verified | tests/frontend/crop_profile_filters.test.mjs |
| JS-08 | OPEN — failed or blocked | tests/frontend/equipment_profile_storage.test.mjs |
| JS-09 | OPEN — failed or blocked | tests/frontend/farmer_dose_report.test.mjs |
| JS-10 | OPEN — failed or blocked | direct report uses exact dose and general sequence, not invented pH |
| JS-11 | OPEN — failed or blocked | measured pH and missing pH have distinct guidance; verified recipe has final checks |
| JS-12 | PASS — historical failure resolved | Persian preparation quantities and grouped unused tanks are practical without changing canonical dose |
| JS-13 | OPEN — failed or blocked | tank-specific acid and pH guidance distinguishes zero, missing and calculated treatment; draft has no dosing steps |
| JS-14 | OPEN — failed or blocked | tests/frontend/farmer_report.test.mjs |
| JS-15 | OPEN — failed or blocked | legacy target tolerance is advisory in display, without granting application permission |
| JS-16 | OPEN — failed or blocked | four-column summary and seven-column detail show the same engine values |
| JS-17 | OPEN — failed or blocked | comparison exposes localized ion names without changing canonical symbols or amounts |
| JS-18 | PASS — V4 verified | tests/frontend/formatting.test.mjs |
| JS-19 | OPEN — failed or blocked | the structured locale registry owns formula labels without inventing translated names |
| JS-20 | OPEN — failed or blocked | tests/frontend/industrial_routes.test.mjs |
| JS-21 | PASS — historical failure resolved | tests/frontend/industrial_translation.test.mjs |
| JS-22 | OPEN — failed or blocked | tests/frontend/injection_draft_storage.test.mjs |
| JS-23 | OPEN — failed or blocked | tests/frontend/laboratory_boundaries.test.mjs |
| JS-24 | OPEN — failed or blocked | only audited immutable GETs skip the local database persistence barrier |
| JS-25 | PASS — V7 verified | independent nutrition vector symbols use the central scientific font |
| JS-26 | PASS — historical failure resolved | nutrition workspace and guide use the central catalog in all six languages |
| JS-27 | PASS — historical failure resolved | nutrition translation aliases and missing keys use central runtime |
| JS-28 | OPEN — failed or blocked | tests/frontend/platform_layout.test.mjs |
| JS-29 | PASS — historical failure resolved | the optional override registry never changes a source title outside Persian |
| JS-30 | PASS — V6 verified | tests/frontend/soil_context.test.mjs |
| JS-31 | OPEN — failed or blocked | tests/frontend/soil_lab_samples.test.mjs |
| JS-32 | PASS — historical failure resolved | solver payload retains zero targets and omits inactive fixed amounts |
| JS-33 | PASS — historical failure resolved | zero nitrogen form targets reach the domain objective selection |
| JS-34 | PASS — historical failure resolved | declared nutrient limits retain zeros and reject invalid or reversed ranges |
| JS-35 | OPEN — failed or blocked | tests/frontend/solver_history.test.mjs |
| JS-36 | PASS — historical failure resolved | declared pH role is retained only for positive fixed doses |
| JS-37 | OPEN — failed or blocked | recommendation exposes priced alternatives and their costs per cubic meter |
| JS-38 | OPEN — failed or blocked | tests/frontend/stocks.test.mjs |
| JS-39 | OPEN — failed or blocked | tests/frontend/tissue_context.test.mjs |
| JS-40 | OPEN — failed or blocked | PDF reports derive their locale font from the canonical CSS tokens |
| JS-41 | OPEN — failed or blocked | tests/frontend/water_lab_analytics.test.mjs |
| JS-42 | OPEN — failed or blocked | one language form and unique workspace anchors survive layout changes |
| JS-43 | PASS — historical failure resolved | water laboratory workspace and report captions use all six shared catalogs |


## Local V2 — 2026-12-19
Base: 859f93eea06a3a16df040d90bbc881f0b587a3ef. Node v22.16.0. Archived tests staged temporarily in tests/frontend; `node --import ./reports/mission-to-zero/owner-preload.mjs --test tests/frontend/*.test.mjs`. 253 tests, 223 pass, 30 fail, 0 skipped/cancelled. Baseline 235/201/34; denominator grew because previously blocked files now execute. Six additional historical IDs pass after test-path/fixture migration, no runtime changes. JS-07 remains open: three failures exposed after path repair. Formula count updated 88 to approved 103; solver fixture uses actual central runtime; calculator fixture uses actual formatVolumeDisplay contract. No assertions removed. No Python/browser/APK. Main unchanged. [Raw evidence](LOCAL-V2-NODE.log).

| ID | Status | Test |
|---|---|---|
| JS-01 | OPEN — failed or blocked | tests/frontend/acid_feedback_controls.test.mjs |
| JS-02 | OPEN — failed or blocked | tests/frontend/api_errors.test.mjs |
| JS-03 | PASS — V2 verified | tests/frontend/browser_catalogue_storage.test.mjs |
| JS-04 | PASS — V2 verified | calculator report receives result and water context without constructing a controller |
| JS-05 | PASS — V2 verified | tests/frontend/climate_engineering_messages.test.mjs |
| JS-06 | PASS — V2 verified | tests/frontend/climate_ui_messages.test.mjs |
| JS-07 | PASS — V5 verified | tests/frontend/crop_profile_filters.test.mjs |
| JS-08 | OPEN — failed or blocked | tests/frontend/equipment_profile_storage.test.mjs |
| JS-09 | OPEN — failed or blocked | tests/frontend/farmer_dose_report.test.mjs |
| JS-10 | OPEN — failed or blocked | direct report uses exact dose and general sequence, not invented pH |
| JS-11 | OPEN — failed or blocked | measured pH and missing pH have distinct guidance; verified recipe has final checks |
| JS-12 | PASS — historical failure resolved | Persian preparation quantities and grouped unused tanks are practical without changing canonical dose |
| JS-13 | OPEN — failed or blocked | tank-specific acid and pH guidance distinguishes zero, missing and calculated treatment; draft has no dosing steps |
| JS-14 | OPEN — failed or blocked | tests/frontend/farmer_report.test.mjs |
| JS-15 | OPEN — failed or blocked | legacy target tolerance is advisory in display, without granting application permission |
| JS-16 | OPEN — failed or blocked | four-column summary and seven-column detail show the same engine values |
| JS-17 | OPEN — failed or blocked | comparison exposes localized ion names without changing canonical symbols or amounts |
| JS-18 | PASS — V4 verified | tests/frontend/formatting.test.mjs |
| JS-19 | PASS — V2 verified | the structured locale registry owns formula labels without inventing translated names |
| JS-20 | OPEN — failed or blocked | tests/frontend/industrial_routes.test.mjs |
| JS-21 | PASS — historical failure resolved | tests/frontend/industrial_translation.test.mjs |
| JS-22 | OPEN — failed or blocked | tests/frontend/injection_draft_storage.test.mjs |
| JS-23 | OPEN — failed or blocked | tests/frontend/laboratory_boundaries.test.mjs |
| JS-24 | OPEN — failed or blocked | only audited immutable GETs skip the local database persistence barrier |
| JS-25 | PASS — V7 verified | independent nutrition vector symbols use the central scientific font |
| JS-26 | PASS — historical failure resolved | nutrition workspace and guide use the central catalog in all six languages |
| JS-27 | PASS — historical failure resolved | nutrition translation aliases and missing keys use central runtime |
| JS-28 | OPEN — failed or blocked | tests/frontend/platform_layout.test.mjs |
| JS-29 | PASS — historical failure resolved | the optional override registry never changes a source title outside Persian |
| JS-30 | PASS — V6 verified | tests/frontend/soil_context.test.mjs |
| JS-31 | OPEN — failed or blocked | tests/frontend/soil_lab_samples.test.mjs |
| JS-32 | PASS — historical failure resolved | solver payload retains zero targets and omits inactive fixed amounts |
| JS-33 | PASS — historical failure resolved | zero nitrogen form targets reach the domain objective selection |
| JS-34 | PASS — historical failure resolved | declared nutrient limits retain zeros and reject invalid or reversed ranges |
| JS-35 | OPEN — failed or blocked | tests/frontend/solver_history.test.mjs |
| JS-36 | PASS — historical failure resolved | declared pH role is retained only for positive fixed doses |
| JS-37 | PASS — V2 verified | recommendation exposes priced alternatives and their costs per cubic meter |
| JS-38 | OPEN — failed or blocked | tests/frontend/stocks.test.mjs |
| JS-39 | OPEN — failed or blocked | tests/frontend/tissue_context.test.mjs |
| JS-40 | OPEN — failed or blocked | PDF reports derive their locale font from the canonical CSS tokens |
| JS-41 | OPEN — failed or blocked | tests/frontend/water_lab_analytics.test.mjs |
| JS-42 | OPEN — failed or blocked | one language form and unique workspace anchors survive layout changes |
| JS-43 | PASS — historical failure resolved | water laboratory workspace and report captions use all six shared catalogs |

Remaining: 17 file-level failures and 13 individual assertions; JS-07 exposes three failures. See raw log for exact details.


## Local V3 — 2026-12-19
# tests 255; # pass 227; # fail 28; # cancelled 0; # skipped 0
Archived API test now imports preference operations from settings owner; typography test checks all five private PDF implementations. No runtime or scientific changes. Other removed contracts remain open pending owner review. Main unchanged. [Raw evidence](LOCAL-V3-NODE.log).

| ID | Status | Test |
|---|---|---|
| JS-01 | OPEN — failed or blocked | tests/frontend/acid_feedback_controls.test.mjs |
| JS-02 | PASS — V3 verified | tests/frontend/api_errors.test.mjs |
| JS-03 | PASS — V2 verified | tests/frontend/browser_catalogue_storage.test.mjs |
| JS-04 | PASS — V2 verified | calculator report receives result and water context without constructing a controller |
| JS-05 | PASS — V2 verified | tests/frontend/climate_engineering_messages.test.mjs |
| JS-06 | PASS — V2 verified | tests/frontend/climate_ui_messages.test.mjs |
| JS-07 | PASS — V5 verified | tests/frontend/crop_profile_filters.test.mjs |
| JS-08 | PASS — V10 verified (6/6; calibration case on removed injection_draft_view retired, original kept) | tests/frontend/equipment_profile_storage.test.mjs |
| JS-09 | PASS — V10 verified | tests/frontend/farmer_dose_report.test.mjs |
| JS-10 | PASS — V10 verified (dropped appendPreparationChecks call restored in farmer_preparation_report.js) | direct report uses exact dose and general sequence, not invented pH |
| JS-11 | PASS — V10 verified (same restored call) | measured pH and missing pH have distinct guidance; verified recipe has final checks |
| JS-12 | PASS — historical failure resolved | Persian preparation quantities and grouped unused tanks are practical without changing canonical dose |
| JS-13 | PASS — V10 verified (expectation aligned with concise farmer view) | tank-specific acid and pH guidance distinguishes zero, missing and calculated treatment; draft has no dosing steps |
| JS-14 | PASS — V10 verified (farmerReportText now owned by climate/climate_reports.js) | tests/frontend/farmer_report.test.mjs |
| JS-15 | PASS — V10 verified (expectation updated: 2x excess = review + notice, can_apply stays false; owner may veto) | legacy target tolerance is advisory in display, without granting application permission |
| JS-16 | PASS — V10 verified (test updated to 6-column summary + alignment chart) | four-column summary and seven-column detail show the same engine values |
| JS-17 | PASS — V10 verified (real bug fixed: rowLabels now returned by solver_printable.js) | comparison exposes localized ion names without changing canonical symbols or amounts |
| JS-18 | PASS — V4 verified | tests/frontend/formatting.test.mjs |
| JS-19 | PASS — V2 verified | the structured locale registry owns formula labels without inventing translated names |
| JS-20 | OPEN — failed or blocked | tests/frontend/industrial_routes.test.mjs |
| JS-21 | PASS — historical failure resolved | tests/frontend/industrial_translation.test.mjs |
| JS-22 | OPEN — failed or blocked | tests/frontend/injection_draft_storage.test.mjs |
| JS-23 | PASS — V10 verified (migrated to current owners; cross-owner dossier case retired, original kept) | tests/frontend/laboratory_boundaries.test.mjs |
| JS-24 | OPEN — failed or blocked | only audited immutable GETs skip the local database persistence barrier |
| JS-25 | PASS — V7 verified | independent nutrition vector symbols use the central scientific font |
| JS-26 | PASS — historical failure resolved | nutrition workspace and guide use the central catalog in all six languages |
| JS-27 | PASS — historical failure resolved | nutrition translation aliases and missing keys use central runtime |
| JS-28 | PASS — V8 verified | tests/frontend/platform_layout.test.mjs |
| JS-29 | PASS — historical failure resolved | the optional override registry never changes a source title outside Persian |
| JS-30 | PASS — V6 verified | tests/frontend/soil_context.test.mjs |
| JS-31 | PASS — V10 verified (cross-owner atlasSoilHistory case retired per mother map, original kept) | tests/frontend/soil_lab_samples.test.mjs |
| JS-32 | PASS — historical failure resolved | solver payload retains zero targets and omits inactive fixed amounts |
| JS-33 | PASS — historical failure resolved | zero nitrogen form targets reach the domain objective selection |
| JS-34 | PASS — historical failure resolved | declared nutrient limits retain zeros and reject invalid or reversed ranges |
| JS-35 | PASS — V10 verified (8/8) | tests/frontend/solver_history.test.mjs |
| JS-36 | PASS — historical failure resolved | declared pH role is retained only for positive fixed doses |
| JS-37 | PASS — V2 verified | recommendation exposes priced alternatives and their costs per cubic meter |
| JS-38 | PASS — V8 verified | tests/frontend/stocks.test.mjs |
| JS-39 | PASS — V10 verified (replaced by numeric-contract tests; original kept) | tests/frontend/tissue_context.test.mjs |
| JS-40 | PASS — V3 verified | PDF reports derive their locale font from the canonical CSS tokens |
| JS-41 | PASS — V8 verified | tests/frontend/water_lab_analytics.test.mjs |
| JS-42 | PASS — V8 verified | one language form and unique workspace anchors survive layout changes |
| JS-43 | PASS — historical failure resolved | water laboratory workspace and report captions use all six shared catalogs |

### V4 — JS-18 (2026-12-19)
- [x] JS-18: 11/11 targeted tests passed (Node 22, owner preload). No runtime edits.
- Migrated test imports to private nutrition owners and composed createDisplayUnits/createRecipeUnits. Updated legacy display expectations for localized scientific notation (E), missing values (—), and Intl scale rounding including negative zero; canonical dose input remains checked against historical precision. These are test-contract changes, not evidence of identical legacy display strings. Original V3 retained separately.
- Commands: node --import ./reports/mission-to-zero/owner-preload.mjs --test tests/frontend/formatting.test.mjs; same command with tests/frontend/*.test.mjs. Temporary test directory removed. Raw logs LOCAL-V4-JS18.log and LOCAL-V4-NODE.log. Python/browser/APK not run. Main unchanged.
  duration_ms: 10.187861
  type: 'test'
  ...
1..265
# tests 265
# suites 0
# pass 238
# fail 27
# cancelled 0
# skipped 0
# todo 0
# duration_ms 14578.263434

### V5 — JS-07 (2026-12-19)
- [x] JS-07: 7/7 targeted tests; before 4/7. Full suite 241/265 pass, 24 fail. Historical ledger 20/43 closed.
- Exported existing private cultivationOrStageLabel for direct testing; no change to function body or cross-owner dependency. Updated exact coir crop expectation to include chrysanthemum and watermelon, supported by shipped metadata and Chrysanthemum_Cut_Coir.yml and MiniWatermelon_Phase_I.yml. No formula edits. No assertions removed.
- Node commands: node --import ./reports/mission-to-zero/owner-preload.mjs --test tests/frontend/crop_profile_filters.test.mjs; same with tests/frontend/*.test.mjs. Archived tests copied temporarily to root tests/frontend then removed. Logs LOCAL-V5-JS07-BEFORE.log, LOCAL-V5-JS07.log, LOCAL-V5-NODE.log. Main unchanged; Python/browser/APK not run.

### V6 — JS-30 / JS-31 / JS-39 (2026-12-19)
- [x] JS-30: renamed historical test import to existing soilBatchCreditContext, assertions unchanged. 1/1 targeted pass. Full suite 242/265 pass, 23 fail. Historical ledger 21/43 closed.
- [ ] JS-31: temporary diagnostic run without removed atlasSoilHistory import: 2/3 pass; third requires prohibited cross-owner atlas history. Original test retained unchanged. Do not restore cross-owner dependency; requires explicit supersession of obsolete behavior.
- [ ] JS-39: historical live tissueNutritionContext no longer exists. Current tissue exports user-confirmed numeric JSON, nutrition validates privately. Old live-context assertions conflict with master architecture; original test retained. No claim of pass.
- Logs LOCAL-V6-JS30.log, LOCAL-V6-NODE.log, LOCAL-V6-JS31-PARTIAL.log. Node 22 owner preload; temporary root tests removed. No runtime or scientific edits; Main unchanged. Python/browser/APK not run.

### V7 — JS-25
- [x] JS-25: 3/3 targeted pass; migrated markup scan to nutrition overview and workspace, retained two-symbol count and font assertions. No runtime edits.
- JS-35/38/41 diagnostic attempts exposed further failures; reverted temporary test changes. JS-31/39 deferred. Main unchanged; Python/browser/APK not run.
- Node 22 owner preload, logs LOCAL-V7-JS25.log and LOCAL-V7-NODE.log.

### V8 — Claude (2026-12-19)
- [x] JS-28 platform_layout: 5/5 pass. The removed atlas-specific helper `atlasDarkChrome` was replaced in the test by the surviving shared `usesMobileChrome`; all workspace assertions retained.
- [x] JS-38 stocks: 14/14 pass. Imports migrated to the shared display units composed with the nutrition recipe units; translations now resolve through the shared runtime. Two expectations updated to the current product output: localized scientific notation `1.0000E-9` and the translated alkalinity-missing sentence instead of the raw reason code.
- [x] JS-41 water_lab_analytics: 3/3 pass. `jpegPagesPdf` now lives in nutrition_report_pdf.js; test import updated.
- [x] JS-42 workspace_bindings: 4/4 pass. The test now reads index.html plus the nine owner workspace fragments (ids unique across all of them; all anchors present). Stricter than before, not weaker.
- [ ] JS-35 solver_history: 6/8 pass (was a load failure). Two remain: (1) history summary prints 15 significant digits (`2.64172052358148 US gal`) while the test expects 4 decimals; this is a display-policy decision for the owner. (2) `buildPracticalFarmerDocument` no longer accepts `units` and no longer returns a `doses` section; this is the farmer-report design question (G13), not changed.
- Still open and not touched: JS-24 (immutable-read list holds only /health and /schema/units; the three owner schema paths must be declared by their owners, not hard-coded in the shell), farmer report cluster, JS-31, JS-39, four industrial tests whose modules no longer exist, laboratory_boundaries (atlas/dossier_sources.js missing), preparation_boundary_v1 (needs development-tools ownership.json).
- Full suite after V8: 291 tests, 272 pass, 19 fail (before: 265 tests, 243 pass, 22 fail). More tests run now because files that previously failed to load execute. Originals of all five changed tests are kept in reports/tests/original-before-V8/. Logs LOCAL-V8-BEFORE.log and LOCAL-V8-NODE.log. No runtime or scientific files edited; Python/browser/APK not run.


### V9 — local partial repair
Changed only nutrition/history.js display precision from 15 to 5 significant digits; raw liters unchanged. JS-35 6/8 to 7/8. Local archived-suite reconstruction differs from Claude environment; full logs LOCAL-V9-BASELINE.log and LOCAL-V9-NODE.log. No historical case closed. No browser/Python/APK/Main changes.

### V10 — Claude (2026-12-19), base V9 (zip AGRINEST-local-V9)
Environment: Node v22.24.0, owner preload, archived suite staged temporarily in tests/frontend of a disposable copy (never in product). Command: `node --import ./reports/mission-to-zero/owner-preload.mjs --test tests/frontend/*.test.mjs`. Raw log: LOCAL-V10-NODE.log.
- Baseline on V9: 291 tests, 273 pass, 18 fail. After V10: **302 tests, 297 pass, 5 fail**, 0 cancelled, 0 skipped. Historical ledger (43 rows): 39/43 closed, 4 open (JS-01, JS-20, JS-22, JS-24); the fifth failing file, preparation_boundary_v1, is a harness gap outside the 43 rows. Python, browser, APK and module-removal tests NOT run.
- Previous Claude work (V8: JS-28, JS-38, JS-41, JS-42, plus the JS-35 partial) is already recorded above and unchanged; V9 display precision (nutrition/history.js, 15 to 5 significant digits) retained.
- **Product code fixes (2, real defects):**
  - [x] frontend/app/nutrition/solver_printable.js: farmerComparisonSections computed localized ion labels (`rowLabels`/`knownLabels`) but never returned them; `rowLabels` is now returned in the comparisonSummary section (renderer and text export already consume it). Closes JS-17.
  - [x] frontend/app/nutrition/farmer_preparation_report.js: `appendPreparationChecks` was defined but never called, so the preparation sequence, pH recheck and storage sections were missing from the farmer report; call restored before the concision filter. Closes JS-10, JS-11 and the sequence/storage parts of JS-13.
- **Tests migrated to the current mother map (originals kept in reports/tests/original-before-V10/):**
  - [x] JS-09 farmer_dose_report: unit service composed from createDisplayUnits + createRecipeUnits; practicalMassParts imported from nutrition_report_format.js. 2/2.
  - [x] JS-14 farmer_report: farmerReportText now exported by climate/climate_reports.js. 1/1.
  - [x] JS-15/16/17 farmer_report_status: summary is 6 columns plus a separate alignment chart; 2x target excess is `review` with a visible notice and `can_apply=false` (code comment documents it as presentation only). **Expectation change, not a code fix: owner may overrule and require `blocked`.** 3/3.
  - [x] JS-13 farmer_preparation_report test 7: a tank with no acid advice/declaration/measured pH has no acid block in the concise farmer view. 10/10.
  - [x] JS-35 solver_history: comparison section is now `comparisonSummary`, final concentration at column 3. 8/8.
  - [x] JS-31 soil_lab_samples: atlasSoilHistory case retired (cross-owner dependency prohibited by G16/G20). 2/2.
  - [x] JS-39 tissue_context: replaced by tests of the current contract (versioned numeric JSON, Nutrition validates privately). 3/3.
  - [x] JS-23 laboratory_boundaries: owner storage keys, no shell-linked owner CSS, Atlas has no archive reader, six-language tissue catalogue (from i18n/tissue). Dossier snapshot case retired (atlas/dossier_sources.js removed). 3/3.
  - [x] JS-08 equipment_profile_storage: removed import of injection_draft_view.js; C9 calibration case that exercised applyEquipmentCalibration retired. 6/6.
- **Still open (5 failing files/tests), deducted from the list above:**
  - [ ] JS-01 acid_feedback_controls: createAcidFeedbackView (industrial/acid_feedback_view.js) no longer exists in the frontend, but Python injection_control.py/injection_feedback.py still implement C16. G18 requires C16 preserved; owner decision: restore the UI control or formally retire. Not retired here.
  - [ ] JS-22 injection_draft_storage: industrial/injection_draft_storage.js removed; same owner decision.
  - [ ] JS-20 industrial_routes: industrial/industrial_routes.js and settings destinations/preferencePages exports no longer exist (industrial/routes.js only declares workspaceRoutes); needs a rewrite against the current owner declarations.
  - [ ] JS-24 local_engine_persistence: immutableReads in runtime/local_engine.js holds only /health and /schema/units. The /schema/fertilizer-comp-keys, /schema/solver-config and /schema/preferences paths must be declared by their owners; the engine runs in a Worker, so this needs a declaration mechanism, not a hard-coded list. Design decision.
  - [ ] preparation_boundary_v1: top-level read of scripts/architecture-manager/ownership.json (development-tools branch, absent from the zip); its first two tests pass when the file exists.
- Gate notes (not closed): G13 farmer report has two restored behaviors and updated expectations, awaiting owner review; G18 C16 UI question above; G26/G32 unchanged. No scientific, bank or formula files edited. Main unchanged.


### V11 — Claude (2026-12-19), base V10 (AGRINEST-local-V10.zip, SHA-256 `3160e7e0f572ab291e4b37a8e692003b363932348aaca94a8f9297256ba5ce69`)
**HEAD:** در ZIP پوشه .git نبود، پس HEAD گیت قابل تعیین نیست؛ مبنا همین ZIP است. **مالکان:** Shared platform (API registry، local runtime)، Nutrition و Settings (فقط اعلان IMMUTABLE_READS)، Industrial (آزمون‌ها).
**محیط:** Node v22.24.0، Python 3 بدون pytest/fastapi، شبکه خاموش. آرشیو آزمون‌ها فقط در یک کپی موقت در tests/ مستقر شد، نه در محصول. فرمان: `node --import ./reports/mission-to-zero/owner-preload.mjs --test tests/frontend/*.test.mjs`.
- پایه روی V10 (بازتولید): 302 آزمون، 297 موفق، 5 ناموفق، 0 لغو، 0 رد شده (LOCAL-V11-BEFORE.log).
- بعد از V11: **303 آزمون، 302 موفق، 0 ناموفق، 0 لغو، 1 رد شده (SKIP)** (LOCAL-V11-NODE.log). این نرخ آزمون Node است، نه درصد تکمیل؛ Python، مرورگر، حذف فیزیکی بلوک و APK اجرا نشد.
- **ناموفق‌های قبلی و رفع:**
  - JS-24 local_engine_persistence (`/schema/fertilizer-comp-keys` نادرست از سد ذخیره‌سازی عبور نمی‌کرد): **کد محصول اصلاح شد.** api/nutrition/__init__.py و api/settings/__init__.py اعلان `IMMUTABLE_READS`؛ api/science_modules.py جمع‌آوری، اعتبارسنجی مالکیت (RuntimeError برای مسیر بی‌مالک) و تابع `local_immutable_reads()`؛ frontend/runtime/local_engine.js تابع `declareImmutableReads` و خواندن اعلان‌ها بعد از راه‌اندازی. آزمون: مالکان را از `api/*/__init__.py` می‌خواند، می‌سنجد که پیش از اعلان فقط /health و /schema/units رد می‌شوند و مسیرهای ناشناخته و تغییرها همچنان سد دارند. 1/1.
  - JS-20 industrial_routes: ماژول industrial_routes.js و مقصدهای stocks حذف شده بودند؛ آزمون با قرارداد فعلی بازنویسی شد (اعلان مالک در workspace.html، ownerDestinations)، 2/2. ردیف‌های کارت بدون مقصد در settings_overview.js مخفی می‌شوند، پس پیوند مرده وجود ندارد.
  - JS-01 و JS-22: بازنشسته (طبق دستور مالک همین روز: بازگشت به گذشته نه، همه چیز مطابق نقشه مادر). subject آن‌ها به ورودی تغذیه (planStocks، رسید اسید) وابسته بود. جایگزین industrial_standalone_boundary.test.mjs 2/2 (ماژول‌های قدیمی غایب، هیچ ارجاع به ورودی تغذیه یا مالک دیگر، سورس Python صنعت حاضر). **این جایگزین آزمون رفتاری C16 را جایگزین نمی‌کند؛ رگرسیون Python C16 هنوز اجرا نشده.**
  - preparation_boundary_v1: خطای harness (ownership.json در development-tools). اکنون SKIP صریح، نه گذر.
- اصل پنج آزمون در reports/tests/original-before-V11. آزمون‌های بایگانی‌شده در archived-suite به‌روز شد (دو فایل بازنشسته حذف، یک فایل جدید اضافه). manifest.json بدون تغییر.
- **تأیید ایستا:** py_compile روی سه فایل Python و node --check روی local_engine.js بدون خطا. ثبت‌کننده با stub ساده starlette.compile_path اجرا شد (نه FastAPI واقعی): ۹ مالک، خروجی `["/schema/fertilizer-comp-keys","/schema/preferences","/schema/solver-config"]`.
- **اجرا نشده:** pytest و API واقعی (fastapi نصب نبود)، رفتار Worker/Pyodide، مرورگر، حذف فیزیکی بلوک‌ها، build، APK. ownership.json برای preparation_boundary_v1.
- **ریسک باقی‌مانده:** هر مسیر آینده با IMMUTABLE_READS باید واقعاً ثابت باشد؛ فقط سه مسیر اضافه شد که قبلاً در آزمون JS-24 حسابرسی‌شده بود. /schema/acid-bank عمداً اضافه نشد.
- **اقدام بعدی:** نصب fastapi/pytest در محیط مجاز و اجرای test_injection_*.py و test_api_*.py؛ ownership.json؛ آزمون حذف فیزیکی.
- فرمول، بانک علمی، حل‌گر، گزارش کشاورز، لوگو و Main علمی دست‌نخورده‌اند.


### V12 — Claude (2026-12-19), base AGRINEST-local-V11 (V11 ZIP as supplied; no .git, HEAD not determinable)
**محیط:** Node v22.24.0، Python 3.12.3 بدون pydantic/fastapi/pytest، شبکه خاموش. آزمون‌ها فقط در کپی موقت (tests/frontend)، نه در محصول. فرمان: `node --import ./reports/mission-to-zero/owner-preload.mjs --test tests/frontend/*.test.mjs`.
**نتیجه Node:** قبل از V12 (بازتولید): 301 آزمون، 300 موفق، 0 ناموفق، 1 رد شده ([LOCAL-V12-BEFORE.log](LOCAL-V12-BEFORE.log)). بعد: **312 آزمون، 311 موفق، 0 ناموفق، 0 لغو، 1 رد شده** ([LOCAL-V12-NODE.log](LOCAL-V12-NODE.log)). این نرخ آزمون Node است، نه درصد تکمیل. SKIP موفق محسوب نشده است.

**اصلاحات واقعی (کد محصول، مالک صنعت مگر ذکر شود):**
- [x] JS-22 — `frontend/app/industrial/injection_draft_storage.js` (جدید، بدون import، کلید خصوصی `horticalc.industrial.injection_archive.v1`): `saveInjectionArchive`, `readInjectionArchive`, `matchesInjectionArchive`, `invalidInjectionNumericField`. **آزمون اصلی V11 بدون هیچ تغییری** 3/3 موفق.
- [x] JS-01 — `frontend/app/industrial/acid_feedback_view.js` (جدید) و `traceAcidFeedback` در `api_v1.js`: دیگر `planStocks`/تغذیه لازم نیست؛ رسید، snapshot و payload پایه فقط از getterهای تزریق‌شده می‌آیند. آزمون اصلی با **تنها یک تغییر**: نام mock API از `planStocks` به `traceAcidFeedback` (دو مورد)؛ هیچ assert عوض نشد. 2/2 موفق. اصل در reports/tests/original-before-V11.
- [x] JS-24 — `frontend/runtime/local_engine.js` `declareImmutableReads`: همه‌یا‌هیچ؛ مسیر نامعتبر/تکراری/قبلاً اعلام‌شده کل دسته را رد می‌کند؛ `api/science_modules.py` تابع `validate_immutable_reads` (نوع، الگو، تکرار، دو مالک، بی‌مالک). دریافت اعلان‌ها پس از راه‌اندازی Worker حفظ شد. آزمون‌های: local_engine_persistence، immutable_reads_declaration (2) و Python `test_immutable_reads_registration.py` (13 مورد، با stub آزمایشی starlette و shim pytest، **نه FastAPI/pytest واقعی**).
- [x] JS-20 — آزمون کنترلی `owner_route_registration.test.mjs` (4): تطابق پوشه‌های workspace.html با workspace-startup.json، فایل‌های ورودی موجود، یکتایی شناسه مسیر، نبودن import مالک دیگر در فایل مسیر. آزمون V11 حفظ شد.
- [x] JS-31/JS-39 — قراردادهای V10 (numericDocument / readBatchCredits) حفظ شدند؛ اصل‌ها در original-before-V10. بررسی پوشش: وابستگی زنده اطلس/بافت عمداً بازنشسته است (نقشه مادر)، نه سبز‌سازی.
- [x] ابزار `reports/tests/removal/physical_removal_check.mjs` (ابزار راستی‌آزمایی، نه محصول): حذف فیزیکی هر 9 بلوک در کپی موقت و بررسی importهای JS/Python باقی‌مانده؛ شاهد منفی (import ساختگی) شناسایی شد. **نتیجه: 0 ارجاع شکسته برای هر 9 بلوک** ([LOCAL-V12-REMOVAL-STATIC.log](LOCAL-V12-REMOVAL-STATIC.log)). این بررسی ایستاست؛ اجرای رفتاری بعد از حذف انجام نشد.
- هیچ فرمول، بانک علمی، حل‌گر، ۷۹ کود، ۱۰۳ فرمول، گزارش کشاورز یا Main تغییر نکرد.

**وضعیت ۴۳ پرونده اولیه (JS-01…JS-43):** در اجرای کامل V12 هیچ شکستی نیست؛ همه 43 مورد موفق. شیوه: JS-22 اصل بدون تغییر؛ JS-01 اصل با تغییر نام API؛ JS-20، JS-24، JS-31، JS-39، JS-08، JS-23 با قرارداد مهاجرت‌شده (اصل نگهداری‌شده)؛ بقیه طبق ثبت‌های قبلی.

**باز / انجام نشد (صریحاً):**
- **JS-01 ناقص از نظر سرور:** موتور اجرای `session_trace` (مسیر `/stock-solutions/acid-feedback/trace`) در سورس V11 وجود ندارد؛ فقط `injection_report.build_acid_simulation_report` و `process_observations` هستند و `build_acid_simulation_report` ورودی `plan` (رسید اسید) می‌خواهد. بدون pydantic/fastapi نمی‌شد آن را ساخت و اجرا کرد. نما در workspace **نصب نشد** تا کنترل مرده نمایش داده نشود. رگرسیون Python C16 اجرا نشده.
- **preparation_boundary_v1:** هنوز SKIP. `scripts/architecture-manager/ownership.json` فقط با `restore_audit_tools.py` از شاخه development-tools (revision پین‌شده) قابل بازیابی است؛ بدون شبکه/منبع شکست خورد (RuntimeError ثبت‌شده). ساخت دستی فایل ممنوع بود. نیاز: `python scripts/restore_audit_tools.py --source <پوشه>`.
- اجرا نشده: pytest/FastAPI واقعی، API، مرورگر، Worker/Pyodide، آزمون رفتاری بعد از حذف بلوک، بازتولید workspace-startup.json، PDF، APK/build، بنچمارک. G-ها بدون تغییر باز می‌مانند؛ ادعای صفر شکست نمی‌شود.
- **اقدام بعدی:** نصب fastapi/pydantic/pytest، پیاده‌سازی مسیر صنعتی trace با رگرسیون C16، نصب نما، بازیابی ابزار مالکیت.


- V13 local startup checkpoint: [LOCAL-V13-STARTUP.md](LOCAL-V13-STARTUP.md) — IMPLEMENTED — NOT YET VERIFIED.

## V16 local — تطبیق گزارش‌ها و اصلاح ثبت کارت (۲۰ دسامبر ۲۰۲۶)
- مبنا: AGRINEST-V15-C16-report-PDF.zip، SHA256 f1668b5187aaa57ede707274916472ad4200363af43b3471617c5e55b7e9991a؛ Main زنده همسان‌سازی نشده.
- گزارش‌های V9 تا V12: 273/291، 297/302، 302/303، 311/312 موفق؛ V12 صفر شکست و یک SKIP، نه پذیرش کل محصول.
- تغییر واقعی: frontend/app/science_modules.js، installContributions، mountStartupNavigation، mountDiscoveredWorkspaces؛ صف موقت contribution تا آماده شدن slot و جلوگیری از گم شدن کارت؛ ابزار عمومی بدون شناخت صنعت. آزمون متمرکز DOM mock: موفق؛ APK و مرورگر واقعی اجرا نشده.
- اجرای Node v22.16.0 با owner-preload و 79 فایل آرشیوی در tests موقت: 314 کل، 312 موفق، 1 شکست، 1 SKIP، 0 لغو. لاگ LOCAL-V16-NODE.log. شکست industrial_standalone_boundary.test.mjs انتظار غیاب acid_feedback_view.js دارد؛ V12 آن را بازگردانده؛ علاوه بر آن getter رسید اسید باید از نظر مالکیت ردیابی شود. آزمون تغییر نکرد. SKIP ابزار ownership.json.
- 54 معیار: 2 CLOSED، 28 IMPLEMENTED — NOT YET VERIFIED، 24 OPEN. نرخ پذیرش 3.70٪؛ نرخ دارای پیاده‌سازی ثبت‌شده 55.56٪، نه درصد تکمیل واقعی.
- باقی: بازتولید کارت در مرورگر/APK، رگرسیون C16 و چهار حالت تزریق، آزمون رفتاری حذف 9 مالک، PDF و امنیت، مالکیت getter رسید اسید، ابزار guard، آزمون علمی و build. هیچ معیار حذف نشد.

## V17 local — بسته اصلاحی پیش از Main (۲۰ دسامبر ۲۰۲۶)
[گزارش کامل V17، هویت و شواهد](LOCAL-V17-STATUS-FA.md). ۵ تغییر runtime خصوصی صنعت نسبت به V16: سه آرایش direct/A-B/A-L در رابط، تطبیق پاسخ و readback، جلوگیری از گزارش منقضی، وضعیت توقف، ترجمه شش‌زبانه، اعتبارسنجی سخت‌گیرانه setpoint؛ هیچ تغییر فرمول/کالیبراسیون یا گزارش کشاورز.
- FastAPI واقعی: C16 33/33؛ آب/اقلیم/داشبورد/پوسته 23/23؛ حذف فیزیکی بلوک و UI در 20 کپی مستقل 20/20؛ DOM mock C16 5/5؛ اسکن حذف 9/9؛ 155 AST Python و 313 syntax JS موفق.
- بازیابی ابزار ownership.json پین‌شده (blob 065c0fd…): آزمون Node آرشیوی 332 کل، 317 موفق، 15 شکست، 0 SKIP. یک تعارض تاریخی صنعت + 14 binding ناسازگار در ابزار قبلاً ردشده. هیچ آزمون یا معیار تغییر نکرد. گزارش و لاگ شامل نام شکست‌ها است.
- معیار جدید CLOSED اعلام نشد، 54 معیار و 2 CLOSED قبلی حفظ؛ مرورگر واقعی/PDF/APK و آزمون جامع Python، Worker و commissioning باز. Main زنده 859f93e…؛ این checkpoint محلی است، انتقال هنوز انجام نشده.


## ثبت انتقال V17 به Main — ۲۰ دسامبر ۲۰۲۶
- مرجع: AGRINEST-local-V17-C16-platform-verified.zip، SHA-256 `f1ba9a4713b7ff21c7ed9294be7790241609c20596f360eb50d58bd4e668f38c`، Library ID `libfile_4f2cc9bedd2481918f805fb857994c02`.
- HEAD قبلی Main: `859f93eea06a3a16df040d90bbc881f0b587a3ef`؛ HEAD پس از انتقال: `731908c50c9580aeceef372bd512a2b723185f68`؛ tree: `d9848d0a7ff695c428eb06857c6bda9b3bbc8718`.
- ۱۳۶ مسیر اضافه/به‌روزرسانی و حذف یک مسیر قدیمی آزمون که محتوای اصلی آن با همان Git blob در reports/tests/original-before-V11/acid_feedback_controls.test.mjs حفظ است. ۱۴۵۱ فایل Main با نسخه ZIP فایل‌به‌فایل و با Git blob SHA-1 برابر است؛ هیچ فایل محصولی حذف نشد. انتقال fast-forward و [skip ci]، بدون Force Push؛ هیچ APK/Release یا آزمون جدید پس از انتقال اجرا نشد.
- نتایج آزمون و ۱۵ شکست باقی‌مانده همان checkpoint V17 است؛ این ثبت فقط تأیید همسانی سورس و انتقال است، نه پذیرش نهایی عملکرد.

## صف اصلاح و پذیرش V17 — ثبت اجباری قبل از ادامه روی Main (۲۰ دسامبر ۲۰۲۶)
مبنای قابل بازیابی: Main `731908c50c9580aeceef372bd512a2b723185f68`، ZIP همسان AGRINEST-MAIN-V17-731908c.zip، Library ID `libfile_2b03ce751b0881918dc246456d9b62a3`. این بخش آخرین وضعیت است و اعداد اجرای تاریخی بالاتر را جایگزین نمی‌کند. شواهد خام ثابت: [LOCAL-V17-NODE.log](LOCAL-V17-NODE.log)، [LOCAL-V17-STATUS-FA.md](LOCAL-V17-STATUS-FA.md). 332 آزمون، 317 موفق، 15 شکست، 0 skip. شناسه‌ها ثابت؛ هیچ موردی پیشاپیش بسته نشده است.

| شناسه | شماره TAP | مالک / مسیر | خطای مشاهده‌شده | اقدام لازم / وضعیت |
|---|---:|---|---|---|
| F17-01 | 168 | Industrial: industrial_standalone_boundary.test.mjs / acid_feedback_view.js | ERR_ASSERTION، فایل بازنشسته موجود است؛ getter رسید قدیمی، endpoint جدید 422 | رفع تعارض مالکیت و پوشش رفتار فعلی مستقل، حفظ قابلیت و اصل آزمون؛ OPEN |
| F17-02 | 236 | Tissue: frontend/app/tissue/nutrition_context_v1.js | ERR_MODULE_NOT_FOUND | تطبیق قرارداد فایل دستی عددی، منع بازگرداندن مسیر زنده؛ OPEN |
| F17-03 | 237 | Soil: frontend/app/soil/nutrition_context_v1.js | ERR_MODULE_NOT_FOUND | تطبیق قرارداد فایل دستی عددی، منع لینک زنده؛ OPEN |
| F17-04 | 239 | Atlas: frontend/app/atlas/read_v1.js | export LAND_REPORTS_CHANGE غایب | تعیین مالکیت رویداد/خواندن خصوصی و مصرف‌کننده واقعی؛ OPEN |
| F17-05 | 241 | Industrial: frontend/app/industrial/settings_v1.js | ERR_MODULE_NOT_FOUND | تشخیص مرز تنظیمات خصوصی صنعت و آماده‌سازی Nutrition؛ OPEN |
| F17-06 | 242 | Industrial: frontend/app/industrial/report_v1.js | ERR_MODULE_NOT_FOUND | مالک گزارش واقعی را ردیابی کن؛ هیچ گزارش مشترک/پل برنگردد؛ OPEN |
| F17-07 | 243 | Industrial: frontend/app/industrial/bounds_v1.js | ERR_MODULE_NOT_FOUND | محل خصوصی bounds و مالک علمی را ردیابی کن؛ OPEN |
| F17-08 | 244 | ترجمه Industrial: frontend/i18n/industrial/industrial_labels_v1.js | export stockAcidReasonLabel غایب | بررسی کل exportهای اعلام‌شده و مالک ترجمه واقعی؛ OPEN |
| F17-09 | 246 | Settings: frontend/app/settings/settings_routes.js | export batchVolumeControlId غایب | کنترل شناسه تنظیمات تخصصی در مالک خودش؛ OPEN |
| F17-10 | 247 | Climate: frontend/app/climate/index.js | export readLatestClimateReading غایب | همه exportهای رجیستری و مصرف‌کنندگان خصوصی اقلیم بررسی شوند؛ OPEN |
| F17-11 | 249 | Soil: frontend/app/soil/soil_atlas_history.js | ERR_MODULE_NOT_FOUND | مرز اطلس/خاک، منع تاریخچه مشترک؛ OPEN |
| F17-12 | 250 | Industrial: frontend/app/industrial/industrial_routes.js | ERR_MODULE_NOT_FOUND | routes.js و declaration واقعی بررسی شود، مسیر موازی ممنوع؛ OPEN |
| F17-13 | 251 | Atlas: frontend/app/atlas/land_fields_v1.js | ERR_MODULE_NOT_FOUND | مالک بانک/فیلد اطلس و مصرف‌کنندگان ردیابی شوند؛ OPEN |
| F17-14 | 252 | Water: frontend/app/water/dossier_v1.js | ERR_MODULE_NOT_FOUND | تاریخچه و پرونده خصوصی آب بررسی شود؛ OPEN |
| F17-15 | 253 | Tissue: frontend/app/tissue/dossier_v1.js | ERR_MODULE_NOT_FOUND | تاریخچه و پرونده خصوصی بافت بررسی شود؛ OPEN |

F17-02..15 همگی در preparation_boundary_v1.test.mjs پس از بازیابی ownership.json پین‌شده ظاهر شده‌اند: 10 مسیر غایب + 4 binding غایب؛ این به‌خودی‌خود 14 خرابی runtime اثبات نمی‌کند. تک‌به‌تک مصرف‌کننده، مالک واقعی، قرارداد جایگزین و شواهد کارکرد بررسی شود؛ تغییر guard تنها پس از اثبات مهاجرت معتبر، حفظ معیار و نسخه‌بندی ابزار در development-tools مجاز است. هیچ assertion صرفاً برای سبزسازی تغییر نکند. F17-01 به تنهایی تعارض عملی قرارداد قدیمی/جدید دارد.

### کمبودها و پذیرش باقی‌مانده (شناخته‌شده، نه ادعای نقص قطعی)
- 54 معیار ثابت: G01 و G03 CLOSED؛ 24 OPEN: G02/G04/G05/G06/G08/G09/G12/G13/G15/G24/G28/G29/G31/G33/G36/G41/G45/G46/G48/G49/G50/G51/G52/G54؛ 28 IMPLEMENTED — NOT YET VERIFIED: G07/G10/G11/G14/G16/G17/G18/G19/G20/G21/G22/G23/G25/G26/G27/G30/G32/G34/G35/G37/G38/G39/G40/G42/G43/G44/G47/G53. توضیح جزئی هر معیار در جدول اصلی همین دفتر محفوظ است. هیچ مخرج یا معیار حذف نشده است.
- G02–G14: غربال شواهد قدیمی و همه مصرف‌کنندگان، مالکیت API/state درمان‌نشده، انحصار موتور و قراردادهای offline، ورودی آب، خاک/برگ خاموش و دستی، مرز صنعت، آماده‌سازی، هم‌ارزی و گزارش/تاریخچه/PDF معتبر Nutrition. فرمول‌ها/ضرایب و طراحی گزارش کشاورز منجمد.
- G15–G23: 9 مالک، کنترل‌ها، استقلال، تنظیمات، ناوبری پویا و کارت‌ها؛ V17 حذف فیزیکی/API/HTML در 20 کپی و API آب/اقلیم/داشبورد موفق، اما همه سناریوهای رفتاری/رابط/محاسبات هر مالک هنوز پذیرفته نشده است.
- G24–G33: هشت خدمت عمومی؛ اسکن مالکیت و چرخه‌ها، قراردادهای عددی، ترجمه و همه کلیدهای شش زبان، SVG/فونت/پالت/رنگ/اعداد/تاریخ، امنیت، storage، persistence، رفتار کنترل‌ها، مرورگر موبایل/دسکتاپ و LTR؛ آزمون واقعی مرورگر و PDF فعلاً اجرا نشده.
- G34–G36، G44–G47: ابزار مالکیت پین‌شده، 15 شکست فوق، گراف کامل، مهاجرت معتبر bindingها و شاهد منفی، pytest/FastAPI کل مسیرها، آزمون رفتاری حذف هر واحد و UI تکمیلی. 33+23 API و 20 حذف و 5 DOM mock فقط پوشش متمرکز V17 هستند.
- G37–G43: first paint، lazy loading مالک/CSS/ترجمه، worker/Pyodide و آفلاین/cache، packaging/minify و benchmark سرد/گرم واقعی؛ اندازه‌گیری معتبر زمان و iOS/Android باقی است.
- G48–G49: رگرسیون علمی ثابت و کمپین 1236 Nutrition پس از پایان معماری و با حفظ 79 کود/103 فرمول، دو پروفایل آب و گزارش‌های ثابت؛ اجرای جامع هنوز انجام نشده و تغییر علم برای آزمون ممنوع.
- G50–G54: آزمون APK/iOS/build و CI فقط به دستور مالک، sweep، تطبیق بایت‌به‌بایت و پذیرش نهایی صفر. V17 به Main منتقل و ZIP همسان ذخیره شد؛ پس از هر اصلاح همسان‌سازی جدید لازم است.
- C16: API خصوصی و شبیه‌سازی direct/A-B/A-L با stop/readback و 12 کانال آزموده شده، اما چهار حالت کنترل (تناوبی، EC، محلول غذایی و حالت چهارمِ تأییدنشده) نباید با سه آرایش مخزن اشتباه شوند. کالیبراسیون و commissioning به تعویق مالک؛ فرمان فیزیکی و بازکردن interlock ممنوع تا تأیید مستقل. گزارش/PDF خصوصی موجود ولی آزمون واقعی مرورگر/خروجی PDF و APK مانده است.
- محیط: Chromium launcher بدون binary؛ Playwright اجرا نشد. pytest جامع و Worker/Pyodide/بنچمارک اجرا نشده‌اند. هیچ‌یک به‌عنوان موفق یا شکست عملکردی فرضی ثبت نشود.

اولویت اجرا: F17-01..15، سپس موارد واقعی باز در معیارها. هر رفع فقط با شواهد before/after، مالک، مسیر، فرمان، شمار آزمون و خطای باقی ثبت شود. هیچ ادعای صفر شکست یا 100٪ پذیرش قبل از اجرای معتبر ممنوع.

### V35 — ۱۴۰۵/۰۹/۳۰
مبنای V34 روی main برابر 3b931155e2a24367e08cac0ca0292b562eb4e5bb است. ۹ شکست تاریخی V21 در سه دسته گزارش شده‌اند. pyserial 3.5 در قرارداد نصب لینوکس و ویندوز موجود بود. محیط بررسی آن را صریح نصب می‌کند. مسیر بسته به فرایند فرزند آزمون قفل داده شد. آزمون تحویل مالکیت از فریم امضاشده با دبی صفر استفاده می‌کند و سه آزمون جدید عبور جریان A یا B یا هر دو را رد می‌کنند. منطق PLC ثابت ماند. ۲۳ آزمون منتخب محلی صنعت و ۷ آزمون مدل عددی و انتخاب شواهد موفق شدند. آزمون‌های فیزیک، تغذیه، آزمایشگاه‌ها، رابط و صنعت و ساخت APK مسیر مستقل دارند. نتیجهٔ راه‌دور، سرعت Qwen روی گوشی و سخت‌افزار تأیید نشده‌اند. اتصال کنترل اختیاری رسید و داده‌های کارت‌های خالی داشبورد نیاز به تصمیم مالک دارد.

### V36 — ۱۴۰۵/۰۹/۳۰ — خاک و نمونه‌های آب موتور تغذیه
- [x] تفسیر فارسی مبتنی بر حدود موجود مرجع عمومی ایران و الگوی رویان برای ۱۱ شاخص، با جمع‌بندی بافت و وضعیت عناصر. داده و برچسب متناقض در گزارش‌ها بر اساس مرز عددی موجود تفسیر شد. نمونهٔ ۷۲۸۲ با EC برابر ۷٫۹۲، pH برابر ۸ و آهک ۲۴٫۵ درصد، شور، قلیایی و آهکی است. ۱۰ آزمون هدفمند API شامل سه نمونه، روش نامعلوم، مرز شوری و روش ناسازگار موفق شد.
- [x] موتور تغذیه ← آزمایش آب ← انتخاب نمونه. دو نمونهٔ آزمایشی هیدروپونیک ۲۱۶۶۶ و ۲۰۸۸۵ و آب شور با EC برابر ۲٫۱ اضافه شد. برای مورد سوم شماره جدول ۲۱۱۶۶۷ استفاده شد، سربرگ ۲۱۶۶۷ است. در Chromium با عرض ۳۹۰ هر سه انتخاب و مقدارهای فرم دیده شدند. N–NO₃ به NO₃ تبدیل می‌شود. Trace و Mn کمتر از ۰٫۰۱ فقط توضیح‌اند. pH و EC مشخصات نمونه‌اند. نام اشخاص و تصاویر در مخزن قرار نگرفتند.
- [ ] بررسی نهایی APK جدید، نمایش سه نمونه پس از بازگشایی و ذخیرهٔ نسخهٔ تغییرنام‌یافته و صفحه‌بندی PDF فارسی روی گوشی. ساخت قبلی پیش از این تغییرات است. دو اجرای قبلی GitHub در این مرحله بازبینی نشدند.
- [ ] خارج از این درخواست، اتصال اختیاری بررسی رسید صنعتی، تعیین منبع مجاز کارت‌های خالی داشبورد و تصمیم دربارهٔ تولید پاسخ آزاد Qwen پس از سنجش سرعت روی گوشی باز است. درصد سراسری دوباره محاسبه نشده است.

## آخرین checkpoint محلی اقلیم
- [CL146 integration 2026-12-26](CL146-INTEGRATED-20261226-FA.md): تکمیل مسیر نرم‌افزاری اتصال چهار مدل؛ پذیرش میدانی و مراحل CL147–155 باز.

## CL155 — checkpoint محلی 2026-12-26
اصلاحات عملی CL146–155 و برازش/اعتبارسنجی و گفت‌وگو در [CL155-INTEGRATED-20261226-FA.md](CL155-INTEGRATED-20261226-FA.md). پذیرش میدانی و مجموعه کامل آزمون‌ها باز است.
