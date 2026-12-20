# -*- coding: utf-8 -*-
"""用谐波积谱（HPS）估基频，比 YIN 抗八度错误；并给出族内一致性。"""
import os, sys, wave, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FFMPEG = sys.argv[1]
FOLDER = sys.argv[2]
NAMES = sys.argv[3].split(",") if len(sys.argv) > 3 else None


def load(path, sr=16000):
    tmp = os.path.join(HERE, "_p.wav")
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", path,
                    "-ar", str(sr), "-ac", "1", tmp], check=True)
    with wave.open(tmp, "rb") as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768.0, sr


def hps_f0(x, sr, nfft=2048, hop=256, fmin=70, fmax=400):
    win = np.hanning(nfft)
    lo, hi = int(fmin * nfft / sr), int(fmax * nfft / sr)
    vals, weights = [], []
    for i in range(0, len(x) - nfft, hop):
        seg = x[i:i + nfft]
        if np.sqrt(np.mean(seg ** 2)) < 0.015:
            continue
        S = np.abs(np.fft.rfft(seg * win))
        # 谐波积谱：取 4 次谐波相乘，抑制八度错误
        h = S[:len(S) // 4].copy()
        for k in (2, 3, 4):
            h *= S[::k][:len(h)]
        k = lo + int(np.argmax(h[lo:hi]))
        if h[k] < 1e-6 * (h[lo:hi].max() + 1e-12):
            continue
        vals.append(sr * k / nfft)
        weights.append(np.sqrt(np.mean(seg ** 2)))
    if not vals:
        return 0.0, 0.0
    vals = np.array(vals)
    return float(np.median(vals)), float(np.percentile(vals, 75) - np.percentile(vals, 25))


rows = []
for fn in sorted(os.listdir(FOLDER)):
    if not fn.endswith(".mp3"):
        continue
    if NAMES and fn[:-4] not in NAMES:
        continue
    x, sr = load(os.path.join(FOLDER, fn))
    f0, iqr = hps_f0(x, sr)
    rows.append((fn[:-4], f0, iqr, len(x) / sr))
    print("%-18s F0=%6.1f  IQR=%5.1f  %5.1fs" % (fn[:-4], f0, iqr, len(x) / sr))

if len(rows) > 1:
    f = np.array([r[1] for r in rows if r[1] > 0])
    print("\n族内 F0：%s" % np.round(f, 1).tolist())
    print("中位 %.1f Hz，极差 %.1f%%，标准差 %.1f%%" %
          (np.median(f), (f.max() - f.min()) / np.median(f) * 100, f.std() / np.median(f) * 100))