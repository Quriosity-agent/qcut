# QCut 本地模型

在桌面菜单打开 **本地模型 → 安装全部缺失模型**。一次安装下表中的三个功能包。也可以单独选择一个功能。安装会先校验缓存，只有缺少可用本地副本时才联系私有模型仓库。检查本地模型只读已安装文件，可以断网使用。

| 功能 | 安装内容 | 在编辑器中使用 |
| --- | --- | --- |
| 智能分镜 | 七帧 ONNX 和配套的 `contract.json` | 选择 ONNX 引擎，使用已有的 FFmpeg 和支持 NumPy、ONNX Runtime 的 Python |
| 照片与视频美体 | 25 个粗定位和 1 个精定位 ONNX，两个入口共用 | 照片美体选择独立 V3 运行包，仍需 Python、人脸资源和 PP-HumanSeg。视频在独立美颜时间线使用默认 CPU 跟踪，仍需完整运行时和视频跟踪策略 |
| 滤镜肤区蒙版 v5.0 | 横竖屏两个 ONNX | 重新打开滤镜列表。支持的双 LUT 滤镜使用托管蒙版，仍需滤镜素材包、独立 Python 环境和渲染引擎 |

**下载授权** 使用 GitHub CLI 登录有权读取私有模型仓库的账号。首次使用可以执行 `gh auth login --hostname github.com`。下载由主进程调用本机的 `gh`，校验私有仓库身份、读取权限、发布标签、附件大小和摘要。客户端不附带共享凭据。分镜、美体和滤镜的推理子进程会过滤 GitHub 令牌环境变量。撤销读取权限会影响后续下载，已经下载的文件仍可离线使用。

首次联网安装全部三个功能包会下载约 225 MB 的私有附件，安装后连同附件缓存约占 290 MB。分镜和美体共用同一份 ONNX 压缩包。若从外盘既有备份安装，只需另存约 64 MB 的可运行文件。安装不包含其他 PT 或 PT2 压缩包。

## 命令行

在 QCut 源码的 `qcut/` 目录执行。输出为 JSON，任何请求失败时退出码非零。

```sh
bun scripts/model-manager/cli.ts list
bun scripts/model-manager/cli.ts prepare all
bun scripts/model-manager/cli.ts check all
bun scripts/model-manager/cli.ts prepare shot-split --offline
bun scripts/model-manager/cli.ts get onnx-6cb814bb30 --offline
```

`prepare` 和 `check` 接受 `all`、`shot-split`、`body-photo` 或 `filter-v50`。`get` 按 ID 取单个文件，调用方自行处理相关契约、模型加载器与输入预处理。需要在编辑器里使用时选 `prepare`。

[注册表](../../electron/model-manager/registry.json) 登记 94 份 ONNX、39 份 PT、11 份 PT2。共 144 份文件，包含尺寸和历史版本。状态为 `experimental` 的条目仅供研究。能取到文件不代表已接入编辑器或达到原生精度。历史 PT 仍依赖各自兼容的加载器。

## 照片与视频共用骨架

用桌面菜单 **本地模型 → 安装照片与视频美体** 或 `bun scripts/model-manager/cli.ts prepare body-photo`。保留 `body-photo` 这个包名，已安装的 26 份文件可以直接复用。视频渲染只检查本地缓存，不会触发下载。

- 独立美颜时间线的预览与导出在下一次请求时识别已安装的包。未安装时沿用原 CPU 模型。安装后使用文件版 ONNX，分别保存两种路径的画面缓存和跟踪检查点。切换后若所需历史缺失，按视频引擎返回的起始帧回放。
- 显式设置 `QCUT_BODY_SKELETON_BACKEND=numpy` 或 `onnx-exact` 继续使用原 CPU 实现。选择 `swing-coreml-v1` 时保留原有 CoreML 资源、回退模型和时序。模型管理器不会下载这些资源。
- 独立美颜运行时仍会校验原有文件，包括 `research/body-skeleton-v1.npz`。视频跟踪还要单独提供匹配的 `research/body-face-video-policy-v1.json`。只有骨架包无法启用完整引擎。视频进程要求 ONNX Runtime 1.22.1。
- 已安装的包缺文件或校验失败时，重新执行安装以修复。模型目录只提供数据，加载器和规格表来自应用随附的照片美体代码。更改这两个文件时也要更新 `body_video_models.py` 中的来源摘要及独立美颜源码与运行时清单。

## 外盘和离线安装

把缓存和现有私有备份放在 Git 工作区以外的不同目录。下面的变量要在启动 QCut 或运行命令前设置。通过 Dock 启动的程序通常不会继承终端环境变量。

```sh
export QCUT_MODEL_CACHE="/path/to/external/qcut-model-cache"
export QCUT_MODEL_ARCHIVES="/path/to/private/guide/archives"
export QCUT_MODEL_OFFLINE=1
bun scripts/model-manager/cli.ts prepare all --offline
bun scripts/model-manager/cli.ts check all
```

- `QCUT_MODEL_CACHE` 必须是 Git 工作区以外的绝对路径。安装前会检查实际路径以及上级目录，包括符号链接指向的工作区。macOS 默认在用户主目录下的 `Library/Application Support/QCut/PrivateRuntimes/Models`。功能包按功能和版本分目录，已下载的附件按摘要复用。
- 可选的 `QCUT_MODEL_ARCHIVES` 指向已下载的根目录，保留每个 Release 标签的子目录及附件原名。管理器只读该目录。只有私有附件时也能断网首次安装。
- `QCUT_MODEL_OFFLINE=1` 禁止管理器发出下载请求。离线缺失时返回错误。检查发现损坏后再运行安装，可从完整的缓存附件或外盘副本恢复。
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

添加版本时在私有仓库单独发布已经审阅的附件。用本地目录重新生成注册表，核对 ID、公开字段、文件摘要、范围和包版本。ZIP 的压缩范围只对精确的归档字节有效。若改变已启用包的内容，同时调整 [版本目录](../../electron/model-manager/paths.ts) 和相应加载器的允许摘要。

```sh
python3 scripts/model-manager/generate_registry.py \
  --catalog "$QCUT_MODEL_ARCHIVES/../catalog.json" \
  --archives "$QCUT_MODEL_ARCHIVES" > "$TMPDIR/registry-check.json"
cmp "$TMPDIR/registry-check.json" electron/model-manager/registry.json
bun x vitest run --project node electron/__tests__/model-manager-*.test.ts
```

单元测试使用合成字节和临时目录，不需要仓库凭据。集成验证时另用空缓存测试授权安装及离线重开，核对分镜切点、同图同强度的照片美体输出、视频美体的逐帧 RGBA 和跳播恢复、横竖屏滤镜的 RGBA，并检查模式切换和旧环境变量。
