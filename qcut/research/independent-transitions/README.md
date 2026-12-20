# QCut 独立转场 · 左移与翻页

macOS 桌面版在转场实验室的「幻灯片」分类中提供两张标有 **QCut C++** 的卡片。应用到同一轨道上两个相邻的视频后，卡片预览、时间线预览、编辑器导出和封装器导出都可以在缺少剪映时使用这两个转场。项目保留原有预设 ID 和资源版本以便重开。其他剪映预设仍走原来的私有运行时。

| 卡片 | CLI 预设 | 默认时长 | 参考资源 ID | 资源版本 |
| --- | --- | ---: | --- | --- |
| 左移 | `move-left` | 1 秒 | `6726711499676455435` | `0f270429a317b5db68d2b0f18255f5f5` |
| 翻页 | `page-turn` | 0.5 秒 | `6747979085894390279` | `8bed2cd10ef9673107511b411b8179a1` |

桌面端也识别保持原始方向和五次缓动的 `lab-quint-move-left`。修改过的推移仍使用原有渲染器。「翻篇」、另一个同名翻页和实验卷页各有自己的效果，不会被替换。目录 ID 及版本见[独立预设表](../../electron/native-pipeline/transitions/independent-presets.ts)。

## 在桌面工程中运行

- 从源码构建可执行 `bun run stage-jianying-transition-bridge`。macOS 打包流程把独立的 `qcut-transition-host` 放进 `Contents/Resources/bin`，用户端无需编译器。该程序只链接系统的 libc++ 与 libSystem。运行独立效果时无需剪映 App、转场包、模型或剪映动态库。
- 时间线预览按切点提取两段 RGBA，只在输出播放器代理时编码。独立预览长边最多 1280 像素、最高 60 fps。暂停时定位到帧中心。源文件、参数或预览版本变化会重算缓存。变速关键帧和定格片段暂不支持这种代理。
- 编辑器导出将匹配的切点从通用 FFmpeg 转场中分离，在已合成的工作视频上按时间顺序处理，每次只交给 C++ 一段切点窗口。导出保留时间线音频。长视频仍需为整段解码后的工作副本留出磁盘空间。带私有效果的混合时间线仍需其运行时。CLI 编辑器导出遇到无法保留原色彩的 HDR 转场会报错。
- 这份代码随分支提供。下载的旧版客户端需更新到包含这些改动的构建才能调用。下列命令以源码为例，含此版本的桌面 CLI 可以直接使用 `qcut` 替换 `bun --silent run qcut`。

## 从两段视频开始

在仓库的 `qcut/` 子目录安装项目依赖，准备好 Bun、支持 C++20 的 `c++`、FFmpeg（含 libx264）和 FFprobe。已在 macOS arm64 上验证。将 `a.mp4` 和 `b.mp4` 换成本机文件，输出使用新路径。

```sh
bun --silent run qcut transition list --engine independent
bun --silent run qcut transition doctor --engine independent --json
bun --silent run qcut transition render --engine independent \
  --preset move-left --input-a a.mp4 --input-b b.mp4 \
  --duration 1 --fps 30 --output joined.mp4 --json
bun --silent run qcut transition render --preset page-turn --input-a a.mp4 --input-b b.mp4 --output page.mp4 --json
```

- `doctor --engine independent` 检查 FFmpeg 与 FFprobe，分别渲染三帧并核对左移接缝和翻页背面。开发缓存位于 `node_modules/.cache/qcut-transitions/`，按源码、平台、架构和编译参数区分。
- 文件渲染时，`move-left`、`lab-quint-move-left` 和 `page-turn` 自动选择独立引擎。用中文名时请显式传入 `--engine independent`。独立引擎不接受其他预设。要调用参考端做对照，请明确指定 `--engine jianying-local` 和完整的剪映目录 ID。
- 输出为**静音 H.264 MP4**，BT.709、yuv420p、CRF 18。默认以第一段的显示尺寸为准，支持手机旋转元数据。也可指定 `--width 1080 --height 1920`。奇数尺寸向上取偶，画面按比例缩放并补黑边。
- 目标已存在会失败。确认替换时用单独的 `--force`。两路输入及其硬链接和符号链接受到保护。编码结束后在目标卷发布，默认发布需要文件系统支持硬链接。
- `--json` 成功时在 `data.data` 查看 `backend`、`presetId`、`frameCount`、`transitionFrames`、`compiled` 和 `timingsMs`。`duration` 是转场时长，成片时长为 `frameCount / fps`。

同一批作业可以用一个 Bun 会话。引擎选项逐行生效，每个视频对启动一次 C++ 进程。

```sh
bun --silent run qcut --session --json <<'JOBS'
transition doctor --engine independent
transition render --engine independent --preset move-left --input-a "a.mp4" --input-b "b.mp4" --output "left.mp4"
transition render --preset page-turn --input-a "b.mp4" --input-b "a.mp4" --output "return.mp4"
JOBS
```

## 模块与时间规则

[命令分派](../../electron/native-pipeline/cli/cli-handlers-jianying-transitions.ts) → [视频任务](../../electron/native-pipeline/transitions/independent-render.ts) → [归一化与编码](../../electron/native-pipeline/transitions/transition-media.ts) → [C++ 取帧](transition-cli.cpp) → [左移](move-left.hpp)或[翻页](page-turn.hpp)。[原生调用研究](../jianying-runtime-probe/LEFT-TRANSITION.zh-CN.md)记录了对应的参考路径。

1. FFmpeg 将两段视频归一到相同的尺寸、帧率与紧密排列的 RGBA8 格式。默认 30 fps，时长按预设选取，上限分别是 240 fps 和 5 秒。
2. 设 `N = round(duration × fps)`，`h = floor(N / 2)`。要求 N 至少为 2，A 至少 h 帧，B 至少 N−h 帧。切点两侧各取相应帧数，窗口外照原序复制，输出帧数等于两段归一化后的帧数之和。
3. 窗口内 `k = 0…N−1`，进度为 `k / (2h)`。切点前 B 保持首帧，切点后 A 保持末帧。奇数窗口能到达 1，偶数窗口止于 1 前一帧。
4. 左移按五次缓动计算水平位移。以像素中心决定从哪一张图采样，在该图边界内做线性插值。两个采样点来自同一张图，避免跨接缝混色。
5. 翻页直接使用线性进度，先将进度量化到一秒的微秒时间轴。用倾斜圆柱反投影确定纸张正反面和露出的背景，双线性采样后叠加背面灰度、阴影和边缘羽化。正反面分界用解析公式计算，避免相近弧长相减时像素被分到错误的一侧。
6. C++ 复用三张帧缓冲。视频任务在系统临时目录保存两路输入及输出，峰值临时空间约为 `8 × 宽 × 高 × 总帧数` 字节，1080p 的 120 帧约 1.85 GiB。适用于短片实验，长片尚需流式解码和编码。

可单独验证 C++ 层。两路输入均为无文件头、无行填充、从上到下的 RGBA8 帧序列，输出必须是新文件。

```sh
c++ -std=c++20 -O3 research/independent-transitions/transition-cli.cpp -o /tmp/qcut-left
/tmp/qcut-left --preset move-left --input-a a.rgba --input-b b.rgba \
  --output joined.rgba --width 1280 --height 720 --frames 30
```

## 测试与证据范围

```sh
python3 -B -m unittest discover -s research/independent-transitions -v
node_modules/.bin/vitest run electron/native-pipeline/cli/__tests__/cli-parse-jianying-transition.test.ts
```

Python 测试使用本机 PATH 上的 FFmpeg 和 FFprobe，旋转用例需要 FFmpeg 支持 `-display_rotation`。测试自行生成输入，覆盖奇偶窗口、边界与透明通道、视频解码、切点方向、旋转、错误参数、截断输入和文件保护。对照所需的私有运行时和录制帧只保留在本机。

2026 年 12 月 20 日在 macOS arm64 上，用同一批不透明编号图与 QCut 桥接的剪映「左移」参考帧比较。6 组 180 帧，共 150,598,464 个像素。编码前 RGB 完全一致的像素占 99.396872%，每通道最大差 1/255，RMSE 0.046512，Alpha 相同。透明边界通过了自测，尚无透明素材的私有引擎对照。

另用两段各 2 秒的合成视频对比完整 CLI。每个引擎输出 4 秒 120 帧，均可完整解码。竖屏由同一横屏素材缩放补边。下表统计编码后全片，包含转场以外的帧。

| 画幅 | SSIM | PSNR |
| --- | ---: | ---: |
| 1280 × 720 | 0.999625 | 53.80 dB |
| 1920 × 1080 | 0.999413 | 53.41 dB |
| 1080 × 1920 | 0.999807 | 57.40 dB |

720p 样本各预热一次，交替运行六轮，以启动 CLI 至退出的墙钟时间计。剪映私有引擎中位数 2.046 秒，独立版 0.826 秒，本机该样本的处理速度约为参考端的 2.48 倍。计时包含解码、磁盘读写和编码，排除首次编译。结果只适用于本次短片和设备。

## 桌面验收

使用本机空缓存和独立 Electron 配置，以两路不透明合成视频、两种音调验证添加、跳播、连续播放、编辑器导出和封装器导出。对照端使用 QCut 桥接的剪映私有运行时。没有采集剪映 App 界面或可核实归属的原始剪映工程。以下 SSIM 仅计算 1280 × 720、30 fps 的实际转场区间，预览取解码后的代理视频。

| 效果 | 帧数 | 修复前编辑器导出 | 预览与参考 | 编辑器导出与参考 | 封装器导出与参考 | 预览与编辑器导出 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 左移 | 30 | 0.784552 | 0.998613 | 0.997561 | 0.996320 | 0.997486 |
| 翻页 | 15 | 0.798128 | 0.998867 | 0.998215 | 0.995360 | 0.998175 |

翻页另用 13 组横屏、竖屏和方形编号图做了 369 帧原始对照。278,698,176 个像素中，RGB 完全相同占 99.951151%，最大通道差 1。Alpha 有 1,306 个像素相差 1，未达到 Alpha 逐字节相同的门槛。MP4 无透明通道。透明源、任意多层合成和其他操作系统的等价性仍需单独验证。

两个效果的两条桌面导出均为 4 秒、120 帧。音调切换点相对切点的偏差约 0 和 2 毫秒，封装器的 AAC 流额外带有约 31 毫秒尾部。两种编码文件和预览存在差异。五个浏览器缩放抽帧中左移最高 RGB RMSE 为 10.109，翻页为 7.750。对比屏幕显示时还会受到解码色彩转换和画布缩放影响。

```sh
node_modules/.bin/vitest run electron/__tests__/independent-transition-proxy.test.ts electron/__tests__/claude-export-independent-transitions.test.ts apps/web/src/lib/transitions/__tests__/jianying-timeline-preview.test.ts
```
