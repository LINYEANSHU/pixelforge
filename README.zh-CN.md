<div align="center">

# PixelForge · 程序化像素特效工厂

**29 套参数化像素特效模板、4 层时间轴合成、精灵表 / APNG 导出器与单文件离线编辑器**

[![在线试玩](https://img.shields.io/badge/在线试玩-打开像素特效工厂-9333ea?style=for-the-badge&logo=googlechrome&logoColor=white)](https://linyeanshu.github.io/pixelforge/)
[![Windows v1.1.0](https://img.shields.io/badge/Windows_x64-v1.1.0_便携版-0078d4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/LINYEANSHU/pixelforge/releases/tag/windows-v1.1.0)
[![CI](https://img.shields.io/github/actions/workflow/status/LINYEANSHU/pixelforge/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/LINYEANSHU/pixelforge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b?style=for-the-badge)](LICENSE)

[English](README.md) · **简体中文** · [离线单文件 HTML](dist/pixelforge-standalone.html) · [版本发布](https://github.com/LINYEANSHU/pixelforge/releases) · [下载 Windows x64 v1.1.0](https://github.com/LINYEANSHU/pixelforge/releases/download/windows-v1.1.0/pixelforge-windows-x64.zip)

<br />

<a href="https://linyeanshu.github.io/pixelforge/">
  <img src="assets/readme/effects.png" alt="PixelForge 像素特效工厂：种子 7 渲染的六张程序化特效帧" width="100%" />
</a>

<br />

**[▶ 浏览器在线打开](https://linyeanshu.github.io/pixelforge/)** &nbsp;·&nbsp; **[📄 下载离线单文件 HTML](dist/pixelforge-standalone.html)** &nbsp;·&nbsp; **[⬇ 下载 Windows x64 v1.1.0](https://github.com/LINYEANSHU/pixelforge/releases/download/windows-v1.1.0/pixelforge-windows-x64.zip)**

</div>

---

> [!TIP]
> **`v1.1.0` 更新亮点：** 单帧导出/存档/步进与当前预览帧像素级对齐、短循环内存缓存与精灵缓冲裁剪、可分享配方 URL、透明棋盘格底图、四宫格随机变体对比、单/二连击循环预览与音效、本地项目存档，以及同步更新的离线单文件与 **Windows x64 `v1.1.0` 便携桌面版**。

## ✨ 核心亮点

| 特性 | 实际体验 |
| --- | --- |
| **8 大类 29 套特效模板** | 覆盖爆炸、火焰、闪电、魔法、烟雾/天气、水冰、受击火花与 UI 反馈，由 `(seed, frame)` 在 `t = k/60` 确定性求值。 |
| **三种创作方式** | 滑块精调参数、锁定部分参数生成四宫格变体、或输入中英文离线文字配方（本地词典规则解析，无需联网模型）。 |
| **四层合成与连击测试** | 最多叠加 4 层独立时间窗、偏移与缩放，并可切换单次攻击 / 二连击预览检查多次命中叠影节奏。 |
| **游戏引擎直出格式** | 一键导出透明**单帧 PNG**、**PNG 序列 ZIP**（含 `timeline.json`）、**分页精灵表**（Aseprite 兼容 JSON）、**APNG** 与可复现配方 JSON/链接。 |
| **真正离线随身带** | 整个工作室可打包进单个 [离线 HTML](dist/pixelforge-standalone.html) 放进素材目录，也支持 `node server.js` 或 **Windows x64 `v1.1.0`** 便携启动。 |

---

## 🎨 60 秒实战：抓住魔法炸开的命中瞬间

1. 打开 **[像素特效工厂](https://linyeanshu.github.io/pixelforge/)**，选中「魔法爆炸」，按 `P` 停在封面帧。
2. 左右拖几格时间轴，对比第一帧纯白闪光与后续冲击波光环的视觉张力。
3. 在预览选项中开启「二连击」检查叠影节奏，随后直接导出「单帧 PNG」「APNG」或「Sprite Sheet + Aseprite JSON」，或复制配方链接发给美术同伴。

---

## 📦 快速开始

### 方式一：下载 Windows x64 便携版（`v1.1.0`）

1. 下载 **[pixelforge-windows-x64.zip（`windows-v1.1.0`）](https://github.com/LINYEANSHU/pixelforge/releases/download/windows-v1.1.0/pixelforge-windows-x64.zip)**。
2. 完整解压后双击 **`PixelForge.exe`** 运行。

### 方式二：离线单文件 HTML（零安装）

打开 [dist/pixelforge-standalone.html](dist/pixelforge-standalone.html) 点击 GitHub「Download raw file」，双击用任意现代浏览器打开即可完整使用。

### 方式三：本地服务 + Worker 后台导出（Node.js 18+）

```bash
git clone https://github.com/LINYEANSHU/pixelforge.git
cd pixelforge
node server.js 8347
```

访问 **http://127.0.0.1:8347/**。

---

## 📤 导出格式一览

| 格式 | 产物说明 |
| --- | --- |
| **单帧 PNG** | 与预览一致的当前帧，保留透明通道 |
| **PNG 序列 ZIP** | 逐帧图片 + `timeline.json` |
| **Sprite Sheet** | 自动分页 PNG 精灵图 + Aseprite 兼容 JSON |
| **APNG** | 带透明通道的动态 PNG |
| **配方 JSON / 链接** | 完整保存种子、图层与参数，随时精确复现 |

*HTTP 模式下使用 Web Worker 后台导出；`file://` 离线模式下自动在主线程分片处理。低配电脑可切至 30 FPS 预览（导出始终按 60 FPS 采样）。*

---

## 🧪 测试与构建

```bash
node tests/run-tests.cjs
node --test tests/project.test.cjs
node build.cjs
```

测试覆盖确定性、透明通道、分页边界、取消、连击循环与像素一致性。修改编辑器后运行 `node build.cjs` 刷新离线单文件；在 Windows x64 上使用 Node.js 24+ 运行 `node desktop/build.cjs` 构建桌面版至 `desktop/dist/`。

---

## 🖼️ 界面预览

<details>
<summary>展开查看桌面工作室与移动端视图</summary>

<br />

**模板库、时间轴预览与导出面板**

![PixelForge 桌面工作区](assets/readme/windows-desktop.webp)

**浏览器桌面端**

![PixelForge 浏览器界面](assets/readme/current-desktop.png)

**移动端竖排布局**

<img src="assets/readme/current-mobile.png" width="360" alt="PixelForge 移动端视图" />

</details>

---

## 文档与许可

[导出格式](docs/导出格式.md) · [许可清单](docs/LICENSES.md) · [第三方说明](NOTICE)

项目代码采用 [MIT](LICENSE) © 2026 LINYEANSHU。设计参考归属见 [NOTICE](NOTICE)。

## 贡献者

- [LINYEANSHU](https://github.com/LINYEANSHU)
