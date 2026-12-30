#!/bin/sh
# image.sh NAAM: maakt het image van de laatst gebouwde server en web-app.
# Eerst: cargo build --release -p taltho en web/build.sh
set -eu
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$here/Dockerfile" "$here/qwen-token-plan.json" "$here/boxes.toml" "$here/taltho-shielded.toml" "$here/taltho-full.toml" "$work/"
cp "$here/../taltho.toml" "$work/taltho.toml"
cp "$here/../target/release/taltho" "$work/taltho"
cp -R "$here/../web/dist" "$work/web"
chmod -R a+rX "$work"
docker build -t "$1" "$work"
