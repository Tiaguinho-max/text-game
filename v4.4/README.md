# 《满大人的铃》V4.4（Seed-Audio 1.5 全量重制声景版）

本目录为基于 [v4.3/](../v4.3/) 迭代的 **V4.4 正式网页发布候选版**，全量接入 Seed-Audio 1.5 重制的 **444 个音频资产**（409 条动态语速对白配音 + 15 首无钢琴室内乐 BGM/结局短曲 + 20 条音效/环境音）。原单文件 [满大人的铃·V4配音版.html](../满大人的铃·V4配音版.html)、`v4.1/`、`v4.2/` 与 `v4.3/` 均完整保留未做改动，且本目录**不含任何 `.wav` 原始母带、开发脚本或 `.env` 密钥**。

## 本地预览

```powershell
python -m http.server 8080 --directory v4.4
# 浏览器打开 http://127.0.0.1:8080/
```

## V4.4 核心更新

1. **全量 Seed-Audio 1.5 配音（409 条 MP3，12.73 MB）**：
   - 15 位主要角色 + 6 组龙套定妆锚点锁定，按情节语境实现 `slow / measured / natural / fast` 动态语速起伏。
   - 全部转码为单声道 `44.1 kHz / 64 kbps` MP3（自动裁剪首尾死静音、5ms 淡入淡出防爆音、-1 dBFS 限幅）。
   - 修复旧版 `voiceFile[400]` 与 `voiceFile[402]` 的文件复用冲突，移除 4 条夹在旁白中的突兀微词/短引语切片（`#621`、`#622`、`#661`、`#188`），并重录修正 3 条错配声线（`#113` 坎迪达 `a`、`#426` / `#430` 狄鑫福 `d`）。
   - 全部重新计算 `voiceGain`（-18 dBFS 有效响度归一化）与 30ms Canvas 口型同步 `rhythm` 包络；`timings` 置空以启用 `.lit-sentence` 整句柔和亮起，大幅精简 `data-audio.js`。
2. **15 首原声 BGM 与结局短曲（14.11 MB）**：
   - 全部转码为立体声 `44.1 kHz / 128 kbps` MP3（150ms 余弦首尾淡变防循环咔哒声，`bgm_03_manor` 追加 `-4 dB @ 130 Hz` 低频收敛）。
   - 包含首页主题曲 `bgm_00_home.mp3`、结局图鉴/名著页背景曲 `bgm_07_archive.mp3`、6 首主线曲（`bgm_01`~`bgm_06a`）、4 首长线后半程曲目（`bgm_02b_suez` / `bgm_04b_luanda` / `bgm_05b_echo` / `bgm_06b_sintra`，覆盖 85 个 `byNode` 节点）及 3 首结局情绪短曲（`end_01_warm` / `end_02_somber` / `end_03_open`）。
3. **20 条音效与环境音（0.49 MB）**：
   - 全部转码为立体声 `44.1 kHz / 96 kbps` MP3（`bell_distant` 追加 `6.5 kHz` 一阶低通柔化远钟泛音）。
   - 包含 4 种铜铃音、3 条棉纸翻页随机轮换（`page_01~03.mp3`）、4 条 UI 交互音效（抉择落笔 / 弹窗开合 / 键盘切换 / 首次解锁火漆印）及 9 条场景环境音（覆盖 24 处 `blockSfx` 剧情触发点）。
4. **字体、场景与引擎精修**：
   - 拆除原 `places.webp`（单格 `482×271`）低清雪碧图，改为 `assets/images/places/place_00..11.webp` **独立 `1600×900` 16:9 懒加载场景架构**（共 `2.03 MB`）：`place_00..07` 与首页 `attic.webp` 已完成 AI 高清油画重绘（去黑边）；`place_08..11`（港口/北京庭院/书房纸鸢/画室）暂用无接缝 LANCZOS 放大版占位，待后续直接同名覆盖即可完成升级。
   - 按 V4.4 全量文案重新子集化 `Manuscript.woff`（`614.3 KB`，2189 字，`0` 缺字）。
   - 新增极简手稿风长段落向下滑动提示 `#scrollCue`；「设置」音效标签更新为「音效（铃声/翻页/环境）」；首次用户交互自动解锁并启动首页主题曲；弹窗切换图鉴/名著页时平滑过渡至 `bgm_07_archive.mp3`，关闭时恢复原曲。

## 目录概览

```
v4.4/
├── index.html
├── README.md
├── css/style.css
├── js/ (data-story.js, data-audio.js, data-stage.js, app.js)
└── assets/
    ├── fonts/ (Manuscript.woff, OFL-LICENSE.txt)
    ├── images/ (attic, cover, engravings, paper-*, places/place_00-11.webp, portraits/, patches/)
    └── audio/
        ├── voices/ (409 MP3, 12.73 MB)
        ├── bgm/    (15 MP3, 14.11 MB)
        └── sfx/    (20 MP3, 0.49 MB)
```
