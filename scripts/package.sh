#!/bin/zsh
set -euo pipefail
cd "$(dirname "$0")/.."
APP='dist/怪怪水族馆·珊瑚工坊.app'
SAVER='dist/珊瑚水族箱.saver'
codesign --verify --deep --strict "$APP"
codesign --verify --deep --strict "$SAVER"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
ROOT="$TMP/怪怪水族馆-Mac"
mkdir -p "$ROOT/说明"
ditto "$APP" "$ROOT/怪怪水族馆·珊瑚工坊.app"
ditto "$SAVER" "$ROOT/珊瑚水族箱.saver"
cp README.md "$ROOT/使用说明.md"
cp docs/ui-layout-0.3.md docs/acceptance-0.3.md docs/screensaver.md docs/mechanical-ocean-0.4.md "$ROOT/说明/"
cp output/imagegen/mechanical/growth-preview.png "$ROOT/说明/机械鱼成长预览.png"
ditto -c -k --sequesterRsrc --keepParent "$ROOT" "$TMP/怪怪水族馆-Mac.zip"
unzip -tq "$TMP/怪怪水族馆-Mac.zip"
mv "$TMP/怪怪水族馆-Mac.zip" dist/
echo "$PWD/dist/怪怪水族馆-Mac.zip"
