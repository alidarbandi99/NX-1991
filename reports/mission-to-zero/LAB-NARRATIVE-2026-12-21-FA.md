# آزمون و اصلاح موضعی تفسیر آب و خاک — ۲۱ دسامبر ۲۰۲۶

مبنای سورس: 3808cabed0b8c2e7985067315c2ff7b3bb0481a0؛ سورس اصلاح‌شده: 9b9ba16078eb4c863ce40c99e9ca6d4a286c264d.

- مالک آب، بند LAB.WATER.1، CODE_DEFECT/P2: متن قبلی گزارش عمومی کوتاه و فاقد توضیح کامل شاخص، حدود و اثر بود؛ اکنون `src/horticalc/water_lab/narrative.py:describe_water` از همان ردیف‌های طبقه‌بندی‌شده و نتایج FAO برای هر شاخص متن و جمع‌بندی می‌سازد. `report.py` و `__init__.py` اتصال خصوصی موتور، `frontend/app/water/water_report_document.js` نمایش متن فارسی و مسیر محلی‌سازی دیگر زبان‌ها؛ `frontend/i18n/water/laboratory_labels.js` بیان دقیق ریسک. تابلو رتبه‌بندی و فرمول‌ها دست نخورده‌اند. DONE_SOURCE؛ آزمون هدفمند موفق.
- مالک خاک، LAB.SOIL.1، TEST_ONLY: طبقه‌بندی علمی و متن توضیحی در نمونه‌های واقعی و ساختگی موجود بود؛ موتور و آستانه‌ها تغییر نکردند. LAB.SOIL.2، DOC_ONLY/P3: فقط دو عبارت در `src/horticalc/soil/soil_narrative.py` دقیق‌تر شد؛ خطر با وقوع قطعی اشتباه نمی‌شود. DONE_SOURCE؛ آزمون هدفمند موفق.
- سه برگه واقعی آب و سه خاک از مالک بررسی شد (فقط اعداد نمونه‌های ناشناس موجود در مخزن در تست‌ها؛ بدون PDF و نام). اختلاف‌های موجود خود برگه‌ها: SAR محاسبه‌شده با Na/√((Ca+Mg)/2) برابر 3.234944، 2.38521، 8.629758 در برابر 2.6، 1.7 و 8.04/8.4 چاپ‌شده؛ مبنای عددی موتور حفظ شد. برای خاک مقادیر K و Cu نمونه 7281 در بازه کفایت چاپ‌شده و Zn بالاتر از بازه است؛ Fe نمونه 7283 کمتر از حد 9 است. نتیجه متنی متناقض PDF کپی نشده است.
- محیط محلی Python 3.12.16، Node v24.24.0؛ `PYTHONPATH=src:. python lab_before.py` (در نسخه موقت، فایل اجرایی خارج runtime)، اجرای مستقیم سه تابع test_ با runpy به علت نبود pytest؛ `node --test tests/frontend/water_report_narrative.test.mjs`؛ بررسی نحو Python و JS موفق. ۶ نمونه واقعی، ۹ ساختگی، ۲ حالت خاصِ داده ناقص و هیدروپونیک؛ ۱۷ سناریو بررسی شده، ۱۷ موفق، صفر شکست/لغو/رد؛ ۲ آزمون جداگانه رابط، ۲ موفق، صفر شکست. سه تابع Python شامل چند سناریو هستند. آزمون مرورگر واقعی و دستگاه، کالیبراسیون میدانی و حذف فیزیکی بلوک‌ها اجرا نشده و پذیرش آن‌ها اعلام نمی‌شود.
- CI قبلی (50752791717) در مبنای فوق ۱۲ گروه موفق؛ CI سورس جدید [50754719642](https://github.com/hydrobuddyor2-maker/Ali/actions/runs/50754719642) شروع شد؛ نتیجه نهایی جداگانه ثبت می‌شود. ساخت Android و Release نیز به طور خودکار از push سورس آغاز شد، نه انتشار دستی.

## شواهد خام فشرده
```
PASS test_general_water_narrative
PASS test_sparse_and_hydroponic_have_no_invented_ratings
PASS test_soil_general_narrative
7281 [('EC', 'non_saline'), ('pH', 'slightly_alkaline'), ('OC', 'low'), ('N_total', 'low'), ('P', 'adequate'), ('K', 'adequate'), ('Zn', 'high'), ('Fe', 'low'), ('Cu', 'adequate'), ('Mn', 'low'), ('TNV', 'lime_low'), ('sand', 'measured'), ('silt', 'measured'), ('clay', 'measured')]
7283 [('EC', 'non_saline'), ('pH', 'alkaline'), ('OC', 'low'), ('N_total', 'low'), ('P', 'adequate'), ('K', 'adequate'), ('Zn', 'adequate'), ('Fe', 'low'), ('Cu', 'adequate'), ('Mn', 'low'), ('TNV', 'lime_low'), ('sand', 'measured'), ('silt', 'measured'), ('clay', 'measured')]
7282 [('EC', 'saline'), ('pH', 'alkaline'), ('OC', 'adequate'), ('N_total', 'adequate'), ('P', 'high'), ('K', 'high'), ('Zn', 'high'), ('Fe', 'high'), ('Cu', 'high'), ('Mn', 'high'), ('TNV', 'lime_high'), ('sand', 'measured'), ('silt', 'measured'), ('clay', 'measured')]
7293 [('ECw', 'non_saline'), ('pH', 'alkaline'), ('HCO3', 'moderate'), ('Cl', 'none'), ('SO4', 'none'), ('Na', 'moderate'), ('Ca_Mg', 'adequate'), ('SAR', 'moderate')]
7292 [('ECw', 'non_saline'), ('pH', 'usual'), ('HCO3', 'moderate'), ('Cl', 'moderate'), ('SO4', 'none'), ('Na', 'moderate'), ('Ca_Mg', 'adequate'), ('SAR', 'none')]
7291 [('ECw', 'non_saline'), ('pH', 'alkaline'), ('HCO3', 'moderate'), ('Cl', 'none'), ('SO4', 'none'), ('Na', 'moderate'), ('Ca_Mg', 'low'), ('SAR', 'moderate')]
✔ Persian document renders authoritative narrative and still describes additional measured ions (22.539373ms)
✔ Other five locales follow localized fallback, not Persian output (5.051904ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 200.558546

```

## پیگیری CI
در آخرین بازبینی 11 از ۱۲ گروه موفق؛ verify (chemistry). آب: ۲۸ موفق؛ خاک: ۱۹ موفق؛ رابط: ۳۲۴ مورد، ۳۲۳ موفق و صفر شکست (یک مورد غیرموفق اجرایی؛ وضعیت دقیق در گزارش Node). [اجرای کامل](https://github.com/hydrobuddyor2-maker/Ali/actions/runs/50754719642).
