**English** · [简体中文](README.zh-CN.md) · [MIT](LICENSE) · [CI](https://github.com/LINYEANSHU/pixelforge/actions/workflows/ci.yml)

[![PixelForge • Six frames rendered by the workshop using seed 7](assets/readme/effects.png)](https://linyeanshu.github.io/pixelforge/)

**[▶ Open PixelForge](https://linyeanshu.github.io/pixelforge/)**　 ·　 [Single offline HTML](dist/pixelforge-standalone.html)　 ·　 [Windows x64 v1.0.0](https://github.com/LINYEANSHU/pixelforge/releases/download/windows-v1.0.0/pixelforge-windows-x64.zip)

## Catch the instant a spell breaks

Pick **Arcane Burst**, then press `P` to stop on its poster frame. Scrub a few frames in either direction. Which makes the better hit marker, the first white flash or the ring it leaves behind?

- **For a still**, choose **Frame PNG** to keep the transparent background.
- **For a game**, export a sprite sheet and its frame coordinates. Try the double strike preview before choosing your timing.
- **For another artist**, copy a recipe link or export the recipe JSON. The same parameters, seed and frame reproduce the effect.

![PixelForge template browser, preview and export controls](assets/readme/windows-desktop.webp)

## Keep a copy in your project folder

Save [the standalone file](dist/pixelforge-standalone.html) using GitHub’s **Download raw file** button, then open it in your browser. All templates and scripts travel with it. The Windows ZIP is an earlier build. Extract it in full before opening `PixelForge.exe`.

On a slower machine, choose the 30 FPS preview. Export still samples at 60 FPS. Small loops are cached in memory. Clips that exceed the cache budget render on demand.

For a local server with background export, run this in the repository with Node.js 18+ and visit [localhost:8347](http://127.0.0.1:8347/).

```sh
node server.js 8347
```

## Recipe to asset

- **29 templates in eight categories**: explosions, fire, lightning, magic, smoke/weather, water/ice, hits and UI feedback.
- **Three ways to edit**: parameters, randomized variants that respect locks, and bilingual text recipes. Text recipes use an offline dictionary and rules for supported descriptions, with no online model.
- **A reproducible timeline**: seed and frame determine the result. Preview, seeking and export share the same evaluation path, sampled at `t = k/60`.
- **Up to four layers**: independent time windows, offsets and scale; favorites, undo and recipe import/export.
- **Local project save**: restore the recipe, editor drafts, parameter locks and preview frame.
- **Attack test**: select a single or double strike in Preview Options to see how effects overlap across hits.
- **A usable phone layout**: preview, templates and parameters stack vertically. Paused frames redraw only after changes; displayed fields stay in sync with templates and undo.

## Export

| Format | Output |
|---|---|
| PNG frame | Current frame with transparency |
| PNG sequence ZIP | Frames and `timeline.json` |
| Sprite Sheet | Paged PNGs and Aseprite-compatible JSON |
| APNG | Transparent animated PNG |
| Recipe JSON | Seed, layers and parameters for later reproduction |

Export reports progress and supports cancellation. HTTP mode uses a Worker; `file://` uses chunked CPU work on the main thread to avoid offline Worker-loading failures. Loops omit the duplicate endpoint, and oversized sheets split into pages.

## Verify and develop

```sh
node tests/run-tests.cjs
node --test tests/project.test.cjs
node build.cjs
```

The tests cover determinism, alpha, page boundaries, cancellation and pixel agreement. Run `node tests/raster-bench.cjs 2822ff3` in a clone with history to compare cold renders and cached playback separately. Rebuild the single HTML file after changing the editor.

To package the desktop app, run [`node desktop/build.cjs`](desktop/build.cjs) from the repository root on Windows x64 with Node.js 24. Output goes to `desktop/dist/`.

Rendering cost depends on dimensions, particle budget and frame count. The experimental WebGL backend is not connected to the main UI and was not benchmarked in this update. GIF and video export are not implemented.

## Documentation and license

[Export format](docs/导出格式.md) · [License inventory](docs/LICENSES.md) · [Third-party notices](NOTICE)

Project code is [MIT](LICENSE). Design references and their attribution remain in `NOTICE`.

## Contributors

- [LINYEANSHU](https://github.com/LINYEANSHU)
