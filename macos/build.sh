#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="build/Little Orbit.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
node build.mjs --wallpaper
cp build/wallpaper.html "$app/Contents/Resources/"
cp macos/Info.plist "$app/Contents/"
xcrun swiftc -O -target "$(uname -m)-apple-macos13.0" -module-cache-path "$PWD/build/SwiftCache" macos/main.swift -o "$app/Contents/MacOS/LittleOrbit"
codesign --force --sign - "$app"
