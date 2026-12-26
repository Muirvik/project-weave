<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="design/logo/banner-dark.svg">
    <img alt="Project Weave" src="design/logo/banner-light.svg" width="340">
  </picture>
</p>

[Nederlands](README.nl.md)

**Project Weave** is a self-hosted, web-first AI agent workspace based on [loom](https://github.com/aaen-studios/loom) (MIT), adding a full responsive **Web Application / PWA** (`web/`) on top of the high-performance Calx server and wire protocol (v1/v2).

## What Project Weave adds

- **Full Web Application & PWA (`web/`):** Runs in any modern desktop or mobile browser (Windows, macOS, Linux, Android, iOS) with zero native build required.
- **Complete Protocol v2 Client:** Connects natively to `/api/*` and `/ws` with UTF-8 streaming deltas, collapsible reasoning and tool blocks, interactive approval and secret-request cards, file uploads, group chats, branches, and reconnect catch-up.
- **Live Agent Browser & Takeover in the Browser:** Streams binary JPEG `browser.frame` updates from the agent's headless Chromium and lets you click, scroll, and type directly to handle logins or CAPTCHAs.
- **Sealed Secrets Vault UI (including TOTP 2FA):** Manage passwords, API keys, payment cards, notes, and `otpauth://totp/` authenticator seeds (encrypted with XChaCha20-Poly1305) with per-site rules and zero raw exposure to the LLM.
- **Multi-User Isolation & Invites:** Create owner and member accounts via one-time invite links (`/#invite=...`), with separate chats, agents, memory, routines, and sealed vaults per person.
- **Hearthlight Atelier Theme:** Calm dark-first UI (with light mode toggle), WCAG AA/AAA verified contrast, accessible keyboard controls, and mobile drawer navigation.
- **Single-Command Docker Compose Stack:** `compose.yaml` launches the Weave server and the `weave-web` reverse-proxy + SPA together on one port.

## Project status

| Part | Status |
| --- | --- |
| `server/` (Calx server) | Ready to use, with the fork's safety patches |
| `web/` (web application / PWA) | Ready to use |
| Docker Compose (`compose.yaml`) | Ready to use |
| `desktop/` | Upstream / work in progress, still named `loom` |
| `ios/` | Upstream / work in progress, still `no.aaenz.loom` |
| `site/` | Upstream / work in progress, not MIT: contains Aaen Studios' all-rights-reserved text and pictures (`site/LICENSE.md`), do not publish as Project Weave |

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

The Compose stack has no sandboxes by default: the `weave` service gets no Docker or Podman socket and no `--sandboxes` flag, so only the owner's agents run. To enable sandboxes manually, run the server binary on the host with `--sandboxes podman` (rootless Podman with pasta) or `--sandboxes docker` (the `docker` group user), set `WEAVE_SANDBOX_IMAGE` to the image to run sandboxes from, and point `weave-web` at the host server instead of the `weave` service.

`weave-web` waits for the `weave` service's healthcheck (`service_healthy`) before starting, so the first request does not hit a 502.

### Your first agents

1. **Install a brain.** Open **Brains & MCP**, choose **Browse ACP Registry** and install Claude Agent or Codex.
2. **Sign in.** Choose **Sign in** on its card and open the page it shows. Claude gives you a code to paste back, Codex gives you a code to enter there. An API key works too.
3. **Create your agents** with **+** at the top of the menu, one per role, each with its own instructions.
4. **Put them together** in a group chat. `@Name` asks one of them, `@everyone` asks all of them, and without an `@` Weave picks who answers.

Codex signs in with a device code. If ChatGPT refuses it, turn on device code sign-in in your ChatGPT security settings.

The `weave-data` volume holds your data. The `weave-home` volume holds the sign-ins and sessions of the brains, so they survive an update.

### Behind a reverse proxy

Set `WEAVE_PROXY` to the address the proxy connects from (one IP address or CIDR range), next to `WEAVE_BIND` and `WEAVE_PORT` in `.env`. Weave then takes the client address and https from that proxy only, so visitors do not share one sign-in limit. The proxy must pass the original `Host` header, send `X-Forwarded-For` and `X-Forwarded-Proto`, support WebSockets and allow uploads of 64 MB.

## Languages

The web app speaks English and Dutch. It starts in the language of your browser. The EN / NL switch on the sign-in screen and at the bottom of the menu changes it at once. The Dutch texts live in `web/src/i18n/nl.ts` and `web/src/i18n/server.nl.ts`; a text without a translation shows in English.

## Upstream defaults (safety)

Automatic Loom updates and Loom installers are disabled for safety in this fork. The server still keeps upstream defaults for its optional services, all overridable by environment:

- `LOOM_SHOP` (default `https://shop.loom.rip`): component shop address. Set it to your own shop or leave the shop unused.
- `LOOM_TILES` (default `https://tiles.loom.rip/v4/{z}/{x}/{y}.mvt`): map tile address template.
- `LOOM_URL` (default `https://push.loom.rip`): push relay address.
- `WEAVE_SANDBOX_IMAGE`: sandbox image, used only when the server runs with `--sandboxes`.

Do not rely on the upstream `loom.rip` services being available or trusted: they belong to Aaen Studios.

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
