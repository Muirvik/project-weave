#!/bin/sh
# image.sh NAAM: maakt het image van de laatst gebouwde server en web-app.
# Eerst: cargo build --release -p taltho en web/build.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
if [ -f "$here/../packaging/check-speech.sh" ]; then
  sh "$here/../packaging/check-speech.sh"
else
  # A release has no source to compare with, only the checksums of its own files.
  (cd "$here"/../web/dist/assets/*/TinyASR && sha256sum -c SHA256SUMS >/dev/null) || {
    echo "The TinyASR files of this release are missing or damaged." >&2
    exit 1
  }
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$here/Dockerfile" "$here/qwen-token-plan.json" "$here/boxes.toml" "$here/taltho-shielded.toml" "$here/taltho-full.toml" "$work/"
cp "$here/../taltho.toml" "$work/taltho.toml"
cp "$here/../target/release/taltho" "$work/taltho"
cp -R "$here/../web/dist" "$work/web"
chmod -R a+rX "$work"
docker build -t "$1" "$work"
