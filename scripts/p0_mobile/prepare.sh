#!/usr/bin/env bash
# Generate the native projects from pinned upstream Capacitor templates.
set -euo pipefail
if [[ $# != 3 || ( "$1" != ios && "$1" != android ) ]]; then
  echo "Usage: bash $0 {android|ios} WEB_BUNDLE NEW_PROJECT" >&2
  exit 2
fi
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
platform="$1"
bundle="$(cd "$2" && pwd)"
dest="$3"
[[ -s "$bundle/index.html" && -s "$bundle/product.zip" && -s "$bundle/bundle-integrity.json" ]] || {
  echo "Expected the complete offline web bundle from scripts/build_offline_web.py" >&2
  exit 1
}
mkdir -p "$dest"
if [[ -n "$(ls -A "$dest")" ]]; then
  echo "Choose an empty native project directory: $dest" >&2
  exit 1
fi
cd "$dest"
cp "$root/scripts/p0_mobile/package.json" .
cp "$root/assets/native/capacitor.config.json" .
cp -R "$bundle" www
# Derive native startup surfaces from the generated canonical web manifest.
python3 - <<'PY'
import json
from pathlib import Path

config_path = Path("capacitor.config.json")
config = json.loads(config_path.read_text(encoding="utf-8"))
manifest = json.loads(Path("www/manifest.webmanifest").read_text(encoding="utf-8"))
config["backgroundColor"] = manifest["background_color"]
config_path.write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")
PY
npm install --no-audit --no-fund
if [[ "$platform" == ios ]]; then
  npx cap add ios --packagemanager SPM
  printf '\n' >> ios/App/App/AppDelegate.swift
  cat "$root/src/horticalc/native/AgrinestBle.swift" >> ios/App/App/AppDelegate.swift
  python3 - <<'PY'
from pathlib import Path
import plistlib
import re

app = Path("ios/App/App")
storyboard = app / "Base.lproj/Main.storyboard"
source = storyboard.read_text(encoding="utf-8")
source, count = re.subn(
    r'customClass="CAPBridgeViewController"\s+customModule="Capacitor"',
    'customClass="AgrinestBridgeViewController" customModule="App" customModuleProvider="target"',
    source,
)
assert count == 1, "Unexpected Capacitor bridge storyboard"
storyboard.write_text(source, encoding="utf-8")
# Capacitor 8.6's SPM template constructs its root controller in SceneDelegate,
# overriding the storyboard. Both launch paths must use the real BLE controller.
scene = app / "SceneDelegate.swift"
scene_source = scene.read_text(encoding="utf-8")
scene_source, count = re.subn(
    r'(window\?\.rootViewController\s*=\s*)CAPBridgeViewController\(\)',
    r'\1AgrinestBridgeViewController()',
    scene_source,
)
assert count == 1, "Unexpected Capacitor scene root controller"
scene.write_text(scene_source, encoding="utf-8")
info = app / "Info.plist"
with info.open("rb") as stream:
    values = plistlib.load(stream)
values["CFBundleDisplayName"] = "Agrinest NutriLab"
values["UIViewControllerBasedStatusBarAppearance"] = True
values["UIStatusBarHidden"] = False
values["UIStatusBarStyle"] = "UIStatusBarStyleDarkContent"
values["NSBluetoothAlwaysUsageDescription"] = "Read the explicitly selected irrigation gateway and send diagnostic receipt probes; no pump commands."
values["NSLocationWhenInUseUsageDescription"] = "Fill greenhouse or field coordinates only when you choose Use GPS."
with info.open("wb") as stream:
    plistlib.dump(values, stream, sort_keys=False)
PY
else
  npx cap add android
  # Google SettingsClient presents the user-confirmed system location enable dialog.
  python3 - <<'PYCODE'
from pathlib import Path
import re
gradle = Path("android/app/build.gradle")
source = gradle.read_text(encoding="utf-8")
source, count = re.subn(r"(?m)^dependencies\s*\{", 'dependencies {\n    implementation "com.google.android.gms:play-services-location:21.3.0"', source)
assert count == 1, "Unexpected Android dependencies template"
gradle.write_text(source, encoding="utf-8")
PYCODE
  cp -R "$root/assets/android-res/." android/app/src/main/res/
  # Replace the old launcher bitmaps with resources generated from the SVG.
  test -s "$bundle/android-launcher-foreground.png"
  test -s "$bundle/android-launcher-legacy.png"
  cp "$bundle/android-launcher-foreground.png" android/app/src/main/res/drawable-xxxhdpi/nutrilab_launcher_foreground.png
  cp "$bundle/android-launcher-legacy.png" android/app/src/main/res/mipmap-xxxhdpi/nutrilab_launcher.png
  java_dir=android/app/src/main/java/org/agrinest/horticalc
  cp "$root/src/horticalc/industrial/AgrinestBle.java" "$java_dir/AgrinestBle.java"
  python3 - "$java_dir/MainActivity.java" "$root/src/horticalc/native/android_activity_body.java.inc" <<'PY'
from pathlib import Path
import re
import sys

activity = Path(sys.argv[1])
source = activity.read_text(encoding="utf-8")
source, count = re.subn(
    r"(public class MainActivity extends BridgeActivity\s*\{)",
    lambda match: match.group(1) + Path(sys.argv[2]).read_text(encoding="utf-8"),
    source,
)
assert count == 1, "Unexpected Capacitor activity template"
activity.write_text(source, encoding="utf-8")
# Match the native window when a legacy WebView uses native insets.
import json
from xml.etree import ElementTree as ET
window_color = json.loads(Path("capacitor.config.json").read_text(encoding="utf-8"))["backgroundColor"]
styles = Path("android/app/src/main/res/values/styles.xml")
xml = ET.parse(styles)
for style in xml.getroot().findall("style"):
    if style.get("name") not in ("AppTheme", "AppTheme.NoActionBar"):
        continue
    item = next((node for node in style.findall("item") if node.get("name") == "android:windowBackground"), None)
    if item is None:
        item = ET.SubElement(style, "item", {"name": "android:windowBackground"})
    item.text = window_color
xml.write(styles, encoding="utf-8", xml_declaration=True)
manifest = Path("android/app/src/main/AndroidManifest.xml")
source = manifest.read_text(encoding="utf-8")
assert source.count("</manifest>") == 1
for original, branded in {
    "@mipmap/ic_launcher": "@mipmap/nutrilab_launcher",
    "@mipmap/ic_launcher_round": "@mipmap/nutrilab_launcher",
    "@string/app_name": "@string/nutrilab_launcher_name",
    "@string/title_activity_main": "@string/nutrilab_launcher_name",
}.items():
    assert source.count(f'"{original}"') == 1, f"Missing Android launcher resource: {original}"
    source = source.replace(f'"{original}"', f'"{branded}"')
# AndroidX dispatches committed system gestures through the existing callback.
# Opt in explicitly; do not install a second gesture/back dispatcher.
source, count = re.subn(
    r"<application\b[^>]*>",
    lambda match: (
        re.sub(r'android:enableOnBackInvokedCallback="[^"]*"',
               'android:enableOnBackInvokedCallback="true"', match.group(0))
        if "android:enableOnBackInvokedCallback=" in match.group(0)
        else match.group(0)[:-1] + ' android:enableOnBackInvokedCallback="true">'
    ),
    source,
)
assert count == 1, "Unexpected Android application manifest"
# Activity-level configuration takes precedence over the application default.
# Ensure the actual Capacitor activity opts in even if the template overrides it.
source, count = re.subn(
    r'<activity\b(?=[^>]*android:name="(?:\.MainActivity|org\.agrinest\.horticalc\.MainActivity)")[^>]*>',
    lambda match: (
        re.sub(r'android:enableOnBackInvokedCallback="[^"]*"',
               'android:enableOnBackInvokedCallback="true"', match.group(0))
        if "android:enableOnBackInvokedCallback=" in match.group(0)
        else match.group(0)[:-1] + ' android:enableOnBackInvokedCallback="true">'
    ),
    source,
)
assert count == 1, "Unexpected Android MainActivity manifest"
permissions = """
    <uses-feature android:name="android.hardware.bluetooth_le" android:required="false" />
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-feature android:name="android.hardware.location.gps" android:required="false" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
"""
manifest.write_text(source.replace("</manifest>", permissions + "</manifest>"), encoding="utf-8")
PY
fi
npx cap sync "$platform"

