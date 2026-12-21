# 独立转场第三批实测

2026-12-20，macOS arm64，Apple M4 Pro。新增 42 个固定版本，编辑器和 CLI 按资源 ID 与版本匹配。实测启用 147 / 520 项。关闭本地媒体目录时自检通过 74 项，含一项依赖 Metal 的程序化粒子。另 73 项读取本机转换的图像或视频，运行时均不需要剪映动态库。

## 复现

在源码的 `qcut/` 目录执行。两个输入使用同样的宽高比，示例使用各 2 秒的竖屏视频。

```sh
bun --silent run qcut transition doctor --engine independent --json
bun --silent run qcut transition render --engine independent \
  --preset particle-field --input-a a.mp4 --input-b b.mp4 \
  --width 1080 --height 1920 --fps 30 --duration 2 --output particle.mp4
```

星星变焦、粒子和对折展开等 9 项不需要素材包。另 33 个预设由[序列表](../../electron/native-pipeline/transitions/sequence-recipes.json)登记，在本机共约 152 MiB。只从有权使用的本地素材导入。以下命令只安装第三批的 33 项。另见[第四批](CAMERA-PARTICLES.zh-CN.md)。转换依赖见[素材导入](AE-MEDIA.zh-CN.md#使用)。

```sh
packages="$HOME/Library/Application Support/QCut/PrivateRuntimes/JianyingTransition/current/Packages"
python3 - "$packages" <<'PY'
import json, subprocess, sys
from pathlib import Path
recipes = Path("electron/native-pipeline/transitions/sequence-recipes.json")
batch = json.loads(recipes.read_text())
end = next(i for i, item in enumerate(batch) if item["id"] == "seq-color-pixels")
args = [flag for item in batch[:end+1] for flag in ("--preset", item["id"])]
subprocess.run([sys.executable, "research/independent-transitions/import_ae_media.py",
                "--packages", sys.argv[1], *args], check=True)
PY
bun --silent run qcut transition doctor --engine independent --json
```

重新导入同一个预设需显式使用 `--replace`。自检把失败的可选项单独列入 `unavailablePresets`。检查包含三个进度点，无法发现每张未读取的损坏纹理。

## 合成规则

- [复杂模糊](complex-blur.hpp)使用[随进度变化的光圈和快门参数](ae-aperture.hpp)。先竖向、后横向高斯，缩小后取散景高光，再上采样、曝光和运动采样。每一步保留 RGBA8 量化。极小图像的散景目标截断成零时，输出透明。默认使用 [Metal](complex-blur-metal.mm)，可退回 CPU。
- [程序化粒子](particle-metal.mm)在 Metal 上计算 21 × 21 × 13 个粒子的位置和噪声，再叠加径向拖影。每个切点独立维护合成表面。透明输入重复调用相同进度会累积，重建切点会清空。重放同一组帧才适合做逐帧比较。
- [三维场景](depth-effect.hpp)与[透视投影](perspective.hpp)把像素射线映射到面板，计算遮挡、面朝向和覆盖率。方形翻转另做四点采样。打开纸盒在透明图和硬边上的误差更明显。
- [序列合成](sequence.hpp)按文件名末尾的帧号排序，区分直通和预乘颜色、Alpha 擦除及双纹理遮罩。分段时钟会读取上一张序列的帧号。气泡和打板 II 仅在量化后非零覆盖处翻转背景的行坐标。序列素材随画幅居中裁切。
- 原生目录按名称核对到 42 个资源与版本。扫描的明文草稿没有命中这批 ID。无法据此确认用户工程的切点归属。目录中的「粒子」先前未分类，本轮只验证这一个粒子系统。

## 画面验证

参考端由 QCut 桥接本机剪映引擎。自研宿主直接读取同一对 RGBA 输入。每项有 8 组，分别为横屏纯色和横竖动态网格各 41 帧、透明随机图 21 帧、动态测试图 101 帧、1080×1920 网格 21 帧，另按目录默认时长测 640×360 的 30 fps 与 360×640 的 24 fps。两端使用相同的端点规则。RGB RMSE 以 0–255 为范围，按像素加权。完全一致要求同一个像素三个通道同时一致。

| 组别 | 项数 | 对比帧数 | RGB 完全一致 | RGB RMSE | RGB 最大通道差 | Alpha 最大差 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 复杂模糊 | 4 | 1280 | 99.3329% | 0.04914 | 7 | 2 |
| 粒子 | 1 | 293 | 99.8188% | 0.09158 | 100 | 0 |
| 三维变换 | 4 | 1496 | 98.3908% | 0.40531 | 193 | 36 |
| PNG 序列 | 33 | 10452 | 99.2214% | 0.05655 | 1 | 0 |

- 336 组，13,521 对画面，2,813,451,264 个像素。RGB 完全一致率 99.1515%，RMSE 0.14602。1080×1920 子集 882 帧，RGB 完全一致率 99.2303%，RMSE 0.06705。
- 最差单帧出现在对折展开 640×360 的第 32 帧，RMSE 6.53461。相同输入下，剪映引擎两次输出互比的最差单帧 RMSE 为 6.52025。颜色和相机轨道起点相差约 1 毫秒可以解释这一现象，未直接测得原生时钟。表内保留首轮结果，自研采用确定性时钟。
- 同一个进程连续渲染 42 个切点，在 320×180 和 180×320 各测 1,722 帧，1080×1920 测 882 帧。总计 4,326 帧与单独运行自研宿主逐字节相同。
- 42 个预设都用独立 CLI 导出 180×320、30 fps、120 帧的 MP4，转场窗口为 30 帧。逐项检查独立后端、流式标识、分辨率、帧率和完整解码。「矩形分割」与大文件归档并行时触发一次 75 秒外层测试超时，单项重试成功。
- 下表另测四项 1080p 成片与原生参考。未逐项操作完整 Electron 编辑器，未采集剪映 App 工程导出。粒子和三维边缘存在局部大偏差。

## 1080p 竖屏速度

30 fps，在相同输入上交替测两端各三次，取中位数，单位为秒。原始帧计入进程启动与 60 帧 RGBA 读写。完整 CLI 计入解码、转场、合成与 MP4 编码，4 秒共 120 帧，SSIM 仅比较转场窗口第 30 至 89 帧。两种测试均已准备素材和渲染器，不含导入或首次编译时间。

| 效果 | 桥接原始帧 | 自研原始帧 | 速度倍率 | 桥接导出 | 自研导出 | 速度倍率 | 转场 SSIM |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 星星变焦 | 3.861 | 0.839 | 4.60× | 6.297 | 2.350 | 2.68× | 0.998002 |
| 粒子 | 3.803 | 0.640 | 5.95× | 6.058 | 2.188 | 2.77× | 0.996410 |
| 对折展开 | 3.606 | 0.415 | 8.69× | 5.822 | 2.452 | 2.37× | 0.997938 |
| 爆米花 | 3.733 | 0.545 | 6.85× | 6.434 | 2.168 | 2.97× | 0.996639 |

桥接启动占用一部分时间。速度仅适用于上述输入和切点长度。测速的解码输入与网格不同，对折展开在这组原始帧中最大通道差达 244，主要差异出现在少数边缘像素。不要把平均数外推为所有项目实时播放或逐像素等价的保证。

## 预设与误差

| 名称 | CLI ID | 对比帧数 | RGB RMSE | 最差帧 RMSE | RGB 最大通道差 |
| --- | --- | ---: | ---: | ---: | ---: |
| 星星变焦 | `star-zoom` | 320 | 0.0501 | 0.1998 | 2 |
| 发光变焦 | `glow-zoom` | 320 | 0.0356 | 0.3492 | 4 |
| 方形模糊 II | `square-blur-ii` | 320 | 0.0388 | 0.2984 | 5 |
| 竖向拉伸 | `vertical-stretch` | 320 | 0.0661 | 0.3756 | 7 |
| 粒子 | `particle-field` | 293 | 0.0916 | 0.6123 | 100 |
| 对折展开 | `book-unfold` | 374 | 0.7371 | 6.5346 | 192 |
| 翻转推近 | `card-push` | 374 | 0.1107 | 1.3406 | 193 |
| 方形翻转 | `square-tumble` | 374 | 0.0741 | 0.3884 | 52 |
| 打开纸盒 | `box-open` | 374 | 0.3098 | 2.5110 | 185 |
| 冲鸭 | `seq-duck-rush` | 293 | 0.0269 | 0.0834 | 1 |
| 打板转场 I | `seq-slate-in` | 482 | 0.0519 | 0.1441 | 1 |
| 打板转场 II | `seq-slate-out` | 482 | 0.0493 | 0.1956 | 1 |
| 弹幕转场 | `seq-danmaku` | 482 | 0.0598 | 0.1466 | 1 |
| 气泡转场 | `seq-bubbles` | 482 | 0.0750 | 0.1436 | 1 |
| 爆米花 | `seq-popcorn` | 293 | 0.0639 | 0.1167 | 1 |
| 超赞 | `seq-thumbs-up` | 293 | 0.1079 | 0.1571 | 1 |
| 开心 | `seq-happiness` | 293 | 0.0872 | 0.1533 | 1 |
| 闹钟 | `seq-alarm` | 293 | 0.0431 | 0.0662 | 1 |
| 摄像机 | `seq-camera` | 293 | 0.0369 | 0.0571 | 1 |
| 生气 | `seq-angry` | 293 | 0.0665 | 0.1278 | 1 |
| 喜欢 | `seq-like` | 293 | 0.0887 | 0.1403 | 1 |
| 小恶魔 | `seq-little-devil` | 320 | 0.0748 | 0.1304 | 1 |
| 小喇叭 | `seq-trumpet` | 293 | 0.0638 | 0.0961 | 1 |
| 炸弹 | `seq-bomb` | 293 | 0.0430 | 0.0582 | 1 |
| 白色墨花 | `seq-white-ink` | 293 | 0.0517 | 0.0988 | 1 |
| 波点向右 | `seq-dots-right` | 293 | 0.0412 | 0.0773 | 1 |
| 动漫漩涡 | `seq-toon-swirl` | 293 | 0.0368 | 0.0688 | 1 |
| 动漫火焰 | `seq-toon-fire` | 293 | 0.0522 | 0.1218 | 1 |
| 动漫闪电 | `seq-toon-bolt` | 293 | 0.0345 | 0.0895 | 1 |
| 动漫云朵 | `seq-toon-clouds` | 293 | 0.0223 | 0.0487 | 1 |
| 箭头向右 | `seq-arrow-right` | 293 | 0.0532 | 0.0990 | 1 |
| 矩形分割 | `seq-rectangle-split` | 293 | 0.0506 | 0.1017 | 1 |
| 蓝色线条 | `seq-blue-lines` | 293 | 0.0642 | 0.1022 | 1 |
| 水波卷动 | `seq-wave-roll` | 293 | 0.0376 | 0.0693 | 1 |
| 水波向右 | `seq-wave-right` | 293 | 0.0348 | 0.0735 | 1 |
| 水波向左 | `seq-wave-left` | 293 | 0.0466 | 0.0874 | 1 |
| 向下流动 | `seq-flow-down` | 293 | 0.0376 | 0.0766 | 1 |
| 向右流动 | `seq-flow-right` | 293 | 0.0335 | 0.0597 | 1 |
| 中心旋转 | `seq-center-spin` | 293 | 0.0506 | 0.0861 | 1 |
| 画笔擦除 | `seq-brush-sweep` | 293 | 0.0093 | 0.0275 | 1 |
| 云朵 | `seq-clouds` | 293 | 0.0365 | 0.0653 | 1 |
| 彩色像素 | `seq-color-pixels` | 293 | 0.0885 | 0.2358 | 1 |

## 本地回归

```sh
python3 -B -m unittest discover -s research/independent-transitions -v
node_modules/.bin/vitest run electron/__tests__/independent-transition-media.test.ts \
  electron/__tests__/independent-transition-catalog.test.ts
```
