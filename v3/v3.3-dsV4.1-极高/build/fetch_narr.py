# -*- coding: utf-8 -*-
"""下载全部旁白原始音频，并统一响度/裁静音/转单声道 32k mp3 -> assets/voice/n_XXXX.mp3"""
import os, sys, subprocess, urllib.request, concurrent.futures, time, json

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
OUT = os.path.join(VDIR, "assets", "voice")
TMP = os.path.join(HERE, "_narr_raw")
os.makedirs(TMP, exist_ok=True)
FF = "ffmpeg"
AF = ("silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,"
      "areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse,"
      "loudnorm=I=-16:TP=-1.5:LRA=11")

def load():
    pairs = []
    for l in open(os.path.join(HERE, "narr_urls.txt"), encoding="utf-8-sig"):
        l = l.strip()
        if l:
            k, u = l.split()
            pairs.append((k, u))
    return pairs

def fetch(url, dst):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    if len(data) < 2000:
        raise RuntimeError("too small: %d" % len(data))
    with open(dst, "wb") as f:
        f.write(data)
    return len(data)

def one(k, url):
    raw = os.path.join(TMP, k + ".bin")
    mp3 = os.path.join(OUT, k + ".mp3")
    if os.path.exists(mp3) and os.path.getsize(mp3) > 3000:
        return k, "skip", os.path.getsize(mp3)
    err = None
    for attempt in range(4):
        try:
            fetch(url, raw)
            p = subprocess.run([FF, "-y", "-loglevel", "error", "-i", raw, "-af", AF,
                                "-ac", "1", "-ar", "32000", "-c:a", "libmp3lame", "-b:a", "56k", mp3],
                               capture_output=True, timeout=180)
            if p.returncode != 0:
                raise RuntimeError(p.stderr.decode("utf-8", "ignore")[:200])
            sz = os.path.getsize(mp3)
            if sz < 1500:
                raise RuntimeError("mp3 too small %d" % sz)
            try:
                os.remove(raw)
            except OSError:
                pass
            return k, "ok", sz
        except Exception as e:
            err = repr(e)
            time.sleep(1.5 * (attempt + 1))
    return k, "FAIL " + str(err), 0

if __name__ == "__main__":
    pairs = load()
    workers = int(sys.argv[1]) if len(sys.argv) > 1 else 6
    res = {}
    with concurrent.futures.ThreadPoolExecutor(workers) as ex:
        futs = [ex.submit(one, k, u) for k, u in pairs]
        for i, f in enumerate(concurrent.futures.as_completed(futs)):
            k, st, sz = f.result()
            res[k] = st
            if st.startswith("FAIL"):
                print(k, st, flush=True)
    ok = sum(1 for v in res.values() if v in ("ok", "skip"))
    fails = [k for k, v in res.items() if v.startswith("FAIL")]
    print("done", ok, "/", len(pairs), "fails", fails)
    json.dump(res, open(os.path.join(HERE, "narr_fetch_report.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)