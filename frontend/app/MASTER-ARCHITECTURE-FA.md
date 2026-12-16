# AGRINEST NutriLab — قرارداد مادر زیرساخت مشترک

تاریخ: 2026-12-17 | مالک: shared | مرجع: Ali/main
زیرساخت دهمین حوزه مهندسی است، نه یک ماژول علمی یا صفحه جدید. این قرارداد مالکیت فعلی را مستند می‌کند؛ پذیرش عملکردی نیازمند آزمون است.

## دوازده خدمت مرکزی موجود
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

### layout_spacing_shell
- `frontend/styles/detail-workspaces.css`
- `frontend/styles/base.css`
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

### report_export_print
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

## قاعده قطعی توسعه بدون پراکندگی
پیش از هر تغییر AGENTS.md، سند مادر جامع و این قرارداد را بخوانید؛ مالک مسئولیت و قرارداد ورودی/خروجی را از سورس و ownership.json تعیین کنید. قابلیت جدید باید در ریشه مالک و در زیرواحد موجودِ مناسب (علم، کنترل‌کننده، state، اعتبارسنجی، ترجمه تخصصی، گزارش یا داده) اضافه شود؛ پوشه جدید فقط با دلیل معماری مستند. از کپی تابع، موتور، state، رشته یا گزارش به دامنه دیگر و ایجاد فایل همه‌کاره خودداری کنید. ارتباط میان دامنه‌ها فقط از API عمومی نسخه‌دار و قرارداد مستند؛ import خصوصی ممنوع. نبود مسیر مناسب، مجوز ایجاد موتور موازی نیست.
خدمات مرکزی زبان/ترجمه، رنگ، فونت/تایپوگرافی، پوسته/فاصله، ذخیره، واحد و قالب‌بندی، گزارش/چاپ، انتقال API، DOM/اعلان، امنیت، گرافیک و تقویم مشترک‌اند؛ محتوای تخصصی و محاسبات دامنه مشترک نیستند. هیچ تغییر علمی، آستانه، داده یا آزمون برای سبز کردن ممیزی مجاز نیست.
پیش از ثبت تغییر: diff مالکیت، فهرست مصرف‌کنندگان قرارداد، بررسی import/cycle، AST، lint و رگرسیون مرتبط؛ در نبود شواهد، پذیرش باز می‌ماند. گزارش تولیدشده خارج از runtime و در artifact یا آرشیو غیر اجرایی قرار گیرد. Main تنها مرجع توسعه است.
