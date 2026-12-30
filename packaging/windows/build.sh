#!/bin/bash
# Builds weave.exe, weave-desktop.exe and WeaveSetup-0.1.0.exe from one command.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
out=${WEAVE_WIN_OUT:-"$root/.test/windows-build"}
container=${WEAVE_WIN_CONTAINER:-we-d-win-build}
if [ ! -f "$root/web/dist/index.html" ]; then
  echo "web/dist/index.html ontbreekt; draai eerst web/build.sh (wasm32, wasm-bindgen 0.2.131, binaryen)." >&2
  exit 1
fi
archive=$(mktemp)
created=0
cleanup() {
  rm -f "$archive"
  if [ "$created" = 1 ] && [ "${WEAVE_WIN_KEEP:-0}" != "1" ]; then
    docker rm -f "$container" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT
if ! docker inspect "$container" >/dev/null 2>&1; then
  docker run -d --name "$container" --cpus 10 --memory 8g rust:1-bookworm sleep infinity >/dev/null
  created=1
fi
if ! docker exec "$container" sh -c 'command -v x86_64-w64-mingw32-gcc >/dev/null 2>&1 && command -v makensis >/dev/null 2>&1 && rustup target list --installed | grep -q x86_64-pc-windows-gnu'; then
  # Something else on the host may use apt in a new container at the same moment, so try again.
  docker exec "$container" sh -c 'for n in 1 2 3 4; do apt-get update -qq && apt-get install -y --no-install-recommends gcc-mingw-w64-x86-64 nsis >/tmp/win-apt.log 2>&1 && exit 0; sleep 15; dpkg --configure -a >/dev/null 2>&1; apt-get install -y -f >/dev/null 2>&1; done; tail -5 /tmp/win-apt.log >&2; exit 1'
  docker exec "$container" sh -c 'rustup target add x86_64-pc-windows-gnu >/tmp/win-rustup.log 2>&1'
fi
rm -rf "$out/payload"
mkdir -p "$out/payload"
tar --exclude=target --exclude=.test -czf "$archive" -C "$root" .
docker cp "$archive" "$container:/tmp/weave-win-src.tgz" >/dev/null
docker exec "$container" sh -c 'rm -rf /work/weave-eigen && mkdir -p /work/weave-eigen && tar -xzf /tmp/weave-win-src.tgz -C /work/weave-eigen'
docker exec "$container" sh -c 'cd /work/weave-eigen && cargo build --release --locked -p weave --target x86_64-pc-windows-gnu && cd desktop && cargo build --release --target x86_64-pc-windows-gnu'
docker cp "$container:/work/weave-eigen/target/x86_64-pc-windows-gnu/release/weave.exe" "$out/payload/weave.exe" >/dev/null
docker cp "$container:/work/weave-eigen/desktop/target/x86_64-pc-windows-gnu/release/weave-desktop.exe" "$out/payload/weave-desktop.exe" >/dev/null
docker cp "$container:/work/weave-eigen/desktop/target/x86_64-pc-windows-gnu/release/WebView2Loader.dll" "$out/payload/WebView2Loader.dll" >/dev/null
cp -R "$root/web/dist" "$out/payload/web"
cp "$root/desktop/icons/icon.ico" "$out/payload/icon.ico"
cp "$root/packaging/windows/set_aumid.ps1" "$out/payload/set_aumid.ps1"
mkdir -p "$out/webview2"
if [ ! -f "$out/webview2/MicrosoftEdgeWebView2Setup.exe" ]; then
  curl -fsSL --retry 3 -o "$out/webview2/MicrosoftEdgeWebView2Setup.exe" "https://go.microsoft.com/fwlink/?linkid=2124703"
fi
cp "$out/webview2/MicrosoftEdgeWebView2Setup.exe" "$out/payload/MicrosoftEdgeWebView2Setup.exe"
printf 'Weave Windows build %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$out/payload/build.txt"
docker exec "$container" sh -c 'rm -rf /work/payload /work/WeaveSetup-0.1.0.exe' >/dev/null
docker cp "$out/payload" "$container:/work/payload" >/dev/null
docker cp "$root/packaging/windows/stop-weave.ps1" "$container:/work/stop-weave.ps1" >/dev/null
docker cp "$root/packaging/windows/installer.nsi" "$container:/work/installer.nsi" >/dev/null
docker exec "$container" sh -c 'cd /work && makensis /work/installer.nsi >/tmp/nsis.log 2>&1; rc=$?; tail -12 /tmp/nsis.log; exit $rc'
docker cp "$container:/work/WeaveSetup-0.1.0.exe" "$out/WeaveSetup-0.1.0.exe" >/dev/null
ls -lh "$out/WeaveSetup-0.1.0.exe"
