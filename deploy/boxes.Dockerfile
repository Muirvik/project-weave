# Image for `kobot boxes`: the same server image plus the Docker command line.
# Only this service gets /var/run/docker.sock in the compose files.
# Build after deploy/image.sh kobot:0.2.0:
#   docker build -f deploy/boxes.Dockerfile -t kobot-boxes:0.2.0 deploy
ARG BASE=kobot:0.2.0
FROM docker:29.1.3-cli AS dockercli
FROM ${BASE}
USER root
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
RUN mkdir -p /boxes && chown -R node:node /boxes
HEALTHCHECK NONE
USER node
CMD ["kobot", "boxes", "/etc/kobot/boxes.toml"]
