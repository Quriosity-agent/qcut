# QCut 独立转场

macOS 转场实验室中，标有 **QCut C++** 的 60 张卡片可以独立渲染。选择同一轨道上的两个相邻视频后应用转场，时间线预览和两条导出路径都保留原有预设 ID 和资源版本。520 个剪映双输入预设中，剩余 460 个仍需本机私有运行时。

| 效果 | CLI 预设 | 默认时长 | 说明 |
| --- | --- | ---: | --- |
| 左移 | `move-left` | 1 秒 | 保持原方向和五次缓动的 `lab-quint-move-left` 也会走此路径 |
| 翻页 | `page-turn` | 0.5 秒 | 模拟卷曲和纸张背面的阴影 |
| 翻篇 | `card-flip` | 1.3 秒 | 以 33 个校准位置确定投影和模糊 |
| 故障 | `glitch` | 1 秒 | 使用按行生成的位移 |
| 频闪 | `strobe` | 0.5 秒 | 每个切点独立推进明暗交替序列 |

用 `transition list --engine independent --json` 可以查看全部 ID、中文名、时长和版本。[独立预设入口](../../electron/native-pipeline/transitions/independent-presets.ts)与[版本表](../../electron/native-pipeline/transitions/independent-catalog.ts)按 ID 和包哈希精确选择。修改过的推移、实验卷页和同名的其他资源保留自己的效果。

## 在桌面工程中运行

- 从源码构建可执行 `bun run stage-jianying-transition-bridge`。macOS 打包流程把独立的 `qcut-transition-host` 放进 `Contents/Resources/bin`，用户端无需编译器。独立程序只链接 macOS 系统库和框架。故障、横线和竖线用系统 Metal 求一小批正弦值，降低浮点误差被噪声函数放大的风险。Metal 不可用时使用纯 C++ 近似。运行独立效果时无需剪映 App、转场包、模型或剪映动态库。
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

- `doctor --engine independent` 检查 FFmpeg 与 FFprobe，在一个进程内检查所有独立预设的三个中间位置，另用三帧任务核对左移接缝和翻页背面。开发缓存位于 `node_modules/.cache/qcut-transitions/`，按源码、平台、架构和编译参数区分。
- 文件渲染时，列表里的英文 ID 和 `lab-quint-move-left` 自动选择独立引擎。用中文名时请显式传入 `--engine independent`。独立引擎不接受其他预设。要调用参考端做对照，请明确指定 `--engine jianying-local` 和完整的剪映目录 ID。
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

[命令分派](../../electron/native-pipeline/cli/cli-handlers-jianying-transitions.ts) → [视频任务](../../electron/native-pipeline/transitions/independent-render.ts) → [归一化与编码](../../electron/native-pipeline/transitions/transition-media.ts) → [C++ 取帧和模块分派](transition-cli.cpp)。[原生调用研究](../jianying-runtime-probe/LEFT-TRANSITION.zh-CN.md)记录了对应的参考路径。

1. FFmpeg 将两段视频归一到相同的尺寸、帧率与紧密排列的 RGBA8 格式。默认 30 fps，时长按预设选取，上限分别是 240 fps 和 5 秒。
2. 设 `N = round(duration × fps)`，`h = floor(N / 2)`。要求 N 至少为 2，A 至少 h 帧，B 至少 N−h 帧。切点两侧各取相应帧数，窗口外照原序复制，输出帧数等于两段归一化后的帧数之和。
3. 窗口内 `k = 0…N−1`，进度为 `k / (2h)`。切点前 B 保持首帧，切点后 A 保持末帧。奇数窗口能到达 1，偶数窗口止于 1 前一帧。
4. 左移按五次缓动计算水平位移。以像素中心决定从哪一张图采样，在该图边界内做线性插值。两个采样点来自同一张图，避免跨接缝混色。
5. 翻页直接使用线性进度，先将进度量化到一秒的微秒时间轴。用倾斜圆柱反投影确定纸张正反面和露出的背景，双线性采样后叠加背面灰度、阴影和边缘羽化。正反面分界用解析公式计算，避免相近弧长相减时像素被分到错误的一侧。
6. 主循环复用三张帧缓冲，多次采样的效果还需要额外的中间纹理。视频任务在系统临时目录保存两路输入及输出，峰值临时空间约为 `8 × 宽 × 高 × 总帧数` 字节，1080p 的 120 帧约 1.85 GiB。适用于短片实验，长片尚需流式解码和编码。

[轴向运动](axis-motion.hpp)包含推移、擦除和镜像平移。后者先生成半分辨率纹理再模糊，横向移动还有一次预缩放。[运动模糊](motion-trail.hpp)使用每帧预先计算的旋转、斜移和缩放轨迹。遮罩、折叠和投影使用[几何模块](geometry.hpp)。[颜色混合](blend.hpp)、[多轮模糊](blend-blur.hpp)、[线条噪声](scan.hpp)各自保留不同的采样顺序。[频闪](strobe.hpp)在归一化的一秒时间轴上按 10–170 毫秒间隔交替取帧。独立任务从窗口起点开始，跳播读取已经算好的代理帧。

可单独验证纯 C++ 层。下列命令使用 CPU 计算噪声。要复测 macOS 实际构建，可用 `bun run stage-jianying-transition-bridge` 后的 `electron/resources/bin/qcut-transition-host` 替换示例可执行文件。两路输入均为无文件头、无行填充、从上到下的 RGBA8 帧序列，输出必须是新文件。

```sh
c++ -std=c++20 -O3 research/independent-transitions/transition-cli.cpp -o /tmp/qcut-left
/tmp/qcut-left --preset move-left --input-a a.rgba --input-b b.rgba \
  --output joined.rgba --width 1280 --height 720 --frames 30
```

## 测试与证据范围

```sh
python3 -B -m unittest discover -s research/independent-transitions -v
node_modules/.bin/vitest run electron/native-pipeline/cli/__tests__/cli-parse-jianying-transition.test.ts electron/__tests__/independent-transition-catalog.test.ts
```

Python 测试使用本机 PATH 上的 FFmpeg 和 FFprobe，旋转用例需要 FFmpeg 支持 `-display_rotation`。测试自行生成输入，覆盖奇偶窗口、边界与透明通道、视频解码、切点方向、旋转、错误参数、截断输入和文件保护。对照所需的私有运行时和录制帧只保留在本机。

### 60 项批量实测

2026 年 12 月 20 日，在 macOS arm64 上使用两路带网格、色块和逐帧编号的不透明 RGBA 输入。参考端由 QCut 桥接剪映私有引擎，保留准确端点。独立端使用同样的输入、时钟和切点。每个效果都使用以下七组分辨率和窗口帧数。

| 画幅 | 帧数 | 画幅 | 帧数 |
| --- | ---: | --- | ---: |
| 320 × 180 | 17 | 180 × 320 | 30 |
| 256 × 256 | 25 | 512 × 288 | 31 |
| 354 × 198 | 33 | 1280 × 720 | 15 |
| 1080 × 1920 | 9 | | |

- 420 组共 9,600 帧，2,622,970,320 个像素。编码前按全部像素加权，RGB 完全相同占 97.1648%，RGB RMSE 为 0.13485 / 255。9 项在七组中 RGB 逐字节相同。翻页和 3D 空间累计有 14,660 个 Alpha 值相差 1。
- 58 项的最差单帧 RGB RMSE 小于 1。开幕在 354 × 198 的第 16 帧为 4.397，圆形扫描在 320 × 180 时为 1.979。硬边界上单通道差可达 255。真实透明输入和其他 GPU 尚未覆盖。以上统计包括系统 Metal 路径。仅用 CPU 复测时，故障的最差帧 RMSE 约 7.67。
- 禁用私有路径，60 项通过 CLI 会话分别渲染为 320 × 180、18 fps 的双输入视频，均完整解码为 54 帧。另将 60 个切点逆序交给时间线导出，确认排序、引擎选择和完整解码。独立宿主还用地址和未定义行为检查器测试了小尺寸、单行、单列和奇数尺寸。
- 桌面另测 7 项。15 帧窗口在切点前占 7 帧、切点后占 8 帧。统一代理与播放时钟后，上移尾帧残留从 12 次中 7 次降到 0 次。暂停预览不再给相同切点启动额外的 FFmpeg xfade 任务。

### 首批左移基线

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
| 叠化 | 15 | — | 0.998059 | 0.996823 | 0.994612 | 0.996763 |
| 上移 | 15 | — | 0.998844 | 0.997588 | 0.994979 | 0.997565 |
| 向左擦除 | 15 | — | 0.999326 | 0.998522 | 0.995668 | 0.998484 |
| 爱心 | 15 | — | 0.998978 | 0.997906 | 0.994874 | 0.997944 |
| 立方体 | 15 | — | 0.998192 | 0.997202 | 0.996807 | 0.997199 |
| 马赛克 | 30 | — | 0.998727 | 0.997936 | 0.997373 | 0.998285 |
| 故障 | 30 | — | 0.999002 | 0.997858 | 0.995569 | 0.997767 |

左移和翻页来自首次接入基线，其余来自本批桌面实测。马赛克和故障使用最终宿主复测。故障的 30 帧代理原始输出与强制 Metal 重放逐字节一致。

翻页另用 13 组横屏、竖屏和方形编号图做了 369 帧原始对照。278,698,176 个像素中，RGB 完全相同占 99.951151%，最大通道差 1。Alpha 有 1,306 个像素相差 1，未达到 Alpha 逐字节相同的门槛。MP4 无透明通道。透明源、任意多层合成和其他操作系统的等价性仍需单独验证。

以上效果的两条桌面导出均为 4 秒、120 帧。音调切换点相对切点的偏差约 0 和 2 毫秒，封装器的 AAC 流额外带有约 31 毫秒尾部。两种编码文件和预览存在差异。五个浏览器缩放抽帧中左移最高 RGB RMSE 为 10.109，翻页为 7.750。对比屏幕显示时还会受到解码色彩转换和画布缩放影响。

```sh
node_modules/.bin/vitest run electron/__tests__/independent-transition-proxy.test.ts electron/__tests__/claude-export-independent-transitions.test.ts apps/web/src/lib/transitions/__tests__/jianying-timeline-preview.test.ts
```
