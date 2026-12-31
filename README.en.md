<p align="center">
  <img src="./assets/cgg/t3-cgg-192.png" width="84" height="84" alt="T3-cgg logo" />
</p>

<h1 align="center">T3-cgg</h1>

<p align="center">
  <a href="README.md">简体中文</a> · <strong>English</strong>
  &nbsp;|&nbsp;
  <a href="https://github.com/xiaoliu-dev/T3-cgg/releases/latest"><strong>Download</strong></a> ·
  <a href="https://github.com/xiaoliu-dev/T3-cgg/releases">Releases</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://github.com/xiaoliu-dev/T3-cgg/actions/workflows/custom-release.yml">Build History</a>
</p>

<p align="center">
  An open-source desktop fork built for <strong>Claude · GPT · Gemini</strong> (CGG) multi-model workflows, based on <a href="https://github.com/pingdotgg/t3code">T3 Code</a> and <a href="https://github.com/FTLLOVE/T3-ClaudeCode">T3-ClaudeCode</a> with full Light &amp; Dark theme support. Keeps every provider, project, terminal, worktree, and diff review workflow while adding a frosted prism composer, physics starry reasoning slider, glass hover telemetry cards, and a fullscreen usage dashboard.
</p>

---

## Highlights

### 1. Frosted Prism Composer & Thinking Aurora
- **3-Zone Footer Layout**: Clean two-row composer card with a full-width prompt area on top and three aligned zones below: left (`+` attach + pill model picker), middle-right (4 colored telemetry pills), and far-right (execution mode + voice/send/stop).
- **Procedural Frost & Rim Highlight**: Static 0fps crystalline frost overlay and subtle top prism rim highlight adapted for both light and dark modes.
- **WebGL Horizon Aurora & Halftone Wave**: While sending or generating, a flowing rainbow aurora and perspective halftone dot-grid wave animate above the composer alongside an orbital border beam, automatically sleeping at 0fps when idle or hidden (with Canvas 2D fallback).

### 2. Model Picker & Flowing Starry Reasoning Slider
- Keeps all existing T3 providers, model search, filtering, favorites, and quick provider setup.
- Adds a 28px physics-driven reasoning effort slider at the bottom of the model popover: continuous pointer tracking, 1/3 hysteresis detent switching, smooth deceleration glide on release, 22 streaming starlight particles, a sweeping light wave, and a direct **View usage** shortcut.

### 3. Four Prism Glass Telemetry Cards & Fullscreen Dashboard
Hover any of the four colored pills in the composer footer for 220ms (instant warm-switch across pills, click to pin) to inspect live details:

| Pill | Hover Detail Card |
| --- | --- |
| **Tokens & Throughput** | Active model badge, average throughput (`tok/s`), session total tokens, latest rate, TTFT, and dashboard link |
| **Cache Hit & Subagent Split** | Health tone badge, cache hit rate hero + bar, cache read vs. uncached input, main/subagent token split, and cache anomaly logs |
| **Context Window Breakdown** | Usage percentage badge, used / limit & remaining space, multi-segment breakdown bar, and one-click `/compact` at high usage |
| **5-Hour & Weekly Quota** | Aggregates native providers and configured hubs into tabs (`Gemini Models`, `Claude and GPT models`, etc.) with selectable 5h / 7d rows, live reset ETA countdowns, and manual refresh |

- Click **Usage Dashboard** in the chat header to open the fullscreen observability view with a 53-week activity heatmap, 24-hour main vs. subagent breakdown chart, cache anomaly log, and per-model throughput stats.

### 4. Unified Compact Execution Card
- Merges consecutive tool bars within a turn into a single compact rounded step card with duration and progress, automatically collapsing older turns to one line while keeping full tool details expandable on demand.
- Every visual and observability enhancement can be toggled independently in **Settings → Optical Studio**.

### 5. Full T3 Code / T3-ClaudeCode Capabilities
- Works with Antigravity, Claude Code, Codex, OpenCode, Cursor, DeepSeek, and any ACP agent.
- Keeps Plan / Ask / Auto execution modes (`Shift+Tab`), transcript view cycling (`Ctrl+O`), one-time detailed replies, long-answer reader, Git diff sidebar, `/swarm` coordination progress, and bilingual Chinese/English UI.

---

## Download & Install

Download the latest installer from [Releases](https://github.com/xiaoliu-dev/T3-cgg/releases/latest) and verify it against `SHA256SUMS.txt`:

| Platform | Artifact | Notes |
| --- | --- | --- |
| Windows x64 | `T3-cgg-<version>-win-x64.exe` | Double-click to install with the native Windows backend. Overwrite-installing preserves existing `.t3` threads and provider logins |
| macOS / Linux | Build from source | See build instructions below |

**Verify SHA-256 (PowerShell):**

```powershell
Get-FileHash -Algorithm SHA256 .\T3-cgg-<version>-win-x64.exe
```

**Notes:**
- Installers are unsigned, so Windows SmartScreen may show a warning on first launch; verify the SHA-256 checksum before running.
- Installers contain no personal credentials or chat history; sign in to your own CLI / providers after installing.
- When upgrading over an earlier `T3 Code (Beta)` installation, quit the running app first and back up `%USERPROFILE%\.t3`. Remove any leftover `T3 Code (Beta).lnk` shortcuts in Start Menu / Desktop if Windows caches an outdated taskbar icon.

---

## Build from Source

Requires Node.js 26 and pnpm 12 (see [package.json](package.json)) and platform prerequisites from the [development guide](docs/operations/development.md).

### Windows x64

Requires Python 3, Rust (`x86_64-pc-windows-msvc`), Visual Studio C++ Build Tools, and Windows SDK:

```powershell
pnpm install --frozen-lockfile
$env:VITE_T3_LOCAL_CUSTOM = "1"
pnpm run dist:desktop:win:x64
```

### macOS (Apple Silicon)

```sh
pnpm install --frozen-lockfile
VITE_T3_LOCAL_CUSTOM=1 pnpm run dist:desktop:dmg:arm64
```

### Automated Releases

GitHub Actions ([.github/workflows/custom-release.yml](.github/workflows/custom-release.yml)) runs unit tests, builds the Windows x64 installer, runs install & launch smoke checks, and publishes the verified `.exe` with `SHA256SUMS.txt` on `main` pushes or manual dispatch.

---

## Acknowledgements & License

- Upstream projects: [pingdotgg/t3code](https://github.com/pingdotgg/t3code) (MIT) and [FTLLOVE/T3-ClaudeCode](https://github.com/FTLLOVE/T3-ClaudeCode) (MIT)
- Visual & interaction inspiration: [antigravity-prism-viewer](https://github.com/Andrew-liu/antigravity-prism-viewer) (all frontend components, WebGL shaders, and backend telemetry in this repository are cleanly implemented in TypeScript/React under MIT)
- License: [MIT License](LICENSE)

[Upstream T3 Code README](UPSTREAM.md) · [User Docs](docs/README.md) · [Changelog](CHANGELOG.md)
