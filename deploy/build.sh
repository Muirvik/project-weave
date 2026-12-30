#!/bin/sh
# Builds the three images for one version tag: kobot, kobot-box and kobot-boxes.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
tag=${KOBOT_TAG:-0.2.0}
"$here/image.sh" "kobot:$tag"
docker build -f "$here/box.Dockerfile" --build-arg "BASE=kobot:$tag" -t "kobot-box:$tag" "$here"
docker build -f "$here/boxes.Dockerfile" --build-arg "BASE=kobot:$tag" -t "kobot-boxes:$tag" "$here"
