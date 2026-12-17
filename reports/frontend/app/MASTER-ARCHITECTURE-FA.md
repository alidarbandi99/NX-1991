# AGRINEST NutriLab — قرارداد مادر زیرساخت مشترک

تاریخ: 2026-12-17 | مالک: shared | مرجع: Ali/main
زیرساخت دهمین حوزه مهندسی است، نه یک ماژول علمی یا صفحه جدید. این قرارداد مالکیت فعلی را مستند می‌کند؛ پذیرش عملکردی نیازمند آزمون است.

## دوازده خدمت مرکزی موجود
Service Worker آفلاین محصول در `src/horticalc/offline_service_worker.js` است؛ ابزار تولید بسته در شاخه مستقل development-tools قرار دارد.
### language_translation
- `frontend/i18n/runtime.js`
- `frontend/i18n/catalogs.js`
- `frontend/i18n/locale_columns.js`
- `frontend/i18n/structured_labels.js`
- `frontend/i18n/dom_bindings.js`

### palette
- `frontend/styles/agrinest-palette.css`
- `frontend/styles/themes.css`

### typography
- `frontend/app/typography.js`
- `frontend/fonts/**`
- `frontend/styles/agrinest-palette.css`
- `frontend/styles/base.css`
- `frontend/styles/base-locale.css`

### layout_spacing_shell
- `src/horticalc/native/` — رابط بومی مشترک iOS و بدنه ناوبری اندروید؛ بدون موتور علمی دوم.
- `assets/native/capacitor.config.json` و `assets/android-res/` — پیکربندی و منابع بومی محصول.
- `frontend/styles/detail-workspaces.css`
- `frontend/styles/base.css`
- `frontend/styles/base-locale.css`
- `frontend/styles/components.css`
- `frontend/styles/shell.css`
- `frontend/styles/mobile-shell.css`
- `frontend/styles/responsive.css`
- `frontend/styles/adaptive.css`
- `frontend/styles/agrinest-global-skin.css`
- `frontend/styles/agrinest-dialogs.css`
- `frontend/app/shell.js`
- `frontend/app/platform_layout.js`
- `frontend/index.html`
- `frontend/app/workspace_routes.js`
- `frontend/preferences.json`
- `frontend/favicon.svg`

### storage_archive
- `frontend/app/storage.js`
- `frontend/app/browser_catalogue_storage.js`
- `frontend/app/form_draft.js`
- `src/horticalc/workspace_sync.py`
- `src/horticalc/atomic_storage.py`
- `src/horticalc/snapshot_identity.py`

### units_format_validation
- `frontend/app/formatting.js`
- `frontend/app/units.js`
- `src/horticalc/units.py`
- `src/horticalc/validation.py`
- `frontend/i18n/units.js`

### report_export_print — فقط ابزار عمومی رندر و خروجی
هر دامنه مالک کامل محتوای گزارش و PDF، مدل داده، تحلیل، متن و ترجمه تخصصی، جدول و نمودار اختصاصی، ترتیب و چیدمان صفحات و تصمیم خروجی خود است. زیرساخت مشترک فقط renderer، ابزار صفحه‌بندی مکانیکی، چاپ، دانلود و اجزای عمومی جدول/گرافیک ارائه می‌دهد؛ حق تعیین محتوا یا ساخت گزارش تخصصی ندارد. خروجی HTML و PDF از مدل معتبر همان دامنه ساخته شود.
فهرست زیر نقاط فعلی بررسی سرویس هستند؛ حضور فایل به معنای تأیید مالکیت تمام نمادهای آن نیست. اگر محتوا یا چیدمان تخصصی در یک helper مشترک یافت شد، طبق ممیزی معنایی به مالک واقعی منتقل شود.
- `frontend/app/report_export.js`
- `frontend/app/report_pages.js`
- `frontend/app/report_table_pdf.js`
- `frontend/app/report_text_pdf.js`
- `frontend/app/farmer_report.js`
- `frontend/app/farmer_report_format.js`
- `frontend/app/science_report_export.js`
- `frontend/app/download.js`
- `frontend/styles/lab-report.css`

### api_transport_runtime
- `frontend/app/api.js`
- `frontend/runtime/**`
- `api/app.py`
- `api/browser_transport.py`
- `frontend/request_gate.js`

### dom_notifications_components
- `frontend/app/dom.js`
- `frontend/app/element_lookup.js`
- `frontend/app/notifications.js`
- `frontend/app/combobox.js`
- `frontend/app/panel.js`
- `frontend/app/gestures.js`

### activation_security
- `src/horticalc/activation.py`
- `src/horticalc/single_instance.py`

### graphics
- `frontend/app/graphics.js`
- `frontend/app/report_visuals.js`
- `frontend/app/gestures.js`

### calendar
- `frontend/styles/solar-calendar.css`
- `frontend/app/civil_day.js`
- `frontend/app/solar_calendar.js`
- `frontend/i18n/solar_calendar.js`

## مرزهای قطعی
زیرساخت فقط خدمات مستقل از دامنه ارائه می‌دهد. محاسبات، state تخصصی، ترجمه تخصصی، گزارش علمی و داده‌های هر دامنه در خود آن دامنه می‌مانند. API مشترک مسئول حمل‌ونقل و dispatch است، نه موتور علمی. هیچ وابستگی دوری یا واردات خصوصی از دامنه‌ها در خدمات مرکزی مجاز نیست. تغییر رابط مرکزی باید همه مصرف‌کنندگان را پوشش دهد.

## قواعد الزام‌آور اختصاصی زیرساخت
1. پیش از تغییر، نقشه مادر همان دامنه و سند جامع را بخوان و مالک مسئولیت را از سورس تعیین کن.
2. قابلیت جدید فقط در ریشه و زیرواحد موجود و متناسب با مسئولیت مالک اضافه شود؛ مسیر تازه فقط با دلیل معماری مستند.
3. محاسبات، بانک مرجع، اعتبارسنجی، کنترل‌کننده و state تخصصی در مالک خود باقی بماند.
4. ترجمه تخصصی در دامنه؛ زبان و runtime ترجمه در مرکز.
5. گزارش، PDF و داده تخصصی در دامنه؛ رندر عمومی در مرکز.
6. عدم کپی منطق، ایجاد موتور موازی یا فایل همه‌کاره.
7. ارتباط بین دامنه‌ها فقط از قرارداد عمومی نسخه‌دار؛ import خصوصی و چرخه ممنوع.
8. زیرساخت عمومی فقط از ۱۲ خدمت مرکزی؛ از تکرار پالت، فونت و ابزار عمومی خودداری کن.
9. تغییر قرارداد عمومی با بررسی همه مصرف‌کنندگان و حفظ سازگاری و داده کاربران.
10. هیچ تغییر علمی، آستانه، تست یا گیت ایمنی برای عبور از ممیزی مجاز نیست.
11. قبل و بعد از تغییر، شواهد مالکیت، AST، وابستگی، lint و رگرسیون مرتبط ثبت شود؛ نقص جدید یا یافته باز مرتبط مانع پذیرش است.
12. گزارش موقت توسعه در artifact/آرشیو غیر اجرایی؛ هیچ خروجی موقت وارد runtime نشود.

زیرساخت مالک هیچ علم، گزارش، PDF تخصصی یا state دامنه نیست. خدمات عمومی باید مستقل از دامنه و بدون فراخوانی منطق خصوصی آن باشند. مدیر معماری ابزار توسعه و نظارت است، نه یک سرویس runtime یا موتور علمی.

## قاعده قطعی توسعه بدون پراکندگی
پیش از هر تغییر AGENTS.md، سند مادر جامع و این قرارداد را بخوانید؛ مالک مسئولیت و قرارداد ورودی/خروجی را از سورس و ownership.json تعیین کنید. قابلیت جدید باید در ریشه مالک و در زیرواحد موجودِ مناسب (علم، کنترل‌کننده، state، اعتبارسنجی، ترجمه تخصصی، گزارش یا داده) اضافه شود؛ پوشه جدید فقط با دلیل معماری مستند. از کپی تابع، موتور، state، رشته یا گزارش به دامنه دیگر و ایجاد فایل همه‌کاره خودداری کنید. ارتباط میان دامنه‌ها فقط از API عمومی نسخه‌دار و قرارداد مستند؛ import خصوصی ممنوع. نبود مسیر مناسب، مجوز ایجاد موتور موازی نیست.
خدمات مرکزی زبان/ترجمه، رنگ، فونت/تایپوگرافی، پوسته/فاصله، ذخیره، واحد و قالب‌بندی، ابزار عمومی رندر/چاپ/دانلود، انتقال API، DOM/اعلان، امنیت، گرافیک و تقویم مشترک‌اند؛ محتوای تخصصی و محاسبات دامنه مشترک نیستند. هیچ تغییر علمی، آستانه، داده یا آزمون برای سبز کردن ممیزی مجاز نیست.
پیش از ثبت تغییر: diff مالکیت، فهرست مصرف‌کنندگان قرارداد، بررسی import/cycle، AST، lint و رگرسیون مرتبط؛ در نبود شواهد، پذیرش باز می‌ماند. خروجی موقت ممیزی توسعه خارج از runtime و در artifact یا آرشیو غیر اجرایی قرار گیرد؛ گزارش کاربر تابع مالکیت دامنه است. Main تنها مرجع توسعه است.
