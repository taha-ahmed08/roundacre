#!/bin/bash
# Regenerate the tracked icon after editing RoundAcre.svg (brew install librsvg).
set -euo pipefail
cd "$(dirname "$0")/.."
setdir=build/RoundAcre.iconset
mkdir -p "$setdir"
for size in 16 32 128 256 512; do
  for scale in 1 2; do
    suffix=""
    if [[ $scale == 2 ]]; then suffix="@2x"; fi
    rsvg-convert -w "$((size*scale))" macos/RoundAcre.svg -o "$setdir/icon_${size}x${size}${suffix}.png"
  done
done
iconutil -c icns "$setdir" -o macos/RoundAcre.icns
