# V21 — غربال واقعی شکست‌ها (۲۰ دسامبر ۲۰۲۶)
مبنا Main `c2b6e3c7825be6d043c18fd8ee8237da71df68cd`؛ snapshot V19 با manifest قبلی 1511 مسیر، 1509 بایت‌به‌بایت برابر و دو اختلاف فقط workflow Android مطابق compare زنده. کد اصلاح‌شده Main `9a0a450d0f96da7cbd3fcde5f566892ce0dc07be`. Python 3.12.16، pytest 9.2، Node 24.24؛ dependencies محلی جدا. گزارش Claude V20 در پیام مالک دریافت شد؛ در HEAD مبنا STATUS فقط V19 داشت، بنابراین اعداد دو محیط را یکی حساب نمی‌کنیم. 54 گیت بدون تغییر. هیچ فرمول، ضریب، بانک، حل‌گر، گزارش کشاورز، فرمان فیزیکی یا workflow تغییر نکرد.

## شواهد قبل و بعد
- `PYTHONPATH=../deps:src:. OPENBLAS_NUM_THREADS=1 python -m pytest -q --continue-on-collection-errors --tb=short -r fE`: 4051 جمع‌آوری، 3235 پاس، 811 شکست، 5 skip، 4 collection errors در 372.34s. [فهرست تک‌تک 815 خط](LOCAL-V21-PYTHON-QUEUE.txt) و [خام کامل](LOCAL-V21-baseline.log.gz). این baseline پیش از بازیابی کامل ابزار و اصلاح WebView است.
- اصلاح runtime P-06: جایگزینی 12 کاربرد Object.hasOwn با Object.prototype.hasOwnProperty.call در 8 فایل owner-local (`shell.js`, `atlas/land_raster.js`, `dashboard/dashboard.js`, `dashboard/dashboard_api.js`, `settings/settings_overview.js`, `settings/settings_routes.js`, `nutrition/farmer_stock_settings.js`, `nutrition/batch_credit_contract.js`). syntax هر 8، guard قدیمی WebView 1/1، Node 352/352، 0 skip/cancel. [Node](LOCAL-V21-node.log). بدون افزودن وابستگی متقابل.
- P-01: 200/200 ماتریس قبلاً 422 (body.injection). هر 200 case سه آرایش، جمعاً 600 بررسی 422 برای اتصال ممنوع + 600 محاسبه و مقایسه عددی آماده‌سازی؛ تمام assertهای عددی قدیمی محفوظ. [200](LOCAL-V21-matrix-200.log).
- P-06: چهار شکست شمار 88→103 با حفظ همه assertها، تست استقلال 88 اصل + 15 افزوده، بسته 6/6. سه شکست مسیر CLI/HTTP و دو شکست health/entry به قرارداد واقعی مالک منتقل؛ بسته 19/19. [6](LOCAL-V21-profile-count.log) / [19](LOCAL-V21-contracts-fixed.log). 7 فایل آزمون آرشیوی با اصل محفوظ، manifest SHA به‌روز؛ [تطبیق](LOCAL-V21-ARCHIVE-MIGRATION.json).
- P-08: بازیابی 32 فایل پین‌شده از development-tools با SHA مطابق؛ 4 شکست آب 20885/21666 با بازیابی prepare_lab_fixture رفع، بسته متمرکز 27/27. ابزار فقط در checkout موقت؛ بازیابی کل ابزار و مستندات هنوز کامل نیست. [27](LOCAL-V21-focused.log).
- P-02: چهار collection با جابه‌جایی import تاریخی به محدوده مورد نیاز صرفاً در کپی تشخیصی تفکیک شدند؛ 122 case، 34 موفق، 88 ناموفق. نه حذف و نه جایگزینی صوری؛ این تغییر تشخیصی به آرشیو فعال انتقال نیافته. [خام](LOCAL-V21-collection-isolated.log.gz). موارد C13/C14 export/watchdog/lock باید روی مالک فعلی و شبیه‌سازی مستقل بازنویسی شوند؛ PLC قدیمی برنگردد.
- 214 شناسه از 811 baseline در rerun متمرکز تأیید شده‌اند (200 ماتریس + 9 مهاجرت مسیر/شمار + 4 ابزار + 1 runtime). 597 شناسه baseline هنوز تعیین تکلیف نهایی نشده‌اند؛ عدد جاری پس از rerun کامل مشخص می‌شود. هیچ شکست علمی پنهان نشده؛ [شواهد علمی](LOCAL-V21-actual.log). 
- P-03 در انتظار تصمیم مالک: N_NO3 21.176/23.999 در برابر 20؛ NH4 10.98149 در برابر 10.1675؛ status targets_missed در برابر feasible؛ config as_targets در برابر n_total_only؛ سایر اختلافات در لاگ خام، بدون تغییر علم.
- P-04/P-05/P-07/P-09 هنوز باز؛ UI/DOM واقعی/PDF/Worker/آفلاین/benchmark/CI/APK اجرا نشده. P-10: مخرج گیت‌ها 54، وضعیت قبلی G01/G03/G44 ثبت‌شده، G46 همچنان OPEN؛ ادعای صفر نداریم.

## گروه‌بندی 811 شکست baseline (نه تعداد عیب مستقل)
| فایل | تعداد |
|---|---:|
| `tests/test_nutrition_delivery_matrix.py` | 200 |
| `tests/test_nutrition_delivery_acceptance.py` | 195 |
| `tests/test_injection_session.py` | 139 |
| `tests/test_plc_panel_contract.py` | 73 |
| `tests/test_extended_stock_delivery.py` | 48 |
| `tests/test_preferences.py` | 24 |
| `tests/test_solver_validation.py` | 21 |
| `tests/test_windows_ble.py` | 19 |
| `tests/test_frontend_browser_smoke.py` | 14 |
| `tests/test_frontend_i18n.py` | 9 |
| `tests/test_project_metadata.py` | 9 |
| `tests/test_documentation.py` | 6 |
| `tests/test_frontend_themes.py` | 6 |
| `tests/test_climate_module_layout.py` | 4 |
| `tests/test_science_isolation.py` | 4 |
| `tests/test_agrinest_yara_soil.py` | 3 |
| `tests/test_cli_solver_config.py` | 3 |
| `tests/test_frontend_module_architecture.py` | 3 |
| `tests/test_independent_nutrients.py` | 3 |
| `tests/test_nutrient_diagnostics.py` | 3 |
| `tests/test_balanced_nutrients.py` | 2 |
| `tests/test_fertilizer_migration.py` | 2 |
| `tests/test_frontend_serving.py` | 2 |
| `tests/test_nutrition_architecture_audit.py` | 2 |
| `tests/test_relative_minimax.py` | 2 |
| `tests/test_relative_minimax_bank.py` | 2 |
| `tests/test_solver_n_total_governor.py` | 2 |
| `tests/test_stock_solutions.py` | 2 |
| `tests/test_agr001_reference_bank.py` | 1 |
| `tests/test_agrinest_lab_20885.py` | 1 |
| `tests/test_domain_contracts_v1.py` | 1 |
| `tests/test_evaluated_remedies.py` | 1 |
| `tests/test_material_quality.py` | 1 |
| `tests/test_nutrient_bounds.py` | 1 |
| `tests/test_nutrition_head_to_head.py` | 1 |
| `tests/test_soil_lab_analytics.py` | 1 |
| `tests/test_solver_mass_nnls.py` | 1 |

اقدام بعد: P-08 تکمیل ابزار، P-02 مهاجرت آزمون‌های معتبر 4 فایل؛ P-01 با اولویت extended_stock_delivery سپس session/panel/BLE/acceptance؛ مهاجرت ادله مستقل صنعتی و بازنشستگی مستند فقط قرارداد ممنوع؛ P-04/P-05/P-06؛ P-03 تصمیم مالک. G46 بسته نشده.
