# AGRINEST Architecture Manager (developer-only prototype)

Repository-specific offline scanner and conservative repair assistant. Uses the repository’s existing locked Acorn/PostCSS dependencies; install them with the existing npm workflow, or supply existing offline parsers via NODE_PATH. No bundled duplicate parser or runtime engine. Python 3.10+ and Node.js 18+.

From the repository root: `python scripts/architecture-manager/selftest.py` and `python scripts/architecture-manager/run_auto.py . ../Ali-architecture-output`. The latter writes only a new isolated output directory and report. It never writes to the input, pushes, launches CI, or triggers equipment. Use the existing `scripts/audit_nutrition_architecture.py` and `scripts/ui-coverage-audit/audit.py` as the authoritative domain audit gates. A heuristic candidate count is not a violation count or 100% acceptance.

The unattended runner repeats isolated repair passes to a fixed point (default limit: eight passes). The report records each pass, total applied edits and an explicit stop reason; unresolved review candidates never imply acceptance. Only literal `var()` reads in presentation attributes are distinguished from possible token overrides; scripts and other token occurrences remain protected.
