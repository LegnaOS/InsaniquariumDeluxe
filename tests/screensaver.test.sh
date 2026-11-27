#!/bin/zsh
set -euo pipefail
cd "$(dirname "$0")/.."
./scripts/build_screensaver.sh
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
swiftc tests/screensaver-host.swift -framework AppKit -framework ScreenSaver -o "$TMP/host"
CORAL_SAVER_TEST_SNAPSHOT="$PWD/dist/珊瑚水族箱.saver/Contents/Resources/snapshot.json" "$TMP/host" "$PWD/dist/珊瑚水族箱.saver" "$PWD/tests/screensaver-preview.png" > tests/screensaver-runtime.json
CORAL_SAVER_TEST_SNAPSHOT="$PWD/tests/fixtures/mechanical-snapshot.json" "$TMP/host" "$PWD/dist/珊瑚水族箱.saver" "$PWD/tests/mechanical-screensaver-preview.png" mechanical > tests/mechanical-screensaver-runtime.json
CORAL_SAVER_TEST_SNAPSHOT="$PWD/tests/fixtures/mechanical-growth-snapshot.json" "$TMP/host" "$PWD/dist/珊瑚水族箱.saver" "$PWD/tests/mechanical-growth-preview.png" mechanical > tests/mechanical-growth-runtime.json
cp tests/screensaver-ledger.swift "$TMP/main.swift"
swiftc native/CoralScreenSaver.swift "$TMP/main.swift" -framework AppKit -framework ScreenSaver -framework JavaScriptCore -o "$TMP/ledger-test"
"$TMP/ledger-test" "$TMP/support" > tests/screensaver-ledger-result.txt
cat tests/screensaver-ledger-result.txt

cp tests/screensaver-palette.swift "$TMP/main.swift"
swiftc native/CoralScreenSaver.swift "$TMP/main.swift" -framework AppKit -framework ScreenSaver -framework JavaScriptCore -o "$TMP/palette-test"
"$TMP/palette-test" "$PWD" "$PWD/tests/screensaver-palette.png" > tests/screensaver-palette-result.txt
cat tests/screensaver-palette-result.txt
