# 独立转场研究版 · 左移

在 QCut 源码目录里用 `--engine independent` 调用 C++20 的 `move-left`。它只需要两段视频和 FFmpeg，无需剪映 App、私有运行时、转场包或模型。省略引擎时仍使用 `jianying-local`。编辑器和已安装的 CLI 保持原有路由。

## 从两段视频开始

在仓库的 `qcut/` 子目录安装项目依赖，准备好 Bun、支持 C++20 的 `c++`、FFmpeg（含 libx264）和 FFprobe。已在 macOS arm64 上验证。将 `a.mp4` 和 `b.mp4` 换成本机文件，输出使用新路径。

```sh
bun --silent run qcut transition list --engine independent
bun --silent run qcut transition doctor --engine independent --json
bun --silent run qcut transition render --engine independent \
  --preset move-left --input-a a.mp4 --input-b b.mp4 \
  --duration 1 --fps 30 --output joined.mp4 --json
```

- `doctor` 检查编解码工具，编译或复用 C++ 可执行文件，实际渲染三帧并核对像素。二进制缓存在本地 `node_modules/.cache/qcut-transitions/`，按源码、平台、架构和编译参数区分。
- `render` 支持 `move-left`、`lab-quint-move-left` 和「左移」三个名称。其他预设会明确报错。必须显式指定独立引擎，无法使用时不会回退到私有引擎。
- 输出为**静音 H.264 MP4**，BT.709、yuv420p、CRF 18。默认以第一段的显示尺寸为准，支持手机旋转元数据。也可指定 `--width 1080 --height 1920`。奇数尺寸向上取偶，画面按比例缩放并补黑边。
- 目标已存在会失败。确认替换时用单独的 `--force`。两路输入及其硬链接和符号链接受到保护。编码结束后在目标卷发布，默认发布需要文件系统支持硬链接。
- `--json` 成功时在 `data.data` 查看 `backend`、`presetId`、`frameCount`、`transitionFrames`、`compiled` 和 `timingsMs`。`duration` 是转场时长，成片时长为 `frameCount / fps`。

同一批作业可以用一个 Bun 会话。引擎选项逐行生效，每个视频对启动一次 C++ 进程。

```sh
bun --silent run qcut --session --json <<'JOBS'
transition doctor --engine independent
transition render --engine independent --preset move-left --input-a "a.mp4" --input-b "b.mp4" --output "left.mp4"
transition render --engine independent --preset move-left --input-a "b.mp4" --input-b "a.mp4" --output "return.mp4"
JOBS
```

## 模块与时间规则

[命令分派](../../electron/native-pipeline/cli/cli-handlers-jianying-transitions.ts) → [视频任务](../../electron/native-pipeline/transitions/independent-render.ts) → [归一化与编码](../../electron/native-pipeline/transitions/transition-media.ts) → [C++ 取帧](transition-cli.cpp) → [左移像素计算](move-left.hpp)。[原生调用研究](../jianying-runtime-probe/LEFT-TRANSITION.zh-CN.md)记录了对应的参考路径。

1. FFmpeg 将两段视频归一到相同的尺寸、帧率与紧密排列的 RGBA8 格式。默认 30 fps、转场 1 秒，上限分别是 240 fps 和 5 秒。
2. 设 `N = round(duration × fps)`，`h = floor(N / 2)`。要求 N 至少为 2，A 至少 h 帧，B 至少 N−h 帧。切点两侧各取相应帧数，窗口外照原序复制，输出帧数等于两段归一化后的帧数之和。
3. 窗口内 `k = 0…N−1`，进度为 `k / (2h)`。切点前 B 保持首帧，切点后 A 保持末帧。奇数窗口能到达 1，偶数窗口止于 1 前一帧。
4. 按五次缓动计算水平位移。以像素中心决定从哪一张图采样，在该图边界内做线性插值。两个采样点来自同一张图，避免跨接缝混色。
5. C++ 复用三张帧缓冲。视频任务在系统临时目录保存两路输入及输出，峰值临时空间约为 `8 × 宽 × 高 × 总帧数` 字节，1080p 的 120 帧约 1.85 GiB。适用于短片实验，长片尚需流式解码和编码。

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

720p 样本各预热一次，交替运行六轮，以启动 CLI 至退出的墙钟时间计。剪映私有引擎中位数 2.046 秒，独立版 0.826 秒，本机该样本的处理速度约为参考端的 2.48 倍。计时包含解码、磁盘读写和编码，排除首次编译。结果只适用于本次短片和设备。尚未验证桌面时间线、实时预览、其他平台和其他转场。
