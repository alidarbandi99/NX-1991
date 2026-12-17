#!/usr/bin/env bash
# Build the installable Android debug APK and the unsigned release bundle.
set -euo pipefail
if [[ $# != 3 ]]; then
  echo "Usage: bash $0 WEB_BUNDLE NEW_PROJECT OUTPUT_DIRECTORY" >&2
  exit 2
fi

scripts="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
project="$2"
output="$3"
bash "$scripts/prepare.sh" android "$1" "$project"
# Keep a monotonically increasing CI version code, and allow an explicitly
# supplied existing debug signing key for update-compatible private builds.
# Never generate or commit a shared signing key.
version_code="${AGRINEST_ANDROID_VERSION_CODE:-${GITHUB_RUN_NUMBER:-1}}"
python3 - "$project/android/app/build.gradle" "$version_code" <<'PY'
from pathlib import Path
import os
import re
import sys

path = Path(sys.argv[1])
version_code = int(sys.argv[2])
assert 1 <= version_code <= 2100000000, "Invalid Android versionCode"
source = path.read_text(encoding="utf-8")
source, count = re.subn(r"(?m)^(\s*versionCode\s+)\d+\b", lambda m: m[1] + str(version_code), source)
assert count == 1, "Unexpected Android versionCode template"
key = os.environ.get("AGRINEST_ANDROID_DEBUG_KEYSTORE")
if key:
    assert Path(key).is_absolute() and Path(key).is_file(), "Expected an existing absolute debug keystore path"
    source, count = re.subn(
        r"(?m)^android\s*\{",
        'android {\n    signingConfigs { debug { storeFile file(System.getenv("AGRINEST_ANDROID_DEBUG_KEYSTORE")) } }',
        source,
    )
    assert count == 1, "Unexpected Android signing template"
path.write_text(source, encoding="utf-8")
PY
# Apply the shared generated-project mirror before classpath resolution.
bash "$scripts/central-mirror.sh" "$project"
(cd "$project/android" && ./gradlew --no-daemon assembleDebug bundleRelease)
mkdir -p "$output"
cp "$project/android/app/build/outputs/apk/debug/app-debug.apk" "$output/HortiCalc-android-debug.apk"
cp "$project/android/app/build/outputs/bundle/release/app-release.aab" "$output/HortiCalc-android-unsigned.aab"
cp "$project/package-lock.json" "$output/android-package-lock.json"

# Verify the delivered APK rather than assuming a successful Gradle task means
# Android can parse and install the package. Record public certificate evidence.
if [[ -n "${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}" ]]; then
  sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT}}"
  apksigner="$(find "$sdk/build-tools" -type f -name apksigner | sort -V | tail -1)"
  aapt="$(find "$sdk/build-tools" -type f -name aapt | sort -V | tail -1)"
  test -x "$apksigner" && test -x "$aapt"
  "$apksigner" verify --verbose --print-certs "$output/HortiCalc-android-debug.apk" > "$output/android-signing.txt"
  "$aapt" dump badging "$output/HortiCalc-android-debug.apk" > "$output/android-package.txt"
  expected_cert="${AGRINEST_ANDROID_CERT_SHA256:-}"
  if [[ -n "${AGRINEST_ANDROID_DEBUG_KEYSTORE:-}" ]]; then
    [[ "$expected_cert" =~ ^[0-9a-fA-F]{64}$ ]] || { echo "A persistent signing key requires the expected public certificate SHA-256" >&2; exit 1; }
    actual_cert="$(sed -nE 's/^.*certificate SHA-256 digest: ([0-9a-fA-F]{64})$/\1/p' "$output/android-signing.txt")"
    [[ "${actual_cert,,}" == "${expected_cert,,}" ]] || { echo "Unexpected Android signing certificate" >&2; exit 1; }
    printf '%s\n' 'persistent-key; cross-version update acceptance requires a previous APK' > "$output/android-update-channel.txt"
  else
    printf '%s\n' 'ephemeral-debug-key; clean install only; not a verified cross-build update' > "$output/android-update-channel.txt"
  fi
  grep -F "package: name='org.agrinest.horticalc' versionCode='$version_code'" "$output/android-package.txt"
  grep -F "application-label:'Agrinest NutriLab'" "$output/android-package.txt"
  grep -F "application-label-fa:'Agrinest NutriLab'" "$output/android-package.txt"
  grep -F "launchable-activity: name='org.agrinest.horticalc.MainActivity'  label='Agrinest NutriLab'" "$output/android-package.txt"
fi
