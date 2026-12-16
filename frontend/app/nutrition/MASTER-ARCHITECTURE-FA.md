# AGRINEST NutriLab — قرارداد مادر تغذیه و آب تغذیه

تاریخ: 2026-12-17 | مالک: nutrition | مرجع: Ali/main | مبنای مشاهده: 7de5d9ec5dfbfc21c96f3b5a3b5fda33529db9f7
این قرارداد محل توسعه آینده است؛ به معنای پذیرش صددرصدی وضعیت فعلی نیست.

قرارداد کامل موجود و بدون جایگزین: [نقشه مادر تخصصی تغذیه](../../../docs/NUTRITION-MASTER-ARCHITECTURE-FA.md). این فایل راهنمای محل توسعه است و قرارداد قبلی را تکثیر یا تضعیف نمی‌کند.

## مسیر علمی/اجرایی
ورودی آب تغذیه، RO و اختلاط، بانک کود و فرمول، هدف عناصر و واحدها → اعتبارسنجی → حل‌گر واحد → موازنه و پذیرش → گزارش کشاورز و انتقال صریح نتیجه به صنعت.

## ریشه‌های مالکیت موجود
- `frontend/app/nutrition/`
- `src/horticalc/nutrition/`
- `api/nutrition_payload.py`
- `data/nutrient_solutions/`
- `api/nutrition/`
- `frontend/i18n/nutrition/`
- `data/nutrition/`

## مرز مسئولیت
تنها مالک حل‌گر و محاسبات تغذیه؛ آب تغذیه مستقل از آزمایشگاه آب است. هیچ محاسبه اقلیم یا اطلس در این دامنه اضافه نشود. صنعتی فقط نتیجه نسخه‌دار و اعتبارسنجی‌شده را مصرف کند؛ خاک/بافت تنها زمینه تشخیصی اختیاری و پیش‌فرض خاموش.

## رابط‌های عمومی ثبت‌شده در مالکیت فعلی
- `frontend/app/nutrition/nutrition_routes.js`
- `frontend/app/nutrition/nutrition_request.js`
- `api/nutrition_payload.py`
- `src/horticalc/nutrition/public_v1.py`
- `src/horticalc/nutrition/assay_v1.py`
- `src/horticalc/nutrition/analysis_v1.py`
- `src/horticalc/nutrition/equilibrium_v1.py`
- `frontend/app/nutrition/water_v1.js`
- `frontend/app/nutrition/material_v1.js`
- `api/nutrition/payload_v1.py`
- `frontend/app/nutrition/preparation_v1.js`

## داده‌های مرجع ثبت‌شده
- `data/nutrition/agr001_bank_manifest.json`
- `data/nutrition/agr001_reference_bank_review.json`
- `data/nutrition/fertilizers.csv`
- `data/nutrition/greenhouse_catalogue_manifest.json`
- `src/horticalc/nutrition/chemistry_25c.json`
- `src/horticalc/nutrition/chemistry_temperature.json`
- `src/horticalc/nutrition/material_identities.json`
- `src/horticalc/nutrition/retired_factory_assays.json`

## معیار پذیرش
رگرسیون دوز، موازنه جرم/بار، فرم نیتروژن، سازگاری واحدها، آب و بانک‌ها، گزارش و سناریوهای موجود؛ حدود علمی تغییر نکند.

## قاعده قطعی توسعه بدون پراکندگی
پیش از هر تغییر AGENTS.md، سند مادر جامع و این قرارداد را بخوانید؛ مالک مسئولیت و قرارداد ورودی/خروجی را از سورس و ownership.json تعیین کنید. قابلیت جدید باید در ریشه مالک و در زیرواحد موجودِ مناسب (علم، کنترل‌کننده، state، اعتبارسنجی، ترجمه تخصصی، گزارش یا داده) اضافه شود؛ پوشه جدید فقط با دلیل معماری مستند. از کپی تابع، موتور، state، رشته یا گزارش به دامنه دیگر و ایجاد فایل همه‌کاره خودداری کنید. ارتباط میان دامنه‌ها فقط از API عمومی نسخه‌دار و قرارداد مستند؛ import خصوصی ممنوع. نبود مسیر مناسب، مجوز ایجاد موتور موازی نیست.
خدمات مرکزی زبان/ترجمه، رنگ، فونت/تایپوگرافی، پوسته/فاصله، ذخیره، واحد و قالب‌بندی، گزارش/چاپ، انتقال API، DOM/اعلان، امنیت، گرافیک و تقویم مشترک‌اند؛ محتوای تخصصی و محاسبات دامنه مشترک نیستند. هیچ تغییر علمی، آستانه، داده یا آزمون برای سبز کردن ممیزی مجاز نیست.
پیش از ثبت تغییر: diff مالکیت، فهرست مصرف‌کنندگان قرارداد، بررسی import/cycle، AST، lint و رگرسیون مرتبط؛ در نبود شواهد، پذیرش باز می‌ماند. گزارش تولیدشده خارج از runtime و در artifact یا آرشیو غیر اجرایی قرار گیرد. Main تنها مرجع توسعه است.
