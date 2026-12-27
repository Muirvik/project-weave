# Weave Web Application Design System

## 1. Surface Mode & Job
- **Mode:** Operate (daily self-hosted multi-agent workspace).
- **Users:** Instance owner (manages agents, brains, MCP servers, vault, routines, and members) and invited members (isolated private chats, agents, secrets, and routines).
- **Primary actions:** Chat with agents and group rooms, review streaming tool calls and approve actions, inspect and take over an agent's live browser, manage sealed secrets (passwords, API keys, cards, notes, TOTP seeds), and schedule routines.

## 2. Visual World: Weave Monochrome + OpenBot Chat Stage
Near-monochrome, calm obsidian workspace directly aligned with upstream Loom (`design/tokens.toml` and `design/explorations/round-4.html`) and OpenBot/Grok chat clarity. The interface stays quiet and neutral so the only colour on screen belongs to the agents' living threads and semantic status signals.

### Core Tokens (Dark Default)
- Canvas: `--bg: #0B0B0C`
- Sidebar & recessed surfaces: `--surface-side: #0F0F10`
- Raised cards & floating composer: `--surface-raised: #161618`
- Message bubbles & elevated surfaces: `--surface-elevated: #1C1C1F`, `--surface-bubble: #1C1C1F`
- Interactive hover / active: `--surface-hover: #18181B`, `--surface-active: #202024`
- Structural hairlines: `--border: #222226`, `--border-strong: #2E2E33`, `--input-border: #6F6F78` (at least 3:1, for fields)
- Text: `--ink: #EDEDEE`, `--ink-2: #B8B8C0`, `--ink-3: #95959E` (all >= 4.5:1 across surfaces)
- Primary monochrome action: `--accent: #EDEDEE`, `--accent-hover: #FFFFFF`, `--accent-ink: #0B0B0C`
- Semantic: `--ok: #6CCF9A`, `--warn: #F2A77A`, `--bad: #FF7A6B`

### Light Theme
Crisp white Weave light theme (`#FFFFFF` canvas, `#F7F7F8` sidebar, `#F3F3F4` raised, `#111113` ink & primary button, `#FFFFFF` primary button ink) toggled from the sidebar footer and synced to `localStorage`.

## 3. Typography, Living Threads & Layout
- **Fonts:** Self-hosted `Geist` (UI & prose, copied from `desktop/assets/fonts/`, OFL) + `Geist Mono` (code, IDs, token counts, tabular metrics). Zero external font requests.
- **Living threads:** Each agent carries one of the 12 thread colours from `design/tokens.toml`. A 24px horizontal thread in the sidebar and topbar reflects live state (idle line, thinking slow wave, writing wave, tool stitch, waiting knot, failed fray); streaming agent replies show a live vertical wave spine that settles into a crisp hairline when finished.
- **Layout:** Fixed 260px left sidebar with 1px hairline border on desktop (slide-over drawer on mobile <= 900px); main chat reading column capped at `720px` with floating rounded pill composer (`24px` radius, circular monochrome send button), SVG context ring in the topbar, hover/focus-revealed message actions (including Copy), `@` mention autocomplete in group chats, an OpenBot-like floating selection toolbar (Describe changes, Quote, Explain, Improve), and optional right-hand live browser panel.
- **Hard CSS floor:** `overflow-x: clip` on root, `minmax(0, 1fr)` grid tracks, `min-width: 0` on flex children, `tabular-nums` on counts/timestamps, instant `:focus-visible` ring, full `prefers-reduced-motion` support, zero `transition: all`, zero glassmorphism blur, zero emoji UI chrome.

## 4. Motion & Interaction
- Button press: `transform: scale(0.98)` (or `0.94` for circular send) at `140ms var(--ease-out)`.
- Switches: `160ms var(--ease-out)` pill switches.
- Drawer: `220ms var(--ease-drawer)`. Dialogs open at once.
- Risky approvals: hold for one second; the button fills while held.
- Keyboard shortcuts: `Enter` sends (with `Shift+Enter` newline), `@` triggers agent mention autocomplete in group chats, `Esc` closes modals/drawers/popovers, `Cmd/Ctrl+K` focuses the agent filter.
