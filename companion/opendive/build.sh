#!/bin/zsh
# Builds, signs and installs /Applications/OpenDive.app. Needs Go (GO=path) and Xcode.
# Release package (both chips, not installed): ./build.sh package <folder>
# Remove it: ./build.sh remove
set -e
cd "${0:A:h}"
APP=/Applications/OpenDive.app; KC=~/Library/Keychains/opendive.keychain-db; NAME="OpenDive Local"
if [[ $1 == remove ]]; then
  $APP/Contents/MacOS/OpenDive stop || true
  rm -rf $APP; security delete-keychain $KC 2>/dev/null || true
  echo "removed; the log folder ~/.opendive stays"; exit
fi
T=$(mktemp -d); trap 'rm -rf $T' EXIT
B=$T/OpenDive.app; mkdir -p $B/Contents/MacOS
if [[ $1 == package ]]; then
  [[ -n $2 ]] || { echo "usage: ./build.sh package <folder>"; exit 2 }
  for a in arm64 amd64; do
    MACOSX_DEPLOYMENT_TARGET=26.0 CGO_ENABLED=1 GOARCH=$a CC="clang -arch ${a/amd64/x86_64}" ${GO:-go} build -trimpath -ldflags="-s -w" -o $T/$a ./cmd/desk
  done
  lipo -create $T/arm64 $T/amd64 -output $B/Contents/MacOS/OpenDive
else
  ${GO:-go} build -trimpath -o $B/Contents/MacOS/OpenDive ./cmd/desk
fi
cat > $B/Contents/Info.plist <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>local.t3.opendive</string>
<key>CFBundleName</key><string>OpenDive</string>
<key>CFBundleExecutable</key><string>OpenDive</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.1</string>
<key>LSMinimumSystemVersion</key><string>26.0</string>
<key>LSUIElement</key><true/>
</dict></plist>
P
# A certificate of its own, made once, keeps the macOS permissions across builds. As upstream does it.
if ! security find-certificate -c $NAME $KC >/dev/null 2>&1; then
  /usr/bin/openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=$NAME" -addext keyUsage=critical,digitalSignature \
    -addext extendedKeyUsage=critical,codeSigning -addext basicConstraints=critical,CA:false -keyout $T/k.pem -out $T/c.pem 2>/dev/null
  /usr/bin/openssl pkcs12 -export -inkey $T/k.pem -in $T/c.pem -name $NAME -passout pass:opendive -out $T/i.p12
  security create-keychain -p opendive $KC
  security import $T/i.p12 -k $KC -P opendive -T /usr/bin/codesign >/dev/null
  security set-key-partition-list -S apple-tool:,apple: -s -k opendive $KC >/dev/null
fi
security unlock-keychain -p opendive $KC
# codesign looks only in the search list, so the keychain is there for the signing alone.
old=(${(f)"$(security list-keychains -d user | sed -E 's/^ *"(.*)"$/\1/' | grep -vF opendive.keychain)"})
security list-keychains -d user -s $old $KC
mkdir -p $B/Contents/Resources; cp LICENSE $B/Contents/Resources/
id=$(security find-certificate -c $NAME -Z $KC | sed -n 's/^SHA-1 hash: //p')
codesign --force --sign $id $B || { security list-keychains -d user -s $old; exit 1; }
security list-keychains -d user -s $old
if [[ $1 == package ]]; then
  mkdir -p $2
  tar -cJf $2/captains-plus-opendive.tar.xz -C $T OpenDive.app
  (cd $2 && shasum -a 256 captains-plus-opendive.tar.xz > captains-plus-opendive.tar.xz.sha256)
  echo "packaged $2/captains-plus-opendive.tar.xz"; exit
fi
rm -rf $APP; mv $B $APP
echo "installed $APP"
