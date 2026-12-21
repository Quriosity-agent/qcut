# 一次「左移」是怎么画出来的

**本分支的 macOS 编辑器和 CLI 在支持 Metal 的测试机上可直接使用 206 个独立转场，导入本地媒体可扩展到 302 个。** 从 QCut 源码目录执行 `bun run qcut transition doctor --engine independent` 可自检全部独立预设。参见[完整命令、桌面导出与对照结果](../independent-transitions/README.md)。下文保留「左移」参考端的调用研究。

2026 年 12 月 20 日在 macOS arm64 上先用 QCut 代码快照 `2b1962ccad` 研究 WebGL，再在 `codex/transition-left-research` 分支验证独立 C++。文中的「参考」指 QCut 桥接剪映私有引擎生成的 RGBA 帧。相同 6 组 180 帧中，WebGL 与参考完全一致的像素为 99.3944%，独立 C++ 为 99.3969%，两者 RGB 每通道最大差均为 1。以下首表保留 WebGL 与 FFmpeg 的初始实验结果。

## 01　先看能复现到什么程度

实际包为「左移」，资源 ID `6726711499676455435`，包版本 MD5 `0f270429a317b5db68d2b0f18255f5f5`，默认时长 1 秒。包内有双输入、进度和输出目标，未发现外部图片、视频或图集序列。适合把引擎调用与像素计算分开研究。

本次参考端禁止发现剪映 App，仅使用本机私有运行时。对照端在 Chrome WebGL 中调用仓库现有的 `lab-quint-move-left`、`easeClipTransitionProgress` 和 `createShaderTransitionCompositor`。该端只读两路合成输入和 QCut 的配方，不调用剪映库。另用 QCut 自带的 FFmpeg 实跑了四组现有 xfade 表达式。对照时先对齐输入帧和时间，再比较原始像素。

| 画幅 | 帧数 / 帧率 | WebGL 全段 RMSE | WebGL 最差帧 RMSE | FFmpeg 全段 RMSE | FFmpeg 最差帧 RMSE |
|---|---|---|---|---|---|
| 512 × 288 | 33 / 32 | 0.0704 | 0.1424 | 6.7562 | 14.0896 |
| 512 × 288 | 31 / 30 | 0.0483 | 0.1353 | 7.0919 | 14.9612 |
| 288 × 512 | 30 / 30 | 0.0456 | 0.1311 | 7.8173 | 14.9077 |
| 854 × 480 | 25 / 24 | 0.0410 | 0.0996 | 5.5959 | 9.6584 |
| 1920 × 1080 | 30 / 30 | 0.0448 | 0.1394 | 未测 | 未测 |
| 1080 × 1920 | 31 / 30 | 0.0468 | 0.1623 | 未测 | 未测 |

RMSE 为编码前 RGBA 缓冲中三个 RGB 通道的均方根误差，范围 0–255。以上 6 组 WebGL 总计 150,598,464 个像素位置，其中 912,024 个位置的 RGB 有差异，按像素加权的 RMSE 为 0.0466。30 帧整帧逐字节相同，其余 150 帧各有少量舍入差异。所有输入均为不透明测试图，Alpha 在本轮全部一致。有损编码另见第 05 节。不同平台、真实视频和透明输入仍需另验。

**结论对选型有用。** 现有 WebGL 配方足以作为独立 C++ 的对照。相同时间曲线下，现有 FFmpeg 表达式在网格、文字边缘的误差明显更高，最差单通道相差 233。表达式含像素分界点处理，WebGL 使用线性纹理采样。两者的差异需要通过控制变量试验进一步归因。

## 02　实际调用，从两个视频段到一帧输出

参考端将输入解码为同尺寸、同帧率的 RGBA 数据，再启动 QCut 的 `jianying-transition-bridge <runtimeRoot> transition-video`。主库位于 `~/Library/Application Support/QCut/PrivateRuntimes/JianyingTransition/current/Frameworks/libcccreator.dylib`。当前版本需要匹配的 ARM64 UUID 为 `D6342ECD-5432-33F0-A2AD-0C28F5699994`。

**一段转场只初始化一次。** 512 × 288 的 33 帧左移样本中，日志记录了一次 SwingManager 初始化、一个场景、三段注册和 31 次成功 seek。两个端点由桥直接保留。外层创建了设备与会话，每帧仍要准备输入、输出纹理并读回结果。

1. **建场景。** QCut 载入图形环境，创建共享 GPU 设备和 SwingManager，取得引擎自己的 renderer。请求打开 `enable_transition_ii` 与 `EnableSwingSimplify`。两者作用不同。
2. **建三段。** 用 `bef_swing_segment_create` 建 A、B 两个视频段和一个携带效果包路径的转场段。同步资源，三段统一设为 0 到 1,000,000 的时间范围，渲染顺序依次为 0、1、2。先绑定左右输入，再把三段交给管理器。
3. **喂本帧。** 把两张输入和一张输出转成引擎认识的设备纹理。两次调用 `bef_swing_segment_video_set_device_texture`，再调用 `bef_swing_segment_transition_set_input(转场段, A段, B段)`。
4. **按时刻求值。** 调用 `bef_swing_manager_seek_frame_device_texture(manager, 时间, &A, &输出)`。这里看不到 B 参数，是因为 **B 已经通过右视频段绑定**。内部可见 `#TransitionInput0` 和 `#TransitionInput1` 两个采样输入。
5. **等待、读回。** seek 成功后显式调用引擎的 `RendererDevice::finish()`，再解绑并读回。引擎在另一条 Metal 队列工作，提早读回可能拿到旧帧。独立 CPU 版无需模拟 Metal，但必须保证写完后才交付帧。

### 每一步我们手里有什么代码

| 步骤 | 函数或模块 | 代码和独立性 |
|---|---|---|
| 1　CLI 找预设 | `handleTransitionRender` → `resolveRenderPreset` | `move-left`、`lab-quint-move-left` 和 `page-turn` 自动选独立实现。指定 `--engine jianying-local` 可走参考路径 |
| 2　输入整理 | `decodeInput` → `countRawFrames` | 两个后端共用 QCut 的 FFmpeg 归一化与帧计数，独立版还会拒绝解码损坏的帧 |
| 3　选帧和时刻 | `renderRawVideoTransition` | 原生桥在 Objective-C++ 中取帧。独立版由 [transition-cli.cpp](../independent-transitions/transition-cli.cpp) 执行同一时间规则 |
| 4　建场景 | `TransitionPixelSession` → `SwingRenderSession` → `bef_swing_segment_create` | 前两者是 QCut 桥接代码，段对象、场景解析与资源同步在私有库内。自研左移直接使用两个帧视图 |
| 5　绑定纹理 | `bridgeTexture` → `setVideoDeviceTextureApi` → `setTransitionInput` | QCut 写了调用顺序，实际设备与纹理由 AGFX、核心库管理。独立 CPU 版使用只读像素缓冲 |
| 6　时间调度 | `seek_frame_device_texture` → `_with_data` → `SwingManager::seekFrame` | 已采到私有引擎路径。没有自研通用 Swing 管理器。左移模块只需当前两帧和归一化进度 |
| 7　求位移并绘制 | `TransitionSegment::renderSegment`，本例采到 `transition_ii` 分支 | 参考路径在私有库。QCut 已有 TypeScript 五次缓动、GLSL 左移和 WebGL 合成器。独立 CPU 版由 [MoveLeft::render](../independent-transitions/move-left.hpp) 计算位移和采样 |
| 8　同步和交付 | `finishRenderer` → `readTexture` → `writeFrame` | 桥负责顺序和读写，GPU 同步仍调用私有 renderer。独立 CPU 版完成整帧写入即可交付 |
| 9　验证与编码 | `renderValidatedRawTransition` → `encodeOutput` | 独立版验证原始帧数后复用 FFmpeg 编码。双输入 CLI 输出静音视频 |

`.mm` 表示 Objective-C++ 源文件。文件属于 QCut，不代表它调用的动态库实现也已写成独立 C++。本轮能确认的是「左移」所需的外部行为、关键调用和一条可行的独立像素路径。

### 实际采到的内部路径

```text
QCut · SwingRenderSession::render
  → bef_swing_manager_seek_frame_device_texture
    → bef_swing_manager_seek_frame_device_texture_with_data
      → SwingManager::seekFrame
        → 内部函数 C → 内部函数 D
          ├─ TransitionSegment::updateSegment
          └─ TransitionSegment::renderSegment  [transition_ii]
```

在自编的 QCut 桥进程里，只采样自身渲染线程。901 帧长样本保留首尾两帧，剩下 **899 帧都采到 seekFrame，898 帧采到 renderSegment 的 transition_ii 分支**。有 13 帧还采到了耗时很短的 updateSegment，时间均早于同帧 renderSegment。另有 601 帧、1,201 帧复测。C、D 是两个缺少导出名的函数在报告中的代号。图示反映栈上的祖先关系，两个段方法分属不同采样。

**证据边界。** 静态分析可见 seekFrameV2、updateSegment2、renderTask 和旧的 bef_effect_seek_transition 等分支，本次没有采到它们。采样会漏掉短调用，未命中不代表绝对不会执行。不能把所有转场都画成同一条内部调用链。静态核查还显示左右段引用发生变化时会标记 dirty，渲染阶段会把正时长区间归一化到 0–1。没有声称已还原全部匿名调度、GPU 指令或脚本执行器。

## 03　真正需要重写的小块

### 先选帧，后计算位移

令 A 有 M 帧，B 从第 0 帧开始。转场有 N 帧，左半长度 h = floor(N / 2)。k 从 0 数到 N − 1。下列规则来自 QCut 视频桥的实际代码和变色输入验证，属于宿主的取帧约定。

```text
N = round(转场秒数 × 帧率)，N 至少为 2
h = floor(N / 2)
A 的帧号 = M − h + min(k, h − 1)
B 的帧号 = max(0, k − h)
进度 p = k / (2h)
提交给引擎的时刻 = round(p × 1,000,000)
```

切点之前，A 继续播放，B 保持首帧。到切点，A 保持末帧，B 仍为首帧。切点之后 B 开始前进。转场覆盖切点周围的原有帧，整段输出帧数仍为两段之和。A 不够 h 帧或 B 不够 N−h 帧时，桥会报错。

**奇偶帧的末尾不同。** N=33 时末帧进度为 1，N=30 时末帧为 29/30。不能一律除以 N−1，也不能无条件把偶数长度的最后一帧替换成 B。单独用两路逐帧变色的叠化样本核对 N=2、8、9、16、17，窗口外全部逐字节一致，窗口内与线性混合预测的最大误差为 0.5 个灰阶。

### 以 512 像素宽、33 帧左移为例

| 转场帧 k | 本例 A 帧 | B 帧 | p | 画面左移 | 右侧新露出的 B |
|---|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 px | 0% |
| 8 | 8 | 0 | 0.25 | 8 px | 1.5625% |
| 16 | 15 | 0 | 0.50 | 256 px | 50% |
| 24 | 15 | 8 | 0.75 | 504 px | 98.4375% |
| 32 | 15 | 16 | 1 | 512 px | 100% |

五个时刻 WebGL 与参考图全部逐字节一致。第 13 帧更有诊断价值，正确位移为 90.647705 像素，此时 WebGL 的 RMSE 为 0.0248，FFmpeg 为 9.3820。只看中点会漏掉方向、曲线与采样精度的问题。

### C++ 像素计算

下方伪代码概括像素计算。C++20 实现接收同尺寸、顶行在前的两张 RGBA8 帧和进度，按列预计算采样位置和 16 位小数权重，输出到独立缓冲。

```cpp
p = clamp(p, 0.0, 1.0)
e = (p < 0.5) ? 16 * pow(p, 5) : 1 - 16 * pow(1 - p, 5)
for each output pixel (x, y):
    u = (x + 0.5) / width + e
    source = (u < 1.0) ? A : B
    sx = (u - floor(u)) * width - 0.5
    output[x, y] = sampleLinearClampX(source, sx, y)
```

像素中心加 0.5，采样前再减 0.5。读取相邻两列的颜色，按小数权重插值，两列索引都限制在各自图像有效范围内。**先确定来自哪张图，再在图内插值**。边界处 A 和 B 不做透明交叉淡入。左移对应向右查找源像素。WebGL 已接收缓动后的进度，移植时只能计算一次缓动。

首版可以按列预先算好来源、左右索引与权重，逐行复用。先比较标量实现和参考图，验证后再考虑 SIMD 或 Metal。对齐时要测试精确落在切换边界的像素、微秒量化、浮点精度、预乘 Alpha、颜色空间与外部 stride。输入纹理格式或取样规则变化时，当前误差结论需要重新测量。

[五次缓动定义](../../packages/editor-core/src/timeline/transition-presentation.ts#L48-L63) · [现有 QCut 配方](../../electron/native-pipeline/transitions/transition-lab-catalog.ts#L62-L83)

## 04　这个库有多复杂

`libcccreator.dylib` 是多媒体引擎的一部分，包含转场、视频段、特效、文字等多类功能。文件包含 ARM64 与 x86_64 两个架构，共 139,012,160 字节。仅 ARM64 切片就有 65,333,312 字节，其中机器码段约 43.8 MiB。Mach-O 的函数起点表有 274,864 项，nm 统计到 36,932 个对外定义的代码符号，其中 30 个名字含 TransitionSegment。上述数字含编译器生成的函数，既不等于源码函数数，也不代表左移一次会用到这么多代码。

### 直接加载的五个库

| 文件 | 当前桥在做什么 |
|---|---|
| libcccreator.dylib | 建管理器、视频段与转场段，绑定效果包，按时间调度场景 |
| libAGFX.dylib | 创建设备、纹理、帧缓冲，处理图形提交与读回 |
| libLumiGeneRuntime.dylib | 启动阶段解析 Lumi 脚本桥接口。没有证据说明左移每帧启动了独立 JS 脚本引擎 |
| libEGL.dylib | 图形环境和上下文相关依赖 |
| libGLESv2.dylib | 图形接口相关依赖 |

另外 18 个随依赖关系载入，按职责大致分为以下几组。加载清单只证明它们进入了进程，不能据此推断每帧调用了全部模块。

- **媒体与编解码 11 个**　libavcodec、libavdevice、libavfilter、libavformat、libavutil、libswresample、libswscale、libffmpeg、libByteVC1_dec、libdav1d、libmp3lame.0。
- **图像、推理和音频 4 个**　libbytenn、libfastcv、liblens、libsamicore。
- **日志、网络和其他支持 3 个**　libIESAppLogger、libsscronet、libvecryptor。仅观察到动态加载，未据此推断发生联网。

本机用临时链接目录分别省掉五个入口库和 Lumi 资源，6 次启动检查都失败，完整对照成功，原始文件未动。单独指定已安装的剪映 11.3.0 时，核心 UUID 为 `100726E3-FCB0-31BC-98EE-1B196A1714A3`，当前桥主动拒绝了不同的二进制布局。保留现有私有备份至关重要。

## 05　适用范围和下一步

研究时统计到编辑器有 945 个唯一转场预设。425 个已有自有或开放实现，520 个标记为 jianying-local。剪映目录另有 20 个首尾帧生成配置，不计入这 520 个双输入效果。本机私有目录有全部 520 个包。其中 237 个指定版本可直接独立渲染（含 109 个需要 Metal 的效果），另有 10 个只需用仓库配方生成运行包，188 个需要本地转换的素材。全部安装后可独立覆盖 435 个，其余 85 个仍需原运行时。详见[第十四批实测](../independent-transitions/PANEL-AND-SCRIPT-TRANSITIONS.zh-CN.md)。早期私有引擎验证中，隔离剪映 App 及其缓存、不挂载模型目录后，520 项 × 25 帧均能运行，518 项出现区别于输入的新像素帧。频闪在两路间切换，拍摄器 III 在测试图上只出现硬切。出帧成功不能证明视觉等价。

将包按主要实现线索分组，192 个 Lumi/AE、134 个 ThreeJS、119 个简单 GLSL、24 个序列合成、22 个 Lua 流程、29 个待识别。包可混用多种技术。Lumi/AE 类已验证「烟雾转场」「圆形分割 II」和「横向滑动」的独立实现。三者共用关键帧求值器，按各自的数据组合[图层、遮罩、变换、模糊和混合模块](../independent-transitions/README.md#横向滑动与通用-ae-合成)。另有[两批共 42 个 AE 转场通过原生对照](../independent-transitions/AE-MEDIA.zh-CN.md)，包括两个方向模糊效果和 40 个图层配方。加上第三批 4 个复杂模糊，Lumi/AE 共覆盖 49 个指定版本，其余 143 个仍需确认轨道、合成和素材依赖。119 个 GLSL 中有 60 个具备双输入和进度线索，且未发现图片、视频或序列依赖，已逐一接入并跑完 420 组原始帧对照。第三批还覆盖了 33 个使用本地 PNG 序列的简单 GLSL 预设、4 个 ThreeJS 三维预设和原分组中未识别的「粒子」。采样时钟、透明度和测速详见[第三批对照](../independent-transitions/BATCH-RENDER.zh-CN.md)。早期结果见[独立转场批量实测](../independent-transitions/README.md)。硬边遮罩、噪声和多轮模糊仍存在像素差异。

### CLI 与桌面验证

原先文件命令只查私有目录，实验室能列出的 `lab-quint-move-left` 无法直接渲染。现在同一条 `transition render` 命令可显式选择独立引擎。关闭剪映 App 探测并将私有路径设为空目录，原生自检失败，独立版仍能自检、渲染和编码。单次调用和 `--session` 批处理都已跑通。未实现的预设会报错。

左移的双输入 CLI 测试使用两路各 2 秒的合成输入，在 720p、1080p 横屏和竖屏下均导出 120 帧，编码后全片 SSIM 为 0.999413 至 0.999807。首批另用空私有目录在 macOS 实测左移与翻页两张卡片的时间线预览、跳播、连续播放和两条桌面导出。转场区间的 SSIM 见[桌面实测](../independent-transitions/README.md)。透明边缘只做了 C++ 自测，复杂多层工程仍需验证。

**导出修复。** 修复前，`editor export start` 在任务分派中丢失转场引擎和包标识，520 个私有预设只形成 23 种 xfade 表达式。现在分派时保留引擎、预设 ID 和资源版本，按切点单独渲染匹配的转场窗口。仍需私有运行时的预设沿用桥接路径。最初的 520 项统计仅覆盖分派和滤镜生成，未逐项通过编辑器编码成片。

### 如何复测

使用自制的不透明 RGBA 图，两路用不同颜色、网格、左右边界条、A 或 B 字母和逐帧编号。先固定同一输入、同一帧率和相同取帧索引。参考端用本机已验证的运行时和指定包，通过视频桥设置 `JY_TRANSITION_HOLD_EXACT_ENDPOINTS=1`。独立对照端读取同一组输入，用现有五次缓动和实验室着色器运行 WebGL，读回后统一图像原点。FFmpeg 对照端使用按左右取帧规则展开的帧流、gbrap 格式与 `buildXfadeTransitionFilter` 生成的表达式，xfade 有效时长取 2h / fps。使用 8 位原始数据逐帧比较，分别记录 RGB 的 RMSE、最差通道误差和 Alpha 不同的像素数。测试数据及私有运行时保留在本机。

### 对照源码

- [CLI 命令处理](../../electron/native-pipeline/cli/cli-handlers-jianying-transitions.ts) 和 [FFmpeg 转场表达式](../../electron/ffmpeg/transition-filter.ts)
- [运行时发现与版本探测](../../electron/jianying-transition/runtime-discovery.ts#L135-L216) 和 [启动视频桥](../../electron/jianying-transition/render.ts#L66-L117)
- [取帧与端点](../../research/jianying-runtime-probe/video-transition-probe.mm#L135-L203) 和 [引擎逐帧调用](../../research/jianying-runtime-probe/transition-probe.mm#L482-L654)
- [已有转场研究记录](../../research/jianying-runtime-probe/DECOMPILATION.md#L239-L262) 和 [WebGL 纹理上传与渲染](../../apps/web/src/lib/transitions/shader-transition-compositor.ts#L110-L190)
