# v5.0 肤色网络与十一款独立双 LUT 滤镜

2026-12-22，macOS arm64，Apple M4 Pro。本文补充[前一轮的分类器与时序记录](independent-filter-soft-light-2026-12-22.zh.md)。原生参考为同机低层滤镜桥。未验证剪映桌面的项目导出、色彩管理或编码链。

## 追加复测 · 青提

资源 `7131290518838938887`、版本 `cb96f2309e92262fe45572831ed0a596` 在[此前的测试](hybrid-dual-3dl-batch3-2026-09-06.zh.md)中灰图 RGB 平均绝对误差为 0.25349418，超过 0.25。当前 Metal 插值顺序与独立 v5.0 组合通过同一门槛。未修改颜色或阈值，未单独归因历史误差。

包声明人脸节点，输出使用两张 3DL 和肤色蒙版。重新采集的 854×480 中灰参考与此前保存的参考逐字节一致。舞台视频中，青提与 90s 的原生蒙版在连续 96 帧上相同。该结果只支持接入这个具体版本，不能外推到需要嘴唇或面部分区蒙版的效果。

| 输入 | 独立输出与本机低层桥的编码前比较 |
| --- | --- |
| 中灰、人像 | 中灰完全一致。人像只有一个 RGB 通道值相差 1。两张蒙版都逐字节一致 |
| 人像强度 0、25、50、75、100 | 原生事件逐档触发。前四档完全一致，100 与上述人像相同。强度 0 保留原图 |
| 854×480 舞台视频，24 fps，4 秒 | 96/96 帧通过，2 帧完全一致。峰值 1，最差帧平均绝对误差 0.000167 以内。蒙版 75 帧完全一致，另 21 帧共 185 字节相差 1，阈值 128 时每帧 IoU 均为 1 |
| 另两段连续视频 | 854×480 和 1080×1920 各 10 帧，峰值 1，最差帧平均绝对误差均小于 0.000011 |

本次文件式原生桥首次取帧超时。重新使用同一原生库、连续内存输入和预热进程获取参考。这里没有验收冷启动。独立会话只使用去掉原生模型的资源包和本地 ONNX，舞台视频除首帧后耗时中位约 61 ms。CLI 独立导出并解码得到 96 帧，编码后未做逐像素等价声明。

以相同的 888 项目录、独立 Core ML 选项及本地 v5.0 复查，858 项可选。剩余 30 项为双 LUT 11、人脸 AI 10、着色器 6、人脸分区 LUT 3。下方保留首批十款数据。

## 首批十款的验证范围

90s、2077、蓝都、旷野蓝、砂金、酚蓝、焰色、粉白、GR蓝、人生之事共用同一版肤色网络。只有 [3DL 配置表](../../../electron/qcut-independent-filter/graph-profiles-dual-batch3-3dl.ts)中明确指定 `skinModel` 的资源和版本能选择 `qcut-v50-skin-v1`。好莱坞I 也用 360×640 缩放，但没有同一个模型键，保留原路径。

- 历史版本与两份旧备份清单里能找到 v5.0 原始包和 v5.1 的 17 种整数规格。此前分类器复测需要原生中间结果。没有找到可复用的完整独立 v5.0。
- 复用整数图导出、输入采样、CPU 会话验证、光流历史和双 LUT Metal 渲染。对 92 个卷积阶段施加合成输入，检查量化和饱和范围，三处补测高幅输入。另对 60 个拼接和相加操作做隔离测试。恒定输出通道的实测覆盖有限，不能据此推定任意输入都等价。
- 运行时从 RGBA 生成底向上的有符号 BGR。两个本地 ONNX 规格分别为 224×128 和 128×224。推理前核验 SHA-256、形状、输入输出和 CPU 执行后端。v5.0 序列只更新整数结果，不会切换 v5.1 浮点模型。没有验证的形状、版本、模型和算法配置会报错或从目录排除。
- 只含这十个包的独立目录缺少 SDK 数据库和常规 LUT 索引。已补充本地扫描，只接受通过图配置、纹理哈希、缩放和模型键校验的缺失项。保留已有目录对同一资源的版本选择和不可用状态。
- 以本机 888 个缓存条目审计，Core ML 选项加上本地 v5.0 后，可独立选择的目录项从 847 增至 857。其余 31 项为双 LUT 11、人脸 AI 11、着色器 6、人脸分区 LUT 3。目录数量不代表这些条目都已逐帧验收。

## 实测

| 检查 | 输入 | 观测结果 |
| --- | --- | --- |
| 整网 | 横屏正序、逆序、1080×1920 竖屏各 10 帧，各有 8 次刷新 | 24 次刷新在 `proj3.0`、`up3`、`add3`、`classifier`、`up4` 全部整数一致。688,128 个 alpha 字节一致。浮点概率最大绝对差 8.35×10⁻⁷ 以内 |
| 跨帧蒙版 | 上述三组序列 | 依次有 3、33、0 个字节差 1。重放原生新鲜蒙版时也有相同误差，未对光流加经验偏置 |
| 人像 | 1 张真实照片，854×480，强度 100 | 十款全部通过，6 款逐像素一致，其余最大差 1 |
| 舞台视频 | 1 段连续 4 秒，854×480，24 fps，同一片段逐款渲染 | 960 帧均通过，114 帧逐像素一致。最大 RGB 差 1，最差帧平均绝对误差小于 0.000443。96 张蒙版有 75 张逐字节相同，其余最大差 1 |
| 正式会话 | 不传入外部蒙版，不提供 v5.1 模型 | 970 个输出哈希均匹配上述独立结果，逐帧报告 v5.0。视频去掉各会话首帧后，单帧耗时中位约 63 ms |
| CLI 恢复 | 只提供本地 ONNX 与十个不含原生模型的 3DL 资源包，停用应用包和用户缓存 | 找到十款。90s 输出 4 秒、24 fps、96 帧，逐帧解码通过 |

RGB 在编码前按 8 位通道比较。准入线为 alpha 相等、最大 RGB 差不超过 4、平均绝对误差不超过 0.25。录制视频只用于目检。两段对比片均在浏览器播放，检查了交叉手臂遮挡、多人远景与追光。播放掉帧计数不反映滤镜实时计算能力。

## 首帧与异步切换

蓝都首轮原生参考在前 28 帧只返回输入。原始失败留档。重新取得完整参考后才做上表比较。在原生桥设置效果后、第一帧前，单独测量等待资源就绪与固定预热的耗时。十款各取新进程首四帧，旧预热和新等待路径各有 40/40 份 RGB 与蒙版匹配。四帧总耗时中位从 1.829 秒降到 0.657 秒，含进程启停。这个提速仅适用于本机原生参考采集。蓝都 1 微秒预算超时会退出，不会报告就绪。

v5.1 的异步模型切换是另一件事。启用 `QCUT_FILTER_COREML_STARTUP=live` 时，先完成首次整数预测，再异步准备浮点模型。等待预算取自原生桥的预热间隔，提前完成就结束等待。模型只在后续真实预测时确认就绪。正常预热下，徕卡I 从 8/10 到 10/10，峰值从 7 降至 1。怦然心动 96/96 通过，峰值从 2 降至 1。不同进程的自然就绪时刻仍会错开。原生在第 16 帧确认就绪的对照只有 82/96 通过，峰值 18。原生全程未就绪时徕卡I 为 3/10，怦然心动为 13/96。默认离线切换规则保持不变。

## 本地复验

默认蒙版后端仍为 `jianying-local`。选 `independent` 或 `independent-coreml` 并设置 `QCUT_FILTER_V50_ROOT` 才会启用这一批。两个模型、原生程序、观测数据和真实素材均不入库。独立运行仍需 Python 依赖、已验证的本地模型和对应滤镜包中的图配置与 LUT 素材。

本轮归档在 Elements2 的 `QCut-Backups/filter-v50-20261222/`，入口是 `README.zh.md`。以 QCut 工作目录为起点，`$BACKUP` 为本地备份，`$PY` 为独立环境的 Python，`$OUT` 为本地输出目录。

```sh
export QCUT_FILTER_SKIN_BACKEND=independent
export QCUT_FILTER_V50_ROOT="$BACKUP/models"
export QCUT_INDEPENDENT_BEAUTY_PYTHON="$PY"
export QCUT_JIANYING_DISABLE_APP_BUNDLE=1 QCUT_JIANYING_DISABLE_USER_CACHE=1
export QCUT_JIANYING_FILTER_CACHE_ROOT="$BACKUP/packages/Cache"
export QCUT_JIANYING_FILTER_PACKAGE_ROOT="$BACKUP/packages/Cache/artistEffect"
bun electron/native-pipeline/cli/cli.ts filter-lab catalog-independent --json
bun electron/native-pipeline/cli/cli.ts filter-lab render-independent \
  --resource-id 7131366613823114503 --filter-version 42ff7a6990435a93678c23a24fbd147d \
  -i "$BACKUP/tests/dance.mkv" --filter-intensity 100 --output "$OUT/90s.mp4" --json
```

使用 `probe_filter_v50.py --capture-inputs` 时额外保留本地有符号输入。末尾需要另一次触发推理的哨兵帧，用于读回上次结果，不计为样本。核验器只将有符号 BGR 作为推理输入，参考张量仅用于对照。对原生模型加载可在 `probe-filter-skin-readiness.py` 使用 `--warmups 0 --interval-ms 0 --resource-timeout-us 2000000`。用 `verify_filter_skin_live.py` 重测独立进程自然启动时，不注入原生就绪事件。

```sh
D=docs/task/jianying-filter-runtime-research/probes
"$PY" -B "$D/verify_filter_v50_network.py" --root "$QCUT_FILTER_V50_ROOT" \
  --folder "$OUT/motion" --refreshes 8
"$PY" -B -m unittest discover -s "$D" -p 'test*filter*.py'
"$PY" -B -m unittest discover -s research/independent-beauty/research/tests -p 'test_filter_skin*.py'
```
