# QCut 本地模型

在桌面菜单打开 **本地模型 → 安装全部缺失模型**。macOS 包含五个模型包和一套独立美颜运行时，其他平台准备智能分镜、美体和滤镜 v5.0 三个模型包。也可以单独选择一个功能。安装会先校验缓存，只有缺少可用本地副本时才联系私有模型仓库。检查本地模型只读已安装文件，可以断网使用。

| 功能 | 安装内容 | 在编辑器中使用 |
| --- | --- | --- |
| 智能分镜 | 七帧 ONNX 和配套的 `contract.json` | 选择 ONNX 引擎，使用已有的 FFmpeg 和支持 NumPy、ONNX Runtime 的 Python |
| 照片与视频美体 | 25 个粗定位和 1 个精定位 ONNX，两个入口共用 | 照片美体选择独立 V3 运行包，仍需 Python、人脸资源和 PP-HumanSeg。视频在独立美颜时间线使用默认 CPU 跟踪，首次使用可直接选择下方的美颜运行时安装项 |
| 滤镜肤区蒙版 v5.0 | 横竖屏两个 ONNX | 需要滤镜素材、渲染引擎和可运行 NumPy、ONNX Runtime 的 Python。可安装下方美颜运行时或设置 `QCUT_INDEPENDENT_BEAUTY_PYTHON`。只装两个模型且找不到可执行的 Python 时沿用原生蒙版。准备好后重新打开滤镜列表 |
| 滤镜肤区蒙版 v5.1（Core ML，macOS） | 10 种滤镜专用尺寸，加上独立美颜运行时中的 7 种整数模型和 1 个浮点图 | 从“本地模型”安装此项即可同时准备运行时，完成后独立滤镜列表自动刷新。仍需已验证版本的本地滤镜素材 |
| 滤镜人像抠图与天空分割（macOS） | 人像 v15 和 SkySeg 两份 ONNX，共约 169 MiB，复用独立美颜运行时 | 准备好人像模型、Python 和匹配的滤镜素材后，粉蓝烟花与偏振镜自动出现在独立滤镜中。天空蒙版可单独导出 |
| 美颜运行时与视频跟踪（macOS） | 363 个运行时文件、视频跟踪策略、Python 环境，并自动准备上述 26 个骨架模型 | 在「美颜美体」中选择「自研」，默认使用 CPU。已打开的面板会刷新 |

**下载授权** 使用 GitHub CLI 登录有权读取私有模型仓库的账号。首次使用可以执行 `gh auth login --hostname github.com`。下载由主进程调用本机的 `gh`，校验私有仓库身份、读取权限、发布标签、附件大小和摘要。客户端不附带共享凭据。分镜、美体和滤镜的推理子进程会过滤 GitHub 令牌环境变量。撤销读取权限会影响后续下载，已经下载的文件仍可离线使用。

首次联网安装三个模型包会下载约 225 MB 的私有附件。分镜和美体共用一份 ONNX 压缩包。美颜运行时还需要约 73 MB 的私有附件、Python 依赖和安装临时空间。安装不包含其他 PT 或 PT2 压缩包。

## 一键接入独立美颜和视频跟踪

1. 在支持 Metal 的 Mac 上安装 Python 3.12、uv、Bun 和 Apple 命令行开发工具。首次联网需要登录有权限的 GitHub CLI。启动器会查找 PATH、常见 Homebrew 目录和用户工具目录，也可分别设置绝对路径 `QCUT_BEAUTY_BASE_PYTHON`、`QCUT_BEAUTY_UV`、`QCUT_INDEPENDENT_BEAUTY_BUN`。
2. 打开 **本地模型 → 安装美颜运行时与视频跟踪**（Local Models → Install Beauty Runtime and Tracking）。独立运行时、跟踪策略和 CPU 骨架会一起安装。已有的骨架模型自动复用。
3. 在时间线选中视频，进入 **美颜美体 → 自研 → 美体**。调节瘦身、长腿等参数，检查暂停预览。连续播放前点击「准备效果预览」。原有照片美体 V3 应用和可选的 CoreML 加速需要分别配置。
4. 在 **本地模型 → 检查本地模型** 复查。首次自检超时时也可以使用这项操作，运行时通过检查后会刷新已打开的面板。若文件损坏，重新选择安装。管理器为新版本创建独立目录，在文件、Python、Bun、Swift、Metal 探针通过后才切换生效目录。旧目录保留，已启动的渲染可继续。自定义 `QCUT_INDEPENDENT_BEAUTY_RUNTIME` 或 `QCUT_INDEPENDENT_BEAUTY_PYTHON` 优先于托管目录，切换前请确认这两项设置。

磨皮使用应用内的 FACE145 轮廓计算和私有包里的网格与纹理，无需另装剪映动态库。磨皮需要画面中能明确识别出一张人脸。多人同框或未检测到脸时，请改用单人片段或关闭磨皮再检查预览。视频美体的跟踪策略单独生效。

运行时固定使用 OpenCV 4.12.0.88 和兼容的 NumPy 2.2.6，保留原光流实现。安装器一次解析直接依赖，随后执行 `uv pip check`。只把经过验证的文件写入运行时，Python 环境在本机创建。

## 命令行

在 QCut 源码的 `qcut/` 目录执行。输出为 JSON，任何请求失败时退出码非零。

```sh
bun scripts/model-manager/cli.ts list
bun scripts/model-manager/cli.ts prepare filter-v51
bun scripts/model-manager/cli.ts check filter-v51 --offline
bun scripts/model-manager/cli.ts prepare beauty-runtime
bun scripts/model-manager/cli.ts check beauty-runtime
bun scripts/model-manager/cli.ts prepare all
bun scripts/model-manager/cli.ts check all
bun scripts/model-manager/cli.ts prepare shot-split --offline
bun scripts/model-manager/cli.ts get onnx-6cb814bb30 --offline
```

`prepare` 和 `check` 接受 `all`、`shot-split`、`body-photo`、`filter-v50`、`filter-v51`（macOS）、`filter-scenes`（macOS）或 `beauty-runtime`（macOS）。`get` 按 ID 取单个文件，调用方自行处理相关契约、模型加载器与输入预处理。需要在编辑器里使用时选 `prepare`。

[注册表](../../electron/model-manager/registry.json) 登记 96 份 ONNX、39 份 PT、11 份 PT2。共 146 份文件，包含尺寸和历史版本。状态为 `experimental` 的条目仅供研究。能取到文件不代表已接入编辑器或达到原生精度。历史 PT 仍依赖各自兼容的加载器。

## 人像抠图和天空蒙版

在 macOS 选择 **本地模型 → 安装滤镜人像抠图与天空分割**。有私有仓库读取权限时可以一步装齐两份模型和共享运行时。首次使用下列导出命令也会准备依赖。输出路径已存在时默认退出，明确传入 `--replace` 才会在验证成功后替换。无需剪映进程或其动态库。

默认模式在加载模型前检查目标目录能否创建硬链接。这样即使其他程序在渲染期间创建同名文件，也能保留该文件。如果磁盘不支持硬链接，请换到支持的目录。只有允许覆盖目标文件时才使用 `--replace`。

```sh
bun scripts/model-manager/cli.ts prepare filter-scenes
bun scripts/model-manager/cli.ts check filter-scenes --offline
bun scripts/model-manager/scene-mask.ts portrait photo.jpg person.png --offline
bun scripts/model-manager/scene-mask.ts sky clouds.mov sky.mkv --offline
```

- PNG 取显示方向的首帧。MKV 是无音轨的 8 位灰度 FFV1，逐帧输出并使用输入平均帧率。可变帧率素材的原始时间戳不会保留。白色表示前景或天空，灰度表示覆盖率。推理输入最多 2073600 像素，蒙版输出恢复至显示尺寸。
- 主进程可调用 [createSceneMaskSource](../../electron/qcut-independent-filter/scene-mask-source.ts)。按媒体源创建实例，依次传入 RGBA、尺寸、`sourceKey` 和 `timestampSeconds`，在 `finally` 调用 `dispose()`。返回的单通道字节从左上开始排列。人像使用短边 360 的采样配置，偏振镜使用 192，天空输出 320 × 320。
- [私有附件](https://github.com/Quriosity-agent/qcut-models/releases/tag/filter-scenes-v1.0.0) 对应 `packs/filter-scenes/v1.0.0`。离线准备时在 `QCUT_MODEL_ARCHIVES/filter-scenes-v1.0.0` 保留两个原始 ONNX 附件。已有运行时验证失败时先检查本地模型和 Python 环境，再从菜单修复。请勿将模型、缓存或测试素材加入 Git。
- 人像模型输入是居中的 BGR，输出经裁剪回映、双向光流、轮廓迟滞和边缘量化。多人遮挡时，背景中的人物可能没有进入前景。偏振镜只读取人像蒙版。三个室外视频共 288 帧移除天空节点后原生结果未变。
- [SkySeg](https://huggingface.co/JianyuanWang/skyseg) 是独立通用模型，使用 RGB 输入和 ImageNet 归一化。需检查室内舞台灯光、蓝色棚拍背景、玻璃和逆光发丝。该模型没有经过剪映天空网络逐像素验收。授权说明随私有附件提供。
- 春日樱、鲜花增色仅在参考运行时显著性蒙版恒为空时通过验证。需要已安装 v5.1 Core ML 的独立肤区蒙版，启动前设置 `QCUT_FILTER_EMPTY_SALIENCY=1`。默认关闭，不能将这种结果推广到已启用显著性模型的安装。

## 照片与视频共用骨架

用桌面菜单 **本地模型 → 安装照片与视频美体** 或 `bun scripts/model-manager/cli.ts prepare body-photo`。保留 `body-photo` 这个包名，已安装的 26 份文件可以直接复用。视频渲染只检查本地缓存，不会触发下载。

- 独立美颜时间线的预览与导出在下一次请求时识别已安装的包。未安装时沿用原 CPU 模型。安装后使用文件版 ONNX，分别保存两种路径的画面缓存和跟踪检查点。切换后若所需历史缺失，按视频引擎返回的起始帧回放。
- 显式设置 `QCUT_BODY_SKELETON_BACKEND=numpy` 或 `onnx-exact` 继续使用原 CPU 实现。选择 `swing-coreml-v1` 时保留原有 CoreML 资源、回退模型和时序。模型管理器不会下载这些资源。
- 独立美颜运行时仍会校验原有文件，包括 `research/body-skeleton-v1.npz`。`beauty-runtime` 自动提供匹配的 `research/body-face-video-policy-v1.json`。单独安装骨架包无法启用完整引擎。视频进程要求 ONNX Runtime 1.22.1。
- 已安装的包缺文件或校验失败时，重新执行安装以修复。模型目录只提供数据，加载器和规格表来自应用随附的照片美体代码。更改这两个文件时也要更新 `body_video_models.py` 中的来源摘要及独立美颜源码与运行时清单。

## 外盘和离线安装

把缓存和现有私有备份放在 Git 工作区以外的不同目录。下面的变量要在启动 QCut 或运行命令前设置。通过 Dock 启动的程序通常不会继承终端环境变量。

```sh
export QCUT_MODEL_CACHE="/path/to/external/qcut-model-cache"
export QCUT_MODEL_ARCHIVES="/path/to/private/guide/archives"
export UV_FIND_LINKS="/path/to/mac-python312-wheels"
export QCUT_MODEL_OFFLINE=1
bun scripts/model-manager/cli.ts prepare all --offline
bun scripts/model-manager/cli.ts check all
```

- `QCUT_MODEL_CACHE` 必须是 Git 工作区以外的绝对路径。安装前会检查实际路径以及上级目录，包括符号链接指向的工作区。macOS 默认在用户主目录下的 `Library/Application Support/QCut/PrivateRuntimes/Models`。功能包按功能和版本分目录，已下载的附件按摘要复用。
- 可选的 `QCUT_MODEL_ARCHIVES` 指向已下载的根目录，保留每个 Release 标签的子目录及附件原名。管理器只读该目录。美颜运行时需要 `independent-beauty-2026.12.22/beauty-runtime-v1.pack` 和 `converted-models-2026.12.22/qcut-onnx.zip`。首次离线安装请把 Python 3.12 对应平台的完整依赖包放在 `UV_FIND_LINKS` 指向的目录。若已安装，重开无需保留该变量。
- `QCUT_MODEL_OFFLINE=1` 禁止管理器发出下载请求。离线缺失时返回错误。检查发现损坏后再运行安装，可从完整的缓存附件或外盘副本恢复。
- 可将 `QCUT_BEAUTY_RUNTIME_SOURCE` 指向可信的本地运行时源目录，以此代替运行时附件。管理器只从目录复制清单中的 364 项，忽略现有的虚拟环境、可执行宿主和其他文件。骨架包单独校验。
- macOS 上安装 v5.1 后无需设置环境变量。整数初始化和首次刷新在 CPU 上运行，后续浮点刷新使用 ONNX Runtime 的 Core ML 提供方。滤镜列表在读取素材尺寸前加载，因此自动启用需同时安装美颜运行时的 7 种整数模型和滤镜 v5.1 的 10 种补充模型。例如 4:3 横屏需要 176×128，21:9 横屏需要 256×128，两者均来自补充包。缺少可用运行时的 v5.1 卡不再自动调用剪映。
- 自定义运行时或 Python 路径时需同时指定 `QCUT_FILTER_SKIN_BACKEND=independent-coreml` 或 `independent`（CPU，只支持部分卡）。若旧项目存的是剪映蒙版，可显式设置 `QCUT_FILTER_SKIN_BACKEND=jianying-local` 还原，或在新后端下重新应用滤镜。保存的蒙版类型与当前引擎不一致时，预览和导出会拒绝混用。
- 旧配置继续优先。分镜支持 `QCUT_JIANYING_SHOT_SPLIT_ONNX_CONTRACT` 和 `QCUT_JIANYING_SHOT_SPLIT_ONNX_PYTHON`。显式指定 `QCUT_BODY_PHOTO_RUNTIME` 时沿用原包骨架。显式设置 `QCUT_FILTER_SKIN_BACKEND=jianying-local` 时保留原生蒙版。独立滤镜支持 `QCUT_FILTER_V50_ROOT` 和 `QCUT_INDEPENDENT_BEAUTY_PYTHON`，安装 v5.0 不改变其他版本的选择。

## 主进程接口

```ts
import { ensureFeature, ensureModel, listModels } from "./model-manager/manager.js";

const catalog = listModels();
const { root, cached } = await ensureFeature({ feature: "shot-split" });
const { file } = await ensureModel({ id: "onnx-6cb814bb30", offline: true });
```

`ensureFeature({ feature, checkOnly: true })` 只检查当前版本的已安装文件。正常准备过程先校验完整下载附件，再按固定压缩范围解出选中的条目，校验各文件的字节数和 SHA-256 后才发布整个功能包。缓存损坏时保留带有 `.invalid-` 后缀的旧目录，便于排查。机密数据不进入代码仓库、安装包或测试夹具。

## 维护和验证

[美颜运行时附件](../../electron/model-manager/beauty-runtime-pack.ts) 以字节流保存 [运行时清单](../../electron/beauty-lab-runtime-payload.json) 中的文件，按数组顺序拼接，末尾追加 [视频策略](../../electron/beauty-lab/beauty-lab-video-policy.ts)。路径、长度、摘要均由应用提供。新增版本时需在仓库外生成，核验完整附件摘要和每项文件，仅向已核实的私有模型库发布。该附件与 144 份模型登记分开维护。

生成注册表时保留原始 144 项转换目录。脚本还会读取 `filter-scenes-v1.0.0` 目录下的 `SHA256SUMS`、`manifest.json` 和两份独立模型。

添加模型版本时在私有仓库单独发布已经审阅的附件。用本地目录重新生成注册表，核对 ID、公开字段、文件摘要、范围和包版本。ZIP 的压缩范围只对精确的归档字节有效。若改变已启用包的内容，同时调整 [版本目录](../../electron/model-manager/paths.ts) 和相应加载器的允许摘要。

```sh
python3 scripts/model-manager/generate_registry.py \
  --catalog "$QCUT_MODEL_ARCHIVES/../catalog.json" \
  --archives "$QCUT_MODEL_ARCHIVES" > "$TMPDIR/registry-check.json"
cmp "$TMPDIR/registry-check.json" electron/model-manager/registry.json
bun x vitest run --project node electron/__tests__/model-manager-*.test.ts
```

单元测试使用合成字节和临时目录，不需要仓库凭据。集成验证时另用空缓存测试授权安装及离线重开，核对分镜切点、同图同强度的照片美体输出、视频美体的逐帧 RGBA 和跳播恢复、横竖屏滤镜的 RGBA，并检查模式切换和旧环境变量。
