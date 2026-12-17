#!/usr/bin/env bash
# Export an App Store distribution IPA with Xcode-managed signing, no upload.
set -euo pipefail
umask 077
if [[ $# != 2 ]]; then
  echo "Usage: bash $0 CLEAN_CAPACITOR_PROJECT NEW_OUTPUT_DIRECTORY" >&2
  exit 2
fi
project="$(cd "$1" && pwd)"
out="$2"
[[ -s "$project/ios/App/App.xcodeproj/project.pbxproj" ]]
[[ -s "$project/www/bundle-integrity.json" ]]
[[ ! -e "$project/www/p0-native-smoke.js" && ! -e "$project/www/p0-fixture.json" ]]
[[ ! -e "$out" ]] || { echo "Choose a new output directory" >&2; exit 2; }
: "${APPLE_TEAM_ID:?Configure APPLE_TEAM_ID in the ios-signing environment}"
: "${ASC_KEY_ID:?Configure ASC_KEY_ID in the ios-signing environment}"
: "${ASC_ISSUER_ID:?Configure ASC_ISSUER_ID in the ios-signing environment}"
: "${ASC_PRIVATE_KEY:?Configure ASC_PRIVATE_KEY in the ios-signing environment}"
[[ "$APPLE_TEAM_ID" =~ ^[A-Z0-9]{10}$ ]]
[[ "$ASC_KEY_ID" =~ ^[A-Z0-9]{10}$ ]]
[[ "$ASC_ISSUER_ID" =~ ^[0-9a-fA-F-]{36}$ ]]
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
key="$work/AuthKey.p8"
printf '%s\n' "$ASC_PRIVATE_KEY" > "$key"
unset ASC_PRIVATE_KEY
chmod 600 "$key"
openssl pkey -in "$key" -noout >/dev/null
auth=(-allowProvisioningUpdates -authenticationKeyPath "$key" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
xcodebuild -project "$project/ios/App/App.xcodeproj" -scheme App \
  -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$work/App.xcarchive" \
  "${auth[@]}" CODE_SIGN_STYLE=Automatic DEVELOPMENT_TEAM="$APPLE_TEAM_ID" \
  CURRENT_PROJECT_VERSION="${GITHUB_RUN_NUMBER:-1}" archive
/usr/bin/python3 - "$work/ExportOptions.plist" "$APPLE_TEAM_ID" <<'PY'
import plistlib
import sys
with open(sys.argv[1], "wb") as stream:
    plistlib.dump({"method": "app-store-connect", "destination": "export",
                   "signingStyle": "automatic", "teamID": sys.argv[2],
                   "manageAppVersionAndBuildNumber": False}, stream)
PY
xcodebuild -exportArchive -archivePath "$work/App.xcarchive" \
  -exportPath "$work/export" -exportOptionsPlist "$work/ExportOptions.plist" "${auth[@]}"
shopt -s nullglob
ipas=("$work/export/"*.ipa)
[[ ${#ipas[@]} == 1 && -s "${ipas[0]}" ]]
ditto -x -k "${ipas[0]}" "$work/verify"
apps=("$work/verify/Payload/"*.app)
[[ ${#apps[@]} == 1 ]]
app="${apps[0]}"
codesign --verify --deep --strict "$app"
identifier="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")"
[[ "$identifier" == "org.agrinest.horticalc" ]]
signature="$(codesign -dv --verbose=4 "$app" 2>&1)"
grep -Fxq "TeamIdentifier=$APPLE_TEAM_ID" <<< "$signature"
grep -q '^Authority=Apple Distribution:' <<< "$signature"
[[ ! -e "$app/public/p0-native-smoke.js" && ! -e "$app/public/p0-fixture.json" ]]
mkdir -p "$out"
cp "${ipas[0]}" "$out/Agrinest-iOS-AppStore.ipa"
(cd "$out" && shasum -a 256 Agrinest-iOS-AppStore.ipa > Agrinest-iOS-AppStore.ipa.sha256)
echo "Signed export verified; no upload or physical installation attempted."
