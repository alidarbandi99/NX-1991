# AGENTS — current owner rules

Read the [single current master roadmap and audit](AGRINEST-MASTER-ARCHITECTURE-FA.md) before changing anything. Explicit owner instructions and current source supersede historical plans.

## Authority and change control

Owner directive (2026-12-17): Ali/main is the sole source of truth for all development, audits, builds, and fixes. Do not retrieve, use, edit, synchronize, or save source archives in the ChatGPT Library unless the owner explicitly requests that specific action. A later owner-provided archive may be stored only on explicit instruction; it is not a development checkout. This supersedes earlier automatic Library synchronization and parity instructions.


The authoritative upstream is hydrobuddyor2-maker/Ali, main. Work from the authorized main source. Ali is an independent, evolved successor of HydroBuddy2 and HydroBuddy3. Neither predecessor is an authorized development target. Use Ali/main directly; do not use library archives or alternate source snapshots as the development source. Obtain separate authorization for releases. Do not fork another runtime, engine, database, solver, UI or scientific orchestration layer. In GitHub use reversible scoped commits, compare expected head, never force push. In Work use a single working tree, checkpoint archives and a real changelog. Do not publish, tag releases, commission equipment, or expand scope without explicit owner approval.

One product core: src/horticalc; API and UI are adapters, not competing scientific engines. Read all relevant source and nested instructions, reproduce defects, fix root causes, independently re-audit, then run focused and full regression. Preserve all tests, tolerances, scientific equations, safety gates and accepted features. No mock success, fake values, runtime simulator, hidden fallbacks, test bypasses or crop/lab-specific patches. Test-only instruments must not ship. A passed test or source presence alone is not feature acceptance; report failures, skips, limits and genuine blockers. Continue through authorized criteria; do not mark a package complete until all required evidence is available.

## Scientific and safety invariants

- Preserve original and user-added target profiles, including all 88 previously audited targets; source values, units, provenance and purpose must remain unchanged unless explicitly approved. Do not conflate fertilizer grade pruning with nutrient target retirement.
- Stable chemical identity, declared full assay, N forms, oxide/element basis, hydrate and physical state are primary. Optional trade labels and migration records remain supported; never merge by brand or NPK alone. Preserve user records and explicit migration with numerical equivalence. The audited migration map is in [historical migration map](https://github.com/hydrobuddyor2-maker/HydroBuddy2/tree/archive/pre-cleanup-1405-09-15/docs/project/history/AGRINEST-FERTILIZER-NAME-MIGRATION-FA.md).
- Standard documented nominal composition suffices for ordinary nutrition software. COA, new laboratory samples and physical commissioning are not prerequisites for software acceptance. Unknown evidence, solubility, model limits and mixture compatibility must remain explicit. Do not treat unknown or Trace as measured zero.
- Manual nutritional advisory limits may warn without altering the manual dose; hard constraints, automatic approval and industrial safety remain strict. Preserve independent dose reconstruction, mass and charge checks, model applicability, feasibility diagnostics and published evidence. Do not alter targets or tolerances to obtain green tests.
- One shared PLC architecture, explicit simulated/read-only/physical states, no physical commands or unlocked dispatch without independent commissioning and qualified safety approval. No automatic restart after stop; preserve interlocks, watchdog, timestamps, identity, replay and acknowledgements. Existing test-only virtual PLC can establish software behavior, not hardware acceptance.
- Product provenance, licenses and acceptance fixtures in Ali must be preserved; predecessor links are historical evidence only. Reference sources are not runtime engines. Do not retain obsolete development reports in main.

## Owner-confirmed laboratory and nutrition boundaries (2026-12-11)

- Nutrition owns its source-water entry/analysis, formula, calculation and farmer manual report. Industrial preparation, tanks, injection and PLC review are an explicit farmer-selected continuation, never an automatic physical command.
- Soil laboratory: independent input, interpretation, saved sample and farmer report; only its optional, default-off transfer may send validated diagnostic context to nutrition. Turning it off removes the context, not the laboratory report.
- Plant tissue laboratory: independent analysis, interpretation and farmer report; optional default-off transfer to nutrition, with adjustable diagnostic influence. Influence means existing optimizer priority, not an invented percentage of fertilizer dose. Unapproved laboratory drafts cannot bypass delivery gates.
- When the farmer enables soil or tissue context, preserve the resulting advisory, evidence and applied optimizer priorities in a downloadable manual report. Offer explicit entry into an industrial review of the same result, even if it is not eligible for execution. Never substitute an older stock recipe or unlock an unapproved draft. A nutrient subtraction must have validated units, applicability and evidence; a diagnostic priority alone is not a measured nutrient credit.
- Independent water laboratory and climate laboratory must not send scientific results or control commands to nutrition, tanks or PLC. Read-only dashboard summaries are display only, not a transfer to the optimizer. Keep the two water workspaces distinct.

## Mandatory domain architecture contracts — no new dispersion

Before adding or modifying any domain feature, read its local MASTER-ARCHITECTURE-FA.md and the single master roadmap. All new code, state, scientific logic, specialist translations, reports and data belong to their actual domain owner and existing responsibility-specific submodule. Use public versioned contracts for cross-domain communication and the twelve central services for domain-neutral infrastructure. Do not copy engines or create cross-domain private dependencies. The index of nine domain contracts and the shared-infrastructure contract is maintained in the master roadmap. Verify ownership and regressions before merging.

## Mandatory architecture map and domain-specific rules

The [overall architecture diagram](docs/architecture-map-fa.svg) and [master architecture](AGRINEST-MASTER-ARCHITECTURE-FA.md) govern the product; they do not replace the nine independent domain contracts and the shared-infrastructure contract. Before any change, read the specific owner's local MASTER-ARCHITECTURE-FA.md and follow its twelve rules and domain-specific boundary. The architecture manager is a development governance tool, not a runtime service. Every domain owns its report and PDF content, layout, specialist tables/charts, analysis and export decisions. Shared services provide only domain-neutral rendering, mechanical pagination, printing and download. Do not introduce new dispersion, private cross-domain imports, duplicate scientific logic or duplicate infrastructure. A new violation or unresolved finding attributable to the change blocks acceptance; retain existing checks and report historical findings separately. Record the owner, reason for any new path, public contract impact and before/after audit and regression evidence. No approval solely from a static count.

## Engineering and documents

For any nutrition design or code change, read and obey [the nutrition module architecture contract](docs/NUTRITION-MASTER-ARCHITECTURE-FA.md). This is an ownership contract, not a second roadmap; it does not change climate scope.


Standing owner instruction (2026-12-15): When checking CI, tests or APK builds, automatically investigate every observed actionable failure, correct its verified root cause in Ali/main, and trigger and verify focused and full regression again within available execution access. Do not stop merely to report a failure or ask the owner to repeat the repair instruction. Never delete or weaken tests, suppress lint, change scientific tolerances or bypass safety gates to obtain a pass. Report only concise verified outcomes and genuine blockers (including pending external CI); do not claim unattended work or successful tests/artifacts without evidence. This standing authorization does not authorize unrelated changes or publishing releases.

Plan → Edit → Verify. Source of truth: src/horticalc/, api/, frontend/, data/, recipes/, scripts/, tests/ and .github/. Use existing utilities and patterns; no additional dependencies, scientific algorithm changes, architecture redesign or features outside approved scope. Migrate persisted records explicitly when necessary; no silent compatibility shims. Use shared formatting, units, clipboard and translation services; keep user inputs and scientific identifiers unchanged by locale.

Current user instructions and API/data contracts belong in README.md, CONTRIBUTING.md, RELEASE.md, SECURITY.md and docs/. The single master roadmap is the only active development plan. Do not accumulate separate handoffs, archived reports or copies inside runtime source. Keep only explicitly approved non-executable reference materials in archive/; publish generated audit outputs as CI artifacts. Replace superseded roadmap content in place; do not append milestone reports to the master roadmap. The owner-approved archive/ is separate from runtime and is not a second roadmap. Keep current verified status in that roadmap and actual change evidence in commits and CI: baseline, affected file/function, root cause, commands, counts, exact SHA, result and limits. Never imply a skipped job passed.

Run the canonical test entrypoint:
```bash
python scripts/test.py
```
See [Contributing](CONTRIBUTING.md) and [release instructions](RELEASE.md). Run real UI/API/core/persistence/print acceptance and cross-platform checks for affected changes. Do not declare an APK, installer, AAB, iOS package, release or physical installation ready unless the corresponding artifact and tests actually exist.

## Owner-approved universal UI acceptance checklist (2026-12-09)

- [ ] Read the live source and inventory real routes, states and missing controls before changing a view.
- [ ] Reproduce the approved visual reference in semantic HTML, CSS, JS and coded SVG; no screenshots, raster decorative card art or fake controls. Real scientific/map data remains real and labeled. Preserve original AGRINEST SVG logo.
- [ ] One shared header with search, alerts and profile; one shared five-tab mobile navigation (Home, Modules, Map satellite, Reports, Profile), fixed icon geometry, order and active state. No per-page duplicates on mobile.
- [ ] Central palette, type, spacing and safe-area tokens; edge-to-edge background with protected content, minimum touch targets, scroll reachability, landscape/portrait, narrow/wide, zoom and keyboard checks; no horizontal overflow. Preserve the approved home layout.
- [ ] All six locales; text direction changes without mirroring navigation geometry. Test focus, Back, ESC, touch, keyboard, mouse and persistence.
- [ ] All controls dispatch through existing real controllers, no new scientific engine or industrial commands; retain interlocks and existing data.
- [ ] Preserve the approved V3 vector illustrations and visual quality; any substantial redesign requires owner visual approval. Render actual source, test all routes and error states, compare against reference and regression-test home/other pages.
- [ ] Record the approved page source commit and actual CI evidence; recover previous source through Git history. Do not equate preview or an in-progress workflow with acceptance.

## Owner's source history rule

All independent audit, test harness, build and packaging utilities are maintained in [development-tools](https://github.com/hydrobuddyor2-maker/Ali/tree/development-tools), not tracked in main. Restore the pinned tool files only for development, tests and packaging with `python scripts/restore_audit_tools.py` (or `--source` an extracted pinned checkout). Canonical CI restores them explicitly. Main tracks only the two development entrypoints in scripts/; the runtime native bridges, offline worker and platform assets are owned product source. A source ZIP does not contain the tools or reports branches. Build and direct pytest/npm use require the pinned tool restore first; ordinary installed product execution never does. Do not copy tools into runtime packages or merge the tools branch into main. Reports remain completely independent of both runtime and CI.

Scientific bank rule: convert applicable, verified scientific source values into typed owner-domain data and equations. No runtime access to papers, historical handoffs, or the reports branch. Retain units, applicability, compact provenance and uncertainty; do not turn a manufacturer's advisory schedule into an automatic fertilizer recommendation. Research that has no product consumer belongs outside main.

Owner directive (2026-12-17): Keep read-only scientific literature, obsolete handoffs, and development reports outside main in the dedicated [reports branch](https://github.com/hydrobuddyor2-maker/Ali/tree/reports/reports). Never execute or develop product code from that branch, merge it into main, or add runtime dependencies on it. Keep executable scientific banks and source provenance needed by the product in their owner locations. Test-only sample data belongs in tests/fixtures, not runtime banks. Keep current architecture contracts and required build/test infrastructure in main, but exclude them from distributed runtime. For practical agricultural software, nominal documented composition and finite regression gates suffice; optional research and natural measurement uncertainty are not open architecture defects. Maintain real numerical correctness and safety constraints.

Ali/main is the only development source. The owner has retired duplicate page-code snapshots. Do not recreate `archive/page-codes/` or other parallel page source copies. Recover approved earlier source through Git history. Keep current design contracts, essential reference assets, scientific evidence and required acceptance fixtures. Store temporary development reports as CI artifacts, not runtime files. Do not use ChatGPT Library or integrate unapproved redesigns.

## Bank-backed selections and real values (all pages)

Before designing any page, inventory existing banks, references, presets, inputs, outputs, and routes. Expose every relevant existing choice through accessible, localized, responsive selection panels/dialogs with clear labels, selected states, search/filter for long banks, units and source/scope when applicable. Reuse the existing state and controllers; never create parallel lists or scientific engines. A bank's reference range is a target, not a measurement. Do not invent setpoints, readings, charts, results, counts or telemetry; missing values are em dashes, while real numeric zero is preserved. Configured defaults must be identified as configuration, not measured data. No arbitrary values may be added just to fill a picker. Preserve manual documented entry where the bank has no preset. No selection may issue an industrial actuator command. Test empty, populated, invalid, reset, locale, navigation and selection propagation states before acceptance. Record approved changes in Git history, not duplicate page source archives.
