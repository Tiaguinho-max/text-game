# -*- coding: utf-8 -*-
"""把 image_edit 生成的人物关键帧一键抠图（mediakit remove-image-background）并统一规格存到 assets/anim。
同时把 v3 现有透明立绘统一到同一画布，作为各角色的基础帧。
"""
import os, sys, json, subprocess, urllib.request, time
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
V3 = os.path.dirname(VDIR)
IMGDIR = os.path.join(V3, "assets", "img")
OUT = os.path.join(VDIR, "assets", "anim")
RAW = os.path.join(HERE, "_frames_raw")
os.makedirs(OUT, exist_ok=True)
os.makedirs(RAW, exist_ok=True)
CW, CH = 760, 1013

BASE = {
    "teodoro_tired": "char_teodoro.webp",
    "teodoro_greed": "char_teodoro_greed.webp",
    "visitor_calm": "opt/char_visitor_blue.webp",
    "wife_down": "char_wife_down.webp",
    "wife_up": "char_wife_up.webp",
    "laozhou_sad": "opt/char_laozhou.webp",
    "comprador_smile": "opt/char_comprador.webp",
    "jinghe_calm": "opt/char_jinghe.webp",
    "felisberto_angry": "opt/char_felisberto_angry.webp",
    "felisberto_weak": "opt/char_felisberto_weak.webp",
    "priest_calm": "opt/char_priest.webp",
    "miguel_calm": "opt/char_miguel.webp",
    "ferreira_cold": "opt/char_ferreira.webp",
    "sofia_down": "opt/char_sofia_down.webp",
    "sofia_up": "opt/char_sofia_up.webp",
}

# v3 的两张底图原为黑底（felisberto_weak / sofia_up），已用 mediakit 重新抠图，优先使用
BASE_FIX = {
    "felisberto_weak": "felisberto_weak_fix.webp",
    "sofia_up": "sofia_up_fix.webp",
}

def norm(src, dst):
    im = Image.open(src).convert("RGBA")
    a = im.split()[-1]
    bbox = a.point(lambda v: 255 if v > 24 else 0).getbbox()
    if not bbox:
        raise RuntimeError("empty alpha: " + src)
    im = im.crop(bbox)
    w, h = im.size
    # 统一：身高填满画布；宽幅姿势（伏案、倒地）按宽度适配
    if w / h > 0.84:
        nw = int(CW * 0.98); nh = int(h * nw / w)
    else:
        nh = int(CH * 0.985); nw = int(w * nh / h)
    if nw > CW:
        nw = CW; nh = int(h * nw / w)
    im = im.resize((max(1, nw), max(1, nh)), Image.LANCZOS)
    canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    x = (CW - nw) // 2
    y = CH - nh
    canvas.alpha_composite(im, (x, y))
    canvas.save(dst, "WEBP", quality=84, method=6)

def download(url, dst):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r, open(dst, "wb") as f:
        f.write(r.read())

def cutout(name, url):
    out_json = os.path.join(RAW, name + ".json")
    if not os.path.exists(out_json):
        p = subprocess.run(["mediakit-cli", "image", "remove-image-background", "--image-url", url,
                            "--scene", "human", "--output-format", "webp"], capture_output=True, text=True)
        try:
            j = json.loads(p.stdout)
        except Exception:
            print("CLI fail", name, p.stdout[:300], p.stderr[:300]); return False
        if not j.get("success"):
            print("CLI not success", name, str(j)[:200]); return False
        json.dump(j, open(out_json, "w", encoding="utf-8"))
    j = json.load(open(out_json, encoding="utf-8"))
    raw = os.path.join(RAW, name + ".webp")
    if not os.path.exists(raw):
        download(j["image_url"], raw)
    norm(raw, os.path.join(OUT, name + ".webp"))
    return True

if __name__ == "__main__":
    if "--base" in sys.argv or len(sys.argv) == 1:
        for k, rel in BASE.items():
            fix = os.path.join(RAW, BASE_FIX[k]) if k in BASE_FIX else ""
            src = fix if fix and os.path.exists(fix) else os.path.join(IMGDIR, rel)
            norm(src, os.path.join(OUT, k + ".webp"))
        print("base frames:", len(BASE))
    if "--gen" in sys.argv or len(sys.argv) == 1:
        pairs = [l.split() for l in open(os.path.join(HERE, "frames_urls.txt"), encoding="utf-8-sig") if l.strip()]
        todo = []
        done = 0
        for name, url in pairs:
            if os.path.exists(os.path.join(OUT, name + ".webp")):
                done += 1
            else:
                todo.append((name, url))
        print("already", done, "todo", len(todo), flush=True)
        import concurrent.futures
        def job(p):
            name, url = p
            for att in range(3):
                try:
                    if cutout(name, url):
                        return name, True
                except Exception as e:
                    print("ERR", name, repr(e), flush=True)
                time.sleep(2)
            return name, False
        bad = []
        with concurrent.futures.ThreadPoolExecutor(4) as ex:
            for name, okk in ex.map(job, todo):
                if not okk:
                    bad.append(name)
                print("done", name, okk, flush=True)
        print("gen frames:", done + len(todo) - len(bad), "/", len(pairs), "bad:", bad, flush=True)