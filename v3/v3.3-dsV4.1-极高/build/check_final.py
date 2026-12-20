# -*- coding: utf-8 -*-
"""最终检查：HTML 内嵌配音与 DATA 里的 voice 键一一对应；甲2 文案与录音一致。"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import nodes0, nodes1, nodes2, nodes3, nodes4, endings, voice_map  # noqa: E402

N = {}
for mm in (nodes0, nodes1, nodes2, nodes3, nodes4, endings):
    N.update(mm.NODES)
voice_map.assign(N)
h = open(os.path.join(VDIR, "满大人的铃v3.1-dsV4.1-极高.html"), encoding="utf-8").read()
lines = [(nid, b["voice"]) for nid, n in N.items() for b in n["blocks"] if b.get("t") == "line"]
print("line blocks", len(lines), "unique voice keys", len(set(v for _, v in lines)))
miss = [v for _, v in lines if ('"%s":"data:audio/mpeg' % v) not in h]
print("not embedded in html:", miss or "none")
print("甲2 text ok:", "那笔财产已经转到你名下了" in h)
au = open(os.path.join(VDIR, "配音试听.html"), encoding="utf-8").read()
print("audition clips:", au.count("<audio id="), "| missing src:", [v for _, v in lines if ("assets/voice/%s.mp3" % v) not in au] or "none")