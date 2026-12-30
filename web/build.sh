#!/bin/sh
# Builds the web app into dist/. Needs Rust with wasm32-unknown-unknown, wasm-bindgen-cli 0.2.131 and wasm-opt.
# With "quick" it is ready in seconds, but large and slower to use.
# KOBOT_PACK can name a finished kobot program that packs the files; else it is built here.
set -eu
cd "$(dirname "$0")"
profile=${1:-web}
cargo build --quiet --profile "$profile" --target wasm32-unknown-unknown -p kobot-web
[ -n "${KOBOT_PACK:-}" ] || [ "$profile" = quick ] || cargo build --quiet -p kobot
target=$(cargo metadata --format-version 1 --no-deps | sed 's/.*"target_directory":"\([^"]*\)".*/\1/')
rm -rf dist
mkdir -p dist/work
wasm-bindgen --target web --no-typescript --out-name kobot --out-dir dist/work "$target/wasm32-unknown-unknown/$profile/kobot-web.wasm"
if [ "$profile" = web ]; then
  wasm-opt -Oz --strip-debug --strip-producers --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals --enable-reference-types --enable-multivalue --converge dist/work/kobot_bg.wasm -o dist/work/small.wasm
  mv dist/work/small.wasm dist/work/kobot_bg.wasm
fi
cp -R static/fonts static/style.css static/brand.js static/awaken.js static/boot.js static/start.js static/theme.js static/push.js dist/work/
# A new name for every version, so that browsers may keep the files for good.
hash=$(cd dist/work && find . -type f | sort | xargs sha256sum | sha256sum | cut -c1-12)
mkdir dist/assets
mv dist/work "dist/assets/$hash"
cp static/icon* static/manifest.webmanifest dist/
cp static/sw.js static/skill-library.json dist/
cp -R static/skills dist/skills
sed "s/HASH/$hash/" static/index.html > dist/index.html
[ "$profile" = quick ] || "${KOBOT_PACK:-$target/debug/kobot}" pack dist
