# AGENTS — mandatory owner rules

## Authority and change control

- Ali/main is the only authorized product source. No ChatGPT Library, predecessor repositories, alternate source snapshots, parallel engine, solver, database or runtime. Never force push. Verify live HEAD and use scoped reversible commits. Preserve concurrent work. Releases, builds or physical commissioning require the applicable owner authorization.
- Before changes read the [master architecture](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/AGRINEST-MASTER-ARCHITECTURE-FA.md), the relevant domain contract linked there and, for nutrition, the [nutrition contract](https://github.com/hydrobuddyor2-maker/Ali/blob/reports/reports/docs/NUTRITION-MASTER-ARCHITECTURE-FA.md). Explicit current owner instructions and actual source supersede historical plans.
- Work from actual source, reproduce defects, correct root causes and validate with real regression. Do not invent passing results, suppress checks, weaken assertions, tolerances, safety or accepted features. Report blockers and skipped verification accurately. A static count is not functional acceptance.

## Scientific and product integrity

- One scientific core, src/horticalc; API and frontend are adapters. Each domain owns its scientific logic, API, controller, HTML, CSS, JS, state, validation, data and report/PDF content in its existing owner locations. No private cross-domain imports, duplicate engines or new dispersion. Use only explicit public versioned contracts and the twelve shared domain-neutral services. Shared rendering, pagination, printing, units, formatting, clipboard, six-language translation, palette, typography, shell and navigation remain central.
- Preserve original/user targets (including the 88 baseline profiles), source values, units, provenance, identity and purpose. Stable full chemical assay, N forms, oxide/element basis, hydrate and physical state are primary; never merge by brand or NPK alone. Preserve user records and explicit migrations with numerical equivalence.
- Preserve independent dose reconstruction, mass/charge balance, applicability, feasibility, compatibility, unknown/Trace distinction and hard safety constraints. Manual advisory limits may warn without changing doses. Never alter scientific limits to pass tests. Published nominal composition suffices for software acceptance; do not invent data or claim physical validation. COA, new samples and physical commissioning are not software acceptance prerequisites.
- One PLC architecture with explicit simulated/read-only/physical states. No physical commands or unlocked dispatch without independent commissioning and qualified safety approval. Preserve interlocks, watchdog, timestamps, identity, replay, acknowledgement and no automatic restart after stop.
- Scientific banks contain typed verified data, units, applicability, provenance and uncertainty, not archived research. Preserve legal notices, acceptance fixtures and farmer reports, storage, migration and backups. No runtime access to reports or historical papers.

## Laboratory and nutrition ownership

- Nutrition owns source-water entry/analysis, formulas, calculations and farmer manual reports. Industrial preparation, tanks, injection and PLC review are explicit farmer-selected continuation, not automatic physical commands.
- Soil and tissue laboratories own their independent inputs, interpretation, records and farmer reports. Only explicit, default-off validated public context may transfer to nutrition. Soil/tissue transfer controls remain visible but inactive until the scientific credit model and integration are complete and validated; nutrition source water is unaffected. Turning off context never deletes laboratory reports. Diagnostic priority is not a nutrient dose credit; no unvalidated subtraction or draft bypass.
- When authorized context is enabled, preserve evidence, advisory and applied optimizer priorities in the downloadable manual report; offer review of the same result without substituting old stock recipes or unlocking unapproved drafts.
- Independent water, climate and atlas do not feed nutrition, tanks or PLC. Dashboard summaries are read-only display.

## Product UI and engineering

- Shared shell and graphics templates are the editable sources; domain HTML fragments stay with owners. frontend/index.html is generated. Use `python scripts/test.py --compose-html` for composition only; preserve exact parity.
- Preserve approved visual references, shared header/mobile five-tab navigation, SVG logo and coded vector illustrations. No decorative screenshots or fake controls. Central tokens and safe areas; test all locales, RTL/LTR, keyboard/touch, Back/ESC, focus, responsive widths and persistence. Substantial redesign requires owner approval.
- Use existing banks, presets, controls and routes; present real values and units with provenance. Missing data is not zero; reference targets are not measurements. Do not invent telemetry or setpoints. Accessible selection panels preserve manual entry and do not actuate hardware.
- Use the canonical `python scripts/test.py` and relevant focused/full regression for authorized verification. Preserve scientific checks and real UI/API/persistence/print/platform acceptance. Do not claim installer, APK, AAB, iOS, release or physical acceptance without corresponding evidence. No unrelated refactoring or new dependencies without approval.

## Source hygiene

- Main contains product source, scientific runtime data, legal notices, essential README/AGENTS/SECURITY, regression tests/fixtures and necessary build/verification entrypoints. No tracked reports, audit exports, progress logs, handoffs, duplicated design snapshots or unnecessary documentation. Store meaningful documents in [reports](https://github.com/hydrobuddyor2-maker/Ali/tree/reports/reports) and independent utilities in [development-tools](https://github.com/hydrobuddyor2-maker/Ali/tree/development-tools); never merge those branches into main.
- Restore pinned tools with `python scripts/restore_audit_tools.py`; use `--documents` only for engineering documentation checks and release metadata. No runtime dependency on either external branch. Keep source ZIPs and distributed runtime free of restored tools/documents.
- Record implementation evidence in commits and authorized CI artifacts, not new reports in main. Documentation edits are not product implementation. Recover earlier code from Git history. The canonical runner rejects tracked development documentation and independent scripts.
