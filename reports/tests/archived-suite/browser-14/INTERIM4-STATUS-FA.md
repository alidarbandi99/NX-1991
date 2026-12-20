# وضعیت میانی ۴ — شش آزمون مرورگر (۲۰ دسامبر ۲۰۲۶)
ابزارها از revision پین‌شده در پوشه موقت بازیابی و با Chromium موجود اجرا شدند. سورس محصول تغییر نکرد؛ فقط اسکریپت آزمون.
- nutrition_farmer_journeys: PASSED (NJ-001، اجرای واقعی؛ بدون تغییر).
- nutrition_detail_smoke: IN PROGRESS. اصلاح‌شده در آزمون: (۱) بخش data-report-diagnostics دیگر بخشی از گزارش عملی کشاورز نیست (preparationControl بدون مصرف)؛ با بخش‌های comparisonSummary و preparation جایگزین شد. (۲) عنوان گزارش در تعویض زبان از solver.farmer.formulaTitle می‌آید و setLocale await می‌شود. (۳) جدول مقایسه فشرده ۶ ستون دارد. مرحله فرمول Yara قبلاً PASS بود. اجرای مجدد پس از آخرین اصلاح (۶ ستون) هنوز انجام نشده.
- frontend_smoke، module_surfaces_smoke، state_smoke، science_workspace_smoke: هنوز اصلاح نشده‌اند. شکست‌های اجراشده: module_surfaces (assert false)، state_smoke (#languageSelect timeout + هشدار قلیائیت)، science_workspace (deepEqual: actual آرایه غیرخالی، expected []).
- هیچ آزمون اجرا‌نشده‌ای موفق اعلام نشده. مرحله ۲ و ۳ دستور شروع نشده.
