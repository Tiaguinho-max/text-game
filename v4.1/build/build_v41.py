# -*- coding: utf-8 -*-
"""《满大人的铃 v4.1 · 五线合编（油印羊皮纸版）》总打包脚本：
产出：
  1. v4.1/满大人的铃v4.1-五线合编.html        （单文件自包含，含 WOFF 字体 + 全部 WebP base64 内嵌）
  2. v4.1/满大人的铃v4.1-网页版/index.html + assets/{img,anim,ui,font}/*
  3. v4.1/满大人的铃v4.1-完整故事脚本.md
  4. v4.1/assets/anim/manifest.json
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
UI_DIR = os.path.join(ASSETS, "ui")
FONT_DIR = os.path.join(ASSETS, "font")
SITE_DIR = os.path.join(VDIR, "满大人的铃v4.1-网页版")

UI_KEYS = (
    "ui_parchment_tall",
    "ui_parchment_wide",
    "ui_parchment_strip",
    "ui_parchment_unlined_tall",
    "ui_parchment_unlined_wide",
    "ui_parchment_scroll",
)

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
        "# 《满大人的铃 v4.1 · 五线合编（油印羊皮纸版）》完整故事脚本",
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

    status_path = os.path.join(ASSETS, "asset_status.json")
    if not os.path.exists(status_path):
        raise SystemExit("缺少 asset_status.json")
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

    with open(os.path.join(ANIM_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(data["anim"], f, ensure_ascii=False, indent=2)

    img_inline = {}
    img_site = {}
    site_img_dir = os.path.join(SITE_DIR, "assets", "img")
    site_anim_dir = os.path.join(SITE_DIR, "assets", "anim")
    site_ui_dir = os.path.join(SITE_DIR, "assets", "ui")
    site_font_dir = os.path.join(SITE_DIR, "assets", "font")
    for d in (site_img_dir, site_anim_dir, site_ui_dir, site_font_dir):
        os.makedirs(d, exist_ok=True)

    # 22 场景
    for s in data["scenes"].values():
        sk = s["img"]
        p = os.path.join(IMG_DIR, sk + ".webp")
        if not os.path.exists(p):
            raise SystemExit("缺少场景图: " + p)
        img_inline[sk] = data_uri(p)
        copy_asset(p, os.path.join(site_img_dir, sk + ".webp"))
        img_site[sk] = "assets/img/" + sk + ".webp"

    # 23 立绘
    anim_keys = sorted(set(v for mp in data["anim"].values() for v in mp.values()))
    for ck in anim_keys:
        p = os.path.join(ANIM_DIR, ck + ".webp")
        if not os.path.exists(p):
            raise SystemExit("缺少立绘帧: " + p)
        img_inline["anim:" + ck] = data_uri(p)
        copy_asset(p, os.path.join(site_anim_dir, ck + ".webp"))
        img_site["anim:" + ck] = "assets/anim/" + ck + ".webp"

    # 3 羊皮纸 UI 纹理
    for uk in UI_KEYS:
        p = os.path.join(UI_DIR, uk + ".webp")
        if not os.path.exists(p):
            raise SystemExit("缺少 UI 羊皮纸素材: " + p)
        img_inline[uk] = data_uri(p)
        copy_asset(p, os.path.join(site_ui_dir, uk + ".webp"))
        img_site[uk] = "assets/ui/" + uk + ".webp"

    # 迫真打字油印体子集 WOFF
    font_woff = os.path.join(FONT_DIR, "RealTypeWriter-subset.woff")
    if not os.path.exists(font_woff):
        raise SystemExit("缺少子集字体: " + font_woff + "（请先运行 subset_font.py）")
    font_uri = data_uri(font_woff, "font/woff")
    copy_asset(font_woff, os.path.join(site_font_dir, "RealTypeWriter-subset.woff"))

    font_css_inline = (
        '@font-face{font-family:"RealTypeWriter";'
        f'src:url("{font_uri}") format("woff");'
        'font-weight:100 900;font-style:normal;font-display:swap;}'
    )
    font_css_site = (
        '@font-face{font-family:"RealTypeWriter";'
        'src:url("assets/font/RealTypeWriter-subset.woff") format("woff");'
        'font-weight:100 900;font-style:normal;font-display:swap;}'
    )

    with open(os.path.join(HERE, "template_v41.html"), encoding="utf-8") as f:
        tpl = f.read()

    data_json = json.dumps(data, ensure_ascii=False, separators=(",", ":"))

    # 1. 单文件 HTML
    single_html = (
        tpl.replace("/*__FONT_CSS__*/", font_css_inline)
        .replace("/*__DATA__*/", data_json)
        .replace("/*__IMG__*/", json.dumps(img_inline, ensure_ascii=False, separators=(",", ":")))
    )
    single_path = os.path.join(VDIR, "满大人的铃v4.1-五线合编.html")
    with open(single_path, "w", encoding="utf-8") as f:
        f.write(single_html)

    # 2. 外链静态网页版
    site_html = (
        tpl.replace("/*__FONT_CSS__*/", font_css_site)
        .replace("/*__DATA__*/", data_json)
        .replace("/*__IMG__*/", json.dumps(img_site, ensure_ascii=False, separators=(",", ":")))
    )
    site_index = os.path.join(SITE_DIR, "index.html")
    with open(site_index, "w", encoding="utf-8") as f:
        f.write(site_html)

    # 3. 完整故事脚本.md
    export_script_md(data, os.path.join(VDIR, "满大人的铃v4.1-完整故事脚本.md"))

    print(f"Built single HTML: {single_path} ({os.path.getsize(single_path)/1024/1024:.2f} MB)")
    print(f"Built static site: {site_index} ({os.path.getsize(site_index)/1024:.1f} KB)")
    print(f"Font subset WOFF: {os.path.getsize(font_woff)/1024/1024:.2f} MB")
    print(f"Images: {len(data['scenes'])} scenes + {len(anim_keys)} chars + {len(UI_KEYS)} UI parchment | pendingPrompts: {len(pending)}")


if __name__ == "__main__":
    build()
