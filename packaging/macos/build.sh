#!/bin/bash
# Builds Taltho.app and Taltho-<version>-<arch>.dmg on macOS from one command.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
out=${TALTHO_MAC_OUT:-"$root/.test/macos-build"}
version=$(sed -n 's/^version = "\([^"]*\)"/\1/p' "$root/Cargo.toml" | head -n 1)
arch=$(uname -m)
if [ "$arch" = "arm64" ] || [ "$arch" = "aarch64" ]; then
  arch_label="arm64"
else
  arch_label="x64"
fi

if [ ! -f "$root/web/dist/index.html" ]; then
  echo "web/dist/index.html ontbreekt; bouw eerst de web-app met web/build.sh." >&2
  exit 1
fi

if find "$root/locales/lookup.rs" "$root/locales/catalog.json" "$root/web/src" "$root/web/static" "$root/ios/Taltho/TinyASR" "$root/shared/src" -type f -newer "$root/web/dist/index.html" -print -quit | grep -q .; then
  echo "Stale web bundle. Run web/build.sh first." >&2
  exit 1
fi

sh "$root/packaging/check-speech.sh"
export PATH="$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
export RUSTFLAGS="--remap-path-prefix=$HOME/.cargo=/cargo --remap-path-prefix=$HOME=/home --remap-path-prefix=$root=/src"

echo "Building Taltho server and desktop app ($version, $arch_label)..."
(cd "$root" && cargo build --release --locked -p taltho)
(cd "$root/desktop" && cargo build --release --locked)

rm -rf "$out/stage" "$out/Taltho.app" "$out/Taltho-$version-$arch_label.dmg" "$out/Taltho.iconset"
mkdir -p "$out/Taltho.app/Contents/MacOS" "$out/Taltho.app/Contents/Resources" "$out/Taltho.iconset" "$out/stage"

cp "$root/desktop/target/release/taltho-desktop" "$out/Taltho.app/Contents/MacOS/taltho-desktop"
cp "$root/target/release/taltho" "$out/Taltho.app/Contents/MacOS/taltho"
chmod 755 "$out/Taltho.app/Contents/MacOS/taltho-desktop" "$out/Taltho.app/Contents/MacOS/taltho"
cp -R "$root/web/dist" "$out/Taltho.app/Contents/Resources/web"
chmod -R a+rX "$out/Taltho.app/Contents/Resources/web"

# Build macOS .icns icon from desktop/icons/icon.png
src_icon="$root/desktop/icons/icon.png"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" "$src_icon" --out "$out/Taltho.iconset/icon_${size}x${size}.png" >/dev/null
  double=$((size * 2))
  sips -z "$double" "$double" "$src_icon" --out "$out/Taltho.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$out/Taltho.iconset" -o "$out/Taltho.app/Contents/Resources/Taltho.icns"
rm -rf "$out/Taltho.iconset"

cat > "$out/Taltho.app/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>NSMicrophoneUsageDescription</key>
  <string>Use your microphone for on-device dictation in Taltho.</string>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleDisplayName</key>
  <string>Taltho</string>
  <key>CFBundleExecutable</key>
  <string>taltho-desktop</string>
  <key>CFBundleIconFile</key>
  <string>Taltho</string>
  <key>CFBundleIdentifier</key>
  <string>io.taltho.desktop</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Taltho</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>$version</string>
  <key>CFBundleVersion</key>
  <string>$version</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
</dict>
</plist>
EOF

for lang in en nl fr de es; do
  dir="$out/Taltho.app/Contents/Resources/$lang.lproj"
  mkdir -p "$dir"
  grep '^"NSMicrophoneUsageDescription"' "$root/ios/Taltho/$lang.lproj/InfoPlist.strings" > "$dir/InfoPlist.strings"
done

# Ad-hoc sign so macOS Gatekeeper / Apple Silicon executes cleanly
codesign --force --deep --sign - "$out/Taltho.app"
codesign --verify --deep --strict "$out/Taltho.app"

cp -R "$out/Taltho.app" "$out/stage/Taltho.app"
ln -s /Applications "$out/stage/Applications"
hdiutil create -volname "Taltho" -srcfolder "$out/stage" -ov -format UDZO "$out/Taltho-$version-$arch_label.dmg" >/dev/null
hdiutil verify "$out/Taltho-$version-$arch_label.dmg"
rm -rf "$out/stage"

(cd "$out" && shasum -a 256 "Taltho-$version-$arch_label.dmg" > "Taltho-$version-$arch_label.dmg.sha256")
ls -lh "$out/Taltho-$version-$arch_label.dmg"
