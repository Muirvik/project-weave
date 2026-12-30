#!/usr/bin/env bash
# Offline installer regression test. Use a real local server and a private
# replacement for the user service manager. No root, Docker or AI accounts.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(mktemp -d)
export HOME="$root/Home folder" TALTHO_DIR="$root/My Taltho" TALTHO_PROJECT=taltho-local-qa
export XDG_CONFIG_HOME="$HOME/.config" PATH="$root/bin:$PATH" TALTHO_LANG=en
src="$root/Local release"
link=$HOME/.local/bin/taltho-server
mkdir -p "$src"/{deploy,web/dist,target/release} "$HOME" "$root/bin"
cleanup() {
  "$root/bin/systemctl" --user stop || true
  rm -rf -- "$root"
}
trap cleanup EXIT
cp install.sh "$src/"
cp deploy/{compose.shielded.yml,taltho-full.toml} "$src/deploy/"
cp target/release/taltho "$src/target/release/"
touch "$src/web/dist/index.html" "$src/RELEASE"
cat >"$root/bin/systemctl" <<'STUB'
#!/usr/bin/env bash
set -eu
dir="$HOME/../My Taltho"
pid="$HOME/server.pid"
case "$2" in
  start)
    # Like systemd: starting a running service does nothing.
    if [ -s "$pid" ] && [ -L "/proc/$(cat "$pid")/exe" ]; then exit 0; fi
    if [ -f "$HOME/fail" ]; then
      echo changed > "$dir/data/marker"
      rm "$HOME/fail"
      exit 1
    fi
    "$dir/app/target/release/taltho" serve "$dir/taltho.toml" </dev/null 9>&- >"$HOME/log" 2>&1 &
    echo $! >"$pid" ;;
  stop|disable)
    if [ -e "$HOME/no-stop" ]; then exit 1; fi
    if [ -s "$pid" ]; then
      p=$(cat "$pid")
      if [ "$(readlink "/proc/$p/exe" || true)" = "$(realpath "$dir/app/target/release/taltho")" ]; then
        kill -TERM "$p"
        for _ in {1..100}; do [ -L "/proc/$p/exe" ] || break; sleep .05; done
      fi
      rm "$pid"
    fi ;;
  daemon-reload)
    if [ -f "$HOME/interrupt" ]; then rm "$HOME/interrupt"; kill -TERM "$PPID"; fi ;;
  is-active) [ -s "$pid" ] || exit 3 ;;
  enable) ;;
  *) exit 2 ;;
esac
STUB
chmod +x "$root/bin/systemctl"
port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
n=0
ok() { n=$((n+1)); echo "ok $n $*"; }
run() { bash "$src/install.sh" "$@" --yes --programs no >"$root/out" 2>&1; }
manage() { env -u TALTHO_DIR "$link" "$@" --yes >"$root/out" 2>&1; }
fails() { if "$@"; then echo "Unexpected success: $*"; exit 1; fi; }
alive() { curl --noproxy '*' -fsS "http://127.0.0.1:$port/health" >/dev/null; }
install_local() { run install --place pc --rights full --port "$port"; }
TALTHO_PROJECT='bad.*' fails install_local
test ! -e "$TALTHO_DIR/settings"; ok 'reject an invalid project name'
touch "$HOME/interrupt"
fails install_local
test ! -e "$TALTHO_DIR/settings"; ok 'interrupted first install can be retried'
install_local
alive; ok 'install with spaces'
echo original >"$TALTHO_DIR/data/marker"
fails install_local
alive; ok 'second install refused'
manage backup
alive; ok 'backup and restart from custom folder'
printf '#!/bin/sh\nexit 1\n' >"$root/bin/gzip"
chmod +x "$root/bin/gzip"
fails manage backup
fails run update
rm "$root/bin/gzip"
alive; grep -qx original "$TALTHO_DIR/data/marker"
! compgen -G "$TALTHO_DIR/backups/*.part" >/dev/null || exit 1
ok 'a broken backup cannot replace data or leave the service stopped'
manage stop
manage backup
[ ! -f "$HOME/server.pid" ]; ok 'backup leaves stopped service off'
manage start
touch "$HOME/no-stop"
fails run update
rm "$HOME/no-stop"
alive; ok 'failed stop blocks update'
touch "$TALTHO_DIR/backups/zzz.tar.gz" "$HOME/fail"
fails run update
alive; grep -qx original "$TALTHO_DIR/data/marker"; ok 'failed start restores this backup'
touch "$HOME/interrupt"
fails run update
alive; grep -qx original "$TALTHO_DIR/data/marker"; ok 'interrupted update rolls back'
for _ in {1..3}; do manage backup; done
run update
alive; copies=("$TALTHO_DIR"/backups/[0-9]*.tar.gz)
[ "${#copies[@]}" = 5 ]; test -e "$TALTHO_DIR/backups/zzz.tar.gz"; ok 'update and rotate only installer archives'
manage uninstall
test ! -L "$link"; grep -qx original "$TALTHO_DIR/data/marker"; ok 'keep data'
install_local
alive; grep -qx original "$TALTHO_DIR/data/marker"; ok 'reinstall'
manage uninstall --erase-data
test ! -e "$TALTHO_DIR"; ok 'explicit erase'
