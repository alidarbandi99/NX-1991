# AGRINEST NutriLab — نقشه مادر واحد و الزام‌آور

## ۱. قانون مطلق مالک: مالکیت خصوصی و عدم پراکندگی
معماری محصول Modular Monolith است: یک پوسته اصلی، هشت خدمت عمومی مستقل و نه بلوک مستقل. هر بلوک صددرصد مالک خصوصی تمام علم، محاسبات، API، schema، HTML/CSS/JS، کنترلر، اعتبارسنجی، داده، state، ذخیره تخصصی، تاریخچه، بازیابی، گزارش، PDF، چاپ و مدیریت خروجی خود است. هیچ وابستگی، import، callback، state یا جریان داده میان بلوک‌ها مجاز نیست. هیچ پل فعلی، حتی خاموش، مجاز نیست؛ قرارداد آینده فقط با دستور صریح مالک.
**قبل از هر کاری، حتی ممیزی یا اصلاح یک خط، AGENTS.md، همین نقشه مادر و گزارش‌ها و مستندات مرتبط در شاخه reports، به‌ویژه نقشه اختصاصی مالک، باید خوانده شوند؛ مگر اینکه مالک صراحتاً مطالعه reports را برای همان مأموریت منع یا معاف کند.** گزارش تاریخی جای سورس واقعی را نمی‌گیرد. مرجع اجرا آخرین HEAD شاخه main است.
قبل از هر اصلاح، مالک واقعی فایل، تابع، خط، داده و مصرف‌کنندگان را تعیین کن. فقط در مسیر موجود همان مالک و نزدیک محل اصلی نقص اصلاح کن. ایجاد پراکندگی، کپی تابع، موتور موازی، انتقال بی‌دلیل فایل، پوشه جدید غیرضروری، import خصوصی خارج مالک، وابستگی دوری، workaround و دستکاری بلوک دیگر ممنوع است. اگر نقص متعلق به مالک دیگری یا خدمات عمومی است، آن را به مأموریت مستقل همان مالک ارجاع بده؛ تغییر خارج از محدوده فقط با مجوز صریح مالک. اصلاح کوچک باید کوچک و قابل برگشت بماند.
حذف فیزیکی هر بلوک یا UI آن نباید startup، ناوبری، API، محاسبات، ذخیره یا گزارش سایر بلوک‌ها را مختل کند. آزمون حذف در checkout موقت الزامی است؛ ثبت این قانون به معنی تأیید وضعیت فعلی سورس نیست.

## ۲. پوسته و هشت خدمت عمومی
پوسته فقط راه‌اندازی، ناوبری، ثبت اختیاری ورودی عمومی بلوک‌ها، layout، safe area و سازگاری رابط Android/iOS/Desktop را مدیریت می‌کند. هیچ علم یا داده اختصاصی در پوسته نیست. زیرساخت عمومی به منطق خصوصی بلوک‌ها وابسته نیست؛ بلوک‌ها فقط مصرف‌کننده رابط استاندارد هستند. تنظیمات رابط مدیریت ترجیحات عمومی است، نه مالک خدمات؛ حذف UI تنظیمات نباید پیش‌فرض‌های معتبر را مختل کند.

| خدمت | قرارداد و مرجع موجود |
|---|---|
| ۱. امنیت عمومی | احراز هویت، نشست، مجوز، حفاظت درخواست و DOM، امنیت پلتفرم؛ api/app.py، api/browser_transport.py، src/horticalc/activation.py و runtime/native. ایمنی و اعتبارسنجی علمی خصوصی است. |
| ۲. فونت و تایپوگرافی | خانواده، fallback، اندازه معنایی، وزن، line-height، متن SVG و گزارش؛ frontend/app/typography.js، frontend/fonts/ و توکن‌های CSS. چیدمان تخصصی خصوصی است. |
| ۳. پالت رنگ و ظاهر | مرجع واحد رنگ و وضعیت‌های معنایی، تم تأییدشده، دسترسی‌پذیری و مهاجرت ایمن تم قدیمی؛ frontend/styles/agrinest-palette.css، themes.css، platform_layout.js. |
| ۴. زبان و ترجمه | موتور و بانک واحد شش زبان FA/EN/DE/NL/ES/ZH، RTL/LTR، قالب پیام؛ frontend/i18n/runtime.js، catalogs.js و کاتالوگ‌های frontend/i18n/. |
| ۵. گرافیک عمومی | آیکون، primitive DOM/SVG و ترسیم عمومی؛ graphics.html، graphics.js، dom.js. نمودار، نقشه و تصویر علمی اختصاصی خصوصی است. |
| ۶. ارتباطات عمومی | HTTP/worker/native، cancellation، خطای انتقال و سیاست امنیت؛ frontend/runtime/، frontend/request_gate.js، api/browser_transport.py. API و schema تخصصی خصوصی است. |
| ۷. واحدها و قالب‌بندی | نمایش عمومی عدد و واحد، parsing locale؛ frontend/app/units.js، formatting.js، frontend/i18n/units.js، src/horticalc/units.py. دقت و گردکردن علمی خصوصی است. |
| ۸. تاریخ و تقویم | نمایش و تبدیل شمسی/میلادی؛ frontend/app/civil_day.js، solar_calendar.js، frontend/i18n/solar_calendar.js. قواعد زمانی علمی خصوصی است. |

مسیرها نقاط ممیزی هستند نه تأیید مالکیت فعلی. هشت مسئولیت به معنی ساخت هشت پوشه یا موتور جدید نیست. دسترسی‌پذیری و نمایش خطای عمومی در خدمت مرتبط ادغام شوند؛ پیام و تصمیم خطای تخصصی خصوصی است. ظاهر تأییدشده حفظ شود.
تمام ترجمه‌های رابط در بانک مرکزی frontend/i18n/ و namespace موجود هر حوزه قرار گیرند؛ تغذیه از frontend/i18n/nutrition/ مصرف کند. موتور یا بانک ترجمه محلی نساز. بارگذاری معکوس از پوشه خصوصی ممنوع؛ optional import جایگزین انتقال مالکیت نیست. کلیدها، شش زبان و داده علمی اصلی حفظ شوند. تعارض کلیدها و مسیرهای catalogs.js، science_messages.js، climate_ui_messages.js، interface_labels.js و structured_labels.js در مأموریت عمومی اصلاح شوند.
ذخیره تخصصی، داده، کلید/مسیر، schema، retention، backup، بازیابی، نام فایل و تولید خروجی و دانلود متعلق به بلوک است. فقط primitive فاقد مالکیت داده مانند نوشتن اتمی یا دانلود بایت آماده می‌تواند مشترک باشد؛ این‌ها خدمت نهم یا موتور ذخیره/گزارش نیستند. هیچ موتور مشترک گزارش، PDF، چاپ یا صفحه‌بندی مجاز نیست.

## ۳. نه بلوک و نقشه اختصاصی
نقشه‌های اختصاصی در محل ثابت خود در شاخه reports باقی بمانند؛ هیچ نقشه مادر موازی، جابه‌جایی، تکثیر، آرشیو جدید یا تغییر محل بدون دستور مالک مجاز نیست. قوانین عمومی فقط در همین نقشه و AGENTS.md مرجع دارند.
- [تغذیه](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/frontend/app/nutrition/MASTER-ARCHITECTURE-FA.md): آب تغذیه/RO، فرمول، مخزن علمی و API خصوصی؛ بدون خاک، بافت یا صنعت.
- [صنعت](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/frontend/app/industrial/MASTER-ARCHITECTURE-FA.md): تزریق، تجهیزات، ایمنی و داده مستقل؛ بدون دریافت از تغذیه.
- [اقلیم](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/frontend/app/climate/MASTER-ARCHITECTURE-FA.md): علم، داده، کنترل و گزارش مستقل.
- [آب](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/frontend/app/water/MASTER-ARCHITECTURE-FA.md): آزمایشگاه مستقل.
- [خاک](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/frontend/app/soil/MASTER-ARCHITECTURE-FA.md): آزمایشگاه مستقل؛ بدون اطلس یا تغذیه.
- [بافت گیاهی](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/frontend/app/tissue/MASTER-ARCHITECTURE-FA.md): آزمایشگاه مستقل؛ بدون تغذیه.
- [اطلس](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/frontend/app/atlas/MASTER-ARCHITECTURE-FA.md): داده مکانی و گزارش مستقل.
- [داشبورد](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/frontend/app/dashboard/MASTER-ARCHITECTURE-FA.md): نمایش و داده مستقل؛ ناوبری مجاز، تجمیع داده بلوک‌ها ممنوع.
- [تنظیمات](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/frontend/app/settings/MASTER-ARCHITECTURE-FA.md): ترجیحات خود و رابط عمومی؛ تنظیمات تخصصی در مالک تخصصی.

## ۴. حفاظت محصول و پذیرش
هویت شیمیایی کامل، ۸۸ هدف مرجع، واحدها، مقدار نامعلوم، موازنه، حلالیت، قیود حل‌گر، ایمنی، داده کاربر، مهاجرت و گزارش حفظ شوند. هیچ فرمان PLC بدون commissioning، تأیید ایمنی مستقل و interlock مجاز نیست. اجرای آفلاین و API محلی از علم واحد همان مالک استفاده کنند. حفظ طراحی تأییدشده، generated index.html از composition اصلی، شش زبان و RTL/LTR، دسترسی‌پذیری و امنیت واقعی الزامی است. بررسی امنیت /calculate و /solve و sinkهای HTML با شواهد، نه فرض آسیب‌پذیری.
ممیزی صددرصد سورس، مالکیت روشن، گراف واقعی، عدم پراکندگی و وابستگی غیرمجاز، عدم موتور موازی و رگرسیون معتبر شرط پذیرش است. آزمون‌های آرشیوی فقط در checkout موقت؛ ابزار development-tools و گزارش‌های reports وابستگی runtime نیستند. نه تغییر تست برای عبور، نه سرکوب یافته، نه ادعای تکمیل ساختگی. این محصول کشاورزی است نه پروژه پژوهشی بی‌پایان؛ مدل معتبر، کاربرد روشن، داده اسمی مستند، قیود ایمنی و رگرسیون کافی است. COA، نمونه تازه، پژوهش جدید و پیش‌بینی فیزیکی مطلق شرط پذیرش نرم‌افزار نیستند.
تنها نقشه مادر اجرایی همین فایل در ریشه main است. گزارش‌های توسعه، نقشه‌های اختصاصی و آزمون‌ها در reports، ابزارهای مستقل در development-tools؛ هیچ گزارش توسعه یا آرشیو موقت به main وارد نشود. تاریخچه Git جای نسخه‌های تکراری است. کامیت محدود و قابل برگشت، حفظ کار همزمان، بدون force push. CI، build، Release، فرمان فیزیکی و تغییر Library فقط با مجوز مالک. برای هماهنگی آرشیو Library با main از snapshot معتبر همان کامیت استفاده شود، نه سورس قدیمی یا موازی.
