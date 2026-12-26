# CL164 — دفتر تغییرات (معادل ثبت commit؛ ZIP تاریخچه Git ندارد)
مسیر فایل‌ها: src/horticalc/climate/private_expert/. آزمون و build اجرا نشده؛ فقط AST و pyflakes برای نام تعریف‌نشده در فایل‌های تغییرکرده.

## قبل از Claude (CL164 اولیه، طبق گزارش همان عامل)
- model_selection: ایزوله‌سازی خطا و fallback؛ خودبازبینی عددی؛ علامت عدم قطعیت روی گزینه‌ها.
- coupled_energy: پالایش تطبیقی بازه ریشه. coupled_dynamic: گام زمانی تطبیقی.
- uncertainty: انتشار همبسته مرتبه اول. field_calibration: خطای معیار و همبستگی پارامترها.

## C1 — توازن آب بستر، رشد و کربن (۰۲)
- plant_feedback.py: start_rootzone، update_rootzone، محدودیت آبی رشد، تنفس رشد.
- coupled_dynamic.py: پتانسیل ریشه از آب پیش‌بینی‌شده؛ خلاصه آب و CO₂ خالص گیاه.
- coupled_physiology.py، greenhouse_thermodynamics.py، uncertainty.py: استفاده از plant_net_co2_mol_plant؛ ادامه آب بستر در حلقه گیاه–هوا.

## C2 — تعارض داده‌ها (۰۴)
- physiology_input_bridge.py: تفکیک گردکردن و خطای حسگر از تعارض؛ جزئیات تعارض.
- model_selection.py: تعارض توازن آب با سنجش.

## C3 — مداخله‌های علّی (۰۶، ۱۲)
- causal.py: interventions و intervention_lines.
- model_selection.py و conversation_intelligence.py: گزارش و پاسخ «چرا/علت».

## C4 — حافظه فیزیولوژیک و هیدرولیک (۱۱)
- physiological_memory.py: advance_stress و vulnerability.
- plant_feedback.py، coupled_dynamic.py: بازیابی نامتقارن تنش و حافظه افت آوندی.
- model_selection.py: خط گزارش افت آوندی.

## C5 — ثبت پارامترها (۰۵، ۱۰، ۱۵)
- crop_physiology.py: واحد و دامنه پارامترهای جدید. uncertainty.py: محورهای مجاز.
