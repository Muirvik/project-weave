#!/bin/sh
# Builds the three images for one version tag: weave-eigen, weave-box and weave-boxes.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
tag=${WEAVE_TAG:-0.1.0}
"$here/image.sh" "weave-eigen:$tag"
docker build -f "$here/box.Dockerfile" --build-arg "BASE=weave-eigen:$tag" -t "weave-box:$tag" "$here"
docker build -f "$here/boxes.Dockerfile" --build-arg "BASE=weave-eigen:$tag" -t "weave-boxes:$tag" "$here"
