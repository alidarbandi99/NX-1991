# CL146 — اتصال شواهد مدل‌های آب، نور، ریخت‌شناسی و کربن
- مالک: Climate & Physiology. تاریخ: 2026-12-26.
- منبع انحصاری: AGRINEST-MASTER-CL149-FULL-20261226-023121.zip
- SHA256 مبنا: d52c6aed366e882e24d816611d97aafa70599ae68acefe178150dbab0ebcc12c
- این یک checkpoint روی CL149 است؛ شماره .installed-version بدون تغییر باقی می‌ماند؛ CL147 تا CL155 در این بسته تکمیل اعلام نمی‌شوند.
- گیت CL146.1: CODE_MISSING — قرارداد ورودی نور تاج پوشش و تاریخچه کامل نور/تقاضای کربن در ManualClimateReading نبود. افزودن schema اختصاصی و کنترل مرجع، تاریخ، ترتیب و شکاف داده. DONE_SOURCE؛ آزمون تولید مصنوعی و رد ورودی نامعتبر: موفق.
- CL146.2: CODE_DEFECT — canopy_light_layers.analyze و carbon_capacity.analyze از شمار برگ و میانگین سطح استفاده می‌کردند و اندازه‌گیری مستقیم سطح برگ نادیده گرفته می‌شد. استفاده از محاسبه موجود plant_morphology؛ حفظ تقدم اندازه‌گیری. DONE_SOURCE؛ آزمون تولید: موفق.
- CL146.3: CODE_MISSING — cross_model_reasoning و evidence_network فقط چند شاخص آب و کربن را عبور می‌دادند. اتصال شواهد نور، بار میوه، LAI سه مدل، عرضه و تقاضای کربن، بازسازی موازنه، نسبت پوشش و تشخیص تعارض با حفظ واحد و مبنا. DONE_SOURCE؛ آزمون مسیر واقعی و تعارض: موفق.
- CL146.4: CODE_DEFECT — شواهد لحظه‌ای و بودجه کامل روزانه می‌توانستند به عنوان هم‌زمان توصیف شوند؛ مرجع و تاریخ مشخص نبود. تاریخ گذشته کامل، مرجع مدل/داده، تفکیک زمانی و توقف استنتاج مشترک در تعارض. DONE_SOURCE؛ آزمون هدفمند موفق.
- وضعیت پذیرش میدانی: اجرا نشده. قیود حلگر همزمان CL147، مقایسه چندهدفه CL148، پیش‌بینی CL149، بانک محصول و عدم قطعیت و گفت‌وگو، UI کامل و اعتبارسنجی CL150–155 هنوز موضوع مراحل جداگانه هستند.
- آزمون: Python 3.12.16، مسیر خصوصی src، 14 آزمون جدید unittest موفق و اجرای مستقیم 9 تابع آزمون موجود از test_cl145_hydraulic_bridge.py، test_cl146_cross_model.py، test_cl148_joint.py موفق. pytest در محیط نصب نبود؛ کمپین جامع، APK، حذف فیزیکی بلوک و GitHub/CI اجرا نشده است. AST همه فایل‌های Python اقلیم موفق. پارامترهای نمونه تماما مصنوعی و نه پروفایل معتبر محصول هستند. هیچ فرمان خودکاری صادر نشد.
- هیچ تغییری در سایر بلوک‌ها، خدمات عمومی، UI، پوسته، Analyzer و کد coupled_energy.py (هر دو اصلاح CL147) اعمال نشد.
test_complete_real_production_path (__main__.Integration.test_complete_real_production_path) ... ok
test_conflicting_carbon_light_and_lai (__main__.Integration.test_conflicting_carbon_light_and_lai) ... ok
test_current_day_rejected (__main__.Integration.test_current_day_rejected) ... ok
test_gap (__main__.Integration.test_gap) ... ok
test_invalid_coefficient (__main__.Integration.test_invalid_coefficient) ... ok
test_invalid_seed_and_units (__main__.Integration.test_invalid_seed_and_units) ... ok
test_measured_leaf_wins (__main__.Integration.test_measured_leaf_wins) ... ok
test_missing_history_endpoint (__main__.Integration.test_missing_history_endpoint) ... ok
test_missing_optional_data (__main__.Integration.test_missing_optional_data) ... ok
test_missing_provenance (__main__.Integration.test_missing_provenance) ... ok
test_no_carbon_history (__main__.Integration.test_no_carbon_history) ... ok
test_no_double_count_leaf_respiration (__main__.Integration.test_no_double_count_leaf_respiration) ... ok
test_no_light_calibration (__main__.Integration.test_no_light_calibration) ... ok
test_zero_light (__main__.Integration.test_zero_light) ... ok

----------------------------------------------------------------------
Ran 14 tests in 0.189s

OK
