<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="design/logo/banner-dark.svg">
    <img alt="Project Weave" src="design/logo/banner-light.svg" width="340">
  </picture>
</p>

**Project Weave** is a self-hosted, web-first AI agent workspace based on [loom](https://github.com/aaen-studios/loom) (MIT), adding a full responsive **Web Application / PWA** (`web/`) on top of the high-performance Calx server and wire protocol (v1/v2).

## What Project Weave adds

- **Full Web Application & PWA (`web/`):** Runs in any modern desktop or mobile browser (Windows, macOS, Linux, Android, iOS) with zero native build required.
- **Complete Protocol v2 Client:** Connects natively to `/api/*` and `/ws` with UTF-8 streaming deltas, collapsible reasoning and tool blocks, interactive approval and secret-request cards, file uploads, group chats, branches, and reconnect catch-up.
- **Live Agent Browser & Takeover in the Browser:** Streams binary JPEG `browser.frame` updates from the agent's headless Chromium and lets you click, scroll, and type directly to handle logins or CAPTCHAs.
- **Sealed Secrets Vault UI (including TOTP 2FA):** Manage passwords, API keys, payment cards, notes, and `otpauth://totp/` authenticator seeds (encrypted with XChaCha20-Poly1305) with per-site rules and zero raw exposure to the LLM.
- **Multi-User Isolation & Invites:** Create owner and member accounts via one-time invite links (`/?invite=...`), with separate chats, agents, memory, routines, and sealed vaults per person.
- **Hearthlight Atelier Theme:** Calm dark-first UI (with light mode toggle), WCAG AA/AAA verified contrast, accessible keyboard controls, and mobile drawer navigation.
- **Single-Command Docker Compose Stack:** `compose.yaml` launches the Weave server and the `weave-web` reverse-proxy + SPA together on one port.

## Quick start (Docker Compose)

```bash
docker compose up -d --build
docker compose logs weave   # copy the one-time owner setup code
```

Then open `http://127.0.0.1:8790` in your browser, paste the setup code, and create your owner account.

To expose on a custom bind address or port:

```bash
WEAVE_BIND=0.0.0.0 WEAVE_PORT=8790 docker compose up -d --build
```

> Note: Running in Docker supports owner agents out of the box. For multi-user per-member container sandboxes (rootless Podman + network fence), run the server binary directly on your Linux host with `--sandboxes podman` and point `weave-web` at it.

## Local web development

```bash
cd web
npm install
WEAVE_SERVER_URL=http://127.0.0.1:8790 npm run dev
```

Open `http://127.0.0.1:5173`. You can also click **Open preview** on the sign-in screen (or open `/?demo=1`) to inspect the interface offline with sample data.

## Architecture

| Layer | Technology | Role |
| --- | --- | --- |
| **Web App (`web/`)** | React 19, TypeScript, Vite, Nginx | Responsive SPA/PWA talking natively to `/api/*` and `/ws` (protocol v2) |
| **Server (`server/`)** | Calx, SQLite, XChaCha20-Poly1305 | Multi-user accounts, ACP agent runner, sealed vault + TOTP, routines, headless browser |
| **Protocol (`protocol/`)** | HTTP/1.1 + WebSocket (JSON + binary frames) | Single contract shared by web, desktop, and mobile clients |

## License & Attribution

Project Weave is forked from [aaen-studios/loom](https://github.com/aaen-studios/loom) under the [MIT License](LICENSE) (Copyright (c) 2026 Aaen Studios). Project Weave is an independent fork with its own name, logo, and web client and is not affiliated with or endorsed by Aaen Studios. See [NOTICE](NOTICE).
