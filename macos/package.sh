#!/bin/bash
# Local build by default. Developer ID distribution requires both variables.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -n "${NOTARY_PROFILE:-}" && -z "${SIGN_IDENTITY:-}" ]]; then
  echo "Set SIGN_IDENTITY to a Developer ID Application identity." >&2
  exit 1
fi
bash macos/build.sh
app="build/apps.noindex/RoundAcre.app"
version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")
base="RoundAcre-$version-arm64"
stage=$(mktemp -d "$PWD/build/apps.noindex/installer.XXXXXX")
out="$PWD/dist"
mkdir -p "$out"
notarize(){
  xcrun notarytool submit "$1" --keychain-profile "$NOTARY_PROFILE" --wait
  xcrun stapler staple "$2"
  xcrun stapler validate "$2"
}
if [[ -n "${NOTARY_PROFILE:-}" ]]; then
  ditto -c -k --keepParent "$app" "$stage.zip"
  notarize "$stage.zip" "$app"
fi
ditto "$app" "$stage/RoundAcre.app"
ln -s /Applications "$stage/Applications"
dmg="$out/$base.dmg"
hdiutil create -ov -fs HFS+ -volname "RoundAcre" -srcfolder "$stage" -format UDZO "$dmg"
if [[ -n "${SIGN_IDENTITY:-}" ]]; then
  codesign --force --timestamp --sign "$SIGN_IDENTITY" "$dmg"
fi
if [[ -n "${NOTARY_PROFILE:-}" ]]; then
  notarize "$dmg" "$dmg"
  spctl --assess --type execute --verbose "$app"
fi
hdiutil verify "$dmg"
ditto -c -k --keepParent "$app" "$out/$base.zip"
mkdir -p "$out/docs"
cp docs/globe.png "$out/docs/"
cp RELEASE_NOTES.md INSTALL.md "$out/"
cd "$out"
shasum -a 256 "$base.dmg" "$base.zip" > SHA256SUMS
shasum -a 256 -c SHA256SUMS
