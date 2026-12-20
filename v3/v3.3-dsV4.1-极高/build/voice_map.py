# -*- coding: utf-8 -*-
"""按 NODES 的遍历顺序，为每句台词分配配音键 v_<who>_NN。

编号规则与 align_cut.py 完全一致：按模块加载顺序（nodes0..nodes4, endings），
遍历每个节点的 blocks，对 who 属于 VOICE_WHO 的 line 块从 01 起依次编号。
这样「第 i 次生成的 v_<who>_NN.mp3」永远对应「第 i 句 <who> 的台词」。
"""

VOICE_WHO = ["visitor", "you", "sofia", "priest", "felisberto",
             "miguel", "ferreira", "policeman", "marcelo", "wife"]


def assign(nodes):
    cnt = {}
    for nid, n in nodes.items():
        for b in n.get("blocks", []):
            if b.get("t") == "line" and b.get("who") in VOICE_WHO:
                cnt[b["who"]] = cnt.get(b["who"], 0) + 1
                b["voice"] = "v_%s_%02d" % (b["who"], cnt[b["who"]])
    return cnt