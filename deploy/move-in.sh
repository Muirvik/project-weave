#!/bin/sh
# Copies the data of an installation from before version 0.3.0, when Taltho had another name.
# The old data is only read. Stop both programs first.
#   deploy/move-in.sh volumes OLD NEW IMAGE   the Docker volumes of project OLD, for project NEW
#   deploy/move-in.sh files OLD NEW           the folders of an installation with full rights
set -eu
[ $# -ge 3 ] || { sed -n 2,6p "$0" >&2; exit 2; }
what=$1 old=$2 new=$3

volumes() {
  image=$1
  list=$(docker volume ls -q | grep -E "^$old-(data|tools|boxes|https|box-.+-home)\$") || { echo "Nothing found of $old." >&2; exit 1; }
  # Look at everything first, so a refusal leaves nothing half done.
  for from in $list; do
    to=$new${from#"$old"}
    if docker volume inspect "$to" >/dev/null 2>&1; then echo "$to already exists." >&2; exit 1; fi
    if [ -n "$(docker ps -q --filter "volume=$from")" ]; then echo "$from is still in use." >&2; exit 1; fi
  done
  for from in $list; do
    to=$new${from#"$old"}
    case "$from" in
      "$old"-box-*)
        label() { docker volume inspect -f "{{or (index .Labels \"kobot.$1\") (index .Labels \"weave.$1\")}}" "$from"; }
        docker volume create --label taltho.box=1 --label "taltho.instance=$(label instance)" \
          --label "taltho.agent=$(label agent)" "$to" >/dev/null ;;
      *)
        docker volume create --label "com.docker.compose.project=$new" \
          --label "com.docker.compose.volume=${from#"$old"-}" "$to" >/dev/null ;;
    esac
    docker run --rm -u 0 --network none --entrypoint sh -v "$from:/from:ro" -v "$to:/to" "$image" -c 'cp -a /from/. /to/'
    echo "$to"
  done
}

files() {
  [ ! -e "$new/data" ] || { echo "$new/data already exists." >&2; exit 1; }
  mkdir -p "$new"
  mkdir -m 700 "$new/data"
  tar -C "$old/data" --exclude=./run -cf - . | tar -C "$new/data" -xpf -
  if [ -d "$old/programs" ] && [ ! -e "$new/programs" ]; then
    cp -a "$old/programs" "$new/programs"
    for link in "$new"/programs/bin/*; do
      [ -L "$link" ] || continue
      target=$(readlink "$link")
      case "$target" in "$old"/*) ln -sfn "$new${target#"$old"}" "$link" ;; esac
    done
  fi
  # The choices in the settings file stay; install.sh writes the folders and addresses again.
  for name in kobot weave; do
    if [ -f "$old/$name.toml" ]; then cp -p "$old/$name.toml" "$new/taltho.toml"; break; fi
  done
}

case "$what" in
  volumes) [ $# = 4 ] || exit 2; volumes "$4" ;;
  files) files ;;
  *) exit 2 ;;
esac
