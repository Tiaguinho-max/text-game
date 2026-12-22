# -*- coding: utf-8 -*-
"""从《满大人的铃-分支总图（五线合编）.html》无损提取 #story-data，
拆分「序」为三幕，标注对白说话人（零改字），提取 8 条原著引文，
计算五线分组路线树拓扑分层坐标，并校验与原 StoryEngine witness 路径完全一致。
"""
import os
import re
import json
import sys
from collections import deque, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
ROOT = os.path.dirname(VDIR)
SRC_HTML = os.path.join(ROOT, "满大人的铃-分支总图（五线合编）.html")

sys.path.insert(0, HERE)
import story_meta as M

# 对白归属关键词表（优先级从高到低，用于仅追加 block.who 元数据，绝不改写 text）
SPEAKER_PATTERNS = [
    ("visitor", ["青衣人", "那人用金属般的嗓音", "那人继续说", "那人说", "他抬起伞尖"]),
    ("silvestre", ["西尔韦斯特雷", "胖先生"]),
    ("gabriel", ["加百列"]),
    ("candida", ["坎迪达"]),
    ("jinghe", ["静和"]),
    ("sato", ["萨托"]),
    ("dixinfu", ["狄鑫福", "狄大人"]),
    ("felisberto", ["费利斯贝尔托"]),
    ("ferreira", ["费雷拉"]),
    ("ines", ["伊内丝"]),
    ("beatriz", ["贝阿特丽丝"]),
    ("priest", ["神父", "神甫", "教会人士"]),
    ("coseiro", ["科塞罗", "中尉"]),
    ("cabrita", ["卡布里塔"]),
    ("joao", ["若昂"]),
    ("marques", ["马尔克斯太太", "房东太太"]),
    ("servant", ["小厮"]),
    ("old_prisoner", ["隔床老人", "老人问", "缺了两颗门牙的老人"]),
    ("laowu", ["老吴", "老匠人", "老师傅"]),
    ("steward", ["账房先生"]),
    ("general", ["卡米洛夫", "将军"]),
    ("hostess", ["女主人"]),
    ("clerk", ["警员", "伙计", "职员", "邮差", "学徒", "排字工人", "侍者", "车夫", "掌柜", "老板", "法官", "律师"]),
    ("you", ["你问", "你说", "你答", "你回复", "你低着头", "你喊", "你喊住", "你笑", "你道", "你叫"]),
]

# 仅根据引号外的叙述部分判断谁在说话，防止引号内提到他人姓名误判
def detect_speaker(text, node_cast, prev_who):
    if "“" not in text or "”" not in text:
        return None
    stripped = text.strip()
    # 去掉引号内文本，只保留旁白归属部分
    outside = re.sub(r"“[^”]*”", "", stripped)
    # 1. 显式归属词匹配（优先检查「你问/你说」）
    # 特别处理："“……”你问" / "“……”你说"
    if re.search(r"”\s*你(?:问|说|答|回|道|笑|喊|叫|忙说|叹|念|写)", stripped) or re.search(r"你(?:低着头|闷声|老老实实|只好|赶紧|便|又|轻声|笑着|开口|冷冷地)?(?:回复|说|问|答|道|喊)[：:，,]", outside):
        return "you"
    for who, kws in SPEAKER_PATTERNS:
        if who == "you":
            continue
        for kw in kws:
            if kw in outside:
                # 排除 "……问他" / "你替……" 之类非说话人情形
                if who == "you":
                    continue
                if re.search(re.escape(kw) + r"[^。！？；]{0,10}(?:说|问|答|道|笑|喊|叫|劝|哼|叹|念|读|插|接|回|补|嘟囔|嚷|骂|催|告|译)", outside):
                    return who
    for who, kws in SPEAKER_PATTERNS:
        if who == "you":
            continue
        for kw in kws:
            if kw in outside and ("说" in outside or "问" in outside or "答" in outside or "道" in outside or "：" in outside):
                return who

    # 2. 纯引号段落：结合前一段说话人与场上对手交替推断
    if stripped.startswith("“") and stripped.endswith("”"):
        cast_ids = [c["id"] for c in (node_cast or [])]
        # 特例：D 线里主角是狄鑫福
        self_id = "dixinfu" if ("dixinfu" in cast_ids and "teodoro" not in cast_ids) else "teodoro"
        partners = [cid for cid in cast_ids if cid not in (self_id, "teodoro")]
        if partners:
            p0 = partners[0]
            if prev_who in ("you", self_id):
                return p0
            if prev_who == p0:
                return "you"
            return p0
        if prev_who in ("you", "teodoro", "dixinfu"):
            return None
        return prev_who
    return None


def split_xu(xu_node):
    """按 3 个 heading 无损拆分为 序-1 / 序-2 / 序-3。"""
    blocks = xu_node["blocks"]
    h_idxs = [i for i, b in enumerate(blocks) if b["kind"] == "heading"]
    if len(h_idxs) != 3:
        raise ValueError("预期「序」包含 3 个 heading，实际 %d 个" % len(h_idxs))
    b1 = blocks[h_idxs[0]:h_idxs[1]]
    b2 = blocks[h_idxs[1]:h_idxs[2]]
    b3 = blocks[h_idxs[2]:]

    n1 = {
        "id": "序-1",
        "route": "序",
        "origId": "序",
        "title": b1[0]["text"],
        "type": "scene",
        "blocks": b1[1:],  # 标题已在左上 HUD 展示，同时用 origHeading 留档校验
        "origHeading": b1[0]["text"],
        "choices": [{"index": 0, "label": "", "text": "翻开那本旧书", "to": "序-2", "synthetic": True}],
        "syntheticChoice": True,
    }
    n2 = {
        "id": "序-2",
        "route": "序",
        "origId": "序",
        "title": b2[0]["text"],
        "type": "scene",
        "blocks": b2[1:],
        "origHeading": b2[0]["text"],
        "choices": [{"index": 0, "label": "", "text": "抬起头，看向桌子另一边", "to": "序-3", "synthetic": True}],
        "syntheticChoice": True,
    }
    c3 = []
    for i, c in enumerate(xu_node["choices"]):
        cc = dict(c)
        cc["index"] = i
        c3.append(cc)
    n3 = {
        "id": "序-3",
        "route": "序",
        "origId": "序",
        "title": b3[0]["text"],
        "type": "scene",
        "blocks": b3[1:],
        "origHeading": b3[0]["text"],
        "choices": c3,
        "references": xu_node.get("references", []),
    }

    # 字节级无损校验
    recon = []
    for nx in (n1, n2, n3):
        recon.append(("heading", nx["origHeading"]))
        for b in nx["blocks"]:
            recon.append((b["kind"], b["text"]))
    orig = [(b["kind"], b["text"]) for b in blocks]
    assert recon == orig, "序章拆分后文本不一致！"
    return [n1, n2, n3]


def build_ref_source(nid, text):
    if "腐烂的人" in text or "中央帝国" in text:
        return ("《满大人》", "直引", "青衣人诱使特奥多罗敲钟时的「物质流转」辩词")
    if "监禁生活" in text or "读不到报纸" in text:
        return ("《男看护》", "直引", "离职看护人对乡间宅邸与世隔绝生活的自白")
    if "讽刺般的幸运" in text or "厌恶" in text:
        return ("《男看护》", "直引", "面对意外遗产时的厌恶与拒绝")
    if "该隐" in text:
        return ("《男看护》", "直引", "隐瞒死因后直面尸体的终生梦魇")
    if "打架" in text or "自卫" in text:
        return ("《男看护》", "直引", "坦白冲突后为自己寻得的自卫辩解")
    if "登山宝训" in text or "占有的人有福了" in text:
        return ("《男看护》", "直引", "以占有替代良知的墓志铭")
    if "施舍" in text or "赎罪" in text:
        return ("《男看护》", "直引", "以善行抵偿罪责的自我宽恕")
    if "芸香" in text:
        return ("《男看护》", "直引", "带着罪恶祈求宽恕的尾声独白")
    return ("原著引文", "直引", nid)


def compute_tree_layout(nodes, route_key):
    """为单条路线计算无重叠的分层有向图布局坐标。"""
    if route_key == "序":
        rids = ["序-1", "序-2", "序-3"]
        allowed_set = set(rids)
    elif route_key == "B":
        rids = [nid for nid, n in nodes.items() if n["route"] in ("BC", "B")]
        allowed_set = set(rids)
    elif route_key == "C":
        rids = [nid for nid, n in nodes.items() if n["route"] in ("BC", "C")]
        allowed_set = set(rids)
    else:
        rids = [nid for nid, n in nodes.items() if n["route"] == route_key]
        allowed_set = set(rids)

    edges = []
    adj = defaultdict(list)
    indeg = {nid: 0 for nid in rids}
    for nid in rids:
        n = nodes[nid]
        targets = []
        if n["type"] == "gate":
            targets = [r["to"] for r in n.get("rules", [])]
        else:
            targets = [c["to"] for c in n.get("choices", []) if not c.get("rewind")]
        seen_t = set()
        for t in targets:
            if t in allowed_set and t not in seen_t and t != nid:
                seen_t.add(t)
                edges.append([nid, t])
                adj[nid].append(t)
                indeg[t] = indeg.get(t, 0) + 1

    # 最长路径分层 (Kahn / relaxation)
    roots = [nid for nid in rids if indeg.get(nid, 0) == 0]
    if not roots:
        roots = [rids[0]]
    layer = {nid: 0 for nid in rids}
    # 拓扑放松
    q = deque(roots)
    visited_order = []
    ind_copy = dict(indeg)
    while q:
        u = q.popleft()
        visited_order.append(u)
        for v in adj[u]:
            if layer[v] < layer[u] + 1:
                layer[v] = layer[u] + 1
            ind_copy[v] -= 1
            if ind_copy[v] == 0:
                q.append(v)

    # 结局节点尽量推到最后一层（尾声保持在结局五后面）
    max_l = max(layer.values()) if layer else 0
    for nid in rids:
        if nodes[nid]["type"] in ("ending", "stop"):
            layer[nid] = max(layer[nid], max_l if nid != "尾声" else max_l + 1)
    if "尾声" in layer and "结局五" in layer:
        layer["尾声"] = max(layer["尾声"], layer["结局五"] + 1)

    groups = defaultdict(list)
    for nid in rids:
        groups[layer[nid]].append(nid)

    # 稳定排序：按原定义顺序与父层顺序尽量减少交叉
    idx_map = {nid: i for i, nid in enumerate(rids)}
    W, H = 136, 42
    GAP_X, GAP_Y = 44, 18
    PAD_X, PAD_Y = 26, 26
    max_rows = max(len(g) for g in groups.values()) if groups else 1
    total_h = PAD_Y * 2 + max_rows * H + max(0, max_rows - 1) * GAP_Y
    max_col = max(groups.keys()) if groups else 0
    total_w = PAD_X * 2 + (max_col + 1) * W + max(0, max_col) * GAP_X

    pos = {}
    for col in sorted(groups.keys()):
        col_nodes = sorted(groups[col], key=lambda x: idx_map.get(x, 0))
        col_h = len(col_nodes) * H + max(0, len(col_nodes) - 1) * GAP_Y
        y0 = (total_h - col_h) / 2
        for row, nid in enumerate(col_nodes):
            x = PAD_X + col * (W + GAP_X)
            y = y0 + row * (H + GAP_Y)
            pos[nid] = [round(x, 1), round(y, 1)]

    return {
        "nodes": rids,
        "pos": pos,
        "edges": edges,
        "w": round(total_w, 1),
        "h": round(total_h, 1),
        "cardW": W,
        "cardH": H,
    }


def compile_data():
    with open(SRC_HTML, encoding="utf-8") as f:
        html = f.read()
    sm = re.search(r'<script id="story-data" type="application/json">(.*?)</script>', html, re.S)
    mm = re.search(r'<script id="map-data" type="application/json">(.*?)</script>', html, re.S)
    if not sm or not mm:
        raise RuntimeError("未找到 #story-data 或 #map-data")
    src_data = json.loads(sm.group(1))
    map_data = json.loads(mm.group(1))

    raw_nodes = src_data["nodes"]
    nodes = {}
    refs = {}
    ref_seq = 1

    for nid, n in raw_nodes.items():
        if nid == "序":
            xu_parts = split_xu(n)
            for part in xu_parts:
                nodes[part["id"]] = part
        else:
            nn = dict(n)
            if nn.get("choices"):
                chs = []
                for i, c in enumerate(nn["choices"]):
                    cc = dict(c)
                    cc["index"] = i
                    chs.append(cc)
                nn["choices"] = chs
            nodes[nid] = nn

    # 校验全部节点都有舞台元数据
    missing_stage = [nid for nid in nodes if nid not in M.NODE_STAGE]
    if missing_stage:
        raise SystemExit("缺少 NODE_STAGE 定义: %s" % missing_stage)

    # 注入 scene / cast / rain / refs / 对白说话人标注
    for nid, n in nodes.items():
        st = M.NODE_STAGE[nid]
        assert st["scene"] in M.SCENES, "未知场景: %s -> %s" % (nid, st["scene"])
        for c in st["cast"]:
            assert c["id"] in M.ANIM, "角色无立绘帧: %s -> %s" % (nid, c["id"])
            assert c["expr"] in M.ANIM[c["id"]], "立绘帧不存在: %s -> %s.%s" % (nid, c["id"], c["expr"])
        n["scene"] = st["scene"]
        n["cast"] = st["cast"]
        n["rain"] = bool(st.get("rain", False))

        # 提取 references -> REFS
        if n.get("references"):
            rkeys = []
            for rtxt in n["references"]:
                rk = "R%d" % ref_seq
                ref_seq += 1
                src_name, kind, pos_desc = build_ref_source(nid, rtxt)
                refs[rk] = {"src": src_name, "kind": kind, "text": rtxt, "pos": pos_desc, "node": nid}
                rkeys.append(rk)
            n["ref"] = rkeys[0]
            n["refs"] = rkeys

        # 对白说话人标注（绝不修改 text）
        prev_who = None
        for b in n.get("blocks", []):
            if b["kind"] == "paragraph":
                who = detect_speaker(b["text"], st["cast"], prev_who)
                if who:
                    b["who"] = who
                    if who == "you":
                        b["label"] = "你"
                    else:
                        b["label"] = M.CAST.get(who, {}).get("name", who)
                    prev_who = who

    # 组装 37 个结局元数据
    endings = {}
    for gcode, gname, ekeys in M.ENDING_GROUPS:
        for ek in ekeys:
            assert ek in nodes, "结局节点不存在: %s" % ek
            em = M.ENDING_META[ek]
            en = nodes[ek]
            ref_key = en.get("ref")
            if em.get("inheritFrom") and not ref_key:
                ref_key = nodes[em["inheritFrom"]].get("ref")
            endings[ek] = {
                "id": ek,
                "route": gcode,
                "routeName": gname,
                "letter": em["letter"],
                "title": en["title"],
                "motive": em["motive"],
                "cond": em["cond"],
                "scene": en["scene"],
                "ref": ref_key,
                "inheritFrom": em.get("inheritFrom"),
                "epilogue": en.get("epilogue"),
            }

    # 为结局 1 补挂 ref（继承 B-04B）
    if endings["结局 1"]["ref"] and not nodes["结局 1"].get("ref"):
        nodes["结局 1"]["ref"] = endings["结局 1"]["ref"]

    # 计算 6 个分页标签的路线树拓扑布局
    tree_layout = {}
    for rk, _ in M.ROUTE_TABS:
        tree_layout[rk] = compute_tree_layout(nodes, rk)

    # 校验所有跳转目标合法
    broken = []
    for nid, n in nodes.items():
        if n["type"] == "gate":
            for r in n.get("rules", []):
                if r["to"] not in nodes:
                    broken.append((nid, r["to"]))
        else:
            for c in n.get("choices", []):
                if c["to"] not in nodes:
                    broken.append((nid, c["to"]))
    if broken:
        raise SystemExit("存在断链: %s" % broken)

    # 校验可达性（从 序-1 出发）
    seen = {"序-1"}
    dq = deque(["序-1"])
    while dq:
        u = dq.popleft()
        n = nodes[u]
        outs = [r["to"] for r in n.get("rules", [])] if n["type"] == "gate" else [c["to"] for c in n.get("choices", [])]
        for t in outs:
            if t in nodes and t not in seen:
                seen.add(t)
                dq.append(t)
    lost = sorted(set(nodes) - seen)
    if lost:
        raise SystemExit("存在不可达节点: %s" % lost)

    # 干跑全部 witness 路径（将原步骤前插入 [0, 0] 跳过 序-1 -> 序-2 -> 序-3）
    def allowed(rule, flags, visited):
        if not rule:
            return True
        if rule.get("has") and rule["has"] not in flags:
            return False
        if rule.get("lacks") and rule["lacks"] in flags:
            return False
        if rule.get("visitedAny") and not any(t in visited for t in rule["visitedAny"]):
            return False
        return True

    def sim_new(orig_steps):
        steps = [0, 0] + list(orig_steps)
        cur = "序-1"
        flags, visited = set(), set()
        pos = 0
        gcnt = 0
        while True:
            n = nodes[cur]
            if gcnt > 10:
                raise RuntimeError("gate 循环: " + cur)
            for fl in n.get("onEnter", []):
                flags.add(fl)
            if cur.startswith("序-"):
                visited.add("序")
            if n["type"] == "gate":
                hits = [r for r in n["rules"] if allowed(r.get("when"), flags, visited)]
                assert len(hits) == 1, "gate 不唯一: %s" % cur
                visited.add(cur)
                cur = hits[0]["to"]
                gcnt += 1
                continue
            if pos == len(steps):
                return cur, sorted(flags), len([b for b in n.get("blocks", []) if allowed(b.get("when"), flags, visited)])
            ix = steps[pos]
            pos += 1
            ch = n["choices"][ix]
            assert allowed(ch.get("when"), flags, visited), "选项不可见: %s[%d]" % (cur, ix)
            for fl in ch.get("set", []):
                flags.add(fl)
            visited.add(cur)
            cur = ch["to"]

    def sim_orig(orig_steps):
        cur = src_data["start"]
        flags, visited = set(), set()
        pos = 0
        gcnt = 0
        while True:
            n = raw_nodes[cur]
            for fl in n.get("onEnter", []):
                flags.add(fl)
            if n["type"] == "gate":
                hits = [r for r in n["rules"] if allowed(r.get("when"), flags, visited)]
                cur = hits[0]["to"]
                gcnt += 1
                continue
            if pos == len(orig_steps):
                return cur, sorted(flags), len([b for b in n.get("blocks", []) if allowed(b.get("when"), flags, visited)])
            ix = orig_steps[pos]
            pos += 1
            ch = n["choices"][ix]
            for fl in ch.get("set", []):
                flags.add(fl)
            visited.add(cur)
            cur = ch["to"]

    witness_checked = 0
    for target_id, paths in map_data.get("witness", {}).items():
        for p in paths:
            r_new = sim_new(p)
            r_orig = sim_orig(p)
            if target_id == "序":
                assert r_new[0] == "序-3" and r_orig[0] == "序", "序 witness 异常"
            else:
                assert r_new == r_orig, "witness 不一致 %s %s: new=%s orig=%s" % (target_id, p, r_new, r_orig)
            witness_checked += 1

    # 汇总数据
    dialogue_count = sum(1 for n in nodes.values() for b in n.get("blocks", []) if b.get("who"))
    data = {
        "title": src_data["title"],
        "start": "序-1",
        "routes": M.ROUTES,
        "routeTabs": [{"id": k, "label": v} for k, v in M.ROUTE_TABS],
        "nodes": nodes,
        "endings": endings,
        "endingGroups": [{"route": r, "name": nm, "keys": ks} for r, nm, ks in M.ENDING_GROUPS],
        "refs": refs,
        "cast": M.CAST,
        "scenes": M.SCENES,
        "anim": M.ANIM,
        "motion": M.MOTION,
        "cue": M.CUE,
        "treeLayout": tree_layout,
    }
    print("Compile OK:")
    print(f"  nodes={len(nodes)}, endings={len(endings)}, refs={len(refs)}, scenes={len(M.SCENES)}, cast_anim={len(M.ANIM)}")
    print(f"  tagged dialogue blocks={dialogue_count}, witness paths verified={witness_checked}")
    return data, src_data, map_data


if __name__ == "__main__":
    data, _, _ = compile_data()
    out = os.path.join(HERE, "_compiled_preview.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print("Wrote preview:", out)
