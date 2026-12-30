#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="build/apps.noindex/RoundAcre.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
node build.mjs --wallpaper
cp build/wallpaper.html "$app/Contents/Resources/"
cp macos/RoundAcre.icns "$app/Contents/Resources/"
cp macos/Info.plist "$app/Contents/"
xcrun swiftc -O -target "arm64-apple-macos13.0" -module-cache-path "$PWD/build/SwiftCache" macos/main.swift -o "$app/Contents/MacOS/RoundAcre"
if [[ -n "${SIGN_IDENTITY:-}" ]]; then
  codesign --force --options runtime --timestamp --sign "$SIGN_IDENTITY" "$app"
else
  codesign --force --options runtime --sign - "$app"
fi
codesign --verify --strict --deep "$app"
