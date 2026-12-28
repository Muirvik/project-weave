# Weave Web Application Design System

## 1. Surface Mode & Job
- **Mode:** Operate (daily self-hosted multi-agent workspace).
- **Users:** Instance owner (manages agents, brains, MCP servers, vault, routines, and members) and invited members (isolated private chats, agents, secrets, and routines).
- **Primary actions:** Chat with agents and group rooms, review streaming tool calls and approve actions, inspect and take over an agent's live browser, manage sealed secrets (passwords, API keys, cards, notes, TOTP seeds), and schedule routines.

## 2. Visual World: one chat per agent
Weave is a Grok Bot style workspace on the Loom server. An agent is a contact, not a project: opening it shows one ongoing chat, and everything else about it sits in one details panel. The canvas stays near-monochrome, so the colour on screen belongs to the agents (character, own message bubbles) and to status signals.

What the reference is and is not: the behaviour of Grok Bot, OpenBot and Rakazo was studied. Agent bodies are adapted from Rakazo (Apache-2.0, see `NOTICE`). No code, logo or name of Grok Bot or OpenBot is used.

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
Crisp white Weave light theme (`#FFFFFF` canvas, `#F7F7F8` sidebar, `#F3F3F4` raised, `#111113` ink & primary button, `#FFFFFF` primary button ink) toggled from the user menu and synced to `localStorage`.

## 3. Typography, Living Threads & Layout
- **Fonts:** Self-hosted `Geist` (UI & prose, copied from `desktop/assets/fonts/`, OFL) + `Geist Mono` (code, IDs, token counts, tabular metrics). Zero external font requests.
- **Type sizes:** `--text-xs` 12px, `--text-sm` 13, `--text-md` 14 (the default), `--text-read` 15, `--text-lg` 18, `--text-xl` 20. They are in rem, so they follow the browser's text size; `html` stays at 100%. No text below 12px in the app's own screens.
- **Corners:** `--radius-xs` 4px, `sm` 6, `md` 8 (buttons, fields), `lg` 12 (cards), `bubble` 16, `composer` 20, `pill` for round controls only.
- **Characters:** Each agent has a body shape, eyes and one of the 12 thread colours. The body moves with its state (idle, thinking, writing, waiting, failed) and stands still under `prefers-reduced-motion`. A group shows two of its members.
- **Sidebar (320px, or a 56px rail):** search, notifications and New on top; then chats sorted by pin and last activity, each with name, time, last line and unread dot or approval count; folders below; remaining usage per brain; the user picture with every other screen in its menu.
- **Stage:** a floating pill with the agent's name opens the details panel; the Computer button opens the live browser. Own messages sit right in the agent's colour, answers left on `--surface-bubble`. A time appears only after a pause. Tool steps fold into one line. Message actions (react, copy, reply, pin, branch, delete) show on hover or focus.
- **Composer:** one pill with attach, text, dictate (only if the browser supports it), stop and send.
- **Details panel:** look and name, new thread, computer, routines, brain and effort, context, threads, instructions, memories and skills, files, then pin, mute, duplicate, hide and delete. A group shows its agents.
- **Phone (<= 900px):** the sidebar is a drawer, the details panel covers the chat.
- **Where it lives:** shell styles in `src/styles/stage.css`, the rest in `src/styles/global.css`.
- **Hard CSS floor:** `overflow-x: clip` on root, `minmax(0, 1fr)` grid tracks, `min-width: 0` on flex children, `tabular-nums` on counts/timestamps, instant `:focus-visible` ring, full `prefers-reduced-motion` support, zero `transition: all`, zero glassmorphism blur, zero emoji UI chrome.

### Controls
- **One filled button** per screen or card. The rest are outlined; removing something is quiet red text, and only the last step of a dialog is solid red.
- **Tabs** are words with a line under the open one. A page's menu entry always opens its first tab.
- **Status** is plain words with a small dot (`badge-ok`, `badge-warn`, `badge-bad`), never a coloured pill.
- **Rows before tables:** a list with a switch and actions, such as Routines, is rows with hairlines. Tables are for records (activity, people, devices).
- **Own messages in the light theme** are white on the thread colour, so each `--thread-*` there keeps at least 4.5:1 with white.
- **Phone:** a screen's title and line under it wrap, and its buttons go below them when there's no room.

## 4. Motion & Interaction
- Button press: `transform: scale(0.98)` (or `0.94` for circular send) at `140ms var(--ease-out)`.
- Switches: `160ms var(--ease-out)` pill switches.
- Drawer: `220ms var(--ease-drawer)`. Dialogs open at once.
- Risky approvals: hold for one second; the button fills while held.
- Keyboard shortcuts: `Enter` sends (with `Shift+Enter` newline), `@` triggers agent mention autocomplete in group chats, `Esc` closes modals/drawers/popovers, `Cmd/Ctrl+K` opens search over chats and messages.
