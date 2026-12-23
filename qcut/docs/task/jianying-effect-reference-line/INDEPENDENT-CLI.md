# 独立视频特效 CLI

`effect-lab render-independent` 通过 FFmpeg、TypeScript 和本地素材在 CPU 上流式处理视频。它不请求原生桥、不启动剪映、不下载模型。原有 `effect-lab render` 和编辑器保留原生参照路径。

## 运行

在 QCut 仓库的 `qcut/` 目录安装项目依赖后执行以下命令。已包含这些命令的 CLI 安装版可把 `bun run qcut` 换成 `qcut`。

```sh
bun run qcut effect-lab list-independent --supported-only --json
bun run qcut effect-lab render-independent --input input.mp4 --output mosaic.mp4 \
  --effect 马赛克 --fps 24 --duration 4 --adjust effects_adjust_blur=0.25 --json
bun run qcut effect-lab render-independent --input input.mp4 --output open.mp4 \
  --effect 渐显开幕 --fps 24 --start-time 0.5 --duration 2.75 \
  --adjust effects_adjust_speed=0.75 --json
```

支持按名称、QCut ID、特效 ID、资源 ID 或素材版本标识选择。独立路径只接受登记的版本。缺少本机资源时，先检查完整列表中的 `installed` 和 `supported`。未匹配的效果会返回错误。没有自动切换到原生的流程。

| 特效 | 调节项 | 默认行为 | 运行资源 |
| --- | --- | --- | --- |
| 镜像 | 无 | 水平翻转 | 内置 |
| 电影感画幅 | `effects_adjust_range` | 0.5，按宽高比决定上下黑边 | 内置 |
| 马赛克 | `effects_adjust_blur` | 0.5，短边 15 格。设为 0 时仍有 25 格 | 内置 |
| 渐显开幕 | `effects_adjust_speed` | 从黑场恢复，带空间遮罩和双向模糊 | 内置 |
| 渐隐闭幕 | `effects_adjust_speed` | 从原画进入黑场，带空间遮罩和双向模糊 | 内置 |
| 白色渐显 | `effects_adjust_speed` | 从黑场过渡到白场，再恢复原画 | 内置 |
| 暗角 | `effects_adjust_texture` | 1.0，按画幅选取本地蒙版 | 需要 QCut 已缓存且校验通过的 PNG |

调节值在 0 到 1 之间。渐变速度未提交时为 1 倍，显式提交 0.33 时为 0.995 倍。特效内时钟从生效的第一帧重新计时，持续时间控制生效区间。默认时长为 3 秒，默认输出为 30 fps。起点和持续帧数分别四舍五入，窗口超出片尾时截断，零帧或起点超出视频时拒绝输出。上例第二个视频在第 12 到 77 帧生效，帧编号从 0 开始。

输出为 H.264、BT.709、YUV 4:2:0 的 MP4。读取旋转元数据后计算画面尺寸，并将所有音轨复制到输出。源音频须与 MP4 兼容，浮点 PCM 等编码应先转成 AAC。目标已存在时须指定 `--force`。输出先写到同目录下的临时文件，失败或中断时保留原文件。

## 原生复核

在具备受支持原生环境的 Mac 上，用相同输入和参数将子命令换为 `render`，输出到另一个文件。使用 `effect-lab doctor --json` 检查原生桥。私有运行时、模型、参考画面和缓存素材均保留在本机。

原生桥的滑杆通过扁平数字 JSON 传给特效段，旧桥仍可读取键值列表。在已核验版本上，Swing 使用自己的 Metal 队列。每次成功 seek 后要等待对应队列完成写入，再读回纹理。只等待读回设备仍可能拿到原图。马赛克与白色渐显的对照试验中，写入端同步的 20 轮共 1,920 帧与原生基准一致。移除该调用后，10 轮 960 帧有 3 帧不一致。

## 验收范围

2026-12-23 在 Apple Silicon 上以实拍照片、854×480 舞台视频和 1080×1920 竖屏片段验证，记录的误差按每通道 0–255 计算。

- 编码前，镜像、画幅、马赛克和暗角共 1,728 帧与固定原生参考逐字节一致。三款渐变共 1,239 帧，1,027 帧完全一致，RGB 最大通道差 2，alpha 全部相同。
- 通过两条 CLI 导出带 AAC 的四秒片段，七款各 96 帧。镜像、画幅、马赛克、暗角和白色渐显的成片解码逐帧一致。渐显开幕和渐隐闭幕的解码 RGB 平均绝对误差分别约 0.67 和 0.96。压缩会放大局部误差。
- 20 项 CLI 检查覆盖静音、双轨 AAC、旋转、时长取整、取消、同源文件别名和并发创建输出等。命令成功时检查 `inputFrames`、`effectFrames`、`outputFrames`，并核对音轨数据。
- 独立马赛克的合成梯度测试在 853×479、0.5 时仍有一列网格差异。视频导出会使用偶数尺寸。透明素材、其他原生版本和 Windows、Linux 的实拍逐像素一致性仍需单独验证。

```sh
bunx vitest run electron/__tests__/qcut-independent-effect*.test.ts \
  electron/__tests__/jianying-effect-*.test.ts \
  electron/native-pipeline/cli/__tests__/cli-handlers-effect-lab.test.ts
```
