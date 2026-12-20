# -*- coding: utf-8 -*-
"""把一次连续录音按字数比例切成多句：cut_generic.py <src> <name:chars,...>"""
import os, sys, wave, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FFMPEG = sys.argv[1]
SRC = sys.argv[2]
SPEC = sys.argv[3]
OUT = os.path.join(HERE, "_cut")
NAMES, CHARS = [], []
for item in SPEC.split(","):
    n, c = item.split(":")
    NAMES.append(n)
    CHARS.append(len(c))


def load(path, sr=16000):
    out = os.path.join(HERE, "_tmp", "_cut_src.wav")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", path,
                    "-ar", str(sr), "-ac", "1", out], check=True)
    with wave.open(out, "rb") as w:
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


x, sr = load(SRC)
rs = runs(x, sr)
dur = np.array([e - s for s, e in rs])
print("语音段 %d 个，总时长 %.1fs，全文 %.1fs" % (len(rs), dur.sum(), len(x) / sr))
n = len(CHARS)
cs = np.array(CHARS, dtype=float)
expected = cs / cs.sum() * dur.sum()
INF = 1e18
dp = np.full((n + 1, len(rs) + 1), INF); back = np.zeros((n + 1, len(rs) + 1), dtype=int)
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
os.makedirs(OUT, exist_ok=True)
print("总误差 %.3f" % dp[n][len(rs)])
for (k, j), name, c in zip(cuts, NAMES, CHARS):
    s, e = rs[k][0], rs[j - 1][1]
    print("%-16s %6.2f-%6.2f %5.1fs %3d字 %.3f s/字" % (name, s, e, e - s, c, (e - s) / c))
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", SRC,
                    "-ss", "%.3f" % max(0, s - 0.12), "-to", "%.3f" % (e + 0.25),
                    os.path.join(OUT, name + ".wav")], check=True)