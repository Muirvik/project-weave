#!/usr/bin/env bash
# Offline test of moving an installation from before version 0.3.0, when Taltho was called Kobot.
# Needs an old release file: test/move-in.sh kobot-linux-x64.tar.gz
# No root, Docker or AI accounts; the service manager is a private replacement.
set -euo pipefail
pack=$(realpath "$1") was=$(basename "$1" -linux-x64.tar.gz)
cd "$(dirname "$0")/.."
root=$(mktemp -d)
export HOME="$root/Home folder"
export XDG_CONFIG_HOME="$HOME/.config" PATH="$root/bin:$PATH" KOBOT_LANG=en TALTHO_LANG=en
unset TALTHO_DIR KOBOT_DIR
share=$HOME/.local/share
old=$share/$was-server new=$share/taltho-server
mkdir -p "$root/bin" "$root/old" "$root/new"/{web/dist,target/release} "$HOME"
cleanup() {
  for f in "$HOME"/*.pid; do [ ! -s "$f" ] || kill "$(cat "$f")" 2>/dev/null || true; done
  rm -rf -- "$root"
}
trap cleanup EXIT
tar -xzf "$pack" -C "$root/old" --strip-components=1
cp install.sh "$root/new/"
cp -R deploy "$root/new/"
cp target/release/taltho "$root/new/target/release/"
touch "$root/new/web/dist/index.html" "$root/new/RELEASE"
# Runs the command of the unit file, like systemd would.
cat >"$root/bin/systemctl" <<'STUB'
#!/usr/bin/env bash
set -eu
unit=${!#} pid="$HOME/${!#}.pid" file="$XDG_CONFIG_HOME/systemd/user/${!#}"
case "$2" in
  start)
    [ ! -s "$pid" ] || exit 0
    if [ "$unit" = taltho-server.service ] && [ -f "$HOME/fail" ]; then rm "$HOME/fail"; exit 1; fi
    run=$(sed -n 's/^ExecStart=//p' "$file")
    eval "exec $run" </dev/null 9>&- >"$HOME/$unit.log" 2>&1 &
    echo $! >"$pid" ;;
  stop|disable)
    if [ -s "$pid" ]; then
      p=$(cat "$pid"); kill "$p" 2>/dev/null || true
      for _ in {1..100}; do kill -0 "$p" 2>/dev/null || break; sleep .05; done
      rm "$pid"
    fi ;;
  is-active) [ -s "$pid" ] || exit 3 ;;
esac
STUB
chmod +x "$root/bin/systemctl"
port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
n=0
ok() { n=$((n+1)); echo "ok $n $*"; }
alive() { curl --noproxy '*' -fsS "http://127.0.0.1:$port/health" >/dev/null; }
runs() { alive && [ "$(basename "$(readlink "/proc/$(cat "$HOME/$1-server.service.pid")/exe")")" = "$1" ]; }
move() { bash "$root/new/install.sh" --yes --programs no >"$root/out" 2>&1; }

bash "$root/old/install.sh" install --yes --place pc --rights full --port "$port" --programs no >"$root/out" 2>&1 || { cat "$root/out"; exit 1; }
echo original >"$old/data/marker"
mkdir -p "$old/programs/tool" "$old/programs/bin"
echo tool >"$old/programs/tool/run"
ln -s "$old/programs/tool/run" "$old/programs/bin/tool"
code=$(cat "$old/data/setup-code")
runs "$was"; ok 'the old version runs'

touch "$HOME/fail"
if move; then echo 'Unexpected success'; exit 1; fi
runs "$was"
test ! -e "$new/data"; test ! -e "$new/settings"; test ! -e "$new/app"; test -f "$old/data/$was.db"
test -L "$HOME/.local/bin/$was-server"; test ! -L "$HOME/.local/bin/taltho"; test ! -L "$HOME/.local/bin/taltho-server"
ok 'a failed move puts the old version back'

move || { cat "$root/out"; exit 1; }
runs taltho
test -f "$new/data/taltho.db"; test ! -e "$new/data/$was.db"
grep -qx original "$new/data/marker"; grep -qx original "$old/data/marker"; test -f "$old/data/$was.db"
[ "$(cat "$new/data/setup-code")" = "$code" ]
[ "$(readlink "$new/programs/bin/tool")" = "$new/programs/tool/run" ]
! grep -q "$old" "$new/taltho.toml"
test ! -L "$HOME/.local/bin/$was-server"; test ! -e "$XDG_CONFIG_HOME/systemd/user/$was-server.service"
ok 'the move keeps data, port and programs, and leaves a copy'

if move; then echo 'Unexpected success'; exit 1; fi
env "$HOME/.local/bin/taltho" backup --yes >"$root/out" 2>&1
runs taltho; ok 'afterwards it is a normal installation'
