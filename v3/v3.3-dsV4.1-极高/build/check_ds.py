# -*- coding: utf-8 -*-
"""结构检查：可达性、孤立节点、结局覆盖、选项数、字号与文本量统计。"""
import sys, os
from collections import deque
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import nodes0, nodes1, nodes2, nodes3, nodes4, endings, refs

NODES = {}
for m in (nodes0, nodes1, nodes2, nodes3, nodes4, endings):
    NODES.update(m.NODES)
END = endings.ENDINGS

KIND = {
    "jia": ["甲-A", "甲-B", "甲-C", "隐-2"],
    "nurse2": ["男-2", "男-3"], "nurse4": ["男-4", "男-5"], "nurse6": ["男-6", "男-7"],
    "crime4": ["罪-04A", "罪-04B"], "crime": ["罪-01", "罪-02"],
}

seen, dq, targets = {"0-01"}, deque(["0-01"]), set()
while dq:
    nid = dq.popleft()
    n = NODES[nid]
    outs = ([n["next"]] if n.get("next") else []) + [c["to"] for c in n.get("choices", [])]
    if not outs:
        print("DEAD END (no exit):", nid)
    for t in outs:
        if t.startswith("@END:"):
            k = t[5:]
            for e in KIND.get(k, [k]):
                targets.add(e)
        elif t in END:
            targets.add(t)
        elif t in NODES:
            if t not in seen:
                seen.add(t); dq.append(t)
        else:
            print("BROKEN:", nid, "->", t)

print("nodes total %d, reachable %d" % (len(NODES), len(seen)))
print("unreachable:", sorted(set(NODES) - seen))
print("endings total %d, targeted %d" % (len(END), len(targets)))
print("endings never targeted:", sorted(set(END) - targets))
print("unknown targets:", sorted(targets - set(END)))
for nid, n in NODES.items():
    if n.get("choices") and len(n["choices"]) > 5:
        print("too many choices:", nid, len(n["choices"]))
    if not n.get("blocks"):
        print("empty node:", nid)
    if not n.get("ref"):
        print("no ref:", nid)
    longest = max((len(b.get("text", "")) for b in n["blocks"]), default=0)
    if longest > 260:
        print("long block:", nid, longest)
print("refs used:", len({n.get("ref") for n in NODES.values() if n.get("ref")} |
                        {e.get("ref") for e in END.values()}))
print("voice lines:", sum(1 for n in NODES.values() for b in n["blocks"] if b.get("voice")))