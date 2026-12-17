#!/usr/bin/env bash
# Build-only Maven mirror policy for generated Capacitor Gradle projects.
# Reapply after every cap sync, which can regenerate cordova build scripts.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true ]] || exit 0
python3 - "$1" <<'PY'
from pathlib import Path
import re
import sys

project = Path(sys.argv[1])
mirror = "https://maven-central.storage-download.googleapis.com/maven2/"
roots = [project / "android", project / "node_modules" / "@capacitor"]
changed = 0
found_mirror = False
for root in roots:
    for path in root.rglob("*.gradle"):
        if not path.is_file() or ".gradle" in path.relative_to(root).parts or "build" in path.relative_to(root).parts:
            continue
        source = path.read_text(encoding="utf-8")
        updated = re.sub(r"\bmavenCentral\s*\(\s*\)", f"maven {{ url = uri('{mirror}') }}", source)
        updated = updated.replace("https://repo.maven.apache.org/maven2/", mirror)
        updated = updated.replace("https://repo.maven.apache.org/maven2", mirror.rstrip("/"))
        found_mirror = found_mirror or mirror in updated
        if updated != source:
            path.write_text(updated, encoding="utf-8")
            print(f"P0 Maven Central mirror: {path.relative_to(project)}")
            changed += 1
if not found_mirror:
    raise SystemExit("No generated Gradle Maven Central declarations found; inspect template")
print(f"P0 Gradle mirror verified; {changed} file(s) updated")
PY
