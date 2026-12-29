<div align="center">

# PixelForge · Procedural Pixel VFX Studio

**29 Parametric Pixel-Art VFX Templates, 4-Layer Timeline, Sprite Sheet / APNG Exporter & Single-File Offline Editor**

[![Live Demo](https://img.shields.io/badge/Live_Demo-Open_PixelForge-9333ea?style=for-the-badge&logo=googlechrome&logoColor=white)](https://linyeanshu.github.io/pixelforge/)
[![Windows v1.1.0](https://img.shields.io/badge/Windows_x64-v1.1.0_Portable-0078d4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/LINYEANSHU/pixelforge/releases/tag/windows-v1.1.0)
[![CI](https://img.shields.io/github/actions/workflow/status/LINYEANSHU/pixelforge/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/LINYEANSHU/pixelforge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)](LICENSE)

**English** · [简体中文](README.zh-CN.md) · [Standalone Offline HTML](dist/pixelforge-standalone.html) · [Releases](https://github.com/LINYEANSHU/pixelforge/releases) · [Windows Desktop v1.1.0](https://github.com/LINYEANSHU/pixelforge/releases/download/windows-v1.1.0/pixelforge-windows-x64.zip)

<br />

<a href="https://linyeanshu.github.io/pixelforge/">
  <img src="assets/readme/effects.png" alt="PixelForge — Six procedural pixel VFX frames rendered with seed 7" width="100%" />
</a>

<br />

**[▶ Launch PixelForge](https://linyeanshu.github.io/pixelforge/)** &nbsp;·&nbsp; **[📄 Download Single-File HTML](dist/pixelforge-standalone.html)** &nbsp;·&nbsp; **[⬇ Download Windows x64 v1.1.0](https://github.com/LINYEANSHU/pixelforge/releases/download/windows-v1.1.0/pixelforge-windows-x64.zip)**

</div>

---

> [!TIP]
> **What's New in `v1.1.0`:** Frame-exact still export & stepping aligned with the displayed preview, short-loop memory caching & trimmed sprite buffers, shareable recipe URLs, alpha checkerboard backdrop, 4-up randomized variant comparison, single/double-strike combo loop preview with SFX, local project checkpoints, and updated offline HTML + Windows x64 desktop builds.

## ✨ Highlights

| Capability | What You Get |
| --- | --- |
| **29 Templates Across 8 Categories** | Explosions, fire, lightning, magic, smoke/weather, water/ice, hit sparks, and UI feedback — all deterministic from `(seed, frame)` at `t = k/60`. |
| **3 Ways to Author VFX** | Fine-tune sliders directly, generate 4-up randomized variants while locking favorite parameters, or type bilingual offline text recipes (rule/dictionary-based, no cloud model). |
| **4-Layer Compositing & Combo Testing** | Stack up to 4 layers with independent start windows, offsets, and scales; test single-hit vs. double-strike combo overlaps right in the viewport. |
| **Game-Engine-Ready Exports** | Export transparent **Frame PNG**, **PNG Sequence ZIP** (`timeline.json`), **Paged Sprite Sheets** (Aseprite-compatible JSON), **APNG**, and reproducible **Recipe JSON** or share links. |
| **Truly Offline & Portable** | Keep the entire studio as one standalone [HTML file](dist/pixelforge-standalone.html) inside your game project folder, run via `node server.js`, or launch **Windows x64 `v1.1.0`**. |

---

## 🎨 60-Second Workflow: Catch the Exact Hit Frame

1. Open **[PixelForge](https://linyeanshu.github.io/pixelforge/)**, pick **Arcane Burst**, and press `P` to snap to its poster frame.
2. Scrub forward and back a few frames to compare the initial white flash vs. the expanding shockwave ring.
3. Toggle **Double Strike** in Preview Options to inspect combo overlap, then export a **Frame PNG**, **APNG**, or **Sprite Sheet + Aseprite JSON** — or copy a recipe link for teammates.

---

## 📦 Quick Start

### Option 1 — Portable Windows x64 Desktop (`v1.1.0`)

1. Download **[pixelforge-windows-x64.zip (`windows-v1.1.0`)](https://github.com/LINYEANSHU/pixelforge/releases/download/windows-v1.1.0/pixelforge-windows-x64.zip)**.
2. Extract the entire archive and launch **`PixelForge.exe`**.

### Option 2 — Single-File Offline HTML (Zero Install)

Open [dist/pixelforge-standalone.html](dist/pixelforge-standalone.html), click **Download raw file**, and double-click it in any modern browser — every template and exporter is bundled inside.

### Option 3 — Local Server With Background Worker Export (Node.js 18+)

```bash
git clone https://github.com/LINYEANSHU/pixelforge.git
cd pixelforge
node server.js 8347
```

Open **http://127.0.0.1:8347/**.

---

## 📤 Export Formats

| Format | Output |
| --- | --- |
| **PNG Frame** | Exact displayed frame with alpha transparency |
| **PNG Sequence ZIP** | Numbered frames + `timeline.json` |
| **Sprite Sheet** | Auto-paged PNG sheets + Aseprite-compatible JSON metadata |
| **APNG** | Transparent animated PNG |
| **Recipe JSON / URL** | Exact seed, layers & parameters for deterministic reproduction |

*HTTP mode offloads rendering to a Web Worker; `file://` automatically chunks CPU work on the main thread so offline usage never fails. Toggle **30 FPS preview** on slower laptops (exports always sample at 60 FPS).*

---

## 🧪 Verification & Build

```bash
node tests/run-tests.cjs
node --test tests/project.test.cjs
node build.cjs
```

Tests verify determinism, alpha channels, sheet pagination, cancellation, combo loops, and pixel parity. Run `node build.cjs` after editor changes to refresh `dist/pixelforge-standalone.html`, and `node desktop/build.cjs` (Node.js 24+) to rebuild the Windows x64 app in `desktop/dist/`.

---

## 🖼️ Studio Preview

<details>
<summary>Expand desktop studio and mobile views</summary>

<br />

**Template Browser, Timeline Preview & Export Panel**

![PixelForge desktop workspace](assets/readme/windows-desktop.webp)

**Browser Desktop View**

![PixelForge browser desktop view](assets/readme/current-desktop.png)

**Mobile Layout**

<img src="assets/readme/current-mobile.png" width="360" alt="PixelForge mobile view" />

</details>

---

## Documentation & License

[Export format](docs/导出格式.md) · [License inventory](docs/LICENSES.md) · [Third-party notices](NOTICE)

Code is licensed under [MIT](LICENSE) © 2026 LINYEANSHU. Design references and attributions remain in [NOTICE](NOTICE).

## Contributors

- [LINYEANSHU](https://github.com/LINYEANSHU)
