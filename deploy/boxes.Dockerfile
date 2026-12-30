# Image for `weave boxes`: the same server image plus the Docker command line.
# Only this service gets /var/run/docker.sock in the compose files.
# Build after deploy/image.sh weave-eigen:0.1.1:
#   docker build -f deploy/boxes.Dockerfile -t weave-boxes:0.1.1 deploy
ARG BASE=weave-eigen:0.1.1
FROM docker:29.1.3-cli AS dockercli
FROM ${BASE}
USER root
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
RUN mkdir -p /boxes && chown -R node:node /boxes
HEALTHCHECK NONE
USER node
CMD ["weave", "boxes", "/etc/weave/boxes.toml"]
