# -*- coding: utf-8 -*-
"""v3.3 立绘后期：
  1. 把新生成/抠图的角色关键帧（马塞洛、警察、白衣人）统一规格到 760x1013 透明 WebP；
  2. 对费利斯贝尔托全部关键帧左右边缘做水平渐隐羽化（消除白色枕头/被褥的垂直硬裁切穿帮）。
用法：python norm_frames.py
"""
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
OUT = os.path.join(VDIR, "assets", "anim")
RAW = os.path.join(HERE, "_frames_raw")
CW, CH = 760, 1013

NEW_FRAMES = {
    "marcelo_calm": "marcelo_calm.png",
    "marcelo_sly": "marcelo_sly.png",
    "policeman_calm": "policeman_calm.png",
    "policeman_stern": "policeman_stern.png",
    "visitor_white_calm": "visitor_white_calm.webp",
}

FEATHER = 0.13  # 左右各 13% 宽度渐隐


def norm(src, dst):
    im = Image.open(src).convert("RGBA")
    a = im.split()[-1]
    bbox = a.point(lambda v: 255 if v > 24 else 0).getbbox()
    if not bbox:
        raise RuntimeError("empty alpha: " + src)
    im = im.crop(bbox)
    w, h = im.size
    if w / h > 0.84:
        nw = int(CW * 0.98); nh = int(h * nw / w)
    else:
        nh = int(CH * 0.985); nw = int(w * nh / h)
    if nw > CW:
        nw = CW; nh = int(h * nw / w)
    im = im.resize((max(1, nw), max(1, nh)), Image.LANCZOS)
    canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    canvas.alpha_composite(im, ((CW - nw) // 2, CH - nh))
    canvas.save(dst, "WEBP", quality=84, method=6)


def feather_edges(path):
    im = Image.open(path).convert("RGBA")
    arr = np.array(im).astype(np.float32)
    w = arr.shape[1]
    n = max(1, int(w * FEATHER))
    ramp = np.ones(w, dtype=np.float32)
    ramp[:n] = np.linspace(0.0, 1.0, n, dtype=np.float32)
    ramp[-n:] = np.linspace(1.0, 0.0, n, dtype=np.float32)
    arr[..., 3] = arr[..., 3] * ramp[None, :]
    Image.fromarray(arr.clip(0, 255).astype(np.uint8), "RGBA").save(path, "WEBP", quality=84, method=6)


def main():
    for name, fn in NEW_FRAMES.items():
        src = os.path.join(RAW, fn)
        norm(src, os.path.join(OUT, name + ".webp"))
        print("norm", name)
    done = 0
    for f in sorted(os.listdir(OUT)):
        if f.startswith("felisberto_") and f.endswith(".webp"):
            feather_edges(os.path.join(OUT, f))
            done += 1
    print("feathered felisberto frames:", done)


if __name__ == "__main__":
    main()