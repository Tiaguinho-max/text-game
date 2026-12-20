# -*- coding: utf-8 -*-
"""生成 narration_manifest.json（供批量旁白生成与构建校验共用）。"""
import os, sys, json

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import nodes0, nodes1, nodes2, nodes3, nodes4, endings  # noqa: E402
import narr_map  # noqa: E402

NODES = {}
for m in (nodes0, nodes1, nodes2, nodes3, nodes4, endings):
    NODES.update(m.NODES)
ENDINGS = endings.ENDINGS

ENDING_MOOD = {
    "甲-A": "ledger", "甲-B": "temple", "甲-C": "cold", "甲-D": "poverty",
    "乙-A": "dark", "乙-B": "dark", "乙-C": "white",
    "丙-A": "poverty", "隐-1": "white", "隐-2": "ledger",
    "男-1": "cold", "男-2": "poverty", "男-3": "dark", "男-4": "ledger",
    "男-5": "ledger", "男-6": "warm", "男-7": "dark",
    "罪-01": "office", "罪-02": "dark", "罪-03": "ledger",
    "罪-04A": "warm", "罪-04B": "cold",
}
for k, e in ENDINGS.items():
    e["_mood"] = ENDING_MOOD.get(k, "ending")

count, items = narr_map.assign(NODES, ENDINGS)
out = os.path.join(VDIR, "assets", "voice", "narration_manifest.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump({"count": count, "items": items}, f, ensure_ascii=False, indent=1)

chars = sum(len(x["text"]) for x in items)
by_kind = {}
for x in items:
    by_kind[x["kind"]] = by_kind.get(x["kind"], 0) + 1
print("count=%d chars=%d by_kind=%s" % (count, chars, by_kind))
print("wrote", out)