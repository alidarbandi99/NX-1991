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

مسیر چهار سند اجرایی: `reports/mission-to-zero/priorities/INDEX-FA.md`

---

# AGRINEST — قرارداد الزام‌آور تکمیل مأموریت (MISSION TO ZERO)
**فرمان مستقیم مالک — باید پیش از هر عمل خوانده شود.** مرجع محصول: hydrobuddyor2-maker/Ali، شاخه main. این سند دستور اجرایی است، نه گزارش توسعه و نه نقشه معماری دوم. تغییر یا حذف قوانین، شناسه‌ها، معیار پذیرش یا مخرج درصد برای توجیه کار ناقص ممنوع است؛ فقط مالک می‌تواند صراحتاً اصلاح کند.

مبنای تأییدشده ادامه کار: `AGRINEST-MAIN-FINAL-V43.zip`، کامیت `8718454d4653b4a16fab7f4dcc537ca079448445`، Library ID `libfile_5f53ea97d2c481918017a206c25cb568`، SHA-256 `ffa2ca4b4eece793e208a26c3c26fc9947142de5ba4d3e4cc3bf590120abbfb9`. فایل ارسالی Stage4 همین چت مبنای V43 بوده است. هر بار آخرین HEAD زنده را بگیر؛ V43 نقطه شروع تاریخی مجاز است، نه مجوز rollback کار معتبر جدید. نسخه‌های بعدی همسان Main جایگزین checkpoint تاریخی‌اند.

## پروتکل اجباری هر عامل
1. ابتدا AGENTS.md، نقشه مادر واحد، این دستور و [دفتر ثبت زنده وضعیت](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/mission-to-zero/STATUS-FA.md)، سپس نقشه‌های اختصاصی و شواهد مرتبط را بخوان. فایل‌های گزارش و تصویر مرجع را شواهد بدان، نه جایگزین سورس. اگر منبع قابل دسترس نیست دقیق اعلام کن.
2. **اجرایی؛ اصلاح در مالک واقعی، ترتیبی، بدون موتور موازی، بدون پراکندگی یا بازنویسی نامرتبط.** هیچ‌گاه به جای اصلاح نقص قابل اثبات گزارش تولید نکن. تا بسته‌شدن همه موارد ادامه بده، مگر توقف مالک یا محدودیت واقعی. هر بسته واقعی را محلی و برگشت‌پذیر ذخیره کن. یک checkpoint جدید به ازای تغییر واقعی؛ به دستور مستقیم مالک روی Main و Library همسان ذخیره کن.
3. اولویت فوری جدید مالک: رفع 43 شکست JavaScript V43، سپس Nutrition → Water → Soil → Tissue → Industrial → Climate → Atlas → Dashboard → Settings → خدمات عمومی و پوسته → UI → guard → راه‌اندازی → sweep → verification. نقص واقعی را در محل اصلاح کن و تست ناموفق را بعد از اصلاح اجرا کن. تست/معیار/داده را برای گرفتن نتیجه سبز تغییر نده. ابزارها و تست‌ها در شاخه‌های مجاز و checkout موقت، نه در محصول.
4. NUTRITION SCIENTIFIC ENGINE = FROZEN؛ PRESERVE SCIENTIFIC OUTPUTS, FARMER REPORT, APPROVED UI, ALL VALID RECORDS. یک پوسته، هشت خدمت و نه بلوک مستقل. استثنای محدود JSON دستی خاک/برگ مطابق نقشه مادر؛ Water Lab کاملاً مستقل، هیچ ارتباط تغذیه-صنعت فعال نشود. **چیدمان همه زبان‌ها همیشه LTR، فقط جهت خواندن متن فارسی و ترجمه/قالب نمایش تغییر کند؛ طراحی اسناد و PDF محفوظ.**
5. آزمون‌ها طبق اجازه اخیر مالک برای یافتن و رفع نقص مجازند؛ هیچ آزمون یا benchmark را به جای اصلاح واقعی یا ساختگی گزارش نکن. APK در پایان پس از رفع نقص‌ها و با دستور مالک؛ release/انتشار یا فرمان فیزیکی ممنوع بدون اجازه مستقل. CI خودکار build/release را ناخواسته فعال نکن. no force push. 
6. **تنها گزارش و دفتر وضعیت در reports**؛ ابزارهای دائم در development-tools؛ هیچ log/test/report/audit export در Main وارد نشود. این فایل به عنوان تنها دستور تکمیل با مجوز مستقیم مالک در Main، reports و Library یکسان نگهداری می‌شود. AGENTS به آن ارجاع الزامی دارد. نقشه مادر همان نقشه واحد باقی می‌ماند.
7. پس از هر اصلاح یا آزمون، در دفتر وضعیت گزارش کوتاه ثبت کن: ID | مالک | فایل | تابع | اصلاح واقعی | شواهد commit/hash/test | خطر باقی‌مانده | verification pending. وضعیت‌ها: OPEN، IMPLEMENTED — NOT YET VERIFIED، BLOCKED (علت مشخص)، CLOSED (شواهد کافی). هیچ نقص/تست شکست‌خورده بدون تعیین تکلیف حذف یا بسته اعلام نشود. برای محاسبه درصد **فقط** تعداد CLOSED / تعداد کل شناسه‌های ثابت. درصد اجرای تست جدا و نام‌گذاری‌شده؛ درصد حدسی ممنوع. وظیفه تکمیل نشده تا همه دروازه‌ها بسته و صفر نقص قابل اصلاح تأیید شده باقی بماند. اگر نقص تازه در محدوده پیدا شد زیر شناسه مربوط ثبت کن و تا رفع آن دروازه را باز نگه دار.
8. همه محدودیت‌های معماری/ایمنی AGENTS و نقشه مادر پابرجا هستند. سقف 10% رشد ZIP در این مرحله با دستور مالک هدف فرعی است و نباید مانع اصلاح ضروری باشد؛ اندازه دقیق را ثبت کن. هیچ داده معتبر یا طراحی تأییدشده قربانی کاهش حجم یا سرعت نشود.
9. گزارش نهایی فقط لینک نسخه معتبر، تأیید Main/Library و هش کامیت و تطبیق فایل‌ها، اصلاحات واقعی، موارد باقی با فایل/تابع، ریسک، تست‌های انجام‌شده و باقی‌مانده. گزارش در reports؛ به‌روزرسانی پیشرفت در همان دفتر نه سند موازی. **ZERO CONFIRMED UNREPAIRED DEFECTS.**
 
## فهرست ثابت دروازه‌های پذیرش (مخرج 54)
هر بند معیار بسته‌شدن است، نه یافته تأییدشده؛ اجرای جزئی به معنی بسته‌شدن نیست. تقدم با دستورات بالا و نقشه مادر است.

| ID | مالک و موضوع | معیار الزام‌آور |
|---|---|---|
| G01 | BASE — تطبیق مبنا | HEAD زنده، ZIP مجاز همین چت و هش هر مسیر؛ حفظ تغییرات جدید معتبر؛ نسخه‌های V25–V33 و Stage1–3 فقط سابقه. از V43 مجاز ادامه بده. |
| G02 | BASE — حفظ سابقه | تمام اصلاحات V26–V33 / Stage1–4 را با سورس فعلی و شواهد تطبیق بده: ثبت کارت، مسیر تنظیمات، API، قرارداد عددی، گزارش، PDF، کش، state، محلی‌سازی. موارد معتبر را تکرار یا حذف نکن. |
| G03 | BASE — انجماد علمی و بانک‌ها | هش فایل‌های علمی تغذیه، داده، فرمول، کود و طراحی گزارش با مبنا؛ 79 کود و 103 فرمول معتبر حفظ شوند. آزمایش رگرسیون جداگانه G48–G49. |
| G04 | BASE — منابع معماری و Claude | AGENTS، نقشه مادر، 9 نقشه مالک، تصویر مرجع معماری، همه گزارش‌های Claude و پرامپت‌های کاربر بررسی شوند. شواهد هر بند در reports؛ موارد دسترس‌ناپذیر مشخص شوند. |
| G05 | NUTRITION — موتور واحد علمی | همه مسیرهای solver.py، priority_solver.py، solver_strategies/variants/selection/numeric/problem/result/review.py، sluijsmann.py، recommendation.py، solve_recipe_data، runtime_v1.py، Flexa، MPK Tools و fallbackها را ردیابی کن. فقط تکرار اثبات‌شده حذف شود؛ الگوریتم مکمل، فرمول، ضرایب، Trace، اسید، وزن‌دهی، ایمنی و خروجی منجمد. |
| G06 | NUTRITION — مالکیت علمی و API | همه محاسبات/حل‌گر/بانک‌ها/اعتبارسنجی/ذخیره و API خصوصی؛ هیچ فراخوانی خصوصی از بیرون و هیچ dependency معکوس، بین بلوک یا چرخه. تمام 28 ارجاع قبلی و ارجاعات واقعی جدید بررسی شوند. |
| G07 | NUTRITION — موارد دقیق تصویر Claude | nutrition-atlas-skin.css فقط نام گمراه‌کننده بوده؛ نام واقعی nutrition-scientific-skin.css. panel.js، combobox.js، response_fields.py، storage.js، gestures.js، download.js، element_lookup.js، api/ و data_contract را بر اساس مصرف‌کننده واقعی بررسی کن. خصوصی‌ها فقط Nutrition؛ primitive واقعاً عمومی در یکی از 8 خدمت مجاز، بدون state/علم تخصصی؛ کپی یا ابزار عمومی نهم ممنوع. |
| G08 | NUTRITION — تمام state و فرم‌ها | stateها، CustomEvent/window globals/storage، کنترل‌ها و گزینه‌های تغذیه: بستر، روش کشت، رشد، محصول، بانک‌ها، موجودی، قیمت، مقادیر ثابت، حل‌گر، عدم‌قطعیت/کیفیت، انتخاب دستی/خودکار، دیالوگ جستجو/تأیید/اسکرول و history خصوصی باشند. |
| G09 | NUTRITION — آب مستقل | تحلیل آب ورودی، RO، سهم عناصر، اسید و pH فقط Nutrition؛ Water Lab خودمختار، بدون API زنده یا پروفایل اجباری/ساختگی. |
| G10 | NUTRITION — ورود خاک و برگ | فقط فایل JSON عددی نسخه‌دار، دو کلید مستقل هر دو خاموش پیش‌فرض، اعتبارسنجی علمی Nutrition، پیش‌نمایش موقت، بدون API زنده، تفسیر گزارش خام، apply/save خودکار؛ خاموش شدن هر کلید داده موقت خودش را پاک کند. |
| G11 | NUTRITION — استقلال صنعت | Industrial هیچ حل‌گر تغذیه یا بازخورد به Nutrition ندارد. آمادگی صنعتی صرفاً state محلی؛ هیچ پل جدید فعال نشود؛ انتقال فقط قرارداد عددی مستقل با اجازه جداگانه مالک و اقدام صریح، بدون زنده/خودکار. |
| G12 | NUTRITION — آماده‌سازی و خطر | شیمی محلول، اسید/pH، سهم آب، A/B، 2 تا 12 مخزن، تزریق مستقیم، اختلاط، حلالیت/سازگاری، قیود علمی و ایمنی و Trace خصوصی و بدون تغییر خروجی؛ همه کنترل‌های معتبر حفظ شوند. |
| G13 | NUTRITION — گزارش کشاورز | طراحی/ساختار/علم گزارش ثابت؛ هدف، حاصل، سهم آب، کمبود/بیشبود، مقدار کود، تخصیص مخازن، دستور و هشدار حفظ؛ کمبود/بیشبود به‌تنهایی گزارش معتبر را پنهان نکند؛ hard safety/validation و Trace محفوظ؛ عبارات تست را از گزارش واقعی تفکیک کن. |
| G14 | NUTRITION — PDF و ذخیره | تاریخچه، نسخه‌بندی، دانلود/اشتراک‌گذاری PDF و گزارش کشاورز، اعداد، متن ترجمه، مقدار ناموجود و صفر واقعی؛ فقط نقص نمایش/مالکیت/انتقال؛ گزارش معتبر حذف نشود. |
| G15 | WATER — مالکیت آزمایشگاه آب | علم/API/HTML/CSS/JS/ترجمه/گرافیک/گزارش/PDF/storage/history/controls خصوصی؛ مسیرهای مشابه/تداخل API و state/event/storage/dep تعیین تکلیف؛ هیچ داده زنده به تغذیه ارسال نشود. |
| G16 | SOIL — مالکیت آزمایشگاه خاک | soil/soil_consultation.py: محاسبه خاک و اعتبار نیتروژن در Soil؛ نگاشت مصرف فایل به Nutrition در Nutrition؛ علم/API/بانک/ریپورت/UI/storage مستقل و بدون Atlas/Nutrition؛ بررسی export عددی. |
| G17 | TISSUE — مالکیت برگ/بافت | محاسبه، بانک، API، گزارش، PDF، UI، ترجمه، گرافیک، تاریخچه و storage مستقل؛ تنها export فایل عددی دستی مجاز؛ هیچ dependency یا API تغذیه. |
| G18 | INDUSTRIAL — صنعت مستقل و ایمن | industrial/injection_feedback.py، injection_control.py، acid_report_view.js: تجهیزات/PLC/تزریق/مخزن، شیمی موجود فقط در مالک خودش؛ C1–C8، C14 توقف اضطراری و C16 کنترل اصلی محفوظ؛ هیچ فرمان واقعی بدون commissioning، هیچ بازخورد به Nutrition، هیچ حل‌گر تغذیه در صنعت. |
| G19 | CLIMATE — اقلیم واقعی | موتور اقلیم خصوصی، VPD، نقطه شبنم، نور و محاسبات بدون تغییر؛ مبدأ هر مقدار/اندازه‌گیری، عدم نمایش mock/default به عنوان واقعی، null≠0؛ گزارش و تنظیمات/تحلیل/ذخیره مستقل. |
| G20 | ATLAS — اطلس مستقل و کاربردی | Save، Map/Atlas، لایه ماهواره/رطوبت خاک/پوشش گیاهی، موقعیت، اسکرول فرم، کنترلر/API/storage/گرافیک و vendor خصوصی؛ geotiff/proj4 فقط زمان نیاز، بدون تغییر علم. |
| G21 | DASHBOARD — داشبورد مستقل | کارت‌ها/مقصدها و گرافیک تخصصی از declaration مالک؛ کارت Water/Industrial موجود؛ بدون شناخت تاریخچه/API/state/کد خصوصی سایرین؛ غیاب بلوک بی‌اثر. |
| G22 | SETTINGS — تنظیمات مستقل | ترجیحات عمومی خود Settings، کنترلر/API/ترجمه و تنظیمات تخصصی در مالک؛ بدون الزام Settings برای پیش‌فرض‌های عمومی یا API خصوصی سایر بلوک‌ها. |
| G23 | SHELL — پوسته/CLI | فقط bootstrap، ناوبری، lifecycle، discovery، نمایش، پلتفرم؛ عدم عبور داده علمی، عدم static dispatch Nutrition/Industrial. frontend/app/main.js، science_modules.js، api/app.py، api/science_modules.py، src/horticalc/__main__.py (مسیر واقعی CLI؛ main.py قدیمی) و workspace_routes را ردیابی کن. |
| G24 | PUBLIC — هشت خدمت | یک پوسته، 8 خدمت مستقل (امنیت، فونت، رنگ، زبان، گرافیک، ارتباط، واحد/اعداد، تاریخ) و 9 بلوک. storage.js/constants.js/workspace_help.js/element_lookup.js/api.js/panel.js/science_modules.js، units.py/paths.py/snapshot_identity.py/atomic_storage.py: primitive بدون داده مجاز؛ مالکیت مبهم/علم/ضرایب خصوصی ممنوع. |
| G25 | PUBLIC — قرارداد نسخه‌دار | frontend/runtime/data_contract.js و قرارداد Python: اعتبارسنجی ساختاری و backward compatibility مرکزی، مدل/اعتبار علمی در مالک. element-batch-credit-v1 و نگاشت/اعتبار عناصر Nutrition خصوصی؛ بدون فعال‌سازی اتصال زنده. |
| G26 | PUBLIC — ترجمه شش زبان | FA/EN/DE/NL/ES/ZH بدون حذف کلید/متن؛ ثبت خصوصی i18n_register.js، مرکزی واژگان عمومی. waterField/tissue/home/science.soil/land/stock/crop_labels/catalogs/science_messages/extended_messages/interface_labels/structured_labels؛ حذف قدیمی فقط پس از اثبات بی‌مصرفی؛ همه عناوین و پیام‌ها بررسی. |
| G27 | PUBLIC — گرافیک | گرافیک عمومی مرکزی؛ SVG تخصصی home-soil/home-climate/home-water-log/icon-fertilizer-bags/icon-solver و سایر ارجاعات در مالک، dashboard بدون private import؛ لوگو/دید تأییدشده محفوظ. |
| G28 | PUBLIC — پالت/فونت | یک پالت و یک typography؛ --ag-soil/atlas/tissue/industrial/settings/climate و سایر هویت خصوصی در مالک؛ CSS با نام مالک صحیح و ظاهر ثابت؛ عدم پالت/فونت موازی. |
| G29 | PUBLIC — امنیت و persistence | مالکیت عمومی امنیت/ارتباط، snapshot/atomic I/O داده‌خنثی، API schema/routing، مسیرها و کلیدهای owner-specific، عدم تداخل localStorage/IndexedDB، requiresPersistence و no local API host leakage؛ بررسی /calculate و /solve و HTML sink به شواهد. |
| G30 | UI — جهت و ظاهر | همه زبان‌ها چیدمان ثابت LTR؛ فقط bidi متن فارسی، تغییر زبان نباید آیکون، ترتیب کارت/دکمه، Back/nav/scroll را معکوس کند؛ حفظ ظاهر و گزارش/PDF تأییدشده. |
| G31 | UI — ناوبری و عملکرد | تمام 9 بخش: Back اضافی، دکمه بی‌اثر، وضعیت loading/empty/error، placeholder، اسکرول فرم و صفحه، bottom bar، Safe Area Android/iOS، SVG logo، Deep Link و Back/ESC؛ بدون بازطراحی، Hiddify خارج محدوده. |
| G32 | UI — اعداد و مقادیر | همه 9 بلوک/نمودار/محورها/VPD legend/tooltip، درصد کود، تعداد کود/فرمول/مخزن، حجم، تاریخ/زمان، شمارنده و PDF از واحدها/اعداد/تاریخ عمومی؛ صفر واقعی محفوظ و مقدار غایب —؛ فرمول شیمی/عنصر/واحد/ID و raw machine data بدون تغییر. |
| G33 | UI — کنترل‌ها و پلتفرم‌ها | تغذیه همه موارد بخش خصوصی G08/G12 و calculate/report حفظ؛ دیالوگ کود جستجو/تأیید/اسکرول؛ قابلیت‌های Web/Desktop/Android/iOS مساوی، build/sign config در سورس معتبر؛ بدون خروجی ساخت در Main. |
| G34 | GUARD — ابزار مالکیت دائمی | فقط manager.py/run_auto.py/selftest.py/ownership.json/parse_frontend.cjs/repair_tokens.cjs/audit_nutrition_architecture.py/ui-coverage-audit/audit.py موجود در development-tools؛ قواعد dep معکوس، cycle، static reg، owner ناقص، پراکندگی، parallel engine، mixed chunk و shell/public↔private کامل شوند. |
| G35 | GUARD — آزمون حذف ماژول‌ها | آماده و اجرا در مرحله اعتبارسنجی: حذف فیزیکی هر 9 بلوک جدا، حذف 8 با باقی Nutrition، حذف هر 9. API/HTML/owner discovery و build/runtime باقی‌ها سالم، شامل حذف frontend جداگانه؛ هر شکست اصلاح در مالک. |
| G36 | GUARD — نقشه و نظارت | یک نقشه مادر و 9 نقشه ثابت در reports با مالکیت واقعی همسو؛ قانون را برای توجیه نقص تضعیف نکن؛ tools خارج Main و گزارش/تست/fixture خارج Main؛ pin و نسخه guard با محصول هماهنگ. |
| G37 | PERF — نمایش اولیه | هدف FIRST_SCREEN_VISIBLE_UNDER_3_SECONDS (فقط پس از اندازه‌گیری). shell/dashboard بدون انتظار Pyodide، NumPy، SciPy، PyYAML، micropip، cryptography، wheel install، product.zip extraction، IDBFS یا FastAPI؛ بعد از paint Python شروع، metadata ثابت/کش معتبر با داده واقعی جایگزین؛ loading صحیح. |
| G38 | PERF — HTML/CSS/controller lazy | frontend/app/main.js/science_modules.js mountDiscoveredWorkspaces/discoverWorkspaces: فقط shell و ضرورت home در آغاز، HTML/CSS/catalog/start هر بلوک اولین ورود، data-module-name/entry/services، deep link/Back/tab/card و غیاب مالک. CSS timeout و خطا نباید UI را خراب کند. |
| G39 | PERF — بسته‌های علمی | frontend/runtime/client.js/local_engine.js، api/science_modules.py: حفظ Worker و مستقیم iOS، تعویق ایمن NumPy/SciPy/wheels و بانک‌ها، نه نصب مجدد غیرضروری، no scientific change/no external host، requiresPersistence/IDBFS صحیح. |
| G40 | PERF — آفلاین و کش | frontend/offline-sw.js و مسیر واقعی src/horticalc/offline_service_worker.js، کش versioned product.zip/wheel/owner assets، بازاستفاده فقط هش صحیح، حذف resource بلااستفاده، آفلاین و scope مستقل محفوظ. |
| G41 | PERF — بسته بندی | زیرساخت موجود یا esbuild/Vite در صورت امکان بی‌وابستگی غیرمجاز: minification و بسته مستقل هر owner؛ هیچ mixed-private chunk؛ generated index/service worker/native assets Android/iOS/Desktop/Web همسان؛ vendor Atlas lazy. |
| G42 | PERF — ترجمه lazy کامل | زبان جاری + fallback در صورت امکان؛ همه کلید/متن‌ها محفوظ؛ کاهش retranslate DOM و بارگذاری تخصصی در first entry؛ locale change اتمیک، عدم flip، offline language change. |
| G43 | PERF — شاخص‌ها | First Dashboard Paint, Shell Interactive, App Info Ready, Pyodide Ready, Engine Ready, Workspace Mount, Entry Loading, API Ready؛ اندازه‌گیری معتبر after changes، هدف 3s نه ادعای بی‌شواهد. |
| G44 | VERIFY — 43 شکست آزمون JS | اولویت فوری مالک: همه 43 شکست V43 از log reports را تفکیک کن؛ هر نقص واقعی در owner رفع، تست archived بدون تغییر معیار و داده اجرا؛ fixture/harness/مسیر تاریخی را فقط در checkout موقت بازیابی کن؛ برای مسیر بازنشسته تست معادل همان قرارداد و شواهد نگه دار، نه بازگرداندن dependency ممنوع یا تساهل. هیچ شکست بی‌علت/نادیده/false-green. |
| G45 | VERIFY — گراف معماری | ممیزی واقعی تمام import مستقیم/غیرمستقیم/معکوس/چرخه، package mixed، static registry خصوصی، window/event/storage، مالکیت API/CSS/HTML/JS/Python؛ اثبات حذف و guard بدون تغییر قانون. |
| G46 | VERIFY — Python و API | آزمون Python و JavaScript آرشیو، API routes، schema، status/validations، persistence؛ restore fixtures و runner از reports/development-tools فقط checkout موقت؛ بدون تغییر assertion برای سبز شدن. |
| G47 | VERIFY — UI و ترجمه | آزمون واقعی browser، تمام دکمه‌ها/ناوبری، 6 زبان و LTR ثابت، کیبورد/touch/RTL طبیعی متن، اندازه‌ها/موبایل، اسکرول/Safe Area، PDF واقعی و دانلود/اشتراک‌گذاری، تاریخچه و persistence. |
| G48 | VERIFY — رگرسیون علمی ثابت | حداقل 10 فرمول ثابت و تمام بانک‌های معتبر با stage baseline، مقایسه هدف/خروجی و قیود/N-form/Trace/pH/stock/delivery؛ ممنوعیت تغییر الگوریتم علمی برای عبور؛ هر اختلاف به مالک. |
| G49 | VERIFY — کمپین علمی | 200 سناریوی مستقل معتبر با مرزهای ورودی/ایمنی و گزارش؛ اگر مالک 1000 مورد درخواست کرد بر اساس موارد واقعی اجرا/گزارش کن، نه جمع تعداد syntax با آزمون‌ها؛ صفر اجرای علمی بدون شواهد. |
| G50 | VERIFY — ساخت و APK | پس از رفع واقعی شکست‌ها، تست platform روی Main snapshot؛ Android APK و iOS ساخت معتبر با مجوز مالک؛ فقط Android workflow مجاز برای APK در صورت اجازه، release/publish/physical activation ممنوع مگر اجازه جداگانه؛ بررسی artifact واقعی و امضا. |
| G51 | VERIFY — Benchmark و CI نهایی | Benchmark واقعی راه‌اندازی روی دستگاه/پلتفرم مرجع با ثبت شاخص‌ها؛ CI نهایی test-only و no accidental release؛ اگر workflow موجود فقط build/release هست، از archived runner در checkout موقت استفاده کن و محدودیت را اعلام کن. |
| G52 | FINAL — Sweep و مالکیت نهایی | بررسی متمرکز آخرین سورس پس از اصلاحات؛ هر نقص واقعی با Issue ID / Owner / File / Function / Actual Change / Remaining Risk / Verification Pending در reports؛ هیچ پرونده‌ای بدون شواهد بسته نشود. |
| G53 | FINAL — همسانی و حفظ کار | پس از هر بسته واقعی checkpoint محلی قابل برگشت؛ پس از اجازه مالک archive جدید و Main با fast-forward و skip ci مگر دستور جداگانه، ZIP integrity و SHA هر فایل 100%، تغییرات جدید معتبر حفظ؛ Library بازخوانی. اندازه قبل/بعد ثبت، سقف 10% فعلاً معیار بازدارنده نیست. گزارش بیرون Main. |
| G54 | FINAL — پذیرش صفر | تمام G01..G54 باید شواهد کافی داشته و CLOSED شوند؛ صفر نقص تأییدشده باقی؛ درصد فقط بر اساس شمارش شناسه ثابت، نه حدس یا pass rate. کوئی آزمایش/ریلیز بدون مجوز؛ اگر دسترسی محدود شد، checkpoint و blocker و ادامه دستور مشخص. |


## الحاقیه اجرایی اجباری V47 — زیرمجموعه G01..G54، بدون تغییر مخرج
تمام موارد زیر OPEN تا اصلاح واقعی و راستی‌آزمایی؛ موارد پیاده‌شده فقط IMPLEMENTED — NOT YET VERIFIED. در این بسته فقط syntax، static path و ZIP integrity؛ آزمون عملکردی و build با مجوز بعدی. هیچ ابزار، تست یا گزارش توسعه در main.
- نام هر بلوک در کارت، هدر و نوار پایین از registration مالک؛ API خصوصی Python در اولین route بارگذاری شود، کشف پویا و بسته اجرایی حفظ شوند؛ نقص مسیر فیزیکی api در PyInstaller رفع شود.
- مصرف پویا و ثبت مالک را پیش از حذف industrial_receipt_view.js، acid_report_view.js، industrial_visuals.js، injection_feedback.py، injection_report.py، industrial_runner.py، launcher.py، workspace_sync.py و fertilizer_migration.py بررسی کن؛ قابلیت مصوب را از ثبت مالک وصل کن؛ C1–C8، C14، C16 محفوظ.
- همه innerHTML خصوصاً tissue_mobile.js، soil_mobile.js، settings_overview.js از نظر داده کاربر و import بررسی و sink ناامن اصلاح شود.
- climate/chrome-owned.css حدود 35–54 و dashboard/chrome-owned.css: انتخابگر #mobileSharedHeader و #mobileAppNavigation ممنوع؛ extension عمومی فقط با تأیید مالک. dashboard-ios.css حدود 18–21 و dashboard-android.css و dashboard-ios.css حدود 2–4: نشت کنترل‌ها و --mobile-action-target به سایر بلوک‌ها رفع شود.
- تمام hex و فونت و تایپوگرافی و ترجمه شش‌زبانه ممیزی شوند؛ climate/chrome-owned.css، water/accent-owned.css، nutrition/accent-owned.css، soil/accent-owned.css اولویت. رنگ تکراری به توکن مرکزی؛ رنگ علمی و ظاهر ثابت، استثنا با تأیید مالک. nutrition/accent-owned.css حدود 37 و همه :root های خصوصی به workspace مالک محدود شوند.
- CSS های domain هم‌نام به‌خودی‌خود نقص نیستند؛ scope و cascade واقعی بررسی شود. tissue-atlas-skin.css و water-atlas-skin.css به نام مالک تغییر یابند و همه ارجاعات اصلاح شوند. report-layout.css، report-visuals.css، detail-report.css از نظر هم‌پوشانی واقعی بررسی شوند.
- G41: بسته minified مستقل هر مالک، بدون mixed-private chunk، حفظ تحمل شکست 10s؛ dashboard/workspace.html، science_modules.js و main.js مسیر رندر اولیه؛ اندازه‌گیری بعدی، نه ادعای سرعت. Atlas geotiff/proj4 lazy حفظ شود.
- nutrilab-launcher.svg و nutrilab-launcher-legacy.svg: مصرف واقعی بررسی؛ حذف/انتقال/بهینه‌سازی هنر مصوب فقط با تأیید مالک.
- .stylelintrc.json و lint:css پوشش هر نه بلوک؛ guard مالکیت، توکن، hex تکراری و selector خارجی در development-tools؛ eslint.config.js مسیر frontend/app/atlas/vendor را اصلاح کند.
- داشبورد و هشت خدمت عمومی، ترجمه، فونت، رنگ و تایپوگرافی ممیزی جامع؛ فقط نقص مستند فایل/خط به تکلیف اجباری تبدیل شود؛ ادعای ردشده و آزمون منسوخ موجب احیای وابستگی نشود.
- 79 کود، 103 فرمول، حل‌گر، گزارش کشاورز و لوگوی مصوب محفوظ. اندازه ZIP قبل/بعد هر بسته؛ رشد بیش از 10٪ مانع پذیرش این بسته (جایگزین قید متعارض G53). موارد نیازمند تأیید جدا؛ گزارش Issue | File:line | Change | Remaining risk | Verification pending در reports. همسانی Main و Library با snapshot معتبر، بدون force push.

## قانون ثبت وضعیت داخل همین فایل — دستور مستقیم مالک (۱۹ دسامبر ۲۰۲۶)
هر عاملی که کاری از این فایل انجام می‌دهد، **در همان لحظه** باید ردیف همان کار را در جدول پایین ببندد: وضعیت، تاریخ و فایل‌های تغییرکرده را همین‌جا بنویسد. ردیف بسته‌نشده یعنی کار انجام نشده است. هیچ عاملی نباید کاری را که در جدول «انجام‌شده» است دوباره انجام دهد. هیچ بندی از متن بالا حذف یا تغییر نمی‌کند؛ فقط این جدول به‌روز می‌شود. وضعیت‌ها همان وضعیت‌های بند ۷ هستند (OPEN، IMPLEMENTED — NOT YET VERIFIED، BLOCKED، CLOSED). مخرج ۵۴ دروازه تغییر نمی‌کند.

### جدول وضعیت الحاقیه V47

| بند الحاقیه V47 | وضعیت | فایل‌های تغییرکرده | توضیح |
|---|---|---|---|
| انتخابگر #mobileSharedHeader و #mobileAppNavigation در climate/chrome-owned.css | IMPLEMENTED — NOT YET VERIFIED (انجام شد، ۲۰۲۶-۱۲-۱۹) | climate/chrome-owned.css، styles/mobile-shell.css | اقلیم فقط متغیرهای --ag-chrome-* را در محدوده خود تعریف می‌کند؛ پوسته آن‌ها را می‌خواند. تأیید مالک برای این extension عمومی لازم است. |
| نشت --mobile-action-target و کنترل‌ها در dashboard-ios/android.css | IMPLEMENTED — NOT YET VERIFIED (انجام شد، ۲۰۲۶-۱۲-۱۹) | dashboard/dashboard-ios.css، dashboard-android.css، styles/mobile-shell.css | به .nutrilab-dashboard محدود شد؛ قاعده زوم iOS به پوسته منتقل شد. |
| :root خصوصی بلوک‌ها (nutrition/accent-owned.css و بقیه) | IMPLEMENTED — NOT YET VERIFIED (انجام شد، ۲۰۲۶-۱۲-۱۹) | nutrition، tissue، soil، atlas accent-owned.css، climate/chrome-owned.css | محدود به workspace مالک؛ مصرف‌کننده بیرونی پیدا نشد. |
| تغییر نام tissue-atlas-skin.css و water-atlas-skin.css | IMPLEMENTED — NOT YET VERIFIED (انجام شد، ۲۰۲۶-۱۲-۱۹) | tissue/، water/ و workspace.html هر دو | نام جدید: tissue-scientific-skin.css و water-scientific-skin.css؛ ارجاعات اصلاح شد. |
| مسیر vendor در eslint.config.js | IMPLEMENTED — NOT YET VERIFIED (انجام شد، ۲۰۲۶-۱۲-۱۹) | eslint.config.js | frontend/app/atlas/vendor/** |
| .stylelintrc.json و lint:css پوشش هر نه بلوک | IMPLEMENTED — NOT YET VERIFIED (انجام شد، ۲۰۲۶-۱۲-۱۹) | package.json | glob همه CSS بلوک‌ها؛ .stylelintrc.json دست نخورد. |
| innerHTML در tissue_mobile.js، soil_mobile.js، settings_overview.js | CLOSED (بررسی شد، ۲۰۲۶-۱۲-۱۹) | بدون تغییر | فقط ثابت‌ها و متن ترجمه؛ داده کاربر در settings_overview escape می‌شود. |
| اسکن import مستقیم بین بلوک‌ها (JS و Python) | CLOSED (بررسی شد، ۲۰۲۶-۱۲-۱۹) | بدون تغییر | مورد خلافی پیدا نشد. |
| ممیزی کامل hex، فونت و ترجمه شش‌زبانه | OPEN (ممیزی ایستا، ChatGPT، ۲۰۲۶-۱۲-۱۹) | CSS نه مالک و بانک‌های frontend/i18n | پس از اصلاح swatch، هیچ hex مستقیم در مقدار declaration CSS مالک پیدا نشد؛ font-family فقط توکن یا inherit؛ پوشش ۴۲۳۹ کلید انگلیسی در هر شش زبان با ثبت مالکان کامل؛ آزمون UI/PDF، فونت SVG و متن پویا باز. |
| accent-owned.css آب و soil/water رنگ تکراری به توکن مرکزی | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | frontend/styles/agrinest-palette.css، water/accent-owned.css، soil/accent-owned.css، nutrition/accent-owned.css، climate/chrome-owned.css | ۵۱ مقدار hex دقیق به swatch مرکزی منتقل شد؛ alias تخصصی در مالک؛ تطبیق مقدار ایستا، آزمون مرورگر باز. |
| بسته minified مستقل هر مالک (G41) | BLOCKED (ممیزی ChatGPT، ۲۰۲۶-۱۲-۱۹) | — | ابزار build pin‌شده فایل frontend را بدون minification کپی می‌کند؛ minifier مجاز در lockfile یا محیط یافت نشد. انتخاب/تأیید ابزار و اجرای build باقی است؛ بسته‌های مالک اکنون جدا هستند، ولی minification ادعا نمی‌شود. |
| nutrilab-launcher.svg و legacy | CLOSED (بررسی مصرف ایستا، ChatGPT، ۲۰۲۶-۱۲-۱۹) | بدون تغییر | هر دو artwork در build_offline_web.py نسخه pin‌شده برای خروجی launcher اندروید مصرف می‌شوند؛ حذف یا بهینه‌سازی انجام نشد؛ هر تغییر هنری نیازمند تأیید مالک است. |
| guard مالکیت، توکن و hex تکراری در development-tools | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | checkpoint محلی development-tools/scripts/architecture-manager/manager.py و ownership.json؛ frontend/styles/agrinest-palette.css | کنترل selector ممنوع پوسته، :root بدون scope، hex تکراری مرکزی و مالکیت API/ترجمه‌های خصوصی؛ دو alias سفید به swatch موجود وصل شد؛ هیچ معیار قبلی حذف نشد؛ آزمون guard و sync/pin باز. |
| تست حذف فیزیکی بلوک‌ها، تست مرورگر، APK | OPEN | — | انجام نشده. |
| G28 — محدوده باقی‌مانده توکن theme حل‌گر | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | frontend/app/nutrition/accent-owned.css | از scope سراسری app-body به شش mode ثبت‌شده خود تغذیه محدود شد؛ rail در solver/calculator/stocks/water/editor نیز حفظ شده؛ نمودار و علم دست‌نخورده. |
| G23/G38/G41 — کشف بسته API مستقل از فایل فیزیکی | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | api/science_modules.py | کشف با importer و pkgutil، بدون فرض وجود __init__.py روی دیسک یا فهرست ثابت مالک؛ صحت مسیر ایستا؛ ساخت PyInstaller و lazy API کامل همچنان باز. |
| G23/G38 — جداسازی ثبت سبک API از بارگذاری خصوصی هر مالک | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | api/science_modules.py، api/app.py، api/*/__init__.py، api/*/routes.py، api/nutrition/schema_routes.py | ۹ اعلان سبک، ۸۴ route موجود تحت prefix مالک؛ کنترل نشست و origin قبل از بارگذاری؛ OpenAPI کامل در درخواست صریح؛ AST توابع endpoint بدون تغییر؛ SDK/HTTP/PyInstaller و حذف فیزیکی نیازمند راستی‌آزمایی مجاز. |
| G38 — توقف بارگیری HTML و retry امن قبل از ثبت کنترلر | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | frontend/app/science_modules.js، frontend/app/main.js | deadline ده‌ثانیه‌ای HTML و manifest؛ زمان انتظار CSS از اتصال واقعی؛ خطای پیش از ثبت controller قابل تلاش مجدد؛ جلوگیری از اجرای دوباره register پس از شروع آن. syntax بررسی شد، مرورگر باز. |
| G41 — hidden import بسته API در PyInstaller | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | ابزار خارج سورس محصول: development-tools/scripts/packaging/horticalc.spec (checkpoint محلی) | spec pin‌شده فاقد جمع‌آوری API پویا بود؛ collect_submodules برای هر مالک نصب‌شده و namespace api اضافه شد؛ syntax درست؛ pin جدید، sync شاخه ابزار و build فقط پس از دستور مالک. |
| G23/G28 — ناوبری دسکتاپ داشبورد از registration مالک | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | dashboard/home.html، dashboard/workspace.html، workspace.html هشت مالک دیگر، frontend/workspace-startup.json | هفت لینک خصوصی‌نام به اعلان مالک منتقل شد؛ لینک Water از اعلان همان آزمایشگاه؛ ترتیب و ظاهر دکمه‌های قبلی ثابت؛ manifest بازتولید و تطبیق ایستا ثبت شد؛ آزمون مرورگر باز. |
| G28 — رنگ مستقیم SVG در مالکان Atlas/Water/Dashboard | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | frontend/styles/agrinest-palette.css، atlas/workspace.html، water/workspace.html، dashboard/home.html و workspace.html، manifest | ۶۴ مقدار fill/stroke/stop-color در چهار فایل به توکن دقیق مرکزی؛ برابری تمام markup پس از resolve رنگ ثابت شد؛ هنر launcher و SVG عمومی untouched؛ بررسی بصری و SVG عمومی در مرحله بعد. |
| G23/G38/G46 — حفاظت ثبت تو در توی API | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | api/science_modules.py، api/app.py | کنترل پوشش prefix روی routerهای تو در تو FastAPI؛ فرمت ناشناخته fail-closed؛ lock ثبت یکتا؛ جایگاه mount استاتیک کنترل شد؛ syntax و تطبیق ایستا؛ آزمون HTTP هنوز باز. |

| ممیزی مصرف فایل‌های مشکوک G13/G19/G44 | OPEN (ممیزی ایستا، ChatGPT، ۲۰۲۶-۱۲-۱۹) | بدون تغییر | industrial_runner.py از cli_entry.json و launcher.py از pyproject و spec مصرف می‌شوند؛ حفظ شدند. برای industrial_receipt_view.js، acid_report_view.js، industrial_visuals.js، injection_feedback.py، injection_report.py، workspace_sync.py و fertilizer_migration.py مصرف runtime در اسکن ایستا پیدا نشد؛ حذف یا احیای قابلیت C1–C8/C14/C16 بدون تعیین تکلیف مالک انجام نشد. |
| G40 — پیشگیری از ناسازگاری کش اعلان مالک و runtime | IMPLEMENTED — NOT YET VERIFIED (ChatGPT، ۲۰۲۶-۱۲-۱۹) | api/app.py | workspace-startup.json و /runtime/ به سیاست no-cache فعلی assetهای Desktop اضافه شدند تا نسخه قدیمی اعلان و transport با HTML/API جدید مخلوط نشود؛ SW آفلاین و قرارداد علمی تغییر نکرد؛ آزمون HTTP باز. |
| ممیزی scope فایل‌های domain/report-layout/report-visuals/detail-report | OPEN (بررسی ایستا، ChatGPT، ۲۰۲۶-۱۲-۱۹) | بدون تغییر | در CSS خصوصی انتخابگر دقیق یکسان بین دو مالک یا ID متعلق به HTML مالک دیگر یافت نشد؛ report-layout پنج مالک با PrintableSheet اختصاصی و visuals/detail با scope مالک؛ ارجاعات HTML موجودند. آزمون cascade/print مرورگر باز؛ گزارش کشاورز تغییر نکرد. |
| G52/G53 — بررسی ایستای بسته همگام‌سازی Main | OPEN (ChatGPT، ۲۰۲۶-۱۲-۱۹) | جدول قرارداد | AST هر ۱۵۳ فایل Python و syntax تمام JS غیر vendor بدون خطا؛ ۲۴۱ فایل src/data/recipes با ZIP مبنا بایت‌به‌بایت یکسان؛ اختلاف Main بررسی شد و اصلاحات کلاد حفظ شدند. پذیرش عملکردی و همسانی نهایی آرشیو/HEAD جداگانه بررسی می‌شود. |

### جدول اصلاحات V11 — Claude، ۲۰۲۶-۱۲-۱۹ (مبنا: AGRINEST-local-V10.zip)
تیک ✅ یعنی اصلاح انجام و با آزمون Node ثبت شد؛ ☐ یعنی انجام نشده. شواهد: `reports/mission-to-zero/LOCAL-V11-BEFORE.log` و `LOCAL-V11-NODE.log`، گزارش کامل در `STATUS-FA.md` بخش V11. تغییری در فرمول، بانک علمی، حل‌گر یا گزارش کشاورز داده نشد.

| تیک | شناسه | وضعیت | فایل‌های تغییرکرده | توضیح |
|---|---|---|---|---|
| ✅ | JS-24 فهرست خواندنی‌های ثابت موتور محلی | IMPLEMENTED — NOT YET VERIFIED (آزمون Node سبز؛ Python/مرورگر اجرا نشد) | api/nutrition/__init__.py، api/settings/__init__.py، api/science_modules.py، frontend/runtime/local_engine.js | هر مالک مسیرهای ثابت خود را با IMMUTABLE_READS اعلام می‌کند؛ ثبت‌کننده مالکیت را اعتبارسنجی می‌کند؛ موتور محلی بعد از راه‌اندازی آن‌ها را می‌خواند. پوسته فقط /health و /schema/units را می‌شناسد؛ فهرست سخت‌کد مالکان نیست. |
| ✅ | JS-20 industrial_routes | IMPLEMENTED — NOT YET VERIFIED | tests/archived-suite/industrial/tests/frontend/industrial_routes.test.mjs | آزمون به قرارداد فعلی منتقل شد: مقصدهای تنظیمات از اعلان workspace.html مالک صنعت خوانده می‌شود و همه به ریشه industrial می‌رسند. اصل آزمون در reports/tests/original-before-V11. |
| ✅ | JS-01 acid_feedback_controls | CLOSED — بازنشسته طبق دستور مالک (بدون احیای ماژول قدیمی) | آزمون بازنشسته؛ جایگزین: industrial_standalone_boundary.test.mjs | acid_feedback_view.js از planStocks و رسید اسید تغذیه استفاده می‌کرد؛ پل تغذیه به صنعت ممنوع است. منطق C16 در Python صنعت (injection_feedback/injection_acid_review/injection_control) سر جاست. |
| ✅ | JS-22 injection_draft_storage | CLOSED — بازنشسته طبق دستور مالک | آزمون بازنشسته؛ جایگزین: industrial_standalone_boundary.test.mjs | injection_draft_storage.js همراه فضای کاری قدیمی حذف شده؛ فضای صنعت اکنون فقط تجهیزات و مانیتور فقط‌خواندنی است. |
| ✅ | preparation_boundary_v1 (خارج از ۴۳ ردیف) | IMPLEMENTED — NOT YET VERIFIED | tests/archived-suite/shared-platform/tests/frontend/preparation_boundary_v1.test.mjs | خواندن بالای فایل ownership.json (شاخه development-tools) باعث کرش کل فایل می‌شد؛ اکنون بدون فایل، یک آزمون صریحاً SKIP با دلیل ثبت می‌شود و دو آزمون دیگر اجرا می‌شوند. اجرای کامل نیازمند python scripts/restore_audit_tools.py با شبکه است. |
| ☐ | تست حذف فیزیکی بلوک‌ها، مرورگر، Python/pytest، APK | OPEN | — | اجرا نشد؛ pytest و fastapi در این محیط نبود و شبکه خاموش است. |

نتیجه آزمون Node این بسته: ۳۰۳ آزمون، ۳۰۲ موفق، ۰ ناموفق، ۱ رد شده (SKIP، preparation_boundary_v1)؛ قبل از اصلاح ۳۰۲ آزمون، ۲۹۷ موفق، ۵ ناموفق.

## فرمان جدید مالک — ۱۹ دسامبر ۲۰۲۶: گزارش‌دهی اجباری و نسخه دانلودی
این فرمان در موارد تعارض بر ممنوعیت قبلی حضور گزارش در Main و منع گزارش‌نویسی روزمره مقدم است. پوشه `reports/` در ریشه Main نسخه دانلودی گزارشات است؛ شاخه reports نیز حفظ شود. هیچ گزارش یا آزمون وارد runtime، موتور علمی یا بسته اجرایی نشود. هر عامل قبل از کار، AGENTS، سند مأموریت، reports/mission-to-zero/STATUS-FA.md و گزارش زنده شاخه reports را بخواند و اختلاف نسخه را تعیین کند. پس از هر بسته و پیش از تحویل یا توقف، حتی در صورت شکست یا محدودیت، در همین پوشه reports گزارش واقعی ثبت کند و شاخه reports را نیز همگام کند؛ ثبت گزارش شرط پذیرش کار است. گزارش شامل تاریخ، HEAD دقیق سورس آزموده‌شده، مالک، فایل/تابع، تغییر واقعی، فرمان و محیط آزمون، تعداد کل/موفق/ناموفق/لغو/ردشده، نام و خطای هر شکست، شواهد خام، نتایج علمی و اختلاف با مبنا، موارد اجرا نشده، موانع و اقدام بعدی باشد. آزمون ایستا از عملکردی جدا شود؛ بدون شواهد هیچ ادعای موفقیت یا درصد قطعی نکنید. هر آزمون و شکست و اصلاح علمی/فنی ثبت شود؛ تاریخچه پاک یا بازنویسی نشود. STATUS-FA.md باید آخرین checkpoint و پیوند شواهد را نشان دهد؛ گزارش قدیمی V46 برای V48 معتبر نیست. گزارش‌های کشاورز و فرمول‌ها دست‌نخورده بمانند. بدون force push، بدون اجرای CI یا build ناخواسته. این دستور به همه عامل‌ها و هر نه مالک اعمال می‌شود.


## ثبت V12 (۱۹ دسامبر ۲۰۲۶)
جزئیات کامل، لاگ‌ها و موارد باز در reports/mission-to-zero/STATUS-FA.md بخش V12. خلاصه: 312 آزمون Node، 311 موفق، 0 ناموفق، 1 SKIP (preparation_boundary_v1، ابزار ownership.json در دسترس نبود). موتور سرور C16 و اجرای Python/API/مرورگر/Worker باز است.

## V16 local — تطبیق گزارش‌ها و اصلاح ثبت کارت (۲۰ دسامبر ۲۰۲۶)
- مبنا: AGRINEST-V15-C16-report-PDF.zip، SHA256 f1668b5187aaa57ede707274916472ad4200363af43b3471617c5e55b7e9991a؛ Main زنده همسان‌سازی نشده.
- گزارش‌های V9 تا V12: 273/291، 297/302، 302/303، 311/312 موفق؛ V12 صفر شکست و یک SKIP، نه پذیرش کل محصول.
- تغییر واقعی: frontend/app/science_modules.js، installContributions، mountStartupNavigation، mountDiscoveredWorkspaces؛ صف موقت contribution تا آماده شدن slot و جلوگیری از گم شدن کارت؛ ابزار عمومی بدون شناخت صنعت. آزمون متمرکز DOM mock: موفق؛ APK و مرورگر واقعی اجرا نشده.
- اجرای Node v22.16.0 با owner-preload و 79 فایل آرشیوی در tests موقت: 314 کل، 312 موفق، 1 شکست، 1 SKIP، 0 لغو. لاگ LOCAL-V16-NODE.log. شکست industrial_standalone_boundary.test.mjs انتظار غیاب acid_feedback_view.js دارد؛ V12 آن را بازگردانده؛ علاوه بر آن getter رسید اسید باید از نظر مالکیت ردیابی شود. آزمون تغییر نکرد. SKIP ابزار ownership.json.
- 54 معیار: 2 CLOSED، 28 IMPLEMENTED — NOT YET VERIFIED، 24 OPEN. نرخ پذیرش 3.70٪؛ نرخ دارای پیاده‌سازی ثبت‌شده 55.56٪، نه درصد تکمیل واقعی.
- باقی: بازتولید کارت در مرورگر/APK، رگرسیون C16 و چهار حالت تزریق، آزمون رفتاری حذف 9 مالک، PDF و امنیت، مالکیت getter رسید اسید، ابزار guard، آزمون علمی و build. هیچ معیار حذف نشد.

دستور ادامه: ابتدا G21/G23 در مرورگر و APK، سپس G44 با حفظ معیار استقلال و قابلیت C16؛ همه 54 معیار ثابت و دفتر وضعیت مرجع پذیرش باقی بمانند.

## V17 local — ثبت ادامه اصلاحات (۲۰ دسامبر ۲۰۲۶)
جزئیات و شواهد: `reports/mission-to-zero/LOCAL-V17-STATUS-FA.md` و آخرین checkpoint دفتر `STATUS-FA.md`. پنج تغییر مالک صنعتی و سه آرایش دستی آزمون تزریق، صحت شواهد/گزارش و توقف، شش زبان؛ FastAPI C16: 33/33، API سه مالک و خدمات عمومی: 23/23، حذف فیزیکی/API/HTML: 20/20، DOM mock صنعت: 5/5. ابزار پین‌شده بازیابی شد: Node آرشیوی 317/332، 15 شکست (1 تعارض تاریخی C16 و 14 public bindings قدیمی)، بدون SKIP. معیارها و آزمون‌ها تغییر نکردند. اولویت ادامه: تعیین تکلیف واقعی این 15 شکست، مرورگر/PDF/Worker، سپس بقیه Gها؛ هیچ فرمول یا کالیبراسیون تغییر نکند. Main هنوز به‌روزرسانی نشده.

## دستور تکمیلی V17 — صف شکست‌ها و کمبودهای ثبت‌شده
مبنای ادامه از Main `731908c50c9580aeceef372bd512a2b723185f68`، و ZIP همسان تازه Library است. در `reports/mission-to-zero/STATUS-FA.md` بخش «صف اصلاح و پذیرش V17» موارد F17-01 تا F17-15 با خطای واقعی، مالک، مسیر، و اقدام لازم ثبت شدند؛ فهرست 24 معیار OPEN و 28 معیار IMPLEMENTED — NOT YET VERIFIED نیز همان‌جا محفوظ است. اولویت الزام‌آور: رفع واقعی 15 شکست، تفکیک خطای ابزار تاریخی از نقص runtime، اثبات مهاجرت معتبر قرارداد و اجرای کامل آزمون بدون تضعیف assert؛ سپس تمام موارد پذیرش باز. 54 معیار ثابت، علم/کالیبراسیون و گزارش کشاورز محفوظ؛ فرمان واقعی دستگاه و CI/Build/APK بدون دستور مستقل ممنوع. وضعیت هر شناسه در ledger با شواهد before/after ثبت شود.


## وضعیت اجباری V18 — مبنای ادامه، نه پرامپت قدیمی
- منبع اصلی: Main کد `2cc8c8a7a19786d3e450a18c30c025e5a472d124`، ابزار مستقل `737f9147271dd848041bd9b4f39d25d20b62ad61`؛ دفتر جاری `reports/mission-to-zero/STATUS-FA.md` در Main و reports همسان؛ شواهد 61 عنوان تاریخی در `LOCAL-V18-HISTORICAL-JS-RECONCILIATION.md`.
- **انجام‌شده و آزموده:** [x] F17-01..15 تعیین‌تکلیف؛ [x] 43 شکست اولیه JS/61 عنوان تاریخی تطبیق؛ [x] 346/346 JavaScript بدون skip؛ [x] API خصوصی C16 33/33، API سه مالک و خدمات 23/23؛ [x] حذف مستقل 20/20؛ [x] 54 binding Python؛ [x] بسته API تاریخی 64/64 و دستورهای تولیدکنندگان 255/255.
- **باقی:** [ ] چهار خطای collection Python و مهاجرت تست منسوخ مستقل؛ [ ] رفع و اجرای دوباره 28 شکست بسته مسیرها، سپس تمام موارد failure queue اجرای گسترده میانی (484 شکست و 263 error شامل collection؛ شمار نهایی بعد از اجرای مجدد تعیین شود)؛ [ ] G45 graph/negative guard؛ [ ] G47 UI و PDF واقعی و زبان؛ [ ] G48/G49 علم ثابت و کمپین 1236 فقط طبق دستور مالک، بدون دستکاری فرمول/ضرایب؛ [ ] G37–43 performance واقعی/Worker/offline؛ [ ] تمام 24 معیار OPEN و 27 معیار پیاده‌شده بدون پذیرش طبق فهرست ثابت.
- **دروازه‌ها:** CLOSED = G01/G03/G44 (3/54، 5.56٪)؛ OPEN = G02/G04/G05/G06/G08/G09/G12/G13/G15/G24/G28/G29/G31/G33/G36/G41/G45/G46/G48/G49/G50/G51/G52/G54 (24/54، 44.44٪)؛ IMPLEMENTED — NOT YET VERIFIED = G07/G10/G11/G14/G16/G17/G18/G19/G20/G21/G22/G23/G25/G26/G27/G30/G32/G34/G35/G37/G38/G39/G40/G42/G43/G47/G53 (27/54، 50٪). هیچ معیار علمی یا فنی حذف نشود.

- منع مطلق: افزودن پل خصوصی، تغییر علم برای پاس شدن تست، بازکردن interlock، حذف تاریخچه، CI/APK/build بدون دستور مستقل. درصد قطعی فقط شمار معیار؛ 51/54 معیار پذیرش نهایی ندارند.


## دستور مالک V19 — پذیرش عملی نرم‌افزار و بسته اصلاحی (۲۰ دسامبر ۲۰۲۶)
**حاکم بر عبارت‌های قدیمی‌تر:** شرط پذیرش یک موتور، کارکرد معتبر نرم‌افزار و آزمون کد است. کالیبراسیون، COA، آزمایش تجربی، تحقیق دانشگاهی یا صحت پیش‌بینی فراتر از قرارداد موجود به‌عنوان کار باز/مانع پذیرش نرم‌افزار ممنوع است. G48 و G49 فقط رگرسیون محاسبات و سناریوهای ورودی/خروجی نرم‌افزار بر داده و الگوریتم موجود هستند؛ هر اصلاح فرمول، ضریب یا هدف بدون مجوز مستقل ممنوع. حفاظت، خطای واقعی، مقدار نامعلوم و interlock حفظ شود؛ پذیرش نرم‌افزار اجازه تزریق فیزیکی نیست. سبز = آزمون واقعی کد موفق، نه وعده؛ رنگ‌های هویتی ماژول‌ها وضعیت پذیرش نیستند. 54 شناسه ثابت و سوابق تاریخی محفوظ.
- [x] 28 شکست بسته Python: 358/358، صفر شکست؛ مهاجرت شش فایل آزمون و نسخه‌پشتیبان اصیل.
- [x] اصلاح اصلی مسیر راه‌اندازی موبایل: پوسته تعاملی مستقل از بارگذاری dashboard/API، آزمون DOM واقعی کد با تعلیق عمدی: 132ms؛ چهار آزمون نگهبان. نتیجه روی گوشی هنوز ثبت نشده.
- [x] بررسی کارت صنعت در صفحه بخش‌ها: 8 کارت، صنعت دقیقاً یک‌بار قبل/بعد از mount، 6 زبان.
- [x] پالت مرکزی حرفه‌ای؛ 8 هویت مستقل، نسبت خوانایی و حفاظت رنگ هشدار/چاپ آزموده شدند.
- [x] Node: 352/352 موفق، صفر failure/skip/cancel.
- [ ] G46: تعیین تکلیف 4 collection تاریخی و سایر موارد واقعی اجرای گسترده Python؛ عدد جاری فقط پس از اجرای تازه.
- [ ] G37–43/G47: عملکرد واقعی موبایل، بارگذاری و نمایش صحیح، API/Worker/offline، PDF و کنترل‌ها.
- [ ] G50: **ساخت APK اندروید به دستور صریح مالک مجاز است**، فقط workflow Android، بدون Release یا انتشار و بدون فعال‌سازی فیزیکی.
- [ ] G48/G49: آزمون نرم‌افزاری ورودی/خروجی و عدم رگرسیون موجود، بدون کار علمی/کالیبراسیون.
- سایر دروازه‌ها مطابق ledger جاری. هیچ آزمون یا شکست بی‌سند حذف نشود.
