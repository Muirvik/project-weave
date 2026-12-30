#!/bin/sh
# Collects the files of one release in a folder, with their checksums.
# First: cargo build --release -p kobot, web/build.sh and, for the desktop app,
# packaging/windows/build.sh and makepkg.
#   packaging/release.sh OUT [KobotSetup-0.2.0.exe] [kobot-desktop-0.2.0-1-x86_64.pkg.tar.zst]
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
[ $# -ge 1 ] || { sed -n 2,5p "$0"; exit 2; }
out=$1
shift
mkdir -p "$out"
[ -z "$(ls -A "$out")" ] || { echo "$out is not empty." >&2; exit 1; }
if [ -n "$(find "$root/web/src" "$root/web/static" "$root/shared/src" -newer "$root/web/dist/index.html" -print -quit)" ] ||
  [ -n "$(find "$root/server/src" "$root/shared/src" -newer "$root/target/release/kobot" -print -quit)" ]; then
  echo "The build is older than the source. Build the server and the web app first." >&2
  exit 1
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/kobot/target/release" "$work/kobot/web"
cp "$root/install.sh" "$root/kobot.toml" "$root/LICENSE" "$root/README.md" "$work/kobot/"
mkdir "$work/kobot/deploy"
for f in Dockerfile box.Dockerfile boxes.Dockerfile build.sh image.sh install.sh move-in.sh qwen-token-plan.json \
  boxes.toml kobot-shielded.toml kobot-full.toml compose.shielded.yml compose.full.yml \
  compose.net.yml compose.https.yml compose.outside.yml; do
  cp "$root/deploy/$f" "$work/kobot/deploy/"
done
cp "$root/target/release/kobot" "$work/kobot/target/release/"
cp -R "$root/web/dist" "$work/kobot/web/"
# install.sh sees by this file that nothing has to be built.
sed -n 's/^version = "\(.*\)"/\1/p' "$root/server/Cargo.toml" | head -1 >"$work/kobot/RELEASE"
chmod -R a+rX "$work/kobot"
tar -C "$work" --owner=0 --group=0 --sort=name -czf "$out/kobot-linux-x64.tar.gz" kobot
cp "$root/install.sh" "$out/"
for f in "$@"; do cp "$f" "$out/"; done
(cd "$out" && sha256sum -- * >"$work/sums" && mv "$work/sums" SHA256SUMS)
ls -lh "$out"
