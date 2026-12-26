# Git Story Cinema

> **Turn any local Git repository history into an animated codebase growth movie, contributor constellation, and churn hotspot observatory.**
>
> **将任意本地 Git 仓库的提交历史变成可交互播放的「代码库生长动画电影、贡献者协作星图与高频热点诊断仪」。**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![HTML5 Canvas](https://img.shields.io/badge/HTML5_Canvas-60FPS_Physics-F97316)](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API)
[![Vitest](https://img.shields.io/badge/Vitest-11%20Passed-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

---

## Why Git Story Cinema? / 痛点与亮点

Reading `git log --stat` in a terminal hides the living architecture of a software project. **Git Story Cinema** pairs a **Node.js CLI scanner** with a **60 FPS HTML5 Canvas Cinema Studio** so you can watch how directories bloom, how contributors collaborate across subsystems, and where risky churn hotspots emerge—100% locally with zero cloud uploads.

终端里的 `git log` 很难让人直观看清一个代码库数月甚至数年的演化脉络。**Git Story Cinema** 结合 **Node.js 本地 Git 扫描 CLI** 与 **60 FPS HTML5 Canvas 电影播放器**，全本地离线运行，既支持开箱即玩 3 套内置多阶段演示片源，也支持导入任意真实本地 `.git` 仓库。

### Core Capabilities / 核心能力

- **Gource-Style Growth Cinema (`1`)**: Real 2D force-directed radial directory tree with spring-damper physics, language-coded file nodes, orbiting contributor avatars firing glowing edit beams, deletion fadeouts, pan/zoom, auto-fit camera, and live node hover inspection.
- **Churn Hotspot & Bus-Factor Matrix (`2`)**: Visualizes live file churn, edit frequency, and single-author bus-factor risk (`HIGH / MEDIUM / LOW`) as a color-coded spatial matrix.
- **Contributor Constellation (`3`)**: Maps co-authorship gravity links (shared files) and top-level directory ownership planets around every contributor.
- **Automatic Story Chapters**: Detects **Genesis Commits**, **Release Tags**, **Major Architecture Surges**, **New Subsystems**, and **Cleanup Sweeps** as clickable timeline milestones.
- **Real Local Git Import (Zero Server Required)**:
  - Run the bundled CLI (`git-story-cinema scan /path/to/repo`) to emit a validated `.git-story.json` reel or a **self-contained offline HTML Cinema Player**;
  - Or paste raw `git log` output (1-click Bash/Zsh & PowerShell commands built into the UI) or drag-and-drop a `.git-story.json` file straight into the browser.
- **Shareable Media Exports**: Capture high-DPI **PNG Cinema Posters**, record **WebM Movies** directly from the Canvas (`MediaRecorder`), or export a **single-file standalone HTML Cinema**.
- **Out-of-the-Box Demo Reels**: Includes 3 deterministic multi-phase repositories (`novaflow-studio`, `forgelang-rs`, `stardrift-engine`) ready to play immediately.

---

## Architecture / 核心架构

```mermaid
flowchart LR
    Repo["Local .git Repo"] -->|"git log --numstat --summary -M"| CLI["Node CLI Scanner (Commander + Zod)"]
    Repo -->|"Copy-paste git log"| BrowserImport["Browser Paste / Drag-Drop Importer"]
    Demos["3 Built-in Demo Reels"] --> Reel["Validated GitStoryReel (v1.0 JSON)"]
    CLI --> Reel
    BrowserImport --> Parser["Core Git Log Parser (Renames, Tags, Binary)"]
    Parser --> Reel

    Reel --> Analytics["Analytics & Story Milestone Engine"]
    Reel --> Physics["2D Force-Directed Tree & Beam Physics"]

    Analytics --> Sidebar["Story Chapters, Hotspots & Crew Sidebar"]
    Analytics --> Timeline["Activity Sparkline & Milestone Scrubber"]
    Physics --> Canvas["High-DPI HTML5 Canvas Renderer (60 FPS)"]

    Canvas --> PNG["PNG Poster Capture"]
    Canvas --> WebM["WebM Movie Recorder"]
    Reel --> OfflineHTML["Self-Contained Offline HTML Cinema"]
```

---

## Quick Start / 快速上手

### 1. Install & Launch the Web Cinema Studio / 启动交互式电影工作台

```bash
pnpm install
pnpm run dev
```

Open `http://localhost:5179` — the studio immediately starts playing the `novaflow-studio` growth movie. Click **Load Repo** in the top bar (or drag & drop a `.git-story.json` / `git log` file onto the window) to visualize your own repository.

### 2. Scan Any Real Local Git Repository via CLI / 使用 CLI 扫描任意真实本地仓库

```bash
# Build CLI + Web bundle
pnpm run build

# Scan any local repo into a .git-story.json cinema reel
node dist-cli/cli/index.js scan /path/to/your/repo -o story.git-story.json

# Export a self-contained single-file offline HTML cinema movie
node dist-cli/cli/index.js export-html /path/to/your/repo -o cinema.html

# Print milestones, churn hotspots, and bus-factor diagnostics in terminal
node dist-cli/cli/index.js stats /path/to/your/repo
```

### 3. Keyboard Shortcuts / 快捷键

| Shortcut | Action |
| :--- | :--- |
| `Space` | Play / Pause cinema playback |
| `←` / `→` | Step backward / forward one commit |
| `1` / `2` / `3` | Switch between Growth Cinema, Churn Heatmap, and Contributor Constellation |
| `L` | Toggle directory, file, and contributor labels |
| `R` | Reset & re-center camera |
| Scroll / Drag | Zoom and pan freely across the directory tree |

---

## Project Structure / 目录结构

```text
src/
├── core/
│   ├── schema.ts       # Zod v1.0 reel schema, language palette & author color hashing
│   ├── parser.ts       # Real git log (--numstat/--summary) parser with rename & tag extraction
│   ├── analytics.ts    # Progressive file-tree analytics, hotspots, bus-factor & milestone detector
│   ├── physics.ts      # Gource-inspired 2D spring-damper radial tree & contributor beam engine
│   ├── exporter.ts     # Standalone offline HTML Cinema builder & copyable git log commands
│   └── demos.ts        # 3 built-in multi-phase demo cinema reels
├── cli/
│   ├── scanner.ts      # Real local .git repository scanner via child_process
│   └── index.ts        # Commander CLI (`scan`, `export-html`, `stats`)
├── components/
│   ├── CinemaCanvas.tsx # 60 FPS Canvas renderer (3 modes) + PNG poster & WebM movie recorder
│   ├── TimelineBar.tsx  # Commit activity sparkline, clickable milestone markers & playback deck
│   ├── StorySidebar.tsx # Story Chapters, Churn Hotspots, Crew Leaderboard & Commit Diff viewer
│   └── ImportModal.tsx  # Real git log paste, file upload, and demo switcher modal
└── App.tsx             # Studio layout, drag-and-drop handler & keyboard controls
tests/
├── parser.test.ts      # Unit tests for git log parsing, renames, tags & JSON round-trips
├── analytics.test.ts   # Unit tests for milestone detection, hotspots & progressive slicing
├── physics.test.ts     # Unit tests for force convergence, deletion fadeout & hit-testing
└── cli-scanner.test.ts # End-to-end test creating a real git repo, scanning it & exporting HTML
```

---

## Verified Build & Test Output / 真实构建与测试实录

```text
> git-story-cinema@0.1.0 build
> tsc --noEmit && tsc -p tsconfig.cli.json && vite build

vite v6.4.6 building for production...
✓ 1620 modules transformed.
dist/index.html                   0.57 kB │ gzip:   0.38 kB
dist/assets/index-CfTU73aN.css   33.18 kB │ gzip:   6.31 kB
dist/assets/index-9tC-_hsJ.js   360.20 kB │ gzip: 106.55 kB
✓ built in 2.18s

> git-story-cinema@0.1.0 test
> vitest run

 ✓ tests/parser.test.ts (4 tests) 12ms
 ✓ tests/analytics.test.ts (3 tests) 18ms
 ✓ tests/physics.test.ts (3 tests) 9ms
 ✓ tests/cli-scanner.test.ts (1 test) 726ms
   ✓ Real local Git repository CLI scanner end-to-end > scans a real git repository with commits, edits, renames, deletions, tags, and exports offline HTML

 Test Files  4 passed (4)
      Tests  11 passed (11)
```

---

## License

MIT License © 2026 [nanyun818](https://github.com/nanyun818)
