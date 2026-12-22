# 俱乐部与热气腾腾的独立渲染和实测

2026-12-22，macOS arm64。接续[青提与 v5.0 肤色网络](independent-filter-v50-2026-12-22.zh.md)。以下数据来自两张特定版本的卡，原生基准分别是同机低层效果桥和 Swing。独立运行只读取已校验的本地资源包，以 QCut Metal 计算，不启用剪映引擎或肤色模型。参考采集仍依赖本地原生环境。

## 结果与边界

以同一批 888 个缓存条目、独立 Core ML 设置和已安装的 v5.0 模型审计，独立目录从 858 项增到 860 项，其中 859 项走 Metal，另有 1 项走 CPU。余下 28 项包括双 LUT 10、人脸 AI 10、着色器 5、人脸分区 LUT 3。目录统计反映可选路径，不能推断所有滤镜的视觉一致性。两款在目录中仍标记为 `unverified`。

比较编码前 RGBA8。逐帧要求 alpha 逐字节相同、RGB 峰值差不超过 4，且所有 RGB 通道的平均绝对误差不超过 0.25。下表平均误差取最差一帧，数值向上取整。预览和导出另按原始 RGBA 哈希相等检验。

| 检查 | 俱乐部 | 热气腾腾 |
| --- | --- | --- |
| 854×480 人像，0、25、50、75、100% | 全部通过，峰值 2，最差均差 ≤ 0.073373 | 全部通过，峰值 1，最差均差 ≤ 0.000025 |
| 同一段 4 秒舞台视频，24 fps，100% | 96/96 通过，峰值 2，最差均差 ≤ 0.132344 | 96/96 通过，峰值 2，最差均差 ≤ 0.005625 |
| 1080×1920 竖屏 | 包默认 80%，连续 10 帧，峰值 2，最差均差 ≤ 0.084786 | 100%，选取 5 帧跳播，峰值 1，最差均差 ≤ 0.006889 |
| 预览函数与 CLI 导出帧渲染器 | 101/101 份哈希相同 | 101/101 份哈希相同 |
| 舞台独立会话单帧耗时中位数，去掉首帧 | 1.882 ms | 4.361 ms |
| CLI 完整 MP4 导出，计时取命令报告 | 2.447 s | 2.424 s |

- 预览调用 `renderJianyingLocalEffectPreview`，通过进程内接口连接实际的独立提供方。CLI 使用 `createFilterLabNativeFrameRenderer`。两者均从控制文件及素材重新创建渲染会话，连续播放 96 帧后跳到零基帧 0、71、72、95、5，并与独立会话输出再做一次三方校验。此测试未启动 Electron 窗口、预加载 IPC 或完整编辑器时间线。
- 两段 CLI MP4 均解码为 854×480、24 fps、96 帧。解码相对编码前独立结果的 RGB 均差分别为 3.2931 和 2.7843，包含编码和颜色转换影响。舞台视频两款各有 96 帧通过原生误差门槛，两款都没有整帧与原生逐字节相同。原素材无音轨。
- 热气腾腾参考使用 Swing，去掉首帧后耗时中位数 98.271 ms。两条路径的宿主、数据传递方式和执行时机不同，以上是会话测量。俱乐部低层桥为批量内存输入，未测可比的单帧原生耗时。

## 俱乐部

资源 `7239235794744003851`，版本 `00287143258a0513b431070bd20ac371`。两张 64 级图集相同，强度相同，混合时蒙版权重抵消。运行时校验两张图集、800×800 纸纹和控制文件。长边决定纸纹缩放，短边居中裁切，纵坐标翻转。纸纹不透明度为整体强度的 40%。先调色再柔光，不能将最终画面与原图直接线性插值来代替调参。

短预热时，人像多档非零强度曾返回原图。留存失败记录，用更长预热重新采集并排除透传，零强度在重新预热后也保留原图。另测中灰，峰值 2，均差 ≤ 0.154148。该实验未验收原生冷启动。

## 热气腾腾

资源 `7463372376038755603`，版本 `7512302ec39fcf1c3fe8eb3d88015094`。校验两份滤镜纹理和 89 张有序 PNG，保留压缩数据，每个会话只复用一张解码画布。按输入时间选择烟雾图，跳回时无需依赖上一帧。零强度旁路不发送动态纹理。

1. [时钟](../../../electron/qcut-independent-filter/steam-sequence.ts)按包的合成周期扣除 10 微秒后循环，求解等轴三次曲线，二分区间小于 0.001 后取中点回代，再加半帧取整。横屏 65 次时序请求中，直接按 30 fps 四舍五入有 13 次选错。2.95020 秒取 88，2.95023 秒回到 0。3600 秒只测了时间戳跳播。
2. 以短边为边长，左上原点的中心为画幅的 (0.5, 0.3)。采样前预乘，超出贴图范围透明。强度同时控制 LUT 和烟雾。[Metal 混合](../../../electron/qcut-independent-filter/dual.metal)保留普通混合和滤色之间的 8 位写回，最后按 alpha 叠回原图。烟雾采样写回的半值向上取整。
3. 额外测试横屏正倒序 20 次、固定画面 16 次、分数时间 29 次，及两档旧样本 10 + 3 帧，均通过。正反序回放相同输入时哈希相同。854×480 的半透明灰图、两档半透明彩色和透明度渐变共四组，alpha 全部相同，RGB 峰值 1。完整预览和导出适配器沿用原有保留源 alpha 的规则，四组透明图比较的是底层会话。

## 本地复验

以下命令从 QCut 工程目录执行。准备本地缓存 `$CACHE/artistEffect/<资源 ID>/<版本>/` 和四秒无音轨视频 `$INPUT`，输出目录为 `$OUT`。找不到版本或校验失败时应当拒绝渲染。资源和模型不随代码分发。

```sh
export QCUT_JIANYING_DISABLE_APP_BUNDLE=1 QCUT_JIANYING_DISABLE_USER_CACHE=1
export QCUT_JIANYING_FILTER_CACHE_ROOT="$CACHE"
export QCUT_JIANYING_FILTER_PACKAGE_ROOT="$CACHE/artistEffect"
unset QCUT_FILTER_SKIN_BACKEND QCUT_FILTER_V50_ROOT
CLI=electron/native-pipeline/cli/cli.ts
bun "$CLI" filter-lab catalog-independent --json
bun "$CLI" filter-lab render-independent --resource-id 7239235794744003851 \
  --filter-version 00287143258a0513b431070bd20ac371 --filter-intensity 100 \
  -i "$INPUT" --output "$OUT/club.mp4" --json
bun "$CLI" filter-lab render-independent --resource-id 7463372376038755603 \
  --filter-version 7512302ec39fcf1c3fe8eb3d88015094 --filter-intensity 100 \
  -i "$INPUT" --output "$OUT/steam.mp4" --json
QCUT_INDEPENDENT_METAL_TEST=1 node_modules/.bin/vitest run --no-cache \
  electron/__tests__/qcut-independent-graph-native.test.ts \
  electron/__tests__/qcut-independent-invariant.test.ts \
  electron/__tests__/qcut-independent-steam.test.ts
```

Elements2 的本地对照在 `QCut-Swarm-Cursors/filter-lab-20261222/films-476b/compare/`，四格视频为 `club-dance-100.mp4`、`steam-dance.mp4`。原始参考和逐帧数据保留在外盘。相关探针还发现 FXN 与森山的颗粒都能随时间复现，但只有森山在该测试里同时改变 alpha。这两款没有在本轮开放。
