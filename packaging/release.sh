#!/bin/sh
# Collects the files of one release in a folder, with their checksums.
# First: cargo build --release -p weave, web/build.sh and, for the desktop app,
# packaging/windows/build.sh and makepkg.
#   packaging/release.sh OUT [WeaveSetup-0.1.0.exe] [weave-desktop-0.1.0-24-x86_64.pkg.tar.zst]
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
[ $# -ge 1 ] || { sed -n 2,5p "$0"; exit 2; }
out=$1
shift
mkdir -p "$out"
[ -z "$(ls -A "$out")" ] || { echo "$out is not empty." >&2; exit 1; }
if [ -n "$(find "$root/web/src" "$root/web/static" "$root/shared/src" -newer "$root/web/dist/index.html" -print -quit)" ] ||
  [ -n "$(find "$root/server/src" "$root/shared/src" -newer "$root/target/release/weave" -print -quit)" ]; then
  echo "The build is older than the source. Build the server and the web app first." >&2
  exit 1
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/weave/target/release" "$work/weave/web"
cp "$root/install.sh" "$root/weave.toml" "$root/LICENSE" "$root/README.md" "$work/weave/"
mkdir "$work/weave/deploy"
for f in Dockerfile box.Dockerfile boxes.Dockerfile build.sh image.sh install.sh qwen-token-plan.json \
  boxes.toml weave-shielded.toml weave-full.toml compose.shielded.yml compose.full.yml \
  compose.net.yml compose.https.yml compose.outside.yml; do
  cp "$root/deploy/$f" "$work/weave/deploy/"
done
cp "$root/target/release/weave" "$work/weave/target/release/"
cp -R "$root/web/dist" "$work/weave/web/"
# install.sh sees by this file that nothing has to be built.
sed -n 's/^version = "\(.*\)"/\1/p' "$root/server/Cargo.toml" | head -1 >"$work/weave/RELEASE"
chmod -R a+rX "$work/weave"
tar -C "$work" --owner=0 --group=0 --sort=name -czf "$out/weave-linux-x64.tar.gz" weave
cp "$root/install.sh" "$out/"
for f in "$@"; do cp "$f" "$out/"; done
(cd "$out" && sha256sum -- * >"$work/sums" && mv "$work/sums" SHA256SUMS)
ls -lh "$out"
