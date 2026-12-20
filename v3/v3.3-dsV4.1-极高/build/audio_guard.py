# -*- coding: utf-8 -*-
"""v3.3 语音后期流水线（对应审查报告第七章）：
  1. 用 _regen/ 下重制的 wav 覆盖 6 条故障语音与新增的 event 旁白 n_0280；
  2. 全量 280+ 条语音做首尾静音裁剪（前留 0.08s、后留 0.12s）、句间超长停顿压缩（上限 0.45s）、
     统一响度 -16 LUFS；
  3. 由实际语音区间生成字级跟读用的时间映射表 timing.json：{key: {"d": 总时长ms, "sp": [[起,止],...]}}
     （前端按语音区间内均匀推进 + 标点权重换算，即可实现张口即亮、停顿即停、念完即止）。

用法：python audio_guard.py
"""
import os, sys, json, subprocess, wave, math, shutil
import numpy as np
import imageio_ffmpeg

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
VOICE = os.path.join(VDIR, "assets", "voice")
REGEN = os.path.join(HERE, "_regen")
TMP = os.path.join(HERE, "_tmp_audio")
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR = 32000
FRAME = 0.01          # 10ms
HEAD_PAD = 0.08       # 首部保留气口
TAIL_PAD = 0.12       # 尾部保留余韵
MAX_GAP = 0.45        # 句间停顿上限（超过则压缩）
MIN_SPEECH = 0.05     # 忽略过短的咔哒声
MERGE_GAP = 0.11      # 小于该间隔视为同一语音段内部

# 需要重制的故障语音（审查报告第七章实锤清单）与新增旁白
OVERRIDE = ["n_0001", "n_0062", "n_0208", "n_0142", "n_0083", "v_visitor_04", "n_0280"]


def decode(path, dst_wav):
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", path,
                    "-vn", "-ac", "1", "-ar", str(SR), "-f", "s16le", dst_wav], check=True)
    with open(dst_wav, "rb") as f:
        raw = f.read()
    return np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0


def encode(samples, dst_mp3):
    wav = dst_mp3 + ".tmp.wav"
    x = np.clip(samples, -1, 1)
    data = (x * 32767.0).astype("<i2").tobytes()
    with wave.open(wav, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(data)
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", wav,
                    "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                    "-ac", "1", "-ar", str(SR), "-b:a", "64k", dst_mp3], check=True)
    os.remove(wav)


def speech_spans(x):
    """返回语音区间列表 [(t0, t1), ...]，单位秒。"""
    n = len(x)
    if n == 0:
        return []
    hop = int(SR * FRAME)
    nf = n // hop
    if nf == 0:
        return [(0.0, n / SR)]
    frames = x[:nf * hop].reshape(nf, hop)
    rms = np.sqrt(np.mean(frames * frames, axis=1) + 1e-12)
    db = 20 * np.log10(rms + 1e-12)
    peak = float(db.max())
    floor = float(np.percentile(db, 8))
    # 自适应阈值：高于底噪，且不低于峰值下 42dB
    thr = max(floor + 7.0, peak - 42.0, -52.0)
    voiced = db > thr
    # 合并
    spans = []
    i = 0
    while i < nf:
        if voiced[i]:
            j = i
            while j + 1 < nf and voiced[j + 1]:
                j += 1
            spans.append([i * FRAME, (j + 1) * FRAME])
            i = j + 1
        else:
            i += 1
    # 合并过短间隔
    merged = []
    for s in spans:
        if merged and s[0] - merged[-1][1] < MERGE_GAP:
            merged[-1][1] = s[1]
        else:
            merged.append(s)
    merged = [s for s in merged if s[1] - s[0] >= MIN_SPEECH]
    if not merged:
        merged = [[0.0, n / SR]]
    merged[0][0] = max(0.0, merged[0][0])
    merged[-1][1] = min(n / SR, merged[-1][1])
    return [(round(a, 3), round(b, 3)) for a, b in merged]


def process(x):
    """裁剪、压缩停顿，返回 (新样本, 新语音区间ms列表, 总时长ms)。"""
    sp = speech_spans(x)
    dur = len(x) / SR
    t0 = max(0.0, sp[0][0] - HEAD_PAD)
    t1 = min(dur, sp[-1][1] + TAIL_PAD)
    pieces = []
    new_sp = []
    cur = t0
    out_len = 0.0
    for k, (a, b) in enumerate(sp):
        a = max(a, t0); b = min(b, t1)
        if k > 0:
            gap = a - cur
            if gap > MAX_GAP:
                a = cur + MAX_GAP  # 压缩超长停顿
            # 若 a < cur 说明已被压缩到 cur+MAX_GAP 之后，仍然 clip
            if a < cur:
                a = cur
        sa = int(round(cur * SR)); sb = int(round(a * SR))
        if sb > sa:
            seg = x[sa:sb].copy()
            # 极短淡入淡出防爆音
            f = min(len(seg), int(0.004 * SR))
            if f > 1:
                seg[:f] *= np.linspace(0, 1, f, dtype=np.float32)
                seg[-f:] *= np.linspace(1, 0, f, dtype=np.float32)
            pieces.append(seg); out_len += len(seg) / SR
        s0 = int(round(a * SR)); s1 = int(round(b * SR))
        pieces.append(x[s0:s1])
        sp_start = out_len
        out_len += (s1 - s0) / SR
        # 记录本段语音在新时间轴上的位置（毫秒）
        new_sp.append([int(round(sp_start * 1000)), int(round(out_len * 1000))])
        cur = b
    y = np.concatenate(pieces) if pieces else x
    total_ms = int(round(len(y) / SR * 1000))
    # 修正最后一段到总长
    if new_sp:
        new_sp[-1][1] = min(total_ms, new_sp[-1][1])
    return y.astype(np.float32), new_sp, total_ms


def main():
    os.makedirs(TMP, exist_ok=True)
    keys = sorted(f[:-4] for f in os.listdir(VOICE)
                  if f.endswith(".mp3") and (f.startswith("n_") or f.startswith("v_")))
    if os.path.isdir(REGEN):
        for f in sorted(os.listdir(REGEN)):
            if f.endswith(".wav") and f[:-4] not in keys:
                keys.append(f[:-4])
    timing = {}
    changed = []
    for key in keys:
        src_mp3 = os.path.join(VOICE, key + ".mp3")
        regen = os.path.join(REGEN, key + ".wav")
        src = regen if os.path.exists(regen) else src_mp3
        if not os.path.exists(src):
            print("missing", key); continue
        tmp_raw = os.path.join(TMP, key + ".raw")
        x = decode(src, tmp_raw)
        y, sp, total_ms = process(x)
        encode(y, src_mp3)
        timing[key] = {"d": total_ms, "sp": sp}
        changed.append((key, round(len(x) / SR, 2), round(total_ms / 1000.0, 2), len(sp)))
    with open(os.path.join(HERE, "timing.json"), "w", encoding="utf-8") as f:
        json.dump(timing, f, ensure_ascii=False, separators=(",", ":"))
    shutil.rmtree(TMP, ignore_errors=True)
    print("processed", len(timing), "clips; timing.json",
          round(os.path.getsize(os.path.join(HERE, "timing.json")) / 1024, 1), "KB")
    for k, a, b, ns in changed:
        if k in OVERRIDE or a - b > 0.3:
            print("%-14s %6.2fs -> %6.2fs  spans=%d" % (k, a, b, ns))


if __name__ == "__main__":
    main()