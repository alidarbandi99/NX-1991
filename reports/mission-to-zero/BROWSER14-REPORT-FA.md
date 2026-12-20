# گزارش میانی — تعیین تکلیف ۱۴ آزمون مرورگری (وضعیت: ناتمام)

**این گزارش وضعیت واقعی لحظهٔ ذخیره است؛ مأموریت هنوز کامل نشده و هیچ آزمون اجرا‌نشده‌ای موفق اعلام نمی‌شود.**

## محیط اجرا
- ابزارها از نسخهٔ پین‌شدهٔ development-tools (737f914) با `restore_audit_tools.py --source` بازیابی و چک‌سام‌شده‌اند؛ آزمون‌های آرشیوی در پوشهٔ یک‌بارمصرف به مسیر اصلی برگردانده شدند (فقط خارج از محصول).
- مرورگر: Chromium 143.0.7499.0 از بستهٔ npm (`@sparticuz/chromium`)، چون `/usr/bin/chromium` و دانلود Playwright در این محیط در دسترس نبود. (نسخهٔ 144 نیست.) اجرا واقعی و headless با Playwright 1.61.1.
- هر آزمون جداگانه از طریق `tests/test_frontend_browser_smoke.py` (همان parametrize تاریخی) اجرا شد.

## وضعیت ۱۴ آزمون
| # | آزمون | نتیجهٔ پایه | وضعیت فعلی | توضیح |
|---|---|---|---|---|
| 1 | frontend_smoke | شکست | **بلاتکلیف – بررسی نشده** | timeout روی `#mobileReports #solverHistoryCard` |
| 2 | module_surfaces_smoke | شکست | **بلاتکلیف – بررسی نشده** | `#mobileModules` مخفی |
| 3 | state_smoke | شکست | **بلاتکلیف – بررسی نشده** | هشدار قلیائیت آب و نبود `#languageSelect` |
| 4 | greenhouse_catalogue_smoke | موفق | **PASSED** | بدون تغییر |
| 5 | science_workspace_smoke | شکست | **بلاتکلیف – بررسی نشده** | deep-equal با آرایهٔ رشتهٔ خالی |
| 6 | climate_detail_smoke | موفق | **PASSED** | بدون تغییر |
| 7 | nutrition_detail_smoke | شکست | **در جریان – هنوز شکست‌خورده** | ۶ مرحله رفع شد (پایین)؛ اکنون روی ردیف بانک فرمول (`AGR001_Yara2026_p53_Base.yml`) در حالت «بدون تطابق فیلتر» که قابل‌دیدن نیست |
| 8 | nutrition_manual_e2e_smoke | شکست | **REBUILT AND PASSED** (تطبیق آزمون با قرارداد فعلی) | مرحلهٔ کارت `output` منسوخ با اثبات نبودن کارت جایگزین شد |
| 9 | nutrition_farmer_journeys | شکست | **اجرا‌نشده پس از اصلاح** | همان اصلاح `output` اعمال شده ولی دوباره اجرا نشد؛ موفق اعلام نمی‌شود |
| 10 | soil_detail_smoke | موفق | **PASSED** | بدون تغییر |
| 11 | tissue_workspace_smoke | موفق | **PASSED** | بدون تغییر |
| 12 | manual_acid_smoke | موفق | **PASSED** | بدون تغییر |
| 13 | step07_lab_smoke | شکست | **REBUILT AND PASSED** | آزمون با URL نسبی `page.request.post` می‌شکست؛ URL مطلق از `page.url()` ساخته شد |
| 14 | browser_catalogue_migration_smoke | موفق | **PASSED** | بدون تغییر |

**شمارش:** PASSED = 6 | REBUILT AND PASSED = 2 | FIXED AND PASSED = 0 | RETIRED = 0 | در جریان/اجرا‌نشده/بررسی‌نشده = 6 (یکی در جریان، یکی اصلاح‌شدهٔ اجرا‌نشده، چهار بررسی‌نشده). تعیین‌تکلیف‌شده: 8 از 14.

## تغییرات واقعی
### محصول (۳ فایل)
- نقص واقعی: در موبایل، دکمهٔ تنظیمات هدر مشترک (`settings-header` مالک settings) تا اولین بازدید settings نصب نمی‌شد و میان‌بر تنظیمات تغذیه هم با CSS در موبایل مخفی است؛ در نتیجه در نمای تغذیه موبایل هیچ ورودی مستقیم تنظیمات نبود. `settings-header` به پیش‌نمایش راه‌اندازی افزوده شد: `frontend/app/science_modules.js` (`isPreviewSlot`)، `scripts/generate_workspace_startup.py` (regex) و `frontend/workspace-startup.json` (بازتولید با مولد).
- موتور علمی، `src/`، `data/`، `recipes/`: **بدون هیچ تغییر** (diff خالی).
- اثبات حذف‌پذیری فیزیکی و رگرسیون کامل برای این تغییر **اجرا نشده**؛ فقط ۳۰ آزمون ایستای معماری/همگام‌سازی/سرو موفق بودند.

### آزمون‌ها (در `reports/tests/archived-suite/browser-14/`)
- nutrition_detail: ادعای `dir=rtl` منسوخ شد (قرارداد مصوب: چیدمان ثابت LTR با جهت طبیعی متن، `unicode-bidi: plaintext`)؛ مسیر `lot` به جدول کنترل‌ها (`#fertLotReview`) افزوده شد؛ کارت‌های `output`/`industrial` با اثبات نبودن جایگزین شدند؛ بانک آب بدون نمونهٔ آزمایشی همراه (قرارداد فعلی) تطبیق یافت؛ حلقهٔ سوییچ‌های soil/tissue (حذف‌شدهٔ عمدی، استقلال بلوک‌ها) با اثبات نبودن جایگزین شد.
- هیچ assertion ضعیف نشد: هر مورد جایگزین assertion معادل قرارداد فعلی شد.
- فایل‌ها: چهار اسکریپت اصلاح‌شده + `BROWSER14-test-updates.patch` (diff نسبت به نسخهٔ مهاجرت‌یافتهٔ پین‌شده).

## گام بعدی (انجام نشده)
بررسی علت ۴ شکست بررسی‌نشده، ادامهٔ nutrition_detail، اجرای مجدد farmer_journeys، سپس تحویل نهایی.
