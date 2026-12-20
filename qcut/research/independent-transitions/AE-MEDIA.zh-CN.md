# 22 个 AE 转场的独立渲染与验收

macOS 上新增两种实现。横向模糊和惊悚屏闪完全由参数驱动。其余 20 项需要本地导入遮罩或装饰画面，共用一套图层解释器。全部装好时，QCut 能在同一条时间线上用一个独立进程处理这 22 个切点。惊悚屏闪含快速闪光。

## 使用

在仓库的 `qcut/` 目录运行。只用两个参数效果可以跳过导入。准备本地素材需要 Python 3.10 以上、NumPy、Pillow、FFmpeg 和 FFprobe。安装路径里的 `Packages` 目录应按资源 ID 和版本分层，使用自己有权使用的文件。

```sh
packages="$HOME/Library/Application Support/QCut/PrivateRuntimes/JianyingTransition/current/Packages"
python3 research/independent-transitions/import_ae_media.py --packages "$packages"
bun --silent run qcut transition doctor --engine independent --json
bun --silent run qcut transition render --engine independent \
  --preset ae-basketball --input-a a.mp4 --input-b b.mp4 \
  --width 1080 --height 1920 --fps 30 --duration 2 --output basketball.mp4
```

- 默认输出到 `~/Library/Application Support/QCut/TransitionMedia/v1`。设置 `QCUT_TRANSITION_MEDIA_ROOT` 可同时改变导入与渲染目录。单独使用 `--output` 时，启动 QCut 前也要把环境变量指向该目录。
- 可重复传 `--preset ae-grid-fade --preset ae-basketball` 只装指定项。导入逐项完成，已存在的文件默认拒绝覆盖。指定 `--replace` 后，每项都先写临时文件，成功后才替换原包。整批 20 项在本次测试中约 141 MiB。
- CLI 每次启动检查包头，桌面版在转场实验室刷新运行时状态。未安装或版本不匹配的项不计入独立预设，时间线仍可使用原有剪映路径。显式独立渲染缺包会报错。自检会抽测每项的三个中间位置，如果某个素材包未通过，`unavailablePresets` 列出该项，`verifiedPresets` 保留通过的项。抽测无法发现所有未读帧损坏。
- 可执行程序链接系统 zlib、Metal、Foundation 等。渲染时不读取剪映 App、脚本、动态库、原包或模型。仓库只包含代码、参数和素材文件名。转换后的像素仍来源于本机素材，不能仅凭本仓库在新机器上重建这些图像。

## 配置与时序

[20 份配方](../../electron/native-pipeline/transitions/ae-media-recipes.json)以资源 ID 和元数据版本匹配 QCut 目录。参考本机目录记录时间为 2026-06-29 至 2026-08-09。22 项均匹配，扫描的本机草稿中没有命中这批资源 ID。默认转场时长来自目录，合成时钟来自各自的配方。举例来说，翻卡墙默认长 2.2 秒，内部合成时长约 1.333 秒。

1. [导入器](import_ae_media.py)只解析声明的本地媒体。PNG 使用整数预乘。`(rgb * (alpha + 1)) >> 8` 的运算先扩展到 16 位。[视频解码器](ae_video.py)提取 H.264 的 YUV420p，重建双线性采样，按需拆分左侧亮度 Alpha 和右侧颜色。
2. [归档读取器](ae-archive.hpp)检查 128 字节包头、文件长度、有限的配置行和帧索引，按需解压。每张纹理只保留最近一帧。单个配方支持至多 8 层、4 张序列纹理、每张至多 300 帧。
3. [图层解释器](ae-media-layer.hpp)按合成时钟计算入出点、透明度、取帧、画幅条件、裁切和缩放。PNG 可循环。视频时钟先按关键帧曲线求秒数，再按实际帧率计算 `floor(seconds * fps + 0.5) - 1`，取值限制在 0 和 `max(0, N - 2)` 之间。飞鸟振翅和回旋足球的四路视频共 9,604 个探针采样点匹配。飞鸟振翅使用 30000/1001 fps。
4. [合成](ae-composition.hpp)按声明顺序绘制 A、B 或装饰层，支持 Alpha、亮度及其反相遮罩和普通预乘混合。横向模糊和惊悚屏闪复用 [AE 轨道](ae-directional-clips.hpp)及[方向模糊和曝光](ae-directional.hpp)，优先使用 [Metal](ae-directional-metal.mm)。
5. 配方仅覆盖实测结构。未实现任意 AE 工程解析、自动翻译脚本或所有混合模式。新增相同结构的转场可增加配方，核对版本和时序后再登记，无需增加独立渲染函数。

## 原生对照

2026-12-20 在 macOS arm64 测试。参考端由 QCut 桥接本机剪映私有引擎，保留准确端点。独立端禁用剪映发现路径。两端使用相同输入和窗口，比较编码前的 RGBA8。未采集剪映 App 工程导出。

每项 8 组。30 fps 下使用 320×180 纯色和横竖两种网格各 41 帧、256×256 透明输入 21 帧、192×108 动态测试图 101 帧、1080×1920 网格 21 帧。另按目录默认时长测 640×360 的 30 fps 和 360×640 的 24 fps。下表 RMSE 按像素加权，数值范围 0–255，最大差取任一 RGB 通道。

| 效果 | CLI ID | 导入来源 | 对比帧数 | RGB RMSE | 最大差 |
| --- | --- | --- | ---: | ---: | ---: |
| 笔迹涂抹 | `ae-ink-brush` | PNG | 374 | 0.0187 | 1 |
| 翻卡墙 | `ae-flip-wall` | PNG | 385 | 0.0334 | 2 |
| 方格叠化 | `ae-grid-fade` | MP4 | 374 | 0.0195 | 1 |
| 方块旋转 | `ae-spinning-tiles` | MP4 | 374 | 0.0205 | 1 |
| 黑板擦除 | `ae-chalk-wipe` | MP4 | 374 | 0.0173 | 1 |
| 惊悚屏闪 | `thriller-flash` | 纯参数 | 320 | 0.0132 | 4 |
| 描边展开 | `ae-outline-reveal` | PNG | 374 | 0.0665 | 1 |
| 故障蝴蝶 | `ae-glitch-butterfly` | MP4 | 372 | 0.1280 | 27 |
| 横向模糊 | `horizontal-blur` | 纯参数 | 293 | 0.0526 | 3 |
| 樱花转场 | `ae-cherry-blossoms` | MP4 + PNG | 374 | 0.0760 | 2 |
| 雏菊飞过 | `ae-daisy-sweep` | MP4 + PNG | 374 | 0.1145 | 2 |
| 飞鸟振翅 | `ae-flying-birds` | MP4 | 372 | 0.0660 | 2 |
| 海浪褪去 | `ae-receding-wave` | MP4 | 374 | 0.1403 | 9 |
| 墨水晕染 | `ae-ink-wash` | PNG | 374 | 0.0268 | 2 |
| 叶子转场 | `ae-leaf-sweep` | PNG | 374 | 0.0541 | 2 |
| 笔刷涂抹 | `ae-paint-wipe` | MP4 | 346 | 0.0385 | 9 |
| 回旋足球 | `ae-football-spin` | MP4 | 347 | 0.0651 | 12 |
| 篮球转场 | `ae-basketball` | PNG | 374 | 0.1215 | 2 |
| 粽叶转场 | `ae-bamboo-leaves` | PNG | 374 | 0.1577 | 2 |
| 潮起潮落 | `ae-tide` | PNG | 333 | 0.0549 | 1 |
| 海浪翻涌 | `ae-rolling-wave` | PNG | 374 | 0.1177 | 2 |
| 腾云驾雾 | `ae-cloud-sweep` | PNG | 374 | 0.0423 | 2 |

- 全部 176 组共 8,004 对画面，1,686,042,624 个像素，RGB 完全一致率 98.4142%，RMSE 0.07962。最差单帧为粽叶转场透明样本第 14 帧，RMSE 0.44206。最大单通道差 27 出现在故障蝴蝶，Alpha 最大差 2。
- 1080×1920 子集 22 组共 462 帧，RGB 完全一致率 98.5903%，RMSE 0.07478，最大通道差 17。单独对比篮球转场 1080×1920 两路 CLI 编码结果，4 秒成片中转场窗口 60 帧的 SSIM 为 0.997048。
- 两项方向模糊另测 30 组 1,186 帧。Metal 的 RMSE 为 0.02719，最大差 9。CPU 的 RMSE 为 0.08536，近黑区域曝光放大后局部最大差 73。两条路径均有舍入偏差。
- 分别用一个宿主进程连续渲染 22 个切点，320×180 和 180×320 各 902 帧，1080×1920 共 462 帧。与同一独立引擎逐项渲染的 2,266 帧逐字节一致。1080×1920 本机约 21 秒，包含原始帧读写和逐字节校验。

## 桌面验证

独立构建 `4a6e8e4d9` 与原生基线 `012e56174` 各用隔离的 QCut Electron 会话。使用两段 2 秒测试视频和 220 Hz、440 Hz 音轨。代理及两条导出路径均在 1280×720、30 fps 下对照桥接直出，SSIM 取两秒转场窗口。

| 效果 | 预览 | CLI 导出 | Muxer 导出 |
| --- | ---: | ---: | ---: |
| 方格叠化 | 0.998780 | 0.997565 | 0.995002 |
| 篮球转场 | 0.996835 | 0.995807 | 0.994522 |

两项共 28 次跳播，播放器画面与各自代理解码帧逐像素一致。两条导出的 PCM 音频均与对应原生路径一致。独立会话加载两个有效包和一个损坏包，保留 67 项，自研路径的剪映渲染调用数为零。其余 20 项完成了宿主和时间线验证，未逐个跑完整桌面操作。

## 本地回归

```sh
python3 -B -m unittest discover -s research/independent-transitions -v
node_modules/.bin/vitest run electron/__tests__/independent-transition-media.test.ts \
  electron/__tests__/independent-transition-catalog.test.ts
```

[生成素材测试](test_ae_media.py)覆盖透明度、预乘合成、视频时钟、截断和替换失败。[流式测试](test_stream.py)在 macOS 上将已安装的 AE 素材预设和两个方向模糊预设放入同一条有重叠窗口的时间线，与逐项渲染比较。没有可选素材时仍可运行纯参数部分。
