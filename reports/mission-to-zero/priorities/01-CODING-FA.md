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

اولویت اول: تکمیل واقعی برنامه و اصلاح سورس. ابتدا G18 و سپس مسیرهای ناقص سایر مالکان. بندهای آزمونی داخل معیارها به مرحله ۳ منتقل می‌شوند؛ صرف انتظار آزمون مجوز بازنویسی کد نیست.

### G05 — NUTRITION — موتور واحد علمی
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): SOURCE_REVIEW — ردیابی مسیرهای حل‌گر؛ فقط تکرار اثبات‌شده

NUTRITION — موتور واحد علمی | همه مسیرهای solver.py، priority_solver.py، solver_strategies/variants/selection/numeric/problem/result/review.py، sluijsmann.py، recommendation.py، solve_recipe_data، runtime_v1.py، Flexa، MPK Tools و fallbackها را ردیابی کن. فقط تکرار اثبات‌شده حذف شود؛ الگوریتم مکمل، فرمول، ضرایب، Trace، اسید، وزن‌دهی، ایمنی و خروجی منجمد.

شاهد ثبت‌شده: علم و بانک‌ها دست‌نخورده؛ اثبات هم‌ارزی/مسیرهای متعدد و بسته‌شدن تمام موارد لازم است.

### G06 — NUTRITION — مالکیت علمی و API
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): SOURCE_REVIEW — ممیزی ارجاعات API/state

NUTRITION — مالکیت علمی و API | همه محاسبات/حل‌گر/بانک‌ها/اعتبارسنجی/ذخیره و API خصوصی؛ هیچ فراخوانی خصوصی از بیرون و هیچ dependency معکوس، بین بلوک یا چرخه. تمام 28 ارجاع قبلی و ارجاعات واقعی جدید بررسی شوند.

شاهد ثبت‌شده: بخشی از API و state اصلاح شد؛ ممیزی متمرکز همه ارجاعات هنوز بسته نیست.

### G07 — NUTRITION — موارد دقیق تصویر Claude
وضعیت: IMPLEMENTED — NOT YET VERIFIED

NUTRITION — موارد دقیق تصویر Claude | nutrition-atlas-skin.css فقط نام گمراه‌کننده بوده؛ نام واقعی nutrition-scientific-skin.css. panel.js، combobox.js، response_fields.py، storage.js، gestures.js، download.js، element_lookup.js، api/ و data_contract را بر اساس مصرف‌کننده واقعی بررسی کن. خصوصی‌ها فقط Nutrition؛ primitive واقعاً عمومی در یکی از 8 خدمت مجاز، بدون state/علم تخصصی؛ کپی یا ابزار عمومی نهم ممنوع.

شاهد ثبت‌شده: V34: panel/combobox و CSS و omit_absent_result منتقل؛ primitiveهای واقعاً عمومی حفظ؛ نام CSS در Stage4 صحیح بود. بررسی تمام مصرف و خروجی‌ها باقی است.

### G08 — NUTRITION — تمام state و فرم‌ها
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): SOURCE_REVIEW — کنترل و state خصوصی

NUTRITION — تمام state و فرم‌ها | stateها، CustomEvent/window globals/storage، کنترل‌ها و گزینه‌های تغذیه: بستر، روش کشت، رشد، محصول، بانک‌ها، موجودی، قیمت، مقادیر ثابت، حل‌گر، عدم‌قطعیت/کیفیت، انتخاب دستی/خودکار، دیالوگ جستجو/تأیید/اسکرول و history خصوصی باشند.

شاهد ثبت‌شده: V34/V36 بخشی از مالکیت رابط؛ ارزیابی تمام state/کنترل‌ها و عملکرد لازم.

### G09 — NUTRITION — آب مستقل
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): SOURCE_REVIEW — اثبات نبود تماس زنده آب

NUTRITION — آب مستقل | تحلیل آب ورودی، RO، سهم عناصر، اسید و pH فقط Nutrition؛ Water Lab خودمختار، بدون API زنده یا پروفایل اجباری/ساختگی.

شاهد ثبت‌شده: هیچ پل جدید افزوده نشده؛ اثبات مسیر ورودی آب و غیاب تماس زنده لازم.

### G10 — NUTRITION — ورود خاک و برگ
وضعیت: IMPLEMENTED — NOT YET VERIFIED

NUTRITION — ورود خاک و برگ | فقط فایل JSON عددی نسخه‌دار، دو کلید مستقل هر دو خاموش پیش‌فرض، اعتبارسنجی علمی Nutrition، پیش‌نمایش موقت، بدون API زنده، تفسیر گزارش خام، apply/save خودکار؛ خاموش شدن هر کلید داده موقت خودش را پاک کند.

شاهد ثبت‌شده: V38 frontend/runtime/data_contract.js و soil_workspace.js، plant_tissue.js، batch_credit_contract.js: export شکسته اصلاح؛ آزمون مستقل UI/contract/حذف هنوز لازم.

### G11 — NUTRITION — استقلال صنعت
وضعیت: IMPLEMENTED — NOT YET VERIFIED

NUTRITION — استقلال صنعت | Industrial هیچ حل‌گر تغذیه یا بازخورد به Nutrition ندارد. آمادگی صنعتی صرفاً state محلی؛ هیچ پل جدید فعال نشود؛ انتقال فقط قرارداد عددی مستقل با اجازه جداگانه مالک و اقدام صریح، بدون زنده/خودکار.

شاهد ثبت‌شده: عدم ایجاد پل جدید در V43؛ ردیابی موجود و اثبات حذف‌پذیری لازم.؛ numeric-handoff خصوصی موجود؛ ارسال دستی نسخه و عدم وابستگی زنده نیازمند آزمون کامل.

### G12 — NUTRITION — آماده‌سازی و خطر
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): TEST_ONLY / SOURCE_REVIEW — کنترل مخازن و گزارش؛ علم ثابت

NUTRITION — آماده‌سازی و خطر | شیمی محلول، اسید/pH، سهم آب، A/B، 2 تا 12 مخزن، تزریق مستقیم، اختلاط، حلالیت/سازگاری، قیود علمی و ایمنی و Trace خصوصی و بدون تغییر خروجی؛ همه کنترل‌های معتبر حفظ شوند.

شاهد ثبت‌شده: فایل‌های علمی منجمد؛ مسیرهای کنترل و صحت گزارش/مخازن نیازمند آزمون.

### G13 — NUTRITION — گزارش کشاورز
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): SOURCE_REVIEW — منشأ gating گزارش؛ طراحی ثابت

NUTRITION — گزارش کشاورز | طراحی/ساختار/علم گزارش ثابت؛ هدف، حاصل، سهم آب، کمبود/بیشبود، مقدار کود، تخصیص مخازن، دستور و هشدار حفظ؛ کمبود/بیشبود به‌تنهایی گزارش معتبر را پنهان نکند؛ hard safety/validation و Trace محفوظ؛ عبارات تست را از گزارش واقعی تفکیک کن.

شاهد ثبت‌شده: فایل‌های گزارش از Stage4 بدون تغییر؛ شکست‌های archived farmer report و gating نیازمند بررسی منشأ، نه تغییر طراحی.

### G14 — NUTRITION — PDF و ذخیره
وضعیت: IMPLEMENTED — NOT YET VERIFIED

NUTRITION — PDF و ذخیره | تاریخچه، نسخه‌بندی، دانلود/اشتراک‌گذاری PDF و گزارش کشاورز، اعداد، متن ترجمه، مقدار ناموجود و صفر واقعی؛ فقط نقص نمایش/مالکیت/انتقال؛ گزارش معتبر حذف نشود.

شاهد ثبت‌شده: V43 solver_rendering.js نبود سهم pH را صفر مصنوعی نشان نمی‌دهد؛ اشتراک PDF Stage4 محفوظ؛ تست PDF/تاریخچه باقی.

### G15 — WATER — مالکیت آزمایشگاه آب
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): SOURCE_REVIEW — مالکیت آب و منشأ شکست تاریخی

WATER — مالکیت آزمایشگاه آب | علم/API/HTML/CSS/JS/ترجمه/گرافیک/گزارش/PDF/storage/history/controls خصوصی؛ مسیرهای مشابه/تداخل API و state/event/storage/dep تعیین تکلیف؛ هیچ داده زنده به تغذیه ارسال نشود.

شاهد ثبت‌شده: تغییرات Stage4 و V35/V41 متن و مسیر محفوظ؛ آزمون Water و شکست‌های water_lab_analytics و catalogs باز.

### G16 — SOIL — مالکیت آزمایشگاه خاک
وضعیت: IMPLEMENTED — NOT YET VERIFIED

SOIL — مالکیت آزمایشگاه خاک | soil/soil_consultation.py: محاسبه خاک و اعتبار نیتروژن در Soil؛ نگاشت مصرف فایل به Nutrition در Nutrition؛ علم/API/بانک/ریپورت/UI/storage مستقل و بدون Atlas/Nutrition؛ بررسی export عددی.

شاهد ثبت‌شده: V38 export JSON ساختاری اصلاح؛ soil_context، soil_lab_samples و تست حذف باز.

### G17 — TISSUE — مالکیت برگ/بافت
وضعیت: IMPLEMENTED — NOT YET VERIFIED

TISSUE — مالکیت برگ/بافت | محاسبه، بانک، API، گزارش، PDF، UI، ترجمه، گرافیک، تاریخچه و storage مستقل؛ تنها export فایل عددی دستی مجاز؛ هیچ dependency یا API تغذیه.

شاهد ثبت‌شده: V38 export JSON اصلاح؛ tissue_context و حذف فیزیکی و گزارش باقی.

### G18 — INDUSTRIAL — صنعت مستقل و ایمن
وضعیت: IMPLEMENTED — NOT YET VERIFIED

INDUSTRIAL — صنعت مستقل و ایمن | industrial/injection_feedback.py، injection_control.py، acid_report_view.js: تجهیزات/PLC/تزریق/مخزن، شیمی موجود فقط در مالک خودش؛ C1–C8، C14 توقف اضطراری و C16 کنترل اصلی محفوظ؛ هیچ فرمان واقعی بدون commissioning، هیچ بازخورد به Nutrition، هیچ حل‌گر تغذیه در صنعت.

شاهد ثبت‌شده: V35/V40 captions و تنظیمات به مالک؛ تست‌های industrial_routes/translation/equipment_profile/injection و C1–C16 باقی.؛ C16: API trace/rehearsal/numeric-handoff و PDF خصوصی در سورس موجود؛ اجرای سخت‌افزار، مرورگر و رگرسیون کامل باز.

### G19 — CLIMATE — اقلیم واقعی
وضعیت: IMPLEMENTED — NOT YET VERIFIED

CLIMATE — اقلیم واقعی | موتور اقلیم خصوصی، VPD، نقطه شبنم، نور و محاسبات بدون تغییر؛ مبدأ هر مقدار/اندازه‌گیری، عدم نمایش mock/default به عنوان واقعی، null≠0؛ گزارش و تنظیمات/تحلیل/ذخیره مستقل.

شاهد ثبت‌شده: V39/V43 تاریخ/ساعت و coverage مفقود اصلاح، migration DEMO در Stage4؛ بررسی همه منابع/محور و آزمایشات اقلیم باقی.

### G20 — ATLAS — اطلس مستقل و کاربردی
وضعیت: IMPLEMENTED — NOT YET VERIFIED

ATLAS — اطلس مستقل و کاربردی | Save، Map/Atlas، لایه ماهواره/رطوبت خاک/پوشش گیاهی، موقعیت، اسکرول فرم، کنترلر/API/storage/گرافیک و vendor خصوصی؛ geotiff/proj4 فقط زمان نیاز، بدون تغییر علم.

شاهد ثبت‌شده: V39 atlas_location_picker/raster_view/raster/terrain: وضعیت ذخیره، layer انتخابی، بارگذاری lazy؛ رفتار مرورگر و persistence باقی.

### G21 — DASHBOARD — داشبورد مستقل
وضعیت: IMPLEMENTED — NOT YET VERIFIED

DASHBOARD — داشبورد مستقل | کارت‌ها/مقصدها و گرافیک تخصصی از declaration مالک؛ کارت Water/Industrial موجود؛ بدون شناخت تاریخچه/API/state/کد خصوصی سایرین؛ غیاب بلوک بی‌اثر.

شاهد ثبت‌شده: V35/V36 owner templates برای tiles و navigation، status خصوصی؛ آزمون کارت/غیاب هر مالک باقی.؛ اصلاح صف contribution تا آماده شدن slot؛ آزمون متمرکز موفق؛ APK/مرورگر باز.

### G22 — SETTINGS — تنظیمات مستقل
وضعیت: IMPLEMENTED — NOT YET VERIFIED

SETTINGS — تنظیمات مستقل | ترجیحات عمومی خود Settings، کنترلر/API/ترجمه و تنظیمات تخصصی در مالک؛ بدون الزام Settings برای پیش‌فرض‌های عمومی یا API خصوصی سایر بلوک‌ها.

شاهد ثبت‌شده: V36/V40 headless display preferences، کارت‌ها و facts از owner declarations؛ آزمون حذف و کنترل‌ها باقی.

### G23 — SHELL — پوسته/CLI
وضعیت: IMPLEMENTED — NOT YET VERIFIED

SHELL — پوسته/CLI | فقط bootstrap، ناوبری، lifecycle، discovery، نمایش، پلتفرم؛ عدم عبور داده علمی، عدم static dispatch Nutrition/Industrial. frontend/app/main.js، science_modules.js، api/app.py، api/science_modules.py، src/horticalc/__main__.py (مسیر واقعی CLI؛ main.py قدیمی) و workspace_routes را ردیابی کن.

شاهد ثبت‌شده: Stage4 CLI manifest glob؛ V35/V36 dynamic workspace schema2 و lazy و V40 hooks؛ آزمون deep link و حذف لازم.؛ اصلاح science_modules.js؛ نگهداری contribution معوق و flush پس از mount؛ آزمون متمرکز موفق.

### G24 — PUBLIC — هشت خدمت
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): SOURCE_REVIEW — مصرف‌کنندگان و چرخه‌ها

PUBLIC — هشت خدمت | یک پوسته، 8 خدمت مستقل (امنیت، فونت، رنگ، زبان، گرافیک، ارتباط، واحد/اعداد، تاریخ) و 9 بلوک. storage.js/constants.js/workspace_help.js/element_lookup.js/api.js/panel.js/science_modules.js، units.py/paths.py/snapshot_identity.py/atomic_storage.py: primitive بدون داده مجاز؛ مالکیت مبهم/علم/ضرایب خصوصی ممنوع.

شاهد ثبت‌شده: panel منتقل؛ دیگر primitiveهای واقعی حفظ؛ همه مصرف‌کنندگان و ownership/cycle هنوز نیازمند بررسی.

### G25 — PUBLIC — قرارداد نسخه‌دار
وضعیت: IMPLEMENTED — NOT YET VERIFIED

PUBLIC — قرارداد نسخه‌دار | frontend/runtime/data_contract.js و قرارداد Python: اعتبارسنجی ساختاری و backward compatibility مرکزی، مدل/اعتبار علمی در مالک. element-batch-credit-v1 و نگاشت/اعتبار عناصر Nutrition خصوصی؛ بدون فعال‌سازی اتصال زنده.

شاهد ثبت‌شده: V38 numericDocument و بخش Python موجود؛ export schema قدیمی حفظ؛ تست نسخه/invalid/actual independent import باقی.

### G26 — PUBLIC — ترجمه شش زبان
وضعیت: IMPLEMENTED — NOT YET VERIFIED

PUBLIC — ترجمه شش زبان | FA/EN/DE/NL/ES/ZH بدون حذف کلید/متن؛ ثبت خصوصی i18n_register.js، مرکزی واژگان عمومی. waterField/tissue/home/science.soil/land/stock/crop_labels/catalogs/science_messages/extended_messages/interface_labels/structured_labels؛ حذف قدیمی فقط پس از اثبات بی‌مصرفی؛ همه عناوین و پیام‌ها بررسی.

شاهد ثبت‌شده: V35/V40/V42 owner catalogs، lazy existing split banks; شکست‌های nutrition/industrial/water/locale باید رفع شوند؛ فایل مشترک چندزبانه هنوز eager.

### G27 — PUBLIC — گرافیک
وضعیت: IMPLEMENTED — NOT YET VERIFIED

PUBLIC — گرافیک | گرافیک عمومی مرکزی؛ SVG تخصصی home-soil/home-climate/home-water-log/icon-fertilizer-bags/icon-solver و سایر ارجاعات در مالک، dashboard بدون private import؛ لوگو/دید تأییدشده محفوظ.

شاهد ثبت‌شده: V34 چهار icon ویژه به Nutrition منتقل؛ بررسی همه 28 ارجاع و SVG/کاربرد نهایی باقی.

### G28 — PUBLIC — پالت/فونت
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): SOURCE_REVIEW / TEST_ONLY — CSS باقی و PDF

PUBLIC — پالت/فونت | یک پالت و یک typography؛ --ag-soil/atlas/tissue/industrial/settings/climate و سایر هویت خصوصی در مالک؛ CSS با نام مالک صحیح و ظاهر ثابت؛ عدم پالت/فونت موازی.

شاهد ثبت‌شده: Stage4 بخشی از token خصوصی؛ V41 جهت CSS اصلاح؛ بررسی remaining CSS و تست PDF typography باز.

### G29 — PUBLIC — امنیت و persistence
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): SOURCE_REVIEW — منشأ شکست persistence و امنیت

PUBLIC — امنیت و persistence | مالکیت عمومی امنیت/ارتباط، snapshot/atomic I/O داده‌خنثی، API schema/routing، مسیرها و کلیدهای owner-specific، عدم تداخل localStorage/IndexedDB، requiresPersistence و no local API host leakage؛ بررسی /calculate و /solve و HTML sink به شواهد.

شاهد ثبت‌شده: V37 cache checksum، Stage4 durability؛ archived persistence test شکست دارد؛ security/storage بررسی واقعی لازم.

### G30 — UI — جهت و ظاهر
وضعیت: IMPLEMENTED — NOT YET VERIFIED

UI — جهت و ظاهر | همه زبان‌ها چیدمان ثابت LTR؛ فقط bidi متن فارسی، تغییر زبان نباید آیکون، ترتیب کارت/دکمه، Back/nav/scroll را معکوس کند؛ حفظ ظاهر و گزارش/PDF تأییدشده.

شاهد ثبت‌شده: V41 runtime.applyDocumentLocale، CSS و html dir=ltr، حذف قواعد mirroring. تست 6 زبان/عرض‌ها هنوز لازم.

### G31 — UI — ناوبری و عملکرد
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): TEST_ONLY / SOURCE_REVIEW — مرورگر و ناوبری

UI — ناوبری و عملکرد | تمام 9 بخش: Back اضافی، دکمه بی‌اثر، وضعیت loading/empty/error، placeholder، اسکرول فرم و صفحه، bottom bar، Safe Area Android/iOS، SVG logo، Deep Link و Back/ESC؛ بدون بازطراحی، Hiddify خارج محدوده.

شاهد ثبت‌شده: V35/V36 delegated nav و loading و V39/V41 اصلاحات مشخص؛ تست مرورگر کلی باز.

### G32 — UI — اعداد و مقادیر
وضعیت: IMPLEMENTED — NOT YET VERIFIED

UI — اعداد و مقادیر | همه 9 بلوک/نمودار/محورها/VPD legend/tooltip، درصد کود، تعداد کود/فرمول/مخزن، حجم، تاریخ/زمان، شمارنده و PDF از واحدها/اعداد/تاریخ عمومی؛ صفر واقعی محفوظ و مقدار غایب —؛ فرمول شیمی/عنصر/واحد/ID و raw machine data بدون تغییر.

شاهد ثبت‌شده: V36 formatLocalizedNumber؛ V39/V43 تاریخ، coverage و pH غایب؛ همه نمایشگرها و PDF باید کنترل شوند.

### G33 — UI — کنترل‌ها و پلتفرم‌ها
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): TEST_ONLY / SOURCE_REVIEW — کنترل و parity

UI — کنترل‌ها و پلتفرم‌ها | تغذیه همه موارد بخش خصوصی G08/G12 و calculate/report حفظ؛ دیالوگ کود جستجو/تأیید/اسکرول؛ قابلیت‌های Web/Desktop/Android/iOS مساوی، build/sign config در سورس معتبر؛ بدون خروجی ساخت در Main.

شاهد ثبت‌شده: کنترل‌ها حذف نشده؛ بررسی دکمه/پلتفرم و screen parity باز.

### G34 — GUARD — ابزار مالکیت دائمی
وضعیت: IMPLEMENTED — NOT YET VERIFIED

GUARD — ابزار مالکیت دائمی | فقط manager.py/run_auto.py/selftest.py/ownership.json/parse_frontend.cjs/repair_tokens.cjs/audit_nutrition_architecture.py/ui-coverage-audit/audit.py موجود در development-tools؛ قواعد dep معکوس، cycle، static reg، owner ناقص، پراکندگی، parallel engine، mixed chunk و shell/public↔private کامل شوند.

شاهد ثبت‌شده: V18: ابزار مستقل commit و pin با مهاجرت bindingها؛ 346 آزمون JS و 54 Python binding موفق؛ full manager graph/negative guard هنوز لازم.

### G36 — GUARD — نقشه و نظارت
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): DOC_ONLY / SOURCE_REVIEW — نقشه و pin/restore؛ اثر runtime بررسی شود

GUARD — نقشه و نظارت | یک نقشه مادر و 9 نقشه ثابت در reports با مالکیت واقعی همسو؛ قانون را برای توجیه نقص تضعیف نکن؛ tools خارج Main و گزارش/تست/fixture خارج Main؛ pin و نسخه guard با محصول هماهنگ.

شاهد ثبت‌شده: master و AGENTS V40/V41 به‌روز؛ 9 نقشه و pin/restore جدید و گزارش نهایی نیازمند به‌روزرسانی.

### G37 — PERF — نمایش اولیه
وضعیت: IMPLEMENTED — NOT YET VERIFIED

PERF — نمایش اولیه | هدف FIRST_SCREEN_VISIBLE_UNDER_3_SECONDS (فقط پس از اندازه‌گیری). shell/dashboard بدون انتظار Pyodide، NumPy، SciPy، PyYAML، micropip، cryptography، wheel install، product.zip extraction، IDBFS یا FastAPI؛ بعد از paint Python شروع، metadata ثابت/کش معتبر با داده واقعی جایگزین؛ loading صحیح.

شاهد ثبت‌شده: V35/V36 firstPaintPreview/showStartupSurfaces؛ V39 API bank lazy؛ تست زمان/حذف/dashboard metadata reconciliation باقی.

### G38 — PERF — HTML/CSS/controller lazy
وضعیت: IMPLEMENTED — NOT YET VERIFIED

PERF — HTML/CSS/controller lazy | frontend/app/main.js/science_modules.js mountDiscoveredWorkspaces/discoverWorkspaces: فقط shell و ضرورت home در آغاز، HTML/CSS/catalog/start هر بلوک اولین ورود، data-module-name/entry/services، deep link/Back/tab/card و غیاب مالک. CSS timeout و خطا نباید UI را خراب کند.

شاهد ثبت‌شده: V35/V36/V40/V42 owner schema2، lazy mount و stylesheet timeout؛ تست owner first navigation و fallback باقی.

### G39 — PERF — بسته‌های علمی
وضعیت: IMPLEMENTED — NOT YET VERIFIED

PERF — بسته‌های علمی | frontend/runtime/client.js/local_engine.js، api/science_modules.py: حفظ Worker و مستقیم iOS، تعویق ایمن NumPy/SciPy/wheels و بانک‌ها، نه نصب مجدد غیرضروری، no scientific change/no external host، requiresPersistence/IDBFS صحیح.

شاهد ثبت‌شده: V35 optional package declaration و V39 defer bank؛ broader wheels startup و native/iOS/cache durability آزمون نشده.

### G40 — PERF — آفلاین و کش
وضعیت: IMPLEMENTED — NOT YET VERIFIED

PERF — آفلاین و کش | frontend/offline-sw.js و مسیر واقعی src/horticalc/offline_service_worker.js، کش versioned product.zip/wheel/owner assets، بازاستفاده فقط هش صحیح، حذف resource بلااستفاده، آفلاین و scope مستقل محفوظ.

شاهد ثبت‌شده: V37 verified hash reuse در SW؛ builder تغییر محلی؛ باید pin/packaging هماهنگ و offline update/reopen آزمون شود.

### G41 — PERF — بسته بندی
وضعیت: OPEN
علت اولیه (نیازمند شاهد جاری): CODE_MISSING (گزارش‌شده) — بسته مستقل و minify ناقص

PERF — بسته بندی | زیرساخت موجود یا esbuild/Vite در صورت امکان بی‌وابستگی غیرمجاز: minification و بسته مستقل هر owner؛ هیچ mixed-private chunk؛ generated index/service worker/native assets Android/iOS/Desktop/Web همسان؛ vendor Atlas lazy.

شاهد ثبت‌شده: Atlas vendor lazy بخشی انجام؛ independent bundle/minify/source packaging/guard metafile هنوز کامل نیست.

### G42 — PERF — ترجمه lazy کامل
وضعیت: IMPLEMENTED — NOT YET VERIFIED

PERF — ترجمه lazy کامل | زبان جاری + fallback در صورت امکان؛ همه کلید/متن‌ها محفوظ؛ کاهش retranslate DOM و بارگذاری تخصصی در first entry؛ locale change اتمیک، عدم flip، offline language change.

شاهد ثبت‌شده: V42 per-language Nutrition/Industrial split bank lazy و async setLocale؛ سایر بانک‌های مشترک eager؛ failureهای locale/locale tests باید triage و اصلاح شوند.

### G43 — PERF — شاخص‌ها
وضعیت: IMPLEMENTED — NOT YET VERIFIED

PERF — شاخص‌ها | First Dashboard Paint, Shell Interactive, App Info Ready, Pyodide Ready, Engine Ready, Workspace Mount, Entry Loading, API Ready؛ اندازه‌گیری معتبر after changes، هدف 3s نه ادعای بی‌شواهد.

شاهد ثبت‌شده: performance.mark در main/science_modules/local_engine موجود؛ ارتباط worker/iOS و اندازه‌گیری واقعی باز.
