#!/bin/bash
# Generates the Xcode project, builds the Taltho iOS app for Simulator and runs unit tests.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
ios="$root/ios"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer

# Generate Assets.xcassets (AppIcon + LaunchBackground) from desktop/icons/icon.png
assets="$ios/Taltho/Assets.xcassets"
mkdir -p "$assets/AppIcon.appiconset" "$assets/LaunchBackground.colorset"
cat > "$assets/Contents.json" <<'JSON'
{ "info": { "author": "xcode", "version": 1 } }
JSON

cat > "$assets/LaunchBackground.colorset/Contents.json" <<'JSON'
{
  "colors": [
    {
      "idiom": "universal",
      "color": {
        "color-space": "srgb",
        "components": { "red": "0.969", "green": "0.953", "blue": "0.925", "alpha": "1.000" }
      }
    },
    {
      "idiom": "universal",
      "appearances": [{ "appearance": "luminosity", "value": "dark" }],
      "color": {
        "color-space": "srgb",
        "components": { "red": "0.075", "green": "0.067", "blue": "0.086", "alpha": "1.000" }
      }
    }
  ],
  "info": { "author": "xcode", "version": 1 }
}
JSON

sips -z 1024 1024 "$root/desktop/icons/icon.png" --out "$assets/AppIcon.appiconset/AppIcon-1024.png" >/dev/null
cat > "$assets/AppIcon.appiconset/Contents.json" <<'JSON'
{
  "images": [
    {
      "filename": "AppIcon-1024.png",
      "idiom": "universal",
      "platform": "ios",
      "size": "1024x1024"
    }
  ],
  "info": { "author": "xcode", "version": 1 }
}
JSON

cd "$ios"
xcodegen generate

sim_id=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
data = json.load(sys.stdin)
for runtime, devs in data.get("devices", {}).items():
    if "iOS" not in runtime: continue
    for d in devs:
        if d.get("isAvailable") and "iPhone" in d.get("name", ""):
            print(d["udid"])
            sys.exit(0)
sys.exit(1)
')
echo "Using Simulator: $sim_id"

xcodebuild test \
  -project Taltho.xcodeproj \
  -scheme Taltho \
  -destination "platform=iOS Simulator,id=$sim_id" \
  -derivedDataPath "$ios/.build" \
  CODE_SIGNING_ALLOWED=NO
