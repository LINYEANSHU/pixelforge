[English](README.md) · **简体中文** · [MIT](LICENSE) · [CI](https://github.com/LINYEANSHU/pixelforge/actions/workflows/ci.yml)

[![PixelForge 像素特效工厂，用种子 7 生成的六张特效帧](assets/readme/effects.png)](https://linyeanshu.github.io/pixelforge/)

**[▶ 打开像素特效工厂](https://linyeanshu.github.io/pixelforge/)**　 ·　 [离线单文件](dist/pixelforge-standalone.html)　 ·　 [Windows x64 v1.0.0](https://github.com/LINYEANSHU/pixelforge/releases/download/windows-v1.0.0/pixelforge-windows-x64.zip)

## 魔法炸开的哪一帧最适合做命中特效？

选「魔法爆炸」，按 `P` 停在推荐的封面帧。把时间轴往前或往后拖几格。你喜欢最初的白光，还是白光散开后留下的那圈冲击波？

- **做一张图**，点「单帧 PNG」保留透明背景。
- **放进游戏**，先用二连击预览检查节奏，再导出精灵表和每帧坐标。
- **让朋友接着做**，复制配方链接，或导出配方 JSON。参数、种子和帧号相同，就能复现同一画面。

![PixelForge 模板库、时间轴预览和素材导出](assets/readme/windows-desktop.webp)

## 把整个编辑器装进素材文件夹

在[离线单文件](dist/pixelforge-standalone.html)页面点 GitHub 的「Download raw file」，下载后用浏览器打开。模板和脚本全部在这一个文件里。Windows 压缩包是较早版本，请完整解压后启动 `PixelForge.exe`。

电脑较慢时可以打开 30 FPS 省电预览，导出仍按 60 FPS 采样。短循环会缓存已绘制的画面，超出缓存预算的片段按需计算。

需要后台导出时，安装 Node.js 18 或更新版本，在仓库目录执行下面的命令，再打开 [localhost:8347](http://127.0.0.1:8347/)。

```sh
node server.js 8347
```

## 从配方到素材

- **29 个模板，8 类效果**：爆炸、火焰、闪电、魔法、烟雾/天气、水冰、命中与 UI 反馈。
- **三种编辑入口**：模板参数、保留锁定项的一键变体、双语文字配方。文字配方使用离线词典和规则，只理解受支持的描述，不调用在线模型。
- **可复现时间轴**：种子和帧决定结果；预览、逐帧定位与导出共用求值路径，以 `t = k/60` 采样。
- **最多四层组合**：每层可设置时间窗、偏移与缩放；配方可收藏、撤销和导入导出。
- **本地项目存档**：保存并恢复配方、编辑草稿、参数锁和预览帧。
- **攻击测试**：在预览选项中选择单次攻击或二连击，观察两次命中特效重叠时的表现。
- **手机也能编辑**：预览、模板和参数顺排；暂停后只在状态变化时重绘，字段随模板与撤销同步更新。

## 导出

| 格式 | 用途 |
|---|---|
| 单帧 PNG | 当前帧，保留透明通道 |
| PNG 序列 ZIP | 帧图片与 `timeline.json` |
| Sprite Sheet | 多页 PNG 与 Aseprite 兼容 JSON |
| APNG | 透明动画 PNG |
| 配方 JSON | 保存种子、图层和参数，稍后复现 |

导出支持进度与取消。HTTP 模式使用 Worker；`file://` 使用 CPU 主线程分片，避免离线 Worker 加载失败。循环不重复首尾帧，精灵表超出页尺寸时分页。

## 验证与开发

```sh
node tests/run-tests.cjs
node --test tests/project.test.cjs
node build.cjs
```

测试覆盖确定性、透明通道、跨页、取消和像素一致性。在含历史的仓库运行 `node tests/raster-bench.cjs 2822ff3`，可分别比较首次渲染和缓存回放。修改编辑器后记得重新生成单文件。

在 Windows x64 上使用 Node.js 24，从仓库根目录运行 [`node desktop/build.cjs`](desktop/build.cjs) 可重新打包桌面版，产物位于 `desktop/dist/`。

预览与导出耗时取决于画布、粒子预算和帧数。实验性 WebGL 后端未接入主 UI；本轮未运行 GPU 基准。GIF 和视频导出尚未实现。

## 文档与许可

[导出格式](docs/导出格式.md) · [许可清单](docs/LICENSES.md) · [第三方说明](NOTICE)

项目代码使用 [MIT](LICENSE)。设计概念参考来源及其归属保留在 `NOTICE`。

## 贡献者

- [LINYEANSHU](https://github.com/LINYEANSHU)
