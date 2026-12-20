# -*- coding: utf-8 -*-
"""align_cut.py <ffmpeg> <who> <take.wav> <asr.json>
ASR 时间戳 + 文本相似度对齐，再用能量 VAD 把边界吸附到真实语音段，逐句切 mp3。
ASR 漏掉的短句（如「选吧。」）会在前后两句的空隙里找孤立语音段补回。
"""
import os, sys, json, re, subprocess, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import nodes0, nodes1, nodes2, nodes3, nodes4, endings  # noqa: E402

FFMPEG, WHO, TAKE, ASR = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
OUT = os.path.join(VDIR, "assets", "voice")

NODES = {}
for m in (nodes0, nodes1, nodes2, nodes3, nodes4, endings):
    NODES.update(m.NODES)

lines = [(nid, b["text"]) for nid, n in NODES.items() for b in n["blocks"]
         if b.get("t") == "line" and b["who"] == WHO]


def norm(s):
    s = s.replace("1880", "一八八零")
    s = re.sub(r"[^0-9A-Za-z\u4e00-\u9fff]", "", s)
    m = {"0": "零", "1": "一", "2": "二", "3": "三", "4": "四",
         "5": "五", "6": "六", "7": "七", "8": "八", "9": "九"}
    return re.sub(r"\d", lambda x: m[x.group(0)], s)


def lcs(a, b):
    if not a or not b:
        return 0
    prev = [0] * (len(b) + 1)
    for ca in a:
        cur = [0]
        for j, cb in enumerate(b, 1):
            cur.append(prev[j - 1] + 1 if ca == cb else max(prev[j], cur[-1]))
        prev = cur
    return prev[-1]


def load_runs(path, sr=16000):
    tmp = os.path.join(HERE, "_a.wav")
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", path,
                    "-ar", str(sr), "-ac", "1", tmp], check=True)
    with wave.open(tmp, "rb") as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768.0
    h, win = int(sr * 0.01), int(sr * 0.03)
    e = np.array([np.sqrt(np.mean(x[i:i + win] ** 2)) for i in range(0, len(x) - win, h)])
    db = 20 * np.log10(e + 1e-9)
    mask = db > (np.percentile(db, 55) - 12)
    out, start = [], None
    for i, mk in enumerate(mask):
        if mk and start is None:
            start = i
        elif not mk and start is not None:
            out.append((start * 0.01, i * 0.01)); start = None
    if start is not None:
        out.append((start * 0.01, len(mask) * 0.01))
    merged = []
    for s, e2 in out:
        if merged and s - merged[-1][1] < 0.18:
            merged[-1] = (merged[-1][0], e2)
        else:
            merged.append((s, e2))
    return [(s, e2) for s, e2 in merged if e2 - s > 0.06]


d = json.load(open(ASR, encoding="utf-8"))
subs = d.get("subtitles") or d.get("data", {}).get("subtitles") or d["result"]["subtitles"]
segs = [(float(s["start_time"]), float(s["end_time"]), norm(s["subtitle_text"]))
        for s in subs if norm(s["subtitle_text"])]

sc = [norm(t) for _, t in lines]
n, m = len(lines), len(segs)
print("%s：台词 %d 句，ASR %d 段" % (WHO, n, m))

joined = [""] * (m + 1)
for j in range(1, m + 1):
    joined[j] = joined[j - 1] + segs[j - 1][2]

INF = 1e18
dp = np.full((n + 1, m + 1), INF)
back = np.zeros((n + 1, m + 1), dtype=int)
dp[0][0] = 0
for i in range(1, n + 1):
    target = sc[i - 1]
    for j in range(1, m + 1):
        for k in range(j):
            if dp[i - 1][k] >= INF:
                continue
            got = joined[j][len(joined[k]):]
            sim = lcs(target, got) / max(1, len(target))
            cost = dp[i - 1][k] + (1 - sim) + 0.004 * (j - k)
            if cost < dp[i][j]:
                dp[i][j], back[i][j] = cost, k
cuts, j = [], m
for i in range(n, 0, -1):
    k = back[i][j]; cuts.append((k, j)); j = k
cuts.reverse()

runs = load_runs(TAKE)


def snap(t0, t1):
    """把起止时间吸附到最近的语音段边界。"""
    near = [r for r in runs if r[1] > t0 - 0.45 and r[0] < t1 + 0.45]
    if not near:
        return t0, t1
    return min(near[0][0], t0), max(near[-1][1], t1)


spans = []
for idx, ((k, j), (nid, text)) in enumerate(zip(cuts, lines)):
    if j > k:
        s, e = segs[k][0], segs[j - 1][1]
        got = joined[j][len(joined[k]):]
        sim = lcs(sc[idx], got) / max(1, len(sc[idx]))
        s2, e2 = snap(s, e)
        # 若能量 VAD 把整段都连成一片（没有停顿），吸附会过度外扩，此时退回 ASR 时间
        if (s - s2) > 0.6 or (e2 - e) > 0.6:
            s2, e2 = s, e
        spans.append([s2, e2, sim, got])
    else:
        spans.append([None, None, 0.0, ""])

# 修补：相似度低或没分到段的句子，在相邻空隙里找孤立语音
for idx, sp in enumerate(spans):
    if sp[2] >= 0.75 and sp[0] is not None:
        continue
    prev_end = 0.0
    for p in range(idx - 1, -1, -1):
        if spans[p][1] is not None:
            prev_end = spans[p][1]; break
    next_start = None
    for q in range(idx + 1, len(spans)):
        if spans[q][0] is not None:
            next_start = spans[q][0]; break
    if next_start is None:
        next_start = runs[-1][1] if runs else 0
    gap = [r for r in runs if r[0] >= prev_end + 0.05 and r[1] <= next_start - 0.05]
    if gap:
        best = max(gap, key=lambda r: r[1] - r[0])
        sp[0], sp[1] = best
        sp[3] = "（按空隙补）"

# 防止相邻句时间重叠
for idx in range(len(spans) - 1):
    a, b = spans[idx], spans[idx + 1]
    if a[1] is not None and b[0] is not None and a[1] > b[0] - 0.05:
        a[1] = max(a[0] + 0.2, b[0] - 0.12)

for idx, ((nid, text), sp) in enumerate(zip(lines, spans), 1):
    name = "v_%s_%02d" % (WHO, idx)
    if sp[0] is None:
        print("%s 缺失：%s" % (name, text))
        continue
    s, e = sp[0], sp[1]
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", TAKE,
                    "-ss", "%.3f" % max(0, s - 0.15), "-to", "%.3f" % (e + 0.28),
                    "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ac", "1", "-ar", "32000",
                    "-b:a", "64k", os.path.join(OUT, name + ".mp3")], check=True)
    flag = "" if sp[2] >= 0.75 else "  <<<"
    print("%s %6.2f-%6.2f %5.1fs 相似%.2f | %s%s"
          % (name, s, e, e - s, sp[2], sp[3][:30], flag))