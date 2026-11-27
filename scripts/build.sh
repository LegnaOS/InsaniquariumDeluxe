#!/bin/zsh
set -euo pipefail
cd "$(dirname "$0")/.."
APP="$PWD/dist/怪怪水族馆·珊瑚工坊.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
swiftc native/App.swift -O -target arm64-apple-macos12.0 -framework AppKit -framework WebKit -o /tmp/coral-workshop-arm64
swiftc native/App.swift -O -target x86_64-apple-macos12.0 -framework AppKit -framework WebKit -o /tmp/coral-workshop-x86_64
lipo -create /tmp/coral-workshop-arm64 /tmp/coral-workshop-x86_64 -output "$APP/Contents/MacOS/CoralWorkshop"
rsync -a --delete web/ "$APP/Contents/Resources/web/"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>CFBundleExecutable</key><string>CoralWorkshop</string><key>CFBundleIdentifier</key><string>local.legna.coralworkshop</string><key>CFBundleName</key><string>珊瑚工坊</string><key>CFBundleDisplayName</key><string>怪怪水族馆·珊瑚工坊</string><key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>0.1.0</string><key>CFBundleVersion</key><string>1</string><key>LSMinimumSystemVersion</key><string>12.0</string><key>NSHighResolutionCapable</key><true/></dict></plist>
PLIST
codesign --force --deep --sign - "$APP"
codesign --verify --deep --strict "$APP"
echo "$APP"
