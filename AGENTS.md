# فرمان حاکم V32 — تفکیک علت باز بودن و رفع موضعی (۲۰ دسامبر ۲۰۲۶)
این فرمان بر ترتیب‌ها و تعریف‌های متعارض تاریخی مقدم است. مبنای محلی V31؛ انتقال Main فقط پس از تطبیق HEAD و مجوز مالک. چهار مرحله: تکمیل قابلیت، رفع نقص واقعی، آزمون مستقل، پذیرش/مستندات.
- OPEN به تنهایی وضعیت اجرایی معتبر نیست. هر G به بندهای اتمی با شناسه Gxx.n تقسیم شود. برای هر بند: مالک، فایل/تابع/خط یا مسیر قابلیت، رفتار مورد انتظار، رفتار مشاهده‌شده، شاهد، علت باز بودن، شدت، اقدام دقیق، وضعیت پیاده‌سازی و آزمون جدا ثبت شود. بندهای سالم دست‌نخورده بمانند؛ نقص یک نام یا کلید فقط همان بند را باز نگه دارد نه کل موتور.
- علت‌ها: CODE_MISSING (قابلیت ناقص)، CODE_DEFECT (خرابی اثبات‌شده)، ARCH_DEFECT (نقض اثبات‌شده)، SOURCE_REVIEW (نیازمند بررسی سورس)، TEST_ONLY (فقط آزمون باقی)، LEGACY_TEST (قرارداد منسوخ اثبات‌شده)، DOC_ONLY (نام/متن/سند بدون اثر runtime)، SCIENCE_EXTERNAL (کالیبراسیون/تحقیق مستقل)، ENV_BLOCKED (مانع محیط)، ACCEPTANCE_ONLY (پذیرش نهایی). علت نامعلوم را SOURCE_REVIEW ثبت کن، نه نقص قطعی.
- شدت: P0 ایمنی/خرابی بحرانی، P1 قابلیت اصلی یا معماری، P2 نقص محدود، P3 متن/نام/مستند. یک typo اگر import/API را می‌شکند DOC_ONLY نیست. نام قدیمی در تست بدون مصرف runtime، نقص موتور نیست؛ قرارداد جدید را مستند و تست معادل را حفظ کن. یک ریشه مشترک را یک بار در مالک اصلاح و همه موارد وابسته را لینک کن.
- وضعیت کدنویسی مستقل: DONE_SOURCE / PARTIAL / NOT_IMPLEMENTED / UNKNOWN. اگر مسیر کامل است DONE_SOURCE ثبت شود حتی اگر آزمون باقی باشد؛ پذیرش آزمون‌نشده اعلام نشود. درصد کدنویسی از بندهای اتمی با مخرج ثابت و UNKNOWN جدا؛ درصد آزمون جدا. تعداد شکست‌ها معادل تعداد نقص نیست. هیچ درصد از حجم متن یا حدس تولید نشود.
- ابتدا بررسی سورس و اصلاح موضعی؛ اجرای جامع در مرحله ۳، آزمون کوچک ضروری برای تشخیص/ایمنی مجاز. نقص کوچک مانع ادامه سایر قابلیت‌ها نیست. کالیبراسیون، COA و تحقیق علمی خارج صف کدنویسی؛ الگوریتم، 79 کود، 103 فرمول، ضرایب و گزارش کشاورز ثابت. حفاظت صنعت و منع فرمان فیزیکی تا تأیید مستقل پابرجا.
- هیچ تست معتبر برای سبزسازی حذف/تضعیف نشود. هیچ بازنویسی کل موتور برای یک شکست یا نام منسوخ. هر بسته با تغییر واقعی، شاهد و بند باقی‌مانده ثبت شود؛ تاریخچه حفظ شود. جدول اولیه علت‌ها در `reports/mission-to-zero/priorities/OPEN-REASONS-FA.md` است؛ این جدول ممیزی سورس نیست و عامل باید علت واقعی را با شاهد جایگزین کند.

---

# فرمان اجرایی مالک — ۲۰ دسامبر ۲۰۲۶ — V31
مبنای محلی: V30 merged updated. ترتیب الزام‌آور: ۱ تکمیل کدنویسی، ۲ رفع نقص واقعی، ۳ آزمون مستقل، ۴ پذیرش و مستندات. این فرمان ترتیب اجرا را جایگزین می‌کند نه الزامات علمی، معماری یا ایمنی را. ۵۴ معیار اصلی و تاریخچه محفوظ‌اند. وضعیت هر معیار در چهار محور جدا ثبت شود: پیاده‌سازی، نقص واقعی، آزمون، پذیرش. وضعیت قدیمی فقط شاهد تاریخی است؛ بدون بررسی سورس درصد کدنویسی قطعی اعلام نشود. هیچ کمپین جامع در مرحله اول اجرا نشود؛ بررسی ایستا و آزمون هدفمند ضروری ایمنی مجاز است. هیچ استفاده فیزیکی از صنعت پیش از تأیید ایمنی. Main بدون تطبیق HEAD و مجوز تغییر نکند.

مسیر چهار سند اجرایی: `reports/mission-to-zero/priorities/INDEX-FA.md`

---

# AGENTS — mandatory owner rules

## فرمان جدید مالک — ۱۹ دسامبر ۲۰۲۶: گزارش‌دهی اجباری و نسخه دانلودی
این فرمان در موارد تعارض بر ممنوعیت قبلی حضور گزارش در Main و منع گزارش‌نویسی روزمره مقدم است. پوشه `reports/` در ریشه Main نسخه دانلودی گزارشات است؛ شاخه reports نیز حفظ شود. هیچ گزارش یا آزمون وارد runtime، موتور علمی یا بسته اجرایی نشود. هر عامل قبل از کار، AGENTS، سند مأموریت، reports/mission-to-zero/STATUS-FA.md و گزارش زنده شاخه reports را بخواند و اختلاف نسخه را تعیین کند. پس از هر بسته و پیش از تحویل یا توقف، حتی در صورت شکست یا محدودیت، در همین پوشه reports گزارش واقعی ثبت کند و شاخه reports را نیز همگام کند؛ ثبت گزارش شرط پذیرش کار است. گزارش شامل تاریخ، HEAD دقیق سورس آزموده‌شده، مالک، فایل/تابع، تغییر واقعی، فرمان و محیط آزمون، تعداد کل/موفق/ناموفق/لغو/ردشده، نام و خطای هر شکست، شواهد خام، نتایج علمی و اختلاف با مبنا، موارد اجرا نشده، موانع و اقدام بعدی باشد. آزمون ایستا از عملکردی جدا شود؛ بدون شواهد هیچ ادعای موفقیت یا درصد قطعی نکنید. هر آزمون و شکست و اصلاح علمی/فنی ثبت شود؛ تاریخچه پاک یا بازنویسی نشود. STATUS-FA.md باید آخرین checkpoint و پیوند شواهد را نشان دهد؛ گزارش قدیمی V46 برای V48 معتبر نیست. گزارش‌های کشاورز و فرمول‌ها دست‌نخورده بمانند. بدون force push، بدون اجرای CI یا build ناخواسته. این دستور به همه عامل‌ها و هر نه مالک اعمال می‌شود.

## فرمان قطعی تکمیل مأموریت — REQUIRED BEFORE ANY WORK
**Every agent MUST first read [AGRINEST-MISSION-TO-ZERO-FA.md](AGRINEST-MISSION-TO-ZERO-FA.md) and the [live status ledger](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/mission-to-zero/STATUS-FA.md)**, in addition to this file, the canonical master and relevant owner map. The 54 fixed acceptance gates are binding until explicitly changed by the owner. Fix actual defects at their owner, update the reports-branch ledger after each verified change, and continue until zero confirmed repairable defects remain. The mission contract is the sole owner-authorized additional directive in product Main; logs, reports, tests and evidence remain in reports, tools in development-tools. Do not weaken checks or use estimated completion percentages.

## 🛑 ABSOLUTE OWNER LAW — MODULE REMOVABILITY / قانون حذف‌پذیری مستقل

**NON-NEGOTIABLE — applies to every domain, module and function.** Physically removing any domain, or removing its UI independently, must not break the startup, navigation, calculations, API, storage or reports of any remaining domain. No mandatory cross-domain import, state, callback or runtime registration; shared infrastructure must tolerate an absent domain. Authorized optional contracts must remain inert or fail safely when either owner is absent. Verify by physical exclusion in a temporary copy before accepting work. Any violation is a blocking architecture defect: fix the source; never waive the gate.

**دستور قطعی مالک:** حذف فیزیکی هر بلوک یا رابط کاربری آن نباید هیچ بلوک دیگری را مختل کند. این قانون برای تک‌تک توابع نیز الزامی است. تخلف، نقص معماری و مانع پذیرش است؛ اصلاح واقعی و آزمون حذف فیزیکی الزامی است.

# 🛑 FORBIDDEN / ممنوع — OWNER ORDER

- No scattered code, private or public cross-domain calls, unapproved bridges, shared PDF/report engines, circular dependencies or parallel scientific engines. Repair actual source within its existing owner.
- Exactly one canonical master architecture at root of main (AGRINEST-MASTER-ARCHITECTURE-FA.md) and nine domain maps at their fixed paths in reports. Never move or duplicate maps without explicit owner approval. No development reports in main. No routine report-writing. A short commit message is enough; necessary documents only in the existing external owner location with explicit approval. Do not distribute Git history or reports with the product.
- This is practical agricultural software, not an AI laboratory or research project. Finish a domain using validated equations, documented nominal data, applicable safety limits and finite software regression. No new laboratory tests, COA, university comparisons or perfect physical prediction as completion conditions. Close completed work; reopen only for a reproducible material defect or owner instruction. No research queues or progress narratives.
- User-facing language must be concise, actionable and professional. No research disclaimers, repeated caveats, defeatist filler or AI development commentary. Preserve actual missing-input indicators and necessary safety/error messages; never fabricate values or suppress real safety limits. No changing tests to claim completion.

## Authority and change control

- Ali/main is the only authorized product source. No ChatGPT Library as an independent development source (owner-authorized synchronization of the verified main snapshot is allowed), predecessor repositories, alternate source snapshots, parallel engine, solver, database or runtime. Never force push. Verify live HEAD and use scoped reversible commits. Preserve concurrent work. Releases, builds or physical commissioning require the applicable owner authorization.
- Before any work, including read-only audit or a one-line change, read AGENTS.md, the [canonical master](AGRINEST-MASTER-ARCHITECTURE-FA.md), and relevant reports and domain contracts in the reports branch, unless the owner explicitly waives or prohibits reports access for that task. Identify the actual owner of each file, function and line; correct only within its existing owner and scope. No scattering, unnecessary moves, parallel implementations or modifications outside the owner without explicit authorization. Current owner instructions and actual source supersede historical plans.
- Work from actual source, reproduce defects, correct root causes and validate with real regression. Do not invent passing results, suppress checks, weaken assertions, tolerances, safety or accepted features. Report blockers and skipped verification accurately. A static count is not functional acceptance.

## Scientific and product integrity

- Each domain exclusively owns all scientific logic, API, UI, state, data, reports, PDF generation, printing and pagination. No shared reporting/PDF service. Only the eight public services defined in the canonical master are central. Domain storage and output ownership remain private; stateless/data-neutral atomic-write and ready-byte download primitives may be reused without creating a shared storage or reporting engine.
- Preserve original/user targets (including the 88 baseline profiles), source values, units, provenance, identity and purpose. Stable full chemical assay, N forms, oxide/element basis, hydrate and physical state are primary; never merge by brand or NPK alone. Preserve user records and explicit migrations with numerical equivalence.
- Preserve independent dose reconstruction, mass/charge balance, applicability, feasibility, compatibility, unknown/Trace distinction and hard safety constraints. Manual advisory limits may warn without changing doses. Never alter scientific limits to pass tests. Published nominal composition suffices for software acceptance; do not invent data or claim physical validation. COA, new samples and physical commissioning are not software acceptance prerequisites.
- One PLC architecture with explicit simulated/read-only/physical states. No physical commands or unlocked dispatch without independent commissioning and qualified safety approval. Preserve interlocks, watchdog, timestamps, identity, replay, acknowledgement and no automatic restart after stop.
- Scientific banks contain typed verified data, units, applicability, provenance and uncertainty, not archived research. Preserve legal notices, acceptance fixtures and farmer reports, storage, migration and backups. No runtime access to reports or historical papers.

## Laboratory and nutrition ownership

- Nutrition exclusively owns its source water, scientific formulation and scientific stock preparation. Industrial is independent; its scientific engine will be designed later. No runtime connection, shared scientific state, compatibility wrapper, or reverse data flow is authorized. No Nutrition-to-Industrial interface or schema exists. A future, explicitly owner-authorized numeric-only export contract may be designed separately; no transport, consumer registration, activation or automatic execution is permitted. Independent equipment protections remain mandatory.
- Nutrition owns all inputs. Soil, tissue, drainage and environmental measurements are entered manually inside Nutrition. All cross-owner data bridges, including laboratory JSON intake and industrial numeric handoff, are prohibited. Preserve independent laboratory reports.
- All other inter-domain data/control bridges are forbidden. Public API status does not authorize a bridge. Independent page navigation is allowed.

## Product UI and engineering

- Shared shell and graphics templates are the editable sources; domain HTML fragments stay with owners. frontend/index.html is generated. Use the archived runner in a disposable checkout for HTML composition; preserve exact parity.
- Preserve approved visual references, shared header/mobile five-tab navigation, SVG logo and coded vector illustrations. No decorative screenshots or fake controls. Central tokens and safe areas; test all locales with fixed LTR application layout and natural text direction; retain approved report/PDF layouts; keyboard/touch, Back/ESC, focus, responsive widths and persistence. Substantial redesign requires owner approval.
- Use existing banks, presets, controls and routes; present real values and units with provenance. Missing data is not zero; reference targets are not measurements. Do not invent telemetry or setpoints. Accessible selection panels preserve manual entry and do not actuate hardware.
- For authorized verification, use the archived runner and relevant focused/full regression only in a disposable checkout. Preserve scientific checks and real UI/API/persistence/print/platform acceptance. Do not claim installer, APK, AAB, iOS, release or physical acceptance without corresponding evidence. No unrelated refactoring or new dependencies without approval.

## Source hygiene

- OWNER LAW: all development tests, test fixtures, test runners and test-only workflows belong exclusively to `reports/reports/tests/archived-suite`, grouped by owner. Never commit or restore them into product main. For authorized verification, restore selected tests at their original paths only in a disposable checkout; runtime validation and equipment protections remain inside their owners.

- Main contains product source, scientific runtime data, legal notices, essential README/AGENTS/SECURITY, the single canonical master architecture, and necessary build entrypoints. No tracked reports, audit exports, progress logs, handoffs, duplicated design snapshots or unnecessary documentation. Store meaningful documents in [reports](https://github.com/hydrobuddyor2-maker/Ali/tree/reports/reports) and independent utilities in [development-tools](https://github.com/hydrobuddyor2-maker/Ali/tree/development-tools); never merge those branches into main.
- Restore pinned tools with `python scripts/restore_audit_tools.py`; use `--documents` only for engineering documentation checks and release metadata. No runtime dependency on either external branch. Keep source ZIPs and distributed runtime free of restored tools/documents.
- Record implementation evidence in commits and authorized CI artifacts, not new reports in main. Documentation edits are not product implementation. Recover earlier code from Git history. The archived runner is for disposable engineering checkouts only.
