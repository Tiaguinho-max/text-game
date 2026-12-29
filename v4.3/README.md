# 《满大人的铃》V4.3（P1 工程升级 + Seed-Audio 1.5 管线就绪版）

本目录为基于 [v4.2/](../v4.2/) 迭代的 **V4.3 网页版**，原单文件 [满大人的铃·V4配音版.html](../满大人的铃·V4配音版.html)、`v4.1/` 与 `v4.2/` 均完整保留未做改动。

## 本地预览

```powershell
python -m http.server 8080 --directory v4.3
# 浏览器打开 http://127.0.0.1:8080/
```

## V4.3 新增优化（P1 阶段一）

1. **Web Audio 三级 `GainNode` 混音器与显式音频配置**：
   - 使用 `masterGain × duckGain × fadeGain` 替代 `bg.cloneNode()` 与双 RAF 抢写音量，消除切曲爆音；`file://` 或解码失败时自动回退至双 `<audio>` 交替淡变。
   - 配音起播时平滑下压 `-9 dB`（`0.3s` 下压 / `0.6s` 缓回）。
   - 在 [data-audio.js](js/data-audio.js) 新增 `AUDIO_CONFIG`（显式 `bgm` / `home` / `byNode` / 37 结局 `endingTone` / `endingSting` / `sfx` / `blockSfx`），修正《第二声钟》《八年零一天》《脸朝墙》等沉重结局的尾声情绪。
   - 默认配音倍速由硬编码 `1.1x` 改为自然 **`1.0x`**，并在「设置」新增 **`配音语速`** 滑块（`0.8x–1.3x`）。
   - `timings[clip.i]` 缺失时自动平滑降级为 **整句柔和亮起（`.lit-sentence`）**。
2. **舞台演出与交互体验修复**：
   - 优化 `pose()` 温和情绪回退顺序，避免柔和/平静语气错误落到 `angry` / `shock`。
   - 激活 `cue.temp` 临时说话人高亮（7 处戏剧节点）；补齐 `speakerByClip['423'] = 'p'`（神父）。
   - 用手稿风内置弹窗 `#promptDialog` **彻底替换全部 6 处原生 `alert()` / `confirm()`**；游戏内按 `Esc` 改为温和确认返回首页。
   - 修复桌面端图鉴 5 条路线页签 `4+1` 折行，保持单行整齐展示；为禁用态「继续游戏」补充悬停提示。
3. **性能与存档健壮性**：
   - 首页、后台标签页及开启「减少动态效果」时彻底停用 `draw(ms)` 60fps 空转循环，并将 `recordEnding()` 移出动画帧。
   - 修复 `B-04B` 回溯选项（`rewind: true`）导致 `path`/`journal` 无限膨胀的问题；新存档不再写入废弃的 `people` 字段（仍兼容读取旧存档）。
4. **Seed-Audio 1.5 配音与音效重做管线**：
   - 新增 [`audio-pipeline/`](audio-pipeline/) 目录：含 `voice_casting.json`（15 位主角 + 6 组龙套）、`voice_script_manifest.json/.csv`（全量 413 句带上下文/空间声学/情绪提示词，0 未归属说话人）、`sfx_manifest.json`（16 组共 20 条纯音效 Prompt）、`generate_seed_audio.py` 与 `process_audio_assets.py`。
   - 完整审阅清单见会话产物 `seed_audio_1_5_casting_and_script.md`。

## 目录概览

```
v4.3/
├── index.html
├── README.md
├── css/style.css
├── js/ (data-story.js, data-audio.js, data-stage.js, app.js)
├── assets/
│   ├── fonts/ (Manuscript.woff, OFL-LICENSE.txt)
│   ├── images/ (attic, cover, engravings, paper-*, places, portraits/, patches/)
│   └── audio/ (bgm/m0-m5.wav, sfx/m6.wav, voices/*.mp3)
└── audio-pipeline/
    ├── voice_casting.json
    ├── voice_script_manifest.json / .csv
    ├── sfx_manifest.json
    ├── generate_seed_audio.py
    └── process_audio_assets.py
```
