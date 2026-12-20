# -*- coding: utf-8 -*-
"""cut_who.py <ffmpeg> <who> <take.wav>
把某角色的一次连续录制，按剧本台词字数比例切成逐句 mp3（v_<who>_NN.mp3）。
"""
import os, sys, wave, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import nodes0, nodes1, nodes2, nodes3, nodes4, endings  # noqa: E402

FFMPEG, WHO, TAKE = sys.argv[1], sys.argv[2], sys.argv[3]
OUT = os.path.join(VDIR, "assets", "voice")

NODES = {}
for m in (nodes0, nodes1, nodes2, nodes3, nodes4, endings):
    NODES.update(m.NODES)

lines = []
for nid, n in NODES.items():
    for b in n["blocks"]:
        if b.get("t") == "line" and b["who"] == WHO:
            lines.append((nid, b["text"]))
n = len(lines)
chars = np.array([len(t) for _, t in lines], dtype=float)


def load(path, sr=16000):
    tmp = os.path.join(HERE, "_w.wav")
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", path,
                    "-ar", str(sr), "-ac", "1", tmp], check=True)
    with wave.open(tmp, "rb") as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768.0, sr


def runs(x, sr, hop=0.01, win=0.03):
    h, w = int(sr * hop), int(sr * win)
    e = np.array([np.sqrt(np.mean(x[i:i + w] ** 2)) for i in range(0, len(x) - w, h)])
    db = 20 * np.log10(e + 1e-9)
    thr = np.percentile(db, 55) - 12
    mask = db > thr
    out, start = [], None
    for i, m in enumerate(mask):
        if m and start is None:
            start = i
        elif not m and start is not None:
            out.append((start * hop, i * hop)); start = None
    if start is not None:
        out.append((start * hop, len(mask) * hop))
    merged = []
    for s, e2 in out:
        if merged and s - merged[-1][1] < 0.18:
            merged[-1] = (merged[-1][0], e2)
        else:
            merged.append((s, e2))
    return [(s, e2) for s, e2 in merged if e2 - s > 0.08]


x, sr = load(TAKE)
rs = runs(x, sr)
dur = np.array([e - s for s, e in rs])
speech = dur.sum()
print("%s：%d 句，%d 字；检出语音段 %d 个，语音总长 %.1fs，录音总长 %.1fs"
      % (WHO, n, chars.sum(), len(rs), speech, len(x) / sr))
print("平均 %.3f s/字（含标点），语速是否均匀看下面逐句" % (speech / chars.sum()))

expected = chars / chars.sum() * speech
INF = 1e18
dp = np.full((n + 1, len(rs) + 1), INF)
back = np.zeros((n + 1, len(rs) + 1), dtype=int)
dp[0][0] = 0
for i in range(1, n + 1):
    for j in range(1, len(rs) + 1):
        for k in range(j):
            if dp[i - 1][k] >= INF:
                continue
            seg = dur[k:j].sum()
            cost = dp[i - 1][k] + abs(seg - expected[i - 1]) / expected[i - 1]
            if cost < dp[i][j]:
                dp[i][j], back[i][j] = cost, k
if dp[n][len(rs)] >= INF:
    print("无法切分"); sys.exit(1)
cuts, j = [], len(rs)
for i in range(n, 0, -1):
    k = back[i][j]; cuts.append((k, j)); j = k
cuts.reverse()
print("切分总误差 %.3f" % dp[n][len(rs)])

ratios = []
for idx, ((k, j), (nid, text)) in enumerate(zip(cuts, lines), 1):
    s, e = rs[k][0], rs[j - 1][1]
    r = (e - s) / len(text)
    ratios.append(r)
    name = "v_%s_%02d" % (WHO, idx)
    mp3 = os.path.join(OUT, name + ".mp3")
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", TAKE,
                    "-ss", "%.3f" % max(0, s - 0.12), "-to", "%.3f" % (e + 0.25),
                    "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ac", "1", "-ar", "32000",
                    "-b:a", "64k", mp3], check=True)
    print("  %s %6.2f-%6.2f %5.1fs %3d字 %.3f  %s" % (name, s, e, e - s, len(text), r, text[:22]))

r = np.array(ratios)
print("语速均值 %.3f，离散 %.1f%%，最慢/最快 %.3f/%.3f"
      % (r.mean(), r.std() / r.mean() * 100, r.max(), r.min()))