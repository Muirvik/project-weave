# Weave Web Application Design System

## 1. Surface Mode & Job
- **Mode:** Operate (daily self-hosted multi-agent workspace).
- **Users:** Instance owner (manages agents, brains, MCP servers, vault, routines, and members) and invited members (isolated private chats, agents, secrets, and routines).
- **Primary actions:** Chat with agents and group rooms, review streaming tool calls and approve actions, inspect and take over an agent's live browser, manage sealed secrets (passwords, API keys, cards, notes, TOTP seeds), and schedule routines.

## 2. Visual World: Hearthlight Atelier
Warm, calm, low-glare dark workspace built around obsidian-plum charcoal surfaces, warm parchment typography, crisp 1px structural rules, and hearthlight amber accents. Agent identity comes from the 12 thread colors carried over from `design/tokens.toml`.

### Core Tokens (Dark Default)
- Canvas: `--bg: #110F12`
- Sidebar & recessed surfaces: `--surface-side: #171419`
- Elevated cards & inputs: `--surface-raised: #1E1A21`
- Interactive hover / active: `--surface-hover: #26212A`, `--surface-active: #2F2834`
- Structural hairlines: `--border: #2F2834`, `--border-strong: #43394A`, `--input-border: #7A6D83` (at least 3:1, for fields)
- Text: `--ink: #EEE6DB` (15.4:1), `--ink-2: #B8ACA0` (8.6:1), `--ink-3: #9B8F83` (5.8:1 on side)
- Accent: `--accent: #D9944A` (7.2:1 on side), `--accent-ink: #14100D` (7.5:1 on accent)
- Semantic: `--ok: #6CC494`, `--warn: #E5A15C`, `--bad: #F08074`

### Light Theme
Optional calm paper-linen theme (`#FAF7F2` canvas, `#F2ECE3` sidebar, `#1D1815` ink, `#874B12` accent) toggled from the sidebar footer and synced to `localStorage`.

## 3. Typography & Layout
- **Fonts:** bundled with the app, no outside requests. `Plus Jakarta Sans` (UI and prose) + `JetBrains Mono` (code, IDs, token counts, tabular metrics).
- **Layout:** Fixed 256px left sidebar with 1px hairline border on desktop (slide-over drawer on mobile <= 900px); main chat reading column capped at `760px` (`~70ch`) with optional right-hand live browser panel (46% of the width, at least 360px; on <= 900px it covers the chat below the top bar).
- **Hard CSS floor:** `overflow-x: clip` on root, `minmax(0, 1fr)` grid tracks, `min-width: 0` on flex children, `tabular-nums` on counts/timestamps, instant `:focus-visible` ring, full `prefers-reduced-motion` support, zero `transition: all`, zero glassmorphism blur, zero emoji UI chrome.

## 4. Motion & Interaction
- Button press: `transform: scale(0.98)` at `140ms var(--ease-out)`.
- Drawer: `220ms var(--ease-drawer)`. Dialogs open at once.
- Risky approvals: hold for one second; the button fills while held.
- Keyboard shortcuts: `Enter` sends (with `Shift+Enter` newline), `Esc` closes modals/drawers, `Cmd/Ctrl+K` focuses the agent filter.
