#!/bin/zsh
# Builds the shared helper for Apple silicon and Intel into share/build/package.
set -e
cd "${0:A:h}/.."
OUT=share/build/package
APP="$OUT/T3 Companion.app"
rm -rf share/build && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" "$OUT/voice" "$OUT/assistant"
cat > "$APP/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.t3.companion.share</string>
<key>CFBundleName</key><string>T3 Companion</string>
<key>CFBundleExecutable</key><string>companion</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.1</string>
<key>LSUIElement</key><true/>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSAppleEventsUsageDescription</key><string>Đọc tên miền và tiêu đề tab đang mở để nhắc khi sao nhãng. Chỉ lưu trên máy này.</string>
<key>NSDocumentsFolderUsageDescription</key><string>Đọc và ghi note trong vault Obsidian bạn đã chọn.</string>
<key>NSDesktopFolderUsageDescription</key><string>Đọc và ghi note trong vault Obsidian bạn đã chọn.</string>
<key>NSDownloadsFolderUsageDescription</key><string>Đọc và ghi note trong vault Obsidian bạn đã chọn.</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsArbitraryLoads</key><true/></dict>
</dict></plist>
P
overlay/build.sh
cp overlay/orb.js "$APP/Contents/Resources/"
sources=(Brain Caller Gemini Hands Http Lark Main Monitor Overlay Pages Rules Store Translate)
for arch in arm64 x86_64; do
  swiftc -O -parse-as-library -swift-version 5 -target $arch-apple-macos14.0 \
    ${^sources}.swift share/Config.swift -o share/build/companion-$arch
done
lipo -create share/build/companion-{arm64,x86_64} -output "$APP/Contents/MacOS/companion"
rm share/build/companion-{arm64,x86_64}
strip -x "$APP/Contents/MacOS/companion"
codesign --force --sign - "$APP"
cp voice/ears.py voice/hoaimy.py voice/requirements.txt "$OUT/voice/"
cp share/ASSISTANT.md assistant/check_plan.py "$OUT/assistant/"
echo "$PWD/$OUT"
