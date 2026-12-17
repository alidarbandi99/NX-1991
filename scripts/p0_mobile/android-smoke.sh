#!/usr/bin/env bash
set -Eeuo pipefail
trap 'printf "Android acceptance error at line %s (exit %s)\n" "$LINENO" "$?" >&2' ERR
sdk="${ANDROID_HOME:?ANDROID_HOME not set}"
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$sdk/platform-tools:$sdk/emulator:$PATH"
id=org.agrinest.horticalc
apk="$1"
out="$2"
product_apk="${3:-$apk}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"
sdkmanager="$sdk/cmdline-tools/latest/bin/sdkmanager"
avdmanager="$sdk/cmdline-tools/latest/bin/avdmanager"
image="system-images;android-35;google_apis;x86_64"
echo "Checking Android emulator acceleration"
test -e /dev/kvm
sudo chmod 666 /dev/kvm
"$sdkmanager" "$image" "platform-tools" "emulator"
# Use a single absolute AVD home for both Android tools. The previous runner
# created an AVD in a different location than the emulator searched.
avd_root="$(mktemp -d "${RUNNER_TEMP:-/tmp}/horticalc-avd.XXXXXX")"
export ANDROID_USER_HOME="$avd_root/user"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
# The previous implicit 320x640 generic hardware profile did not deliver
# SystemUI edge Back even with the native callback registered. Use a phone
# profile with touchscreen and system decorations; record the actual profile.
"$avdmanager" list device -c | tee "$out/device-profiles.txt"
grep -Eq '^"?pixel_2"?$' "$out/device-profiles.txt"
printf 'no\n' | "$avdmanager" create avd -n horticalc-p0 -k "$image" --device pixel_2 --path "$ANDROID_AVD_HOME/horticalc-p0.avd" --force
"$avdmanager" list avd
"$sdk/emulator/emulator" -list-avds | tee "$out/avds.txt"
test -f "$ANDROID_AVD_HOME/horticalc-p0.ini"
grep -qx horticalc-p0 "$out/avds.txt"
"$sdk/emulator/emulator" -accel-check
"$sdk/emulator/emulator" -avd horticalc-p0 -no-window -no-audio -no-snapshot -gpu software -no-boot-anim > "$out/emulator.log" 2>&1 &
emulator_pid=$!
cleanup() {
  local status=$?
  if (( status != 0 )); then
    tail -100 "$out/emulator.log" || true
    adb devices -l || true
    timeout 15 adb logcat -d > "$out/failure-logcat.txt" 2>&1 || true
  fi
  if [[ -n "${canary_pid:-}" ]]; then kill "$canary_pid" 2>/dev/null || true; fi
  timeout 10 adb emu kill >/dev/null 2>&1 || true
  kill "$emulator_pid" 2>/dev/null || true
  return "$status"
}
trap cleanup EXIT
# Detect a crashed emulator immediately rather than hiding its log for 4 min.
for attempt in $(seq 1 120); do
  kill -0 "$emulator_pid" || { echo "Emulator exited before adb became ready"; exit 1; }
  if adb devices | grep -E '^emulator-[0-9]+[[:space:]]+device([[:space:]]|$)' >/dev/null; then break; fi
  sleep 2
done
adb devices -l
timeout 15 adb wait-for-device
for attempt in $(seq 1 180); do
  [[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == "1" ]] && break
  sleep 2
done
[[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == "1" ]]
# Prepare root on the disposable Google APIs emulator before installing or
# launching the app. Restarting adbd halfway through the test can sever its
# transport and invalidate collection of the isolation evidence.
prepare_root_transport() {
  local attempt uid
  for attempt in $(seq 1 6); do
    echo "Prepare emulator ADB root transport: attempt $attempt"
    if timeout 20 adb wait-for-device; then
      uid="$(timeout 10 adb shell id -u 2>/dev/null | tr -d '\r')" || uid=""
      if [[ "$uid" == "0" ]]; then
        echo "P0_ADB_ROOT_READY"
        return 0
      fi
      # adb root itself restarts adbd. A closed transport is not success:
      # the next iteration must independently prove a live UID 0 shell.
      if ! timeout 15 adb root; then
        echo "ADB root request interrupted; checking actual transport state"
      fi
    fi
    sleep 3
  done
  echo "Could not establish a live root ADB transport" >&2
  return 1
}
prepare_root_transport
[[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == "1" ]]
adb shell input keyevent 82
# The disposable emulator must actually be in gestural system navigation mode.
# Keep the existing KEYCODE_BACK tests; additionally send real edge touch input.
# Recreate the navigation controller explicitly rather than trusting a
# persisted navigation_mode value from an incompletely initialized SystemUI.
adb shell cmd overlay enable-exclusive --user 0 --category com.android.internal.systemui.navbar.threebutton
for attempt in $(seq 1 30); do
  [[ "$(adb shell settings get secure navigation_mode | tr -d '\r')" == "0" ]] && break
  sleep 1
done
[[ "$(adb shell settings get secure navigation_mode | tr -d '\r')" == "0" ]]
adb shell cmd overlay enable-exclusive --user 0 --category com.android.internal.systemui.navbar.gestural
for attempt in $(seq 1 30); do
  [[ "$(adb shell settings get secure navigation_mode | tr -d '\r')" == "2" ]] && break
  sleep 1
done
adb shell settings get secure navigation_mode | tr -d '\r' | tee "$out/navigation-mode.txt" | grep -qx 2
adb shell cmd overlay list --user 0 > "$out/navigation-overlays.txt"
adb shell dumpsys activity service com.android.systemui/.SystemUIService > "$out/systemui-initial.txt"
adb shell dumpsys input > "$out/input-initial.txt"
read -r screen_width screen_height < <(adb shell wm size | tr -d '\r' | sed -nE 's/.*size: ([0-9]+)x([0-9]+).*/\1 \2/p' | tail -1)
[[ "$screen_width" =~ ^[0-9]+$ && "$screen_height" =~ ^[0-9]+$ ]]
(( screen_width >= 320 && screen_height >= 480 ))
# Build a CI-only continuous touch stream with a consistent downTime.
injector_dir="$out/cancel-injector"
mkdir -p "$injector_dir/classes" "$injector_dir/dex"
android_jar="$(find "$sdk/platforms" -maxdepth 2 -name android.jar | sort -V | tail -1)"
d8="$(find "$sdk/build-tools" -maxdepth 2 -name d8 | sort -V | tail -1)"
test -f "$android_jar"
test -x "$d8"
javac --release 8 -cp "$android_jar" -d "$injector_dir/classes" "$script_dir/CancelledEdgeGesture.java"
"$d8" --lib "$android_jar" --min-api 35 --output "$injector_dir/dex" "$injector_dir/classes/CancelledEdgeGesture.class"
jar cf "$injector_dir/gesture.jar" -C "$injector_dir/dex" classes.dex
adb push "$injector_dir/gesture.jar" /data/local/tmp/agrinest-cancel-gesture.jar
# Verify both clean install and actual package replacement, including the
# reported installer result. A package merely appearing is not a pass.
aapt="$(find "$sdk/build-tools" -type f -name aapt | sort -V | tail -1)"
apksigner="$(find "$sdk/build-tools" -type f -name apksigner | sort -V | tail -1)"
apk_version() {
  "$aapt" dump badging "$1" | sed -nE "s/^package: name='org\.agrinest\.horticalc' versionCode='([0-9]+)'.*/\1/p"
}
apk_cert() {
  "$apksigner" verify --print-certs "$1" | sed -nE 's/^.*certificate SHA-256 digest: ([0-9a-fA-F]{64})$/\1/p'
}
assert_installed_version() {
  # Consume the full dumpsys output before matching. grep -q can close its
  # pipe early and kill tr under pipefail even after a successful install.
  local package_info="$out/package-version-$1.txt"
  adb shell dumpsys package "$id" | tr -d '\r' > "$package_info"
  grep -Eq "^[[:space:]]*versionCode=$1([[:space:]]|$)" "$package_info"
  printf 'P0_INSTALLED_VERSION_OK %s\n' "$1"
}
product_version="$(apk_version "$product_apk")"
[[ "$product_version" =~ ^[0-9]+$ ]]
if [[ -n "${AGRINEST_ANDROID_BASELINE_APK:-}" ]]; then
  baseline="$AGRINEST_ANDROID_BASELINE_APK"
  baseline_version="$(apk_version "$baseline")"
  [[ "$baseline_version" =~ ^[0-9]+$ ]]
  (( product_version > baseline_version ))
  cert="$(apk_cert "$product_apk")"
  [[ "$cert" =~ ^[0-9a-fA-F]{64}$ && "$cert" == "$(apk_cert "$baseline")" ]]
  adb install "$baseline" | tee "$out/install-baseline.txt"
  grep -qx Success "$out/install-baseline.txt"
  assert_installed_version "$baseline_version"
  # A private marker and the UID must survive replacement without uninstall.
  baseline_uid="$(adb shell run-as "$id" id -u | tr -d '\r')"
  adb shell "run-as $id sh -c 'printf agrinest-update-marker > files-update-marker'"
  adb install -r "$product_apk" | tee "$out/install-cross-version.txt"
  grep -qx Success "$out/install-cross-version.txt"
  assert_installed_version "$product_version"
  [[ "$(adb shell run-as "$id" id -u | tr -d '\r')" == "$baseline_uid" ]]
  [[ "$(adb shell run-as "$id" cat files-update-marker | tr -d '\r')" == "agrinest-update-marker" ]]
  adb shell run-as "$id" rm files-update-marker
  printf 'PASS: versionCode %s -> %s; signature, UID and private data preserved\n' "$baseline_version" "$product_version" > "$out/cross-version-update.txt"
  # Also retain the original independent clean install test.
  adb uninstall "$id" | grep -qx Success
else
  printf '%s\n' 'NOT TESTED: no previous approved APK configured' > "$out/cross-version-update.txt"
fi
adb install "$product_apk" | tee "$out/install-clean.txt"
grep -qx Success "$out/install-clean.txt"
adb shell pm path "$id" | tr -d '\r' | grep '^package:' >/dev/null
assert_installed_version "$product_version"
adb install -r "$apk" | tee "$out/install-update.txt"
grep -qx Success "$out/install-update.txt"
assert_installed_version "$product_version"
adb shell pm path "$id" | tr -d '\r' | grep '^package:' >/dev/null
adb shell dumpsys package "$id" > "$out/installed-package.txt"
# Start the real network probe in the app process, not the adb shell domain.
mkdir -p "$out/canary"
printf 'HORTICALC_P0_NETWORK_CANARY\n' > "$out/canary/probe.txt"
python3 -m http.server 18765 --bind 127.0.0.1 --directory "$out/canary" > "$out/canary-server.log" 2>&1 &
canary_pid=$!
for attempt in $(seq 1 20); do
  curl -fs http://127.0.0.1:18765/probe.txt >/dev/null && break
  sleep 1
done
curl -fs http://127.0.0.1:18765/probe.txt >/dev/null
adb shell cmd connectivity airplane-mode disable
adb shell svc wifi enable
adb shell svc data enable
# Enabling the radios is asynchronous. Wait for an actual host response before
# starting the independent TCP baseline from the installed app's own UID.
for attempt in $(seq 1 60); do
  if printf 'GET /probe.txt HTTP/1.0\r\n\r\n' | timeout 5 adb shell nc -w 3 10.0.2.2 18765 > "$out/network-ready.txt" &&
      grep -q HORTICALC_P0_NETWORK_CANARY "$out/network-ready.txt"; then
    break
  fi
  sleep 2
done
grep -q HORTICALC_P0_NETWORK_CANARY "$out/network-ready.txt"
adb shell ip route > "$out/connected-routes.txt"
adb shell dumpsys connectivity > "$out/connected-connectivity.txt"
# The local host is preferred; also test a known reachable public HTTPS TCP
# endpoint if the emulator NAT alias is unavailable. No payload or user data.
public_ip="$(getent ahostsv4 github.com | awk 'NR==1 { ip=$1 } END { print ip }')"
[[ "$public_ip" =~ ^[0-9]+(\.[0-9]+){3}$ ]]
curl --fail --silent --show-error --max-time 15 --resolve "github.com:443:$public_ip" https://github.com/ -o /dev/null
endpoints="10.0.2.2:18765,$public_ip:443"
adb shell am start -n "$id/.MainActivity" --es p0_network_stage connected --es p0_network_endpoints "$endpoints"
wait_report() {
  local name="$1"
  echo "Waiting for native report: $name.json"
  for attempt in $(seq 1 150); do
    if ! kill -0 "$emulator_pid" 2>/dev/null; then
      echo "Emulator exited before producing $name.json" >&2
      return 1
    fi
    if timeout 8 adb shell run-as "$id" cat "files/failed.json" > "$out/failed.json" 2>/dev/null; then
      cat "$out/failed.json"; return 1
    fi
    if timeout 8 adb shell run-as "$id" cat "files/$name.json" > "$out/$name.json" 2>/dev/null; then
      python3 -m json.tool "$out/$name.json" && return 0
    fi
    sleep 2
  done
  echo "Timed out waiting for native report: $name.json" >&2
  timeout 15 adb logcat -d > "$out/logcat.txt" 2>&1 || true
  grep -E "AgrinestNavigation|P0_NATIVE_|FATAL EXCEPTION|AndroidRuntime" "$out/logcat.txt" | tail -60 || true
  timeout 10 adb shell dumpsys activity activities > "$out/timeout-activity.txt" 2>&1 || true
  timeout 10 adb exec-out screencap -p > "$out/timeout.png" || true
  return 1
}
exercise_system_back() {
  local mode="$1"
  wait_report "back-page-ready-$mode"
  echo "Sending Android system Back: page ($mode)"
  adb shell input keyevent KEYCODE_BACK
  wait_report "back-climate-ready-$mode"
  echo "Sending Android system Back: climate to modules ($mode)"
  adb shell input keyevent KEYCODE_BACK
  wait_report "back-climate-parent-ready-$mode"
  echo "Sending Android system Back: modules to dashboard ($mode)"
  adb shell input keyevent KEYCODE_BACK
  wait_report "back-dialog-ready-$mode"
  echo "Sending Android system Back: modal ($mode)"
  adb shell input keyevent KEYCODE_BACK
  wait_report "back-root-ready-$mode"
  echo "Sending Android system Back: root ($mode)"
  adb shell input keyevent KEYCODE_BACK
  wait_report "back-cancel-ready-$mode"
  echo "Sending Android cancelled edge motion: page ($mode)"
  local mid_y="$((screen_height / 2))"
  # Real OS input, with the same downTime throughout the gesture.
  # The real injector waits for native progress evidence before sending CANCEL.
  if ! timeout 45 adb shell "CLASSPATH=/data/local/tmp/agrinest-cancel-gesture.jar app_process /system/bin CancelledEdgeGesture 1 $((screen_width / 2)) $mid_y" | tee "$out/cancel-input-$mode.txt"; then
    timeout 15 adb logcat -d -s AgrinestNavigation:D > "$out/cancel-injector-failed-$mode.txt" || true
    cat "$out/cancel-injector-failed-$mode.txt"
    return 1
  fi
  tr -d '\r' < "$out/cancel-input-$mode.txt" | grep -qx NATIVE_TOUCH_CANCEL_INJECTED
  if ! wait_report "back-cancel-passed-$mode"; then
    timeout 15 adb logcat -d -s AgrinestNavigation:D > "$out/predictive-cancel-failed-$mode.txt" || true
    cat "$out/predictive-cancel-failed-$mode.txt"
    adb shell dumpsys activity service com.android.systemui/.SystemUIService > "$out/cancel-failed-systemui-$mode.txt" || true
    adb shell dumpsys window > "$out/cancel-failed-window-$mode.txt" || true
    adb exec-out screencap -p > "$out/cancel-failed-$mode.png" || true
    return 1
  fi
  wait_report "back-edge-page-ready-$mode"
  echo "Sending Android left-edge gesture: page ($mode)"
  adb shell dumpsys window > "$out/edge-page-window-$mode.txt"
  # SystemUI diagnostics are read-only evidence, not the gesture acceptance itself.
  # Retry transient transport interruptions; never skip the real edge gesture or its report.
  if ! timeout 15 adb shell dumpsys activity service com.android.systemui/.SystemUIService > "$out/edge-page-systemui-$mode.txt" 2>&1; then
    echo "SystemUI diagnostic interrupted; checking emulator transport" >&2
    kill -0 "$emulator_pid"
    timeout 20 adb wait-for-device
    [[ "$(timeout 10 adb shell getprop sys.boot_completed | tr -d '\r')" == "1" ]]
    if ! timeout 15 adb shell dumpsys activity service com.android.systemui/.SystemUIService >> "$out/edge-page-systemui-$mode.txt" 2>&1; then
      echo "SystemUI diagnostic unavailable after retry; proceeding with mandatory live gesture assertions" >&2
    fi
  fi
  adb exec-out screencap -p > "$out/edge-page-$mode.png"
  adb shell input touchscreen swipe 1 "$((screen_height / 2))" "$((screen_width * 2 / 3))" "$((screen_height / 2))" 250
  if ! wait_report "back-edge-climate-ready-$mode"; then
    adb shell dumpsys activity service com.android.systemui/.SystemUIService > "$out/edge-page-failed-systemui-$mode.txt" || true
    adb shell dumpsys window > "$out/edge-page-failed-window-$mode.txt" || true
    adb exec-out screencap -p > "$out/edge-page-failed-$mode.png" || true
    return 1
  fi
  echo "Sending Android right-edge gesture: climate ($mode)"
  adb exec-out screencap -p > "$out/edge-climate-$mode.png"
  adb shell input touchscreen swipe "$((screen_width - 2))" "$((screen_height / 2))" "$((screen_width / 3))" "$((screen_height / 2))" 250
  if ! wait_report "back-edge-dialog-ready-$mode"; then
    adb shell dumpsys window > "$out/edge-climate-failed-window-$mode.txt" || true
    adb exec-out screencap -p > "$out/edge-climate-failed-$mode.png" || true
    return 1
  fi
  echo "Sending Android right-edge gesture: modal ($mode)"
  adb shell dumpsys window > "$out/edge-dialog-window-$mode.txt"
  adb exec-out screencap -p > "$out/edge-dialog-$mode.png"
  adb shell input touchscreen swipe "$((screen_width - 2))" "$((screen_height / 2))" "$((screen_width / 3))" "$((screen_height / 2))" 250
  if ! wait_report "back-passed-$mode"; then
    adb shell dumpsys activity service com.android.systemui/.SystemUIService > "$out/edge-dialog-failed-systemui-$mode.txt" || true
    adb exec-out screencap -p > "$out/edge-dialog-failed-$mode.png" || true
    return 1
  fi
  # Evidence from native callbacks, not a JS-simulated progress event.
  timeout 15 adb logcat -d -s AgrinestNavigation:D > "$out/predictive-$mode.txt"
  local required=3
  if [[ "$mode" == relaunch ]]; then required=6; fi
  local progress
  progress="$(grep -c 'Predictive back progressed' "$out/predictive-$mode.txt" || true)"
  local cancellations
  cancellations="$(grep -c 'Predictive back cancelled restored=true progressed=true' "$out/predictive-$mode.txt" || true)"
  echo "Predictive native evidence ($mode): progress=$progress, restored-after-progress cancellations=$cancellations"
  cat "$out/predictive-$mode.txt"
  (( progress >= required ))
  if [[ "$mode" == relaunch ]]; then (( cancellations >= 2 )); else (( cancellations >= 1 )); fi
}
exercise_system_back connected
wait_report connected
wait_report network-connected
adb exec-out screencap -p > "$out/connected.png"
# Require a genuine successful TCP connection from this process before
# isolation. Do not interpret missing connectivity as an offline success.
endpoint="$(python3 - "$out/network-connected.json" <<'PY'
import json
import sys
from pathlib import Path
report = json.loads(Path(sys.argv[1]).read_text())
assert report["connected"] is True, report
assert report["uid"] >= 10000 and report["pid"] > 0
print(report["endpoint"])
PY
)"
# Give the real WebView a background lifecycle before force-stop so its
# asynchronous persisted user records can commit. Do not clear app storage.
adb shell input keyevent KEYCODE_HOME
sleep 6
adb shell am force-stop "$id"
# Do not restart adbd while the application acceptance run is in progress.
timeout 30 adb wait-for-device
[[ "$(adb shell id -u | tr -d '\r')" == "0" ]]
app_uid="$(adb shell run-as "$id" id -u | tr -d '\r')"
[[ "$app_uid" =~ ^[0-9]+$ && "$app_uid" -ge 10000 ]]
python3 - "$out/network-connected.json" "$app_uid" <<'PY'
import json
import sys
from pathlib import Path
assert json.loads(Path(sys.argv[1]).read_text())["uid"] == int(sys.argv[2])
PY
# Deny every non-loopback IPv4/IPv6 packet owned by the installed app UID.
# Other runner processes and the ADB control connection are not modified.
for firewall in iptables ip6tables; do
  adb shell "$firewall -I OUTPUT 1 ! -o lo -m owner --uid-owner $app_uid -j REJECT"
  adb shell "$firewall -C OUTPUT ! -o lo -m owner --uid-owner $app_uid -j REJECT"
  adb shell "$firewall -L OUTPUT -n -v" > "$out/$firewall-before.txt"
done
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
adb shell settings get global airplane_mode_on | tr -d '\r' | grep -qx 1
adb shell dumpsys connectivity > "$out/offline-connectivity.txt"
verify_isolation() {
  local stage="$1"
  for firewall in iptables ip6tables; do
    adb shell "$firewall -C OUTPUT ! -o lo -m owner --uid-owner $app_uid -j REJECT"
    adb shell "$firewall -L OUTPUT -n -v" > "$out/$firewall-$stage.txt"
  done
  printf 'P0_ANDROID_UID_EGRESS_BLOCKED stage=%s uid=%s\n' "$stage" "$app_uid"
}
verify_isolation before-relaunch
adb shell am start -n "$id/.MainActivity" --es p0_network_stage relaunch --es p0_network_endpoints "$endpoint"
exercise_system_back relaunch
wait_report relaunch
wait_report network-relaunch
verify_isolation after-relaunch
# ADB transport can briefly disconnect even though the isolated app completed.
# Verify the saved results first, then acquire every required evidence file.
python3 - "$out" <<'PY'
import json
import sys
from pathlib import Path
root = Path(sys.argv[1])
a = json.loads((root / "connected.json").read_text())
b = json.loads((root / "relaunch.json").read_text())
assert a["platform"] == b["platform"] == "android"
assert a["ui"] and b["ui"] and b["parity"] and b["reopened"]
for report in (a, b):
    assert report["systemBack"] == {"page_back": True, "climate_back": True, "climate_parent_back": True, "climate_edge_back": True, "dialog_back": True, "host_input_required": True, "root_protected": True, "left_edge_page": True, "right_edge_dialog": True, "predictive_cancelled": True}
    assert set(report["mobileNavigation"]["locales"]) == {"fa", "en", "de", "es", "nl", "zh"}
    assert report["uiResult"]["navigation"] == {"back": True, "forward": True, "modal": True, "shared_back": True}
print("P0_ANDROID_SYSTEM_BACK_PASS")
print("P0_ANDROID_EDGE_GESTURE_PASS; native predictive progress and cancellation callbacks required; visual quality and physical device not verified")
safety_a = a["uiResult"]["sessionSafety"]
safety_b = b["uiResult"]["sessionSafety"]
assert safety_a == safety_b, "C15 session safety changed after cold relaunch"
acid_a = a["uiResult"]["acidSessionSafety"]
acid_b = b["uiResult"]["acidSessionSafety"]
assert acid_a == acid_b, "C16.7 acid session safety changed after cold relaunch"
assert acid_a["restored_receipt"] and acid_a["disconnect_latched"] and acid_a["hardware_command"] is False
assert safety_a["modes"] == ["proportional", "fixed_session", "target_ec", "hybrid"]
assert safety_a["fault_reasons"] == [
    "insufficient_main_flow",
    "A:invalid_sample_quality_or_unit",
    "communication_lost",
    "A:session_inventory_exhausted",
    "previous_stop_latched",
    "main:invalid_sample_time",
    "A:invalid_sample_time",
    "B:missing_meter_or_sample",
    "A:counter_discontinuity",
    "pressure:invalid_or_outside_limits",
    "level:invalid_or_outside_limits",
    "temperature:invalid_or_outside_limits",
]
assert safety_a["trace_latched"] is True and safety_a["recipe_preserved"] is True
assert safety_a["hardware_command"] is False and safety_a["physical_validation"] is False
assert a["fertilizers"] == b["fertilizers"]
for report in (a, b):
    ble = report["ble"]
    assert all(ble[key] is True for key in ("bridge", "signature", "tamper_rejected", "invalid_binding_rejected", "checkpoint"))
    assert ble["physical_gatt_verified"] is False
    assert ble["core_signature_verified"] is True
assert a["ble"]["checkpoint_reopened"] is False and b["ble"]["checkpoint_reopened"] is True
print("C10_NATIVE_BLE_BRIDGE_CRYPTO_CHECKPOINT_PASS; physical GATT not verified")
assert a["uiResult"]["fingerprint"] == b["uiResult"]["fingerprint"], "UI input fingerprint changed"
print("WebView online hint (diagnostic only):", b["onlineSignal"])
network_a = json.loads((root / "network-connected.json").read_text())
network_b = json.loads((root / "network-relaunch.json").read_text())
assert network_a["connected"] is True and network_b["connected"] is False
assert network_a["uid"] == network_b["uid"]
assert network_a["pid"] != network_b["pid"], "No cold restart"
assert len(network_b["attempts"]) == 1
assert network_b["attempts"][0]["endpoint"] == network_a["endpoint"]
assert network_b["attempts"][0]["connected"] is False
assert network_b["attempts"][0]["error"], "Missing native socket failure evidence"
print("P0_ANDROID_NUMERIC_AND_NATIVE_NETWORK_ASSERTIONS_PASS")
PY

capture_evidence() {
  local destination="$1"
  shift
  local attempt
  for attempt in $(seq 1 6); do
    echo "Collecting $(basename "$destination"), attempt $attempt"
    if timeout 20 adb wait-for-device; then
      if timeout 25 adb "$@" > "$destination.tmp"; then
        if [[ -s "$destination.tmp" ]]; then
          mv "$destination.tmp" "$destination"
          return 0
        fi
      fi
    fi
    adb devices -l
    sleep 3
  done
  echo "Failed to collect required evidence: $destination" >&2
  return 1
}
capture_evidence "$out/offline.png" exec-out screencap -p
python3 - "$out/offline.png" <<'PY'
import sys
from pathlib import Path
data = Path(sys.argv[1]).read_bytes()
assert data.startswith(bytes.fromhex("89504e470d0a1a0a")), "Invalid PNG screenshot"
assert data.endswith(bytes.fromhex("0000000049454e44ae426082")), "Incomplete PNG screenshot"
PY
capture_evidence "$out/logcat.txt" logcat -d
# Reconfirm the app UID rules after evidence collection. Never restore internet
# or substitute synthetic evidence to pass this acceptance gate.
verify_isolation after-evidence
echo "P0_ANDROID_INSTALLED_OFFLINE_PASS"
rm -f "$out/failed.json"
