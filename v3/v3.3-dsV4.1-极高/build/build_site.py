# -*- coding: utf-8 -*-
"""生成可上线部署的多文件站点版本：site/index.html + site/assets/**（外部引用，不内嵌 base64）。
单文件 HTML 体积 48MB 超出 doubao-html 20MiB 上限，故线上版拆为静态站点目录发布。
"""
import os, shutil, json, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_ds as B

SITE = os.path.join(B.VDIR, "满大人的铃v3.3-网页版")
AS = os.path.join(SITE, "assets")
for sub in ("img", "anim", "voice", "audio"):
    os.makedirs(os.path.join(AS, sub), exist_ok=True)


def copy(src, sub, name):
    dst = os.path.join(AS, sub, name)
    if not os.path.exists(dst) or os.path.getmtime(src) > os.path.getmtime(dst) or os.path.getsize(src) != os.path.getsize(dst):
        shutil.copyfile(src, dst)
    return "assets/%s/%s" % (sub, name)


def build():
    B.performance.write_manifest()
    img = {}
    # 场景图
    for s in B.SCENES.values():
        p = os.path.join(B.ROOT, "assets", "img", "opt", s["img"] + ".webp")
        if not os.path.exists(p):
            p = os.path.join(B.ROOT, "assets", "img", s["img"] + ".webp")
        img[s["img"]] = copy(p, "img", s["img"] + ".webp")
    # 人物关键帧
    ADIR = os.path.join(B.VDIR, "assets", "anim")
    for fn in sorted(set(v for mp in B.performance.ANIM.values() for v in mp.values())):
        p = os.path.join(ADIR, fn + ".webp")
        img["anim:" + fn] = copy(p, "anim", fn + ".webp")
    # v3.3：16 张旧 char_* 静态立绘已清理，不再复制/嵌入
    # 音频：台词与旁白统一取 v3.3 经裁剪/压缩停顿/响度归一的成品；音效/配乐取共用目录
    aud = {}
    for fn in sorted(os.listdir(B.VOICE)):
        if (fn.startswith("n_") or fn.startswith("v_")) and fn.endswith(".mp3"):
            aud[fn[:-4]] = copy(os.path.join(B.VOICE, fn), "voice", fn)
    # v3.3：只取本版本 assets/audio（seed-audio 生成的 4 首配乐），并清掉站点里旧程序化合成音频
    AUDIO = os.path.join(B.VDIR, "assets", "audio")
    keep = set()
    for fn in sorted(os.listdir(AUDIO)):
        if fn.endswith(".mp3"):
            keep.add(fn)
            aud[fn[:-4]] = copy(os.path.join(AUDIO, fn), "audio", fn)
    adir = os.path.join(AS, "audio")
    for fn in os.listdir(adir):
        if fn not in keep:
            os.remove(os.path.join(adir, fn))

    timing = {}
    tp = os.path.join(HERE, "timing.json")
    if os.path.exists(tp):
        with open(tp, encoding="utf-8") as f:
            timing = json.load(f)
    data = {"nodes": B.NODES, "endings": B.ENDINGS, "refs": B.REFS, "cast": B.CAST,
            "scenes": B.SCENES, "mood": B.MOOD, "endingMood": B.ENDING_MOOD,
            "anim": B.performance.ANIM, "motion": B.performance.MOTION, "cue": B.performance.CUE,
            "timing": timing}
    with open(os.path.join(HERE, "template_ds.html"), encoding="utf-8") as f:
        tpl = f.read()
    html = tpl.replace("/*__DATA__*/", json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    html = html.replace("/*__IMG__*/", json.dumps(img, ensure_ascii=False, separators=(",", ":")))
    html = html.replace("/*__AUD__*/", json.dumps(aud, ensure_ascii=False, separators=(",", ":")))
    out = os.path.join(SITE, "index.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print("site written:", out, round(len(html.encode("utf-8")) / 1024, 1), "KB; img", len(img), "aud", len(aud))


if __name__ == "__main__":
    B.validate()
    build()