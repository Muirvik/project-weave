#!/bin/sh
# Builds the three images for one version tag: taltho, taltho-box and taltho-boxes.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
tag=${TALTHO_TAG:-0.10.3}
"$here/image.sh" "taltho:$tag"
docker build -f "$here/box.Dockerfile" --build-arg "BASE=taltho:$tag" -t "taltho-box:$tag" "$here"
docker build -f "$here/boxes.Dockerfile" --build-arg "BASE=taltho:$tag" -t "taltho-boxes:$tag" "$here"
