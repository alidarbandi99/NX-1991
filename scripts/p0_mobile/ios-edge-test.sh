#!/usr/bin/env bash
# Real native iOS touch acceptance, isolated from the clean product and
# existing online/relaunch smoke. The UI test is never shipped.
set -euo pipefail
project="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
# Separate UI-test products from the original application archive.
build="$(cd "$2" && pwd)-edge-tests"
mkdir -p "$3"
out="$(cd "$3" && pwd)"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ruby -e 'require "xcodeproj"' || gem install --user-install xcodeproj -v 1.27.0 --no-document
backup="$(mktemp -d "$(dirname "$project")/.edge-project-backup.XXXXXX")"
cp -pR "$project" "$backup/original.xcodeproj"
test -s "$backup/original.xcodeproj/project.pbxproj"
udid=""
restore_project() {
  local status=$?
  trap - EXIT
  if [[ -n "$udid" ]]; then
    if [[ "$status" -ne 0 ]]; then
      xcrun simctl io "$udid" screenshot "$out/ios-edge-failure.png" || true
      xcrun simctl spawn "$udid" log show --last 15m --predicate 'process == "App" OR process CONTAINS "WebContent" OR eventMessage CONTAINS "P0_RUNTIME"' > "$out/ios-edge-native.log" || true
    fi
    xcrun simctl uninstall "$udid" org.agrinest.horticalc >/dev/null 2>&1 || true
  fi
  # Restore exact original project and scheme metadata; keep the temporary
  # mutated project only until the original has been safely put back.
  mv "$project" "$backup/test-mutated.xcodeproj" || exit 1
  if ! mv "$backup/original.xcodeproj" "$project"; then
    mv "$backup/test-mutated.xcodeproj" "$project"
    exit 1
  fi
  rm -rf "$backup"
  xcodebuild -project "$project" -list -json > "$out/ios-restored-schemes.json" || exit 1
  python3 - "$out/ios-restored-schemes.json" <<'PY' || exit 1
import json
import sys
from pathlib import Path
project = json.loads(Path(sys.argv[1]).read_text())["project"]
assert "App" in project["schemes"], project
assert "AgrinestNavigationUITests" not in project["targets"], project
PY
  echo "P0_IOS_ORIGINAL_PROJECT_RESTORED"
  exit "$status"
}
trap restore_project EXIT
xcodebuild -project "$project" -list -json > "$out/ios-original-schemes.json"
ruby "$root/ios-edge-project.rb" "$project" "$root/AgrinestNavigationUITests.swift"
udid="$(xcrun simctl list devices available -j | python3 -c 'import json,sys; d=json.load(sys.stdin)["devices"]; print(next(x["udid"] for k,v in sorted(d.items(),reverse=True) if ".iOS-" in k for x in v if x["isAvailable"] and "iPhone" in x["name"]))')"
xcrun simctl boot "$udid" || true
xcrun simctl bootstatus "$udid" -b
xcodebuild -project "$project" -target AgrinestNavigationUITests -configuration Debug -sdk iphonesimulator -showBuildSettings -json > "$out/ios-edge-build-settings.json"
python3 - "$out/ios-edge-build-settings.json" <<'PY'
import json
import sys
from pathlib import Path
settings = next(item["buildSettings"] for item in json.loads(Path(sys.argv[1]).read_text()) if item["target"] == "AgrinestNavigationUITests")
assert settings["PRODUCT_NAME"] == "AgrinestNavigationUITests", settings["PRODUCT_NAME"]
assert settings["FULL_PRODUCT_NAME"] == "AgrinestNavigationUITests.xctest", settings["FULL_PRODUCT_NAME"]
assert settings["EXECUTABLE_NAME"] == "AgrinestNavigationUITests", settings["EXECUTABLE_NAME"]
PY
xcodebuild -project "$project" -scheme AgrinestNavigationUITests -configuration Debug -destination "id=$udid" -derivedDataPath "$build" -resultBundlePath "$out/ios-edge.xcresult" -parallel-testing-enabled NO CODE_SIGNING_ALLOWED=NO test | tee "$out/ios-edge.log"
echo "P0_IOS_NATIVE_EDGE_SWIPE_PASS"
