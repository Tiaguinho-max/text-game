# -*- coding: utf-8 -*-
"""为所有非台词剧情文本分配固定旁白键 n_0001…，并给出每段的语气类别。

遍历顺序与前端渲染/构建一致：节点 blocks → 各 choice 的 out blocks → 结局正文。
只朗读 nar / inner / ev / 结局正文；sub 玩法提示、选项、按钮不分配。
"""

VOICED = ("nar", "inner", "ev", "event")

TONE_BY_MOOD = {
    "rain": "雨夜独白，稍慢、压低，句尾收住",
    "hush": "安静夜晚，轻声、放缓，像回忆",
    "devil": "桌边对谈，低沉克制，暗藏压迫感",
    "bell": "钟声之后，短句清晰，带一点不安的空寂",
    "dawn": "天将亮未亮，清醒、偏冷",
    "ledger": "账房与数字，冷静、干燥、条理清楚",
    "warm": "家中烟火气，柔和但不过分亲昵",
    "cold": "冷峻克制，句与句之间略作停顿",
    "manor": "旧宅阴郁，压低声音，节奏缓慢",
    "temple": "庵门清寂，平缓、干净、留白",
    "white": "白盲世界，空旷、发轻、略慢",
    "dark": "黑夜与冲突，紧绷、压低、停顿更重",
    "tavern": "酒馆闲谈，略放松但保持叙事感",
    "office": "预审官办公室，干冷、清晰、有分寸",
    "rossio": "广场黄昏，放缓、带暮色与距离感",
    "poverty": "清贫生活，朴素、缓慢、带疲惫",
    "ending": "结局回望，缓慢、沉静，段间停顿明显",
    "ending_warm": "温和结局，平静、释然、语速偏慢",
    "china": "京华旧事，遥远、缓慢，带一点旧宅的回声",
}


def assign(nodes, endings):
    """就地给每个朗读块挂上 narr 键，给结局挂上 voice 键；返回统计。"""
    cnt = 0
    items = []

    def put_block(nid, mood, b):
        nonlocal cnt
        if b.get("t") in ("nar", "inner", "ev"):
            cnt += 1
            key = "n_%04d" % cnt
            b["narr"] = key
            items.append({
                "key": key,
                "kind": b["t"],
                "node": nid,
                "mood": mood,
                "tone": TONE_BY_MOOD.get(mood, "沉稳、自然的文学旁白"),
                "text": b["text"],
            })

    for nid, n in nodes.items():
        mood = n.get("mood", "")
        for b in n.get("blocks", []):
            put_block(nid, mood, b)
        for c in n.get("choices", []):
            for ob in c.get("out", []) or []:
                put_block(nid, mood, ob)
    for k, e in endings.items():
        cnt += 1
        key = "n_%04d" % cnt
        e["voice"] = key
        mood = e.get("_mood", "ending")
        items.append({
            "key": key,
            "kind": "ending",
            "node": k,
            "mood": mood,
            "tone": "结局回望，缓慢、沉静，段间停顿明显；收束句放慢并留余韵",
            "text": e["body"],
        })
    # v3.3：事件块（event）补录旁白，追加在既有编号之后，不打乱 n_0001…n_0279 的既有语音
    for nid, n in nodes.items():
        mood = n.get("mood", "")
        for b in n.get("blocks", []):
            if b.get("t") == "event":
                cnt += 1
                key = "n_%04d" % cnt
                b["narr"] = key
                items.append({"key": key, "kind": "event", "node": nid, "mood": mood,
                              "tone": TONE_BY_MOOD.get(mood, "沉稳、自然的文学旁白"), "text": b["text"]})
    return cnt, items