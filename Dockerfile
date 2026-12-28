# loom's server in a container. The instance keeps
# everything in /data, a volume, and listens on 8790. TLS comes from whatever
# is in front of it, as on a server.
#
#     docker build -t weave .
#     docker run -d --name weave -p 127.0.0.1:8790:8790 -v weave-data:/data weave
#     docker logs weave    # the one-time setup code, on the first start
#
# Commands go to the same program: docker exec loom loom user list --data /data
#
# A service that builds its own image FROM this one can pass
# --build-arg LOOM_VERSION=X.Y.Z for each Project Weave release.

# The build: the Calx loom is pinned to (.calx-version), with the toolchain it
# brings, in /opt/calx, and loom's server.
FROM debian:bookworm-slim AS build
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl xz-utils libc6-dev libcurl4 \
    && rm -rf /var/lib/apt/lists/*
COPY .calx-version .github/actions/calx/install.sh /calx-pin/
RUN CALX_INSTALL=/opt/calx sh /calx-pin/install.sh /calx-pin/.calx-version
ENV PATH=/opt/calx/bin:$PATH \
    CALX_NO_UPDATE_CHECK=1 \
    NO_COLOR=1
WORKDIR /src
COPY shared shared
COPY server server
ARG LOOM_VERSION=0.0.0-docker
RUN sed -i "s/^const VERSION: str = \".*\"/const VERSION: str = \"$LOOM_VERSION\"/" server/main.calx \
    && grep -q "const VERSION: str = \"$LOOM_VERSION\"" server/main.calx \
    && calx build --release server/main.calx -o /out/loom

# What runs: Node, for the ACP agents most people use (they start with npx),
# libcurl, which std.http uses on Linux, git for agents that work in repos,
# Chromium with fonts for every script and emoji, for the agents' browsers,
# iproute2, whose `ip` fences a sandbox's network on Docker (server/fence.calx),
# and the same Calx, with the C library's files its programs link with
# (libc6-dev), so `calx` works in the agents' shell and in their routines' gates,
# here and in every sandbox, which runs this image (docs/agents-that-do-things.md, "Calx for agents").
FROM node:22-bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates libcurl4 libc6-dev git iproute2 \
        chromium fonts-liberation fonts-noto-core fonts-noto-cjk fonts-noto-color-emoji fontconfig \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir /data \
    && chown node:node /data
# Memory apps people can add in Weave (docs/agents.md, "Memory apps"): Mnemosyne, at a
# pinned version and without its large language models, and uv, which starts other
# MCP servers written in Python.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/mnemosyne \
    && /opt/mnemosyne/bin/pip install --no-cache-dir --disable-pip-version-check "mnemosyne-memory[mcp]==4.2.5" \
    && MNEMOSYNE_DATA_DIR=/tmp/m /opt/mnemosyne/bin/mnemosyne --help > /dev/null \
    && rm -rf /tmp/m
COPY --from=ghcr.io/astral-sh/uv:0.14.0 /uv /uvx /usr/local/bin/
COPY --from=build /opt/calx /opt/calx
COPY --from=build /out/loom /usr/local/bin/loom
# loom's updater (`loom updater`, a second container of this image beside loom's, with the
# runtime's socket, which loom's own never gets) drives Docker or Podman with the docker
# command and its compose plugin, both static programs, from Docker's own image at a
# pinned version (docs/updates.md, "In a container").
COPY --from=docker.io/library/docker:27.5.1-cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker.io/library/docker:27.5.1-cli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
# The image is updated by pulling it, which the updater does when the instance asks, so
# neither the instance's program nor Calx updates itself here.
ENV LOOM_SERVICE=docker \
    PATH=/opt/calx/bin:/home/node/.local/bin:$PATH \
    WEAVE_PACKAGES=/data/packages/weave \
    CALX_NO_UPDATE_CHECK=1
# What agents may do beyond their folders, once the owner turns it on in Settings
# (docs/accounts.md, "What agents may do here"): sudo to install programs, whose list is
# kept so they come back in a new container, and ssh. And the broker that makes the
# sandboxes, which runs in a container of its own (compose.yaml).
RUN apt-get update \
    && apt-get install -y --no-install-recommends sudo openssh-client \
    && rm -rf /var/lib/apt/lists/*
COPY server/box/ /usr/local/lib/weave/
RUN cd /usr/local/lib/weave \
    && install -m 0440 sudoers /etc/sudoers.d/weave && visudo -cq \
    && install -m 0755 ssh-with-password /usr/local/bin/ssh-with-password \
    && install -m 0644 apt.conf /etc/apt/apt.conf.d/90weave \
    && dpkg-query -W -f '${Package}\n' | LC_ALL=C sort -u > packages-image
# The image's own unprivileged user, whose rights its agents get.
USER node
VOLUME /data
EXPOSE 8790
ENTRYPOINT ["loom"]
CMD ["serve", "--data", "/data", "--host", "0.0.0.0", "--port", "8790"]
