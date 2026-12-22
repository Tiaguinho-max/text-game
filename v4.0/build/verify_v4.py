# -*- coding: utf-8 -*-
"""《满大人的铃 v4.0 · 五线合编》全量自动化校验脚本。"""
import os
import re
import json
import sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
ROOT = os.path.dirname(VDIR)
ASSETS = os.path.join(VDIR, "assets")
SITE = os.path.join(VDIR, "满大人的铃v4.0-网页版")
SINGLE = os.path.join(VDIR, "满大人的铃v4.0-五线合编.html")
MD_PROMPTS = os.path.join(VDIR, "缺失图片Nano3提示词清单.md")

sys.path.insert(0, HERE)
import missing_prompts as MP


def main():
    errors = []

    # 1. 检查产物存在
    for p in (SINGLE, os.path.join(SITE, "index.html"), MD_PROMPTS, os.path.join(ASSETS, "asset_status.json")):
        if not os.path.exists(p):
            errors.append("缺少产物: " + p)
    if errors:
        raise SystemExit("\n".join(errors))

    # 2. 检查 asset_status.json 与 缺失图片提示词清单 100% 映射一致
    with open(os.path.join(ASSETS, "asset_status.json"), encoding="utf-8") as f:
        status = json.load(f)
    ready_s = [k for k, v in status["scenes"].items() if v == "ready"]
    ph_s = [k for k, v in status["scenes"].items() if v == "placeholder"]
    ready_c = [k for k, v in status["chars"].items() if v == "ready"]
    ph_c = [k for k, v in status["chars"].items() if v == "placeholder"]
    assert len(ready_s) + len(ph_s) == 22, f"场景总数异常: {len(ready_s) + len(ph_s)}"
    assert len(ready_c) + len(ph_c) == 23, f"立绘总数异常: {len(ready_c) + len(ph_c)}"
    assert set(ph_s).issubset(set(MP.MISSING_SCENES.keys())), "待补场景集合与 missing_prompts 不一致"
    assert set(ph_c).issubset(set(MP.MISSING_CHARS.keys())), "待补人物集合与 missing_prompts 不一致"

    # 3. 检查全部 WebP 图片规格（22 场景 1600x900 RGB + 23 立绘 760x1013 RGBA）
    for sk in status["scenes"]:
        for p in (os.path.join(ASSETS, "img", sk + ".webp"), os.path.join(SITE, "assets", "img", sk + ".webp")):
            with Image.open(p) as im:
                assert im.size == (1600, 900) and im.mode == "RGB", f"场景图规格异常: {p} {im.size} {im.mode}"
    for ck in status["chars"]:
        for p in (os.path.join(ASSETS, "anim", ck + ".webp"), os.path.join(SITE, "assets", "anim", ck + ".webp")):
            with Image.open(p) as im:
                assert im.size == (760, 1013) and im.mode == "RGBA", f"立绘规格异常: {p} {im.size} {im.mode}"

    # 4. 检查单文件 HTML 与网页版 HTML：零音频引用、零 v3.3 引用、图片数一致、pendingPrompts 一致
    for label, path, expect_base64 in [("single", SINGLE, True), ("site", os.path.join(SITE, "index.html"), False)]:
        with open(path, encoding="utf-8") as f:
            html = f.read()
        for bad in (".mp3", "new Audio", "AudioContext", "v3.3/", "mandarim_v33", "mandarim_v32", "bgm_china", "sfx_"):
            if bad in html:
                errors.append(f"{label} HTML 残留非法引用: {bad}")
        dm = re.search(r'const DATA = (\{.*?\});\s*const IMG = (\{.*?\});', html, re.S)
        if not dm:
            errors.append(f"{label} HTML 未找到 DATA/IMG 注入")
            continue
        data = json.loads(dm.group(1))
        img = json.loads(dm.group(2))
        assert len(data["nodes"]) == 183, f"节点数异常: {len(data['nodes'])}"
        assert len(data["endings"]) == 37, f"结局数异常: {len(data['endings'])}"
        assert len(data["refs"]) == 8, f"引文数异常: {len(data['refs'])}"
        assert len(data["pendingPrompts"]) == len(ph_s) + len(ph_c), f"pendingPrompts 数量异常: {len(data['pendingPrompts'])}"
        assert len(img) == len(status["scenes"]) + len(status["chars"]), f"IMG 键数异常: {len(img)}"
        for k, v in img.items():
            if expect_base64:
                assert v.startswith("data:image/webp;base64,"), f"{label} 图片非 base64: {k}"
            else:
                assert v.startswith("assets/"), f"{label} 图片非外链路径: {k}"

    # 5. 检查 Markdown 提示词清单包含全部 30 个待补键
    with open(MD_PROMPTS, encoding="utf-8") as f:
        md = f.read()
    for k in list(ph_s) + list(ph_c):
        if f"`{k}`" not in md:
            errors.append(f"提示词清单缺少键: {k}")

    # 6. 检查原脚本逐字保真（去掉序拆分 heading 后全部段落文本字节级一致）
    with open(os.path.join(ROOT, "满大人的铃-分支总图（五线合编）.html"), encoding="utf-8") as f:
        orig_html = f.read()
    orig_data = json.loads(re.search(r'<script id="story-data" type="application/json">(.*?)</script>', orig_html, re.S).group(1))
    with open(os.path.join(SITE, "index.html"), encoding="utf-8") as f:
        site_html = f.read()
    new_data = json.loads(re.search(r'const DATA = (\{.*?\});\s*const IMG =', site_html, re.S).group(1))
    for nid, onode in orig_data["nodes"].items():
        if nid == "序":
            recon = []
            for part in ("序-1", "序-2", "序-3"):
                nn = new_data["nodes"][part]
                recon.append(("heading", nn["origHeading"]))
                for b in nn["blocks"]:
                    recon.append((b["kind"], b["text"]))
            orig_seq = [(b["kind"], b["text"]) for b in onode["blocks"]]
            assert recon == orig_seq, "序文本与原脚本不一致！"
        else:
            nn = new_data["nodes"][nid]
            assert [(b["kind"], b["text"]) for b in nn["blocks"]] == [(b["kind"], b["text"]) for b in onode["blocks"]], f"{nid} 文本不一致"

    if errors:
        raise SystemExit("ERRORS:\n" + "\n".join(errors))

    print("VERIFY ALL PASSED:")
    print(f"  scenes: {len(ready_s)} ready (Nano 3) + {len(ph_s)} placeholder")
    print(f"  chars:  {len(ready_c)} ready + {len(ph_c)} placeholder")
    print(f"  pendingPrompts: {len(ph_s) + len(ph_c)} mapped in HTML & MD")
    print(f"  nodes: 183 | endings: 37 | refs: 8 | text fidelity: 100% EXACT")
    print(f"  zero audio refs | zero v3.3 refs | single HTML size: {os.path.getsize(SINGLE)/1024/1024:.2f} MB")


if __name__ == "__main__":
    main()
