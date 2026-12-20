# -*- coding: utf-8 -*-
"""根据 narration_manifest.json 生成每一段的音频生成 prompt。"""
import os, json

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
src = os.path.join(VDIR, "assets", "voice", "narration_manifest.json")
d = json.load(open(src, encoding="utf-8"))

BASE = ("沿用@音频1的音色和讲述质感。沉稳的中年男性旁白，自然讲述，不要播音腔；"
        "{tone}。注意标点停顿：逗号、顿号处轻轻一顿，句号后稍停，破折号、省略号处停顿更久；"
        "语速随句子的情绪自然变化，不要匀速念稿。无背景音乐，无音效，只有人声。")
KIND = {
    "nar": "",
    "inner": "这是人物内心独白，声音更轻、更近、更慢，像在心里对自己说。",
    "ev": "这是一句突然发生的事件提示，语气比叙述更干脆一点，句前句后留半拍。",
    "ending": "这是结局正文，缓慢、沉静地回望，自然段之间停顿约一秒，收束句放慢并留余韵。",
}

out = []
for i, x in enumerate(d["items"], 1):
    tone = x["tone"]
    if x["kind"] == "ending":
        tone = "结局回望，沉静、克制、不煽情"
    p = BASE.format(tone=tone) + KIND.get(x["kind"], "") + "朗读：「" + x["text"] + "」"
    out.append({"i": i, "key": x["key"], "kind": x["kind"], "node": x["node"], "prompt": p})

dst = os.path.join(HERE, "narr_prompts.json")
json.dump(out, open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("wrote", dst, len(out), "total prompt chars", sum(len(x["prompt"]) for x in out))