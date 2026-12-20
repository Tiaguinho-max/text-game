# -*- coding: utf-8 -*-
"""配音音色一致性检测：YIN 基频 + 频谱包络相似度。"""
import os, sys, subprocess, numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
VOICE = os.path.join(os.path.dirname(HERE), "assets", "voice")
TMP = os.path.join(HERE, "_ana")
FFMPEG = sys.argv[1]

GROUPS = {
    "visitor": ["v_visitor_ring", "v_visitor_copy", "v_visitor_wine", "v_visitor_100k",
                "v_visitor_cost", "v_visitor_why", "v_visitor_prev", "v_visitor_choose"],
    "felisberto": ["v_felis_1", "v_felis_2"],
}


def load(name, sr=16000):
    os.makedirs(TMP, exist_ok=True)
    out = os.path.join(TMP, name + ".wav")
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i",
                    os.path.join(VOICE, name + ".mp3"), "-ar", str(sr), "-ac", "1", out], check=True)
    import wave
    with wave.open(out, "rb") as w:
        a = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768.0
    return a, sr


def yin_f0(x, sr, fmin=60, fmax=400, frame=1024, hop=256, thresh=0.15):
    lo, hi = int(sr / fmax), int(sr / fmin)
    f0s = []
    for s in range(0, len(x) - frame - hi, hop):
        seg = x[s:s + frame + hi]
        if np.sqrt(np.mean(seg[:frame] ** 2)) < 0.012:
            continue
        d = np.array([np.sum((seg[:frame] - seg[l:l + frame]) ** 2) for l in range(lo, hi)])
        cm = np.cumsum(d)
        cm[cm == 0] = 1e-9
        dn = d * np.arange(1, len(d) + 1) / cm
        cand = np.where(dn < thresh)[0]
        if len(cand):
            lag = cand[0]
            while lag + 1 < len(dn) and dn[lag + 1] < dn[lag]:
                lag += 1
            f0s.append(sr / (lo + lag))
    return np.array(f0s)


def mfcc_like(x, sr, nfft=512, hop=256, nmel=40):
    win = np.hanning(nfft)
    frames = [x[i:i + nfft] * win for i in range(0, len(x) - nfft, hop)]
    if not frames:
        return None
    S = np.abs(np.fft.rfft(np.array(frames), axis=1)) ** 2
    mel = np.zeros((len(frames), nmel))
    f = np.fft.rfftfreq(nfft, 1 / sr)
    edges = np.linspace(80, 7000, nmel + 1)
    for i in range(nmel):
        m = (f >= edges[i]) & (f < edges[i + 1])
        mel[:, i] = S[:, m].mean(axis=1)
    logm = np.log(mel + 1e-8)
    # 去掉每帧能量（说话音量），只留音色形状
    logm = logm - logm.mean(axis=1, keepdims=True)
    v = logm.mean(axis=0)
    return v / (np.linalg.norm(v) + 1e-9)


print("%-16s %8s %8s %6s" % ("clip", "F0中位", "F0四分位", "时长s"))
feat = {}
for who, names in GROUPS.items():
    for n in names:
        x, sr = load(n)
        f0 = yin_f0(x, sr)
        feat[n] = mfcc_like(x, sr)
        if len(f0):
            q1, med, q3 = np.percentile(f0, [25, 50, 75])
        else:
            q1 = med = q3 = 0
        print("%-16s %8.1f %8.1f %6.1f" % (n, med, q3 - q1, len(x) / sr))

for who, names in GROUPS.items():
    print("\n== %s 音色相似度（1.00 为完全一致）==" % who)
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            a, b = feat[names[i]], feat[names[j]]
            if a is None or b is None:
                continue
            sim = float(np.dot(a, b))
            print("  %-16s vs %-16s  %.3f" % (names[i], names[j], sim))