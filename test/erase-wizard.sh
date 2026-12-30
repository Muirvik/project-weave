#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
export HOME=$root TALTHO_DIR=$root/app XDG_CONFIG_HOME=$root/config PATH=$root/bin:$PATH
mkdir -p "$root/bin" "$TALTHO_DIR"/{data,app,programs,backups}
printf 'PROJECT=taltho\nRIGHTS=full\nREACH=proxy\nLANGUAGE=nl\n' >"$TALTHO_DIR/settings"
printf '#!/bin/sh\nexit 0\n' >"$root/bin/systemctl"
cat >"$root/bin/docker" <<'MOCK'
#!/bin/bash
case "$1 ${2:-}" in
  'info ') exit 0 ;;
  'volume ls') printf '%s\n' taltho-https taltho-box-abc-123-home ;;
  'volume inspect') if [[ ${!#} == taltho-https ]]; then echo "${OWNER:-taltho}:https"; else echo 1:abc; fi ;;
  'volume rm') echo "$*" >"$HOME/removed" ;;
  *) exit 55 ;;
esac
MOCK
chmod +x "$root/bin/"*
wizard(){ printf '%b' "$1" | timeout 6 script -qec "bash install.sh uninstall ${2:-}" /dev/null >"$root/log"; }
wizard '\n'
test -f "$TALTHO_DIR/settings"
if wizard '3\nNO\n'; then exit 1; fi
test ! -e "$root/removed"
if OWNER=other wizard '3\nWIS\n'; then exit 1; fi
grep -q 'Ander project' "$root/log"
test -f "$TALTHO_DIR/settings"
wizard '2\n'
test -f "$TALTHO_DIR/settings.old"
test -d "$TALTHO_DIR/data"
test ! -e "$root/removed"
wizard 'ERASE\n' '--erase-data --lang en'
grep -qx 'volume rm taltho-https taltho-box-abc-123-home' "$root/removed"
test ! -e "$TALTHO_DIR"
mkdir -p "$TALTHO_DIR/app"
printf 'PROJECT=taltho\nRIGHTS=full\nREACH=proxy\nLANGUAGE=nl\n' >"$TALTHO_DIR/settings"
wizard '3\nWIS\n'
test ! -e "$TALTHO_DIR"
echo 'OK: cancel, incorrect confirmation, foreign volume, keep, retained purge, direct purge'
