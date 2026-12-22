# -*- coding: utf-8 -*-
"""《满大人的铃 v4.0 · 五线合编》总打包脚本：
产出：
  1. v4.0/满大人的铃v4.0-五线合编.html        （单文件自包含，全部 WebP base64 内嵌）
  2. v4.0/满大人的铃v4.0-网页版/index.html + assets/{img,anim}/*.webp
  3. v4.0/满大人的铃v4.0-完整故事脚本.md
  4. v4.0/assets/anim/manifest.json
"""
import os
import sys
import json
import base64
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
ASSETS = os.path.join(VDIR, "assets")
IMG_DIR = os.path.join(ASSETS, "img")
ANIM_DIR = os.path.join(ASSETS, "anim")
SITE_DIR = os.path.join(VDIR, "满大人的铃v4.0-网页版")

sys.path.insert(0, HERE)
import compile_story as CS
import missing_prompts as MP


def data_uri(path, mime="image/webp"):
    with open(path, "rb") as f:
        return "data:%s;base64,%s" % (mime, base64.b64encode(f.read()).decode())


def copy_asset(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copyfile(src, dst)


def export_script_md(data, out_path):
    lines = [
        "# 《满大人的铃 v4.0 · 五线合编》完整故事脚本",
        "",
        f"> 节点总数：{len(data['nodes'])} ｜ 结局总数：{len(data['endings'])} ｜ 原著引文：{len(data['refs'])} 条",
        "",
    ]
    for nid, n in data["nodes"].items():
        lines.append(f"## [{n['route']}] `{nid}` · {n['title']} (`{n['type']}`)")
        lines.append(f"- 场景：`{n['scene']}` ｜ 立绘：{', '.join(c['id'] + '(' + c['expr'] + ')' for c in n.get('cast', [])) or '无'}")
        if n.get("onEnter"):
            lines.append(f"- onEnter: `{n['onEnter']}`")
        lines.append("")
        for b in n.get("blocks", []):
            cond = f" `when={b['when']}`" if b.get("when") else ""
            if b["kind"] == "heading":
                lines.append(f"### {b['text']}{cond}")
            elif b["kind"] == "prompt":
                lines.append(f"> **{b['text']}**{cond}")
            elif b.get("who"):
                lines.append(f"- **[{b.get('label', b['who'])}]**{cond} {b['text']}")
            else:
                lines.append(f"{b['text']}{cond}")
        if n["type"] == "gate":
            for r in n.get("rules", []):
                lines.append(f"- [自动分流] `when={r['when']}` → `{r['to']}`")
        for c in n.get("choices", []):
            extra = []
            if c.get("set"): extra.append(f"set={c['set']}")
            if c.get("when"): extra.append(f"when={c['when']}")
            if c.get("rewind"): extra.append("rewind")
            ex = f" ({', '.join(extra)})" if extra else ""
            lines.append(f"- 选项 [{c.get('label') or c['index']}]：{c['text']} → `{c['to']}`{ex}")
        lines.append("")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print("Exported script md:", out_path)


def build():
    data, _, _ = CS.compile_data()

    # 读取素材状态，只把状态仍为 placeholder 的项注入 pendingPrompts
    status_path = os.path.join(ASSETS, "asset_status.json")
    if not os.path.exists(status_path):
        raise SystemExit("缺少 asset_status.json，请先运行 python v4.0/build/cutout_frames.py")
    with open(status_path, encoding="utf-8") as f:
        status = json.load(f)

    pending = {}
    for sk, st in status.get("scenes", {}).items():
        if st == "placeholder" and sk in MP.MISSING_SCENES:
            pending[sk] = MP.MISSING_SCENES[sk]
    for ck, st in status.get("chars", {}).items():
        if st == "placeholder" and ck in MP.MISSING_CHARS:
            pending[ck] = MP.MISSING_CHARS[ck]
    data["pendingPrompts"] = pending

    # 写出 anim manifest.json
    with open(os.path.join(ANIM_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(data["anim"], f, ensure_ascii=False, indent=2)

    # 校验并收集全部图片（22 场景 + 26 立绘）
    img_inline = {}
    img_site = {}
    site_img_dir = os.path.join(SITE_DIR, "assets", "img")
    site_anim_dir = os.path.join(SITE_DIR, "assets", "anim")
    os.makedirs(site_img_dir, exist_ok=True)
    os.makedirs(site_anim_dir, exist_ok=True)

    for s in data["scenes"].values():
        sk = s["img"]
        p = os.path.join(IMG_DIR, sk + ".webp")
        if not os.path.exists(p):
            raise SystemExit("缺少场景图: " + p)
        img_inline[sk] = data_uri(p)
        copy_asset(p, os.path.join(site_img_dir, sk + ".webp"))
        img_site[sk] = "assets/img/" + sk + ".webp"

    anim_keys = sorted(set(v for mp in data["anim"].values() for v in mp.values()))
    for ck in anim_keys:
        p = os.path.join(ANIM_DIR, ck + ".webp")
        if not os.path.exists(p):
            raise SystemExit("缺少立绘帧: " + p)
        img_inline["anim:" + ck] = data_uri(p)
        copy_asset(p, os.path.join(site_anim_dir, ck + ".webp"))
        img_site["anim:" + ck] = "assets/anim/" + ck + ".webp"

    with open(os.path.join(HERE, "template_v4.html"), encoding="utf-8") as f:
        tpl = f.read()

    data_json = json.dumps(data, ensure_ascii=False, separators=(",", ":"))

    # 1. 单文件 HTML
    single_html = tpl.replace("/*__DATA__*/", data_json).replace(
        "/*__IMG__*/", json.dumps(img_inline, ensure_ascii=False, separators=(",", ":"))
    )
    single_path = os.path.join(VDIR, "满大人的铃v4.0-五线合编.html")
    with open(single_path, "w", encoding="utf-8") as f:
        f.write(single_html)

    # 2. 外链静态网页版
    site_html = tpl.replace("/*__DATA__*/", data_json).replace(
        "/*__IMG__*/", json.dumps(img_site, ensure_ascii=False, separators=(",", ":"))
    )
    site_index = os.path.join(SITE_DIR, "index.html")
    with open(site_index, "w", encoding="utf-8") as f:
        f.write(site_html)

    # 3. 完整故事脚本.md
    export_script_md(data, os.path.join(VDIR, "满大人的铃v4.0-完整故事脚本.md"))

    print(f"Built single HTML: {single_path} ({os.path.getsize(single_path)/1024/1024:.2f} MB)")
    print(f"Built static site: {site_index} ({os.path.getsize(site_index)/1024:.1f} KB)")
    print(f"Images: {len(data['scenes'])} scenes + {len(anim_keys)} char frames | pendingPrompts: {len(pending)}")


if __name__ == "__main__":
    build()
