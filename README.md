# AGRINEST — independent development tools

This branch contains development and build tooling only. It is not a product source or a second engine. Ali/main owns all scientific logic, UI, native runtime adapters, data, and contracts. Restore the pinned tool revision into an ignored development checkout with `python scripts/restore_audit_tools.py`. Never merge this branch into main. No installed product or runtime API accesses this branch.

Tool groups: architecture and UI audit; domain-specific browser and scientific acceptance (nutrition, industrial, climate, soil, water, tissue, atlas, dashboard, settings); cross-platform integration and packaging; build and release automation. The original relative script paths are retained for existing consumers. Mobile and offline runtime code is supplied by main, not this branch.

Source snapshot: 22b17222a6f1aa1d2e928106ceb966bea16de01f.
