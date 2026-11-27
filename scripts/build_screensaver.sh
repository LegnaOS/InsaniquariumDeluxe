#!/bin/zsh
set -euo pipefail
cd "$(dirname "$0")/.."
SAVER="$PWD/dist/珊瑚水族箱.saver"
mkdir -p "$SAVER/Contents/MacOS" "$SAVER/Contents/Resources/web"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
for ARCH in arm64 x86_64; do
 swiftc native/CoralScreenSaver.swift -O -emit-library -module-name CoralScreenSaver -target "$ARCH-apple-macos12.0" -framework AppKit -framework ScreenSaver -framework JavaScriptCore -o "$TMP/$ARCH"
done
lipo -create "$TMP/arm64" "$TMP/x86_64" -output "$SAVER/Contents/MacOS/CoralScreenSaver"
cp web/assets.js web/engine.js web/mechanical.js "$SAVER/Contents/Resources/web/"
rsync -a --delete web/assets/ "$SAVER/Contents/Resources/web/assets/"
if [[ ${1:-} == '--snapshot' ]]; then
 python3 - "$2" <<'PY'
import json,sys
p=json.load(open(sys.argv[1]));assert p.get('version')==1 and isinstance(p.get('fish'),list)
PY
 cp "$2" "$SAVER/Contents/Resources/snapshot.json"
else
 cat > "$SAVER/Contents/Resources/snapshot.json" <<'JSON'
{"version":1,"demo":true,"fish":[{"type":"guppy","name":"Coral","grown":1,"appearance":{"body":[107,219,232],"fin":[62,111,218]}},{"type":"guppy","name":"Pearl","grown":2,"appearance":{"body":[221,146,236],"fin":[103,65,198]}},{"type":"guppy","name":"Bubble","grown":0,"trait":"reverse","appearance":{"body":[137,219,139],"fin":[36,139,129]}},{"type":"carnivore","name":"Ludwig","grown":0,"appearance":{"body":[0,0,0],"fin":[141,245,190],"accent":[0,159,250]}}],"pets":["stinky","zorf"],"background":"aquarium1","backgrounds":["aquarium1","aquarium2","aquarium3"],"options":{"showNames":true,"dropShells":true,"rotateBackdrops":true,"showCollected":true}}
JSON
fi
cat > "$SAVER/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>CFBundleExecutable</key><string>CoralScreenSaver</string><key>CFBundleIdentifier</key><string>local.legna.coralworkshop.screensaver</string><key>CFBundleName</key><string>珊瑚水族箱</string><key>CFBundlePackageType</key><string>BNDL</string><key>CFBundleShortVersionString</key><string>0.4.0</string><key>CFBundleVersion</key><string>4</string><key>NSPrincipalClass</key><string>CoralScreenSaverView</string><key>LSMinimumSystemVersion</key><string>12.0</string></dict></plist>
PLIST
codesign --force --deep --sign - "$SAVER"
codesign --verify --deep --strict "$SAVER"
echo "$SAVER"
