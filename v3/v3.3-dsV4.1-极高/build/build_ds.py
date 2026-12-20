# -*- coding: utf-8 -*-
"""把剧本数据编译成 故事脚本.md 与 单文件游戏.html（dsV4.1 版）。
用法：python build_ds.py
"""
import os
import sys
import json
import base64

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)          # v3.1 版本目录（产物与配音都放这里）
ROOT = os.path.dirname(VDIR)          # v3/（共用图片与配乐素材）
VOICE = os.path.join(VDIR, "assets", "voice")
OUT = VDIR
sys.path.insert(0, HERE)

import nodes0, nodes1, nodes2, nodes3, nodes4, endings  # noqa: E402
import refs as R  # noqa: E402
import voice_map  # noqa: E402
import narr_map  # noqa: E402
import performance  # noqa: E402
# v3.3：表演提示表不允许重复键（否则后写覆盖先写，动态入退场会静默失效）
import re as _re, collections as _col
_psrc = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "performance.py"), encoding="utf-8").read()
_ci = _psrc.index("CUE = {"); _cj = _psrc.index("\n}", _ci)
_ck = _re.findall(r'^\s*"([^"]+)":\s*\{', _psrc[_ci:_cj], _re.M)
_dup = [k for k, v in _col.Counter(_ck).items() if v > 1]
if _dup:
    raise SystemExit("duplicate cue keys: %s" % _dup)

NODES = {}
for m in (nodes0, nodes1, nodes2, nodes3, nodes4, endings):
    NODES.update(m.NODES)

ENDINGS = endings.ENDINGS
REFS = R.REFS

# 给每一句台词挂上配音键 v_<who>_NN（全剧 79 句，全部为整段录音切分）
VOICE_COUNTS = voice_map.assign(NODES)
NARR_COUNT = 0

CAST = {
    "teodoro": {"name": "特奥多罗", "sub": "财政衙门誊录文书", "color": "#d8c79f"},
    "visitor": {"name": "青衣人", "sub": "桌子另一边的来客", "color": "#7fb3ac"},
    "visitor_white": {"name": "白衣人", "sub": "桌子另一边的来客", "color": "#e6e0d2"},
    "wife": {"name": "妻", "sub": "在家替人缝补", "color": "#d9b6a5"},
    "laozhou": {"name": "老周", "sub": "从前的同桌", "color": "#c9b18d"},
    "comprador": {"name": "买办", "sub": "钱庄里的中间人", "color": "#c9a96a"},
    "jinghe": {"name": "静和", "sub": "满大人之女", "color": "#b9c4c6"},
    "felisberto": {"name": "费利斯贝尔托", "sub": "乡间宅邸的主人", "color": "#c08a76"},
    "priest": {"name": "教会人士", "sub": "差事的介绍人", "color": "#a9a9a9"},
    "miguel": {"name": "米格尔", "sub": "印刷所排字工", "color": "#c2a26a"},
    "ferreira": {"name": "费雷拉", "sub": "预审官", "color": "#9fa8a3"},
    "sofia": {"name": "索菲娅", "sub": "靠洗衣与缝补为生", "color": "#c9a3a3"},
    "nicola": {"name": "尼科拉", "sub": "修门窗的年轻工人", "color": "#b3a184"},
    "marcelo": {"name": "马塞洛", "sub": "小酒馆里的熟人", "color": "#b0a08a"},
    "policeman": {"name": "警察", "sub": "", "color": "#9a9a9a"},
    "you": {"name": "你", "sub": "", "color": "#d8c79f"},
}

SCENES = {
    "attic": {"name": "阁楼 · 孔塞桑巷一百零六号", "img": "scene_attic"},
    "table": {"name": "桌面 · 烛光与书页", "img": "scene_table"},
    "beijing": {"name": "北京 · 满大人宅邸", "img": "scene_beijing"},
    "bank": {"name": "钱庄账房", "img": "scene_bank"},
    "home": {"name": "家中 · 窗边的针线桌", "img": "scene_home"},
    "manor": {"name": "近郊宅邸 · 老人的卧室", "img": "scene_manor"},
    "temple": {"name": "广州城西 · 庵堂山门", "img": "scene_temple"},
    "parlor": {"name": "钱庄会客厅", "img": "scene_parlor"},
    "white": {"name": "白盲之城", "img": "scene_white"},
    "infirmary": {"name": "旧检疫所 · 大病房", "img": "scene_infirmary"},
    "alfama": {"name": "阿尔法玛 · 石阶小巷", "img": "scene_alfama"},
    "rossio": {"name": "罗西奥广场 · 黄昏", "img": "scene_rossio"},
    "office": {"name": "警察分局 · 预审官办公室", "img": "scene_office"},
    "tavern": {"name": "阿尔法玛 · 小酒馆", "img": "scene_tavern"},
    "church": {"name": "小教堂", "img": "scene_church"},
    "portrait": {"name": "满大人的小像", "img": "scene_portrait"},
    "poverty": {"name": "清贫的家", "img": "scene_poverty"},
}

# v3.3：删除 16 张旧 char_* 静态立绘（0 引用，省 1.6MB）
MOOD = {
    # v3.3：只保留 seed-audio 生成的 4 首配乐；原映射到早期「铃铛纸游」程序化配乐的情绪一律留空（不播 BGM）
    "rain": "",
    "hush": "",
    "devil": "",
    "bell": "",
    "dawn": "",
    "ledger": "",
    "warm": "",
    "cold": "",
    "manor": "",
    "china": "bgm_china",
    "temple": "bgm_temple",
    "white": "bgm_white",
    "dark": "",
    "tavern": "bgm_fado",
    "office": "",
    "rossio": "bgm_fado",
    "poverty": "",
    "ending": "",
    "ending_warm": "",
}
ENDING_MOOD = {
    "甲-A": "ledger", "甲-B": "temple", "甲-C": "rossio", "甲-D": "poverty",
    "乙-A": "dark", "乙-B": "dark", "乙-C": "white",
    "丙-A": "poverty", "隐-1": "white", "隐-2": "ledger",
    "男-1": "rossio", "男-2": "poverty", "男-3": "dark", "男-4": "ledger",
    "男-5": "office", "男-6": "warm", "男-7": "dark",
    "罪-01": "office", "罪-02": "dark", "罪-03": "ledger",
    "罪-04A": "warm", "罪-04B": "cold",
}
for _k, _e in ENDINGS.items():
    _e["_mood"] = ENDING_MOOD.get(_k, "ending")
# 给所有非台词剧情文本（nar/inner/ev，含选项结果段落）与 22 段结局正文挂上固定旁白键 n_XXXX
NARR_COUNT, NARR_ITEMS = narr_map.assign(NODES, ENDINGS)


def data_uri(path, mime):
    with open(path, "rb") as f:
        return "data:%s;base64,%s" % (mime, base64.b64encode(f.read()).decode())


def validate():
    problems = []
    dup = sorted(set(NODES) & set(ENDINGS))
    if dup:
        raise SystemExit("node / ending id collision: %s" % dup)
    for nid, n in NODES.items():
        targets = []
        if n.get("next"):
            targets.append(n["next"])
        for c in n.get("choices", []):
            targets.append(c["to"])
        for t in targets:
            if t.startswith("@END:") or t in ENDINGS or t in NODES:
                continue
            problems.append("%s -> %s" % (nid, t))
    if problems:
        raise SystemExit("broken links:\n" + "\n".join(problems))
    refs_used = {n.get("ref") for n in NODES.values() if n.get("ref")} | {e.get("ref") for e in ENDINGS.values()}
    missing = [r for r in refs_used if r not in REFS]
    if missing:
        raise SystemExit("missing refs: %s" % missing)
    # 可达性：按游戏运行时同样的优先级解析（@END > 结局 > 节点）
    from collections import deque
    seen, dq = {"0-01"}, deque(["0-01"])
    while dq:
        n = NODES[dq.popleft()]
        outs = ([n["next"]] if n.get("next") else []) + [c["to"] for c in n.get("choices", [])]
        for t in outs:
            if not t.startswith("@END:") and t not in ENDINGS and t in NODES and t not in seen:
                seen.add(t); dq.append(t)
    lost = sorted(set(NODES) - seen)
    if lost:
        raise SystemExit("unreachable nodes: %s" % lost)
    missing_voice = []
    for nid, n in NODES.items():
        for b in n["blocks"]:
            if b.get("t") == "line" and b.get("who") in voice_map.VOICE_WHO:
                if not b.get("voice") or not os.path.exists(os.path.join(VOICE, b["voice"] + ".mp3")):
                    missing_voice.append("%s:%s" % (nid, b.get("voice") or b.get("who")))
    if missing_voice:
        raise SystemExit("missing voice files: %s" % missing_voice)
    # v3.2：旁白（nar/inner/ev + 结局正文）文件齐全
    missing_narr = []
    for nid, n in NODES.items():
        for b in n["blocks"]:
            if b.get("t") in narr_map.VOICED:
                if not b.get("narr") or not os.path.exists(os.path.join(VOICE, b["narr"] + ".mp3")):
                    missing_narr.append("%s:%s" % (nid, b.get("narr")))
        for c in n.get("choices", []):
            for ob in c.get("out", []) or []:
                if ob.get("t") in narr_map.VOICED:
                    if not ob.get("narr") or not os.path.exists(os.path.join(VOICE, ob["narr"] + ".mp3")):
                        missing_narr.append("%s:out:%s" % (nid, ob.get("narr")))
    for k, e in ENDINGS.items():
        if not e.get("voice") or not os.path.exists(os.path.join(VOICE, e["voice"] + ".mp3")):
            missing_narr.append("END %s:%s" % (k, e.get("voice")))
    if missing_narr:
        raise SystemExit("missing narration files: %s" % missing_narr)
    # v3.2：关键帧与表演提示表校验
    ADIR = os.path.join(VDIR, "assets", "anim")
    miss_frames = []
    for ch, mp in performance.ANIM.items():
        for st, fn in mp.items():
            if not os.path.exists(os.path.join(ADIR, fn + ".webp")):
                miss_frames.append(fn)
    if miss_frames:
        raise SystemExit("missing anim frames: %s" % sorted(set(miss_frames)))
    bad_cue = []
    for key, cv in performance.CUE.items():
        nid = key.split(":")[0]
        if nid not in NODES:
            bad_cue.append(key + " (no node)")
            continue
        for who, st in cv.items():
            if who.startswith("_"):
                continue
            if who not in performance.ANIM or st not in performance.ANIM[who]:
                bad_cue.append("%s -> %s:%s" % (key, who, st))
    if bad_cue:
        raise SystemExit("bad performance cues: %s" % bad_cue)
    # v3.3：表演提示键必须指向真实存在的块（杜绝孤儿 Cue）
    orphan = []
    for key in performance.CUE:
        parts_ = key.split(":")
        nid = parts_[0]
        n = NODES.get(nid)
        if not n:
            continue
        if len(parts_) == 2:
            if not (0 <= int(parts_[1]) < len(n["blocks"])):
                orphan.append(key)
        elif len(parts_) == 4 and parts_[1].startswith("o"):
            oi, bi = int(parts_[1][1:]), int(parts_[3])
            ch = n.get("choices", [])
            if not (oi < len(ch) and bi < len(ch[oi].get("out") or [])):
                orphan.append(key)
    if orphan:
        raise SystemExit("orphan cues: %s" % orphan)
    print("nodes:", len(NODES), "endings:", len(ENDINGS), "refs:", len(refs_used))
    print("voice lines:", sum(VOICE_COUNTS.values()), " ".join("%s=%d" % kv for kv in VOICE_COUNTS.items()))
    print("narration clips:", NARR_COUNT, "anim frames:", len(set(v for mp in performance.ANIM.values() for v in mp.values())),
          "cues:", len(performance.CUE))


ORDER = [
    ("第零幕｜一个抄写员的星期天", ["0-01", "0-02", "0-03", "0-03La", "0-03Lb", "0-03Lc", "0-03b", "0-03c", "0-03q1", "0-03q2", "0-03q3", "0-03d"]),
    ("甲线｜钟（《满大人》）", ["甲1", "甲1b", "甲2", "甲2b", "甲3", "甲4", "甲5", "甲6", "甲7", "甲8"]),
    ("乙线｜镜（《失明症漫记》）", ["乙1", "乙1b", "乙2", "乙3", "乙4"]),
    ("丙线｜不接", ["丙1", "丙2"]),
    ("男看护线（马查多·德·阿西斯）", ["C-01", "C-01B", "C-02", "C-03A", "C-03B", "C-04", "C-04B", "C-05", "C-06", "C-07", "C-08", "C-09", "C-10"]),
    ("罪与罚线（陀思妥耶夫斯基 · 里斯本重写）", ["D-01", "D-02", "D-02B", "D-03", "D-04", "D-05", "D-06", "D-06B", "D-06C", "D-07", "D-07B"]),
    ("隐藏节点", ["隐-1n"]),
]


def block_md(b):
    t = b["t"]
    if t == "nar":
        s = b["text"]
    elif t == "inner":
        s = "> *%s*" % b["text"]
    elif t == "line":
        s = "**%s**：「%s」" % (b.get("label", b.get("who", "")), b["text"])
    elif t == "event":
        s = "〔事件〕%s" % b["text"]
    else:
        s = "*%s*" % b["text"]
    if b.get("if"):
        s += "　〔标记：%s〕" % b["if"]
    if b.get("ifnot"):
        s += "　〔无标记：%s〕" % b["ifnot"]
    if b.get("voice"):
        s += "　〔语音 %s〕" % b["voice"]
    return s


def node_md(nid):
    n = NODES[nid]
    out = ["### %s｜%s\n" % (nid, n["title"])]
    cast_names = "、".join(CAST.get(c["id"], {}).get("name", c["id"]) for c in n.get("cast", []))
    line_ = "**场景**　%s" % SCENES[n["scene"]]["name"]
    if cast_names:
        line_ += "　　**人物**　%s" % cast_names
    out.append(line_)
    if n.get("ref"):
        r = REFS[n["ref"]]
        out.append("**原文**　%s（%s，%s）" % (r["text"], r["src"], r["pos"]))
    out.append("")
    for b in n["blocks"]:
        out.append(block_md(b))
        out.append("")
    if n.get("choices"):
        out.append("**选项**\n")
        for i, c in enumerate(n["choices"]):
            letter = "ABCDE"[i]
            s = "- **%s**　%s　→　`%s`" % (letter, c["text"], c["to"])
            if c.get("tag"):
                s += "　·　%s" % c["tag"]
            if c.get("if"):
                s += "　〔条件：%s〕" % c["if"]
            if c.get("fx"):
                s += "　〔标记 %s〕" % json.dumps(c["fx"], ensure_ascii=False)
            out.append(s)
            for ob in c.get("out", []):
                out.append("  - 结果：%s" % block_md(ob))
        out.append("")
    elif n.get("next"):
        out.append("**继续**　→　`%s`\n" % n["next"])
    return "\n".join(out)


def build_md():
    parts = ["""# 《满大人的铃》v3.3 · 完整故事脚本

> 版本号：**v3.3-dsV4.1-极高（审查整改版）**
> 底本：埃萨·德·盖罗斯《满大人》（1880）；互文：萨拉马戈《失明症漫记》、马查多·德·阿西斯《男看护》、陀思妥耶夫斯基《罪与罚》。
> 本文件由四份原始文档合并、去重、统一人称与专名后重写，并作为同目录 `满大人的铃v3.2-dsV4.1-极高.html` 的唯一剧本来源。

---

## 一、合并说明

### 1.1 四份文件各自承担什么

| 文件 | 在合并稿中的位置 | 处理方式 |
| --- | --- | --- |
| `开头主线(5).docx` | 第零幕 0-01～0-03 | 保留全部叙述与青衣人的长段台词；把它给出的五个出口收敛为新版大纲的四个出口＋一个隐藏出口 |
| `满大人大纲新(2).docx` | 结构骨架、甲/乙/丙三线、结局矩阵 | 作为**结构权威**：三件物件、看两件、问一个、四选一、甲线八节、乙线六节、丙线两节、9+1 结局，全部照搬 |
| `《男看护》对话(1).docx` | C-01～C-10、结局 1～7 | 保留全部抉择与结果，统一称老人为「费利斯贝尔托老爷」，补足场景与动作提示 |
| `罪与罚线对话稿(1).docx` | D-01～D-10、结局 01～04 | 保留对话原样，补齐「投案时是否澄清尼科拉」这一处判定所缺的动作节点 |

### 1.2 五处必须说明的合并决定

1. **第零幕的出口。** 原开头写了五个（敲钟／眼镜／摔钟／推回／小像），新版大纲把「小像」改成第二章的钩子，并把「推回」明确为丙线。合并稿因此是：敲钟→甲线，戴镜→乙线，推回→丙线，摔钟→男看护线，**同时拿起钟与镜→隐藏「全知」**。小像仍可拿起来看，但青衣人会按住画框说「这个不是今天的事」——它只记账，不开线。
2. **「续黄粱线」并入丙线。** 原开头留了「推回→E-01（续黄粱线）」，但四份文件里没有续黄粱的正文。新版大纲的丙线（拒绝—生活恶化—失业—教会找识字男看护）正是这条线唯一写完的版本，故以丙线为准，不再另立 E 线。
3. **「画像线」改为第二章钩子。** 原开头给了小像的完整设定（容颜不改、真人藏进画里），新版大纲把它压成一句「这个不是今天的事」。本稿保留设定文字作为可查看的物件描述，但不开放为本章分支。
4. **男看护线与罪与罚线共用 C-01、C-02，在 C-02 的第三个选项处分流。** 这与罪与罚稿末尾「共用节点说明」完全一致：C-02 选择「暗中打听老人的身世、财产与家庭」进入 D-01，其余选择继续男看护线。
5. **补了两个文件都没写、但结构上必须存在的节点。** 一是甲8 的「还铃」出口（大纲写明「会还」是甲线唯一能收手的门票，却没有给结局，本稿补为 **甲-D｜还铃**，共用丙-A 的原文卡）；二是 D-07 的「投案供词」节点（D-08 的判定条件要求「已澄清尼科拉顶罪」，原文却只在结局正文里提了一句，本稿把它补成一个动作）。

### 1.3 统一口径

- 主人公始终是**特奥多罗**，第二人称「你」；三个分支里的「你」是同一个人，不是三个角色。
- 老人统一称**费利斯贝尔托老爷**；男看护线原文里的「老人」全部改写为这个姓名或「老人」的叙述变体。
- 索菲娅、米格尔、费雷拉、尼科拉、马塞洛只属于罪与罚线；静和、买办、老周只属于甲线；妻、教会人士两条线共用。
- 所有「原文卡」按中译本抄录；标「意引」的三条是据情节转述，已在卡片上注明，交作业前请按手边版本逐条核对页码。

---

## 二、人物表

| 人物 | 身份 | 出场 |
| --- | --- | --- |
| 特奥多罗 | 里斯本财政衙门誊录文书，三十岁 | 全部 |
| 青衣人／白衣人 | 桌子另一边的来客；同一个存在的两种叫法 | 第零幕、甲线、乙4、丙线 |
| 妻 | 在家替人缝补，咳嗽 | 甲3、甲8、丙1 |
| 老周 | 从前的同桌，抄了六年报关单 | 甲4、甲7（口信） |
| 买办 | 钱庄里的中间人，收钱才说话 | 甲5、甲7、甲8 |
| 静和 | 满大人之女，庵中带发修行 | 甲6 |
| 费利斯贝尔托老爷 | 近郊宅邸的主人，暴虐、病重 | 男看护线、罪与罚线 |
| 教会人士 | 介绍看护差事；两条线的道德见证人 | C-01、C-07、D-01、D-04 |
| 索菲娅 | 靠洗衣与缝补为生；妹妹曾在费利斯贝尔托家帮佣 | D-06、D-07 |
| 米格尔·阿尔梅达 | 印刷所排字工，旧友 | D-01、D-04 |
| 若阿金·费雷拉 | 预审官 | D-05、D-07B |
| 尼科拉·达席尔瓦 | 修门窗的年轻工人，捡到怀表 | D-05、D-07B（口述） |
| 马塞洛 | 小酒馆里的熟人 | D-01 |

---

## 三、分支结构图（缩略）

```mermaid
flowchart TD
  P0["0-01 阁楼 · 算钱"] --> P1["0-02 书页上的那一问"]
  P1 --> P2["0-03 青衣人 · 三件东西"]
  P2 --> P3["看两件"]
  P3 --> P4["问一个"]
  P4 --> S{"选"}

  S -->|敲钟| J1["甲1 铃舌上的蜡"]
  J1 --> J2["甲2 天亮 · 账"]
  J2 --> J3["甲3 袖口"]
  J3 --> J4["甲4 老周"]
  J4 --> J5["甲5 名字"]
  J5 --> J6["甲6 庵里"]
  J6 --> J7["甲7 小像"]
  J7 --> J8["甲8 交接夜"]
  J8 --> JA["甲-A 体面的账"]
  J8 --> JB["甲-B 说过的话"]
  J8 --> JC["甲-C 记不清的姓"]
  J8 --> JD["甲-D 还铃（需「会还」）"]
  J8 --> H2["隐-2 抄写（元结局）"]

  S -->|戴镜| Y1["乙1 戴上"]
  Y1 --> Y2["乙2 三道门"]
  Y2 --> Y3["乙3 剪刀"]
  Y3 --> YA["乙-A 剪刀"]
  Y3 --> YB["乙-B 门外"]
  Y3 --> Y4["乙4 摘下"]
  Y4 -->|敲铃| J1
  Y4 -->|再戴| Y2
  Y4 -->|走进白| YC["乙-C 白"]
  Y4 -->|锁门| B1

  S -->|推回| B1["丙1 七天"]
  B1 --> B2["丙2 第四次"]
  B2 --> BA["丙-A 空白"]

  S -->|摔钟| C1["C-01 摔碎的钟"]
  C1 --> C2["C-02 乡间宅邸"]
  C2 --> C3["C-03A 顺从 / C-03B 反抗"]
  C2 -->|暗中打听| D1["D-01 账簿背面"]
  C3 --> C4["C-04 辞职的夜晚"]
  C4 -->|辞职| C4B["C-04B 离开的人"]
  C4B --> N1["男-1"]
  C4B -->|后悔| C4
  C4 -->|留下| C5["C-05 最后的争执"]
  C5 --> C6["C-06 死亡之后"]
  C6 --> C7["C-07 宣读遗嘱"]
  C7 -->|拒绝| C8["C-08"]
  C7 -->|接受| C9["C-09"]
  C7 -->|慈善| C10["C-10"]
  C8 --> N2["男-2 / 男-3"]
  C9 --> N4["男-4 / 男-5"]
  C10 --> N6["男-6 / 男-7"]

  D1 --> D2["D-02 计划"]
  D2 -->|烧掉| D2B["D-02B 未曾越界"]
  D2B --> N04["罪-04A / 罪-04B"]
  D2 -->|继续| D3["D-03 动手"]
  D3 --> D4["D-04 石头下面"]
  D4 --> D5["D-05 费雷拉的问题"]
  D5 --> D6["D-06 索菲娅"]
  D6 --> D7["D-07 罗西奥广场"]
  D7 -->|隐匿| D10["罪-03 无形的囚室"]
  D7 -->|自首| D7B["D-07B 投案"]
  D7B --> D8["罪-01 承担 / 罪-02 刑罚之外"]

  S -->|钟与镜同拿| H1["隐-1 全知"]
```

**缩略（文字版）**

```
第零幕：0-01 阁楼 → 0-02 书页 → 0-03 青衣人 →〔看2件·问1个〕→ 四选
 ├─ 甲线（钟）  甲1 →甲2 →甲3 →甲4 →甲5 →甲6 →甲7 →甲8 → 甲A/B/C/D · 隐-2
 ├─ 乙线（镜）  乙1 →乙2 →乙3 →乙A/B/乙4 →〔敲铃回甲1／再戴／走进白／锁门转丙〕
 ├─ 丙线（不接）丙1 →丙2 → 丙A
 ├─ 男看护线    C-01 →C-02 ┬ 忍耐/反抗 →C-03 →C-04 →C-05 →C-06 →C-07 → 男1～7
 │                        └ 暗中打听 → 罪与罚线
 └─ 隐藏       钟+镜 → 隐-1
罪与罚线：D-01 →D-02 →D-03 →D-04 →D-05 →D-06 →D-07 → 罪01/02/03 ；D-02 放弃 → 罪04A/04B
```

---

## 四、剧本正文
"""]

    for chapter, ids in ORDER:
        parts.append("\n## %s\n" % chapter)
        for nid in ids:
            if nid in NODES:
                parts.append(node_md(nid))
                parts.append("\n---\n")

    parts.append("""
## 五、结局与文本卡

全稿共 **22 个结局**：甲线 4（甲-A／甲-B／甲-C／甲-D）、乙线 3、丙线 1、隐藏 2（隐-1／隐-2）、男看护线 7、罪与罚线 5。大纲里的「9+1」只是甲、乙、丙三线的数目；男看护线与罪与罚线各自带完整结局组，合并后成为 22 个。每个结局都配一张原文卡，作为该结局的题眼。
""")
    order = ["甲-A", "甲-B", "甲-C", "甲-D", "乙-A", "乙-B", "乙-C", "丙-A", "隐-1", "隐-2",
             "男-1", "男-2", "男-3", "男-4", "男-5", "男-6", "男-7",
             "罪-01", "罪-02", "罪-03", "罪-04A", "罪-04B"]
    for k in order:
        e = ENDINGS[k]
        r = REFS[e["ref"]]
        parts.append("### %s｜%s\n" % (e["letter"], e["name"]))
        parts.append("**触发**　%s\n" % e["cond"])
        parts.append(e["body"] + "\n")
        parts.append("**文本卡**　%s（%s，%s）\n" % (r["text"], r["src"], r["pos"]))
        parts.append("---\n")

    parts.append("""
## 六、原著原文清单

| 编号 | 出处 | 用于 |
| --- | --- | --- |
| M1 | 《满大人》满大人悖论段（意引） | 第零幕、甲1、甲3 |
| M2 | 《满大人》「你会敲钟吗」 | 0-02、甲8、甲-C |
| M3 | 《满大人》「物质的转变是存在的」 | 0-03、甲6、甲-B |
| M4 | 《满大人》「是他，永远是他」 | 甲5、甲7、甲-A |
| M5 | 《满大人》「双手挣来的面包」 | 0-01、甲2b、甲4、丙线、甲-D |
| M6 | 《满大人》「波尔多的醇酒」（意引） | 0-03、甲3 |
| M7 | 《满大人》「十万康托只是个开端」 | 0-03q、甲2 |
| S1 | 《失明症漫记》「盲人的世界」 | 乙1b、乙2、乙-A |
| S2 | 《失明症漫记》「不完全像动物」 | 乙3、乙-B |
| S3 | 《失明症漫记》「如果你能看」 | 0-03Lb、乙4、乙-C |
| S4 | 《失明症漫记》「一半冷漠，一半恶意」 | 隐-1 |
| S5 | 《失明症漫记》「能看见的盲人」 | 乙1、隐-2 |
| S6 | 《失明症漫记》「您不要迷失」 | 章末卡 |
| E1 | 《男看护》「四十二岁，困在内陆」 | C-01B、C-02、C-03、C-04 |
| E2 | 《男看护》「讽刺般的幸运」 | C-07、C-08、男-2 |
| E3 | 《男看护》「该隐，你对你的兄弟做了什么」 | C-05、C-06、男-3 |
| E4 | 《男看护》「占有的人有福了」 | C-09、男-4、男-5 |
| E5 | 《男看护》「用善行来赎罪」 | C-10、男-6、男-7 |
| E6 | 《男看护》「芸香不似玫瑰」 | C-04B、男-1 |
| D1 | 《罪与罚》「向人类的一切苦难下跪」 | D-06、D-07 |
| D2 | 《罪与罚》「生活代替了推理」 | D-02B、D-07B、罪-01、罪-04 |
| D3 | 《罪与罚》「我杀死的是原则」 | D-01、D-02、D-05、罪-02 |
| D4 | 《罪与罚》「我杀死的是我自己」 | D-03、D-04、罪-03 |

## 七、制作备注

- **场景 ↔ 配乐**：阁楼/雨（bgm_01）、青衣人/铃（bgm_02）、账房/预审（bgm_03）、书房/宅邸（bgm_05）、黑夜/结局（bgm_06）、家/清贫（bgm_07）、北京（bgm_china）、庵堂（bgm_temple）、里斯本街头（bgm_fado）、白盲（bgm_white）。
- **转场**：进入新场景用 1.1 秒交叉淡入＋轻微推近；敲钟/摔钟/剪刀/死亡四处追加白闪或黑闪与音效。
- **语音**：全剧 **79 句台词全部为录音**，涉及青衣人、特奥多罗（你）、索菲娅、教会人士、费利斯贝尔托、米格尔、费雷拉、警察、马塞洛、妻共 10 个角色。**一个角色只用一个音色**：每个角色的全部台词出自同一次整段连读录制，再按语音识别（ASR）字级时间戳对齐切句，因此同一角色各句音高、共鸣一致，只有语气随台词变化；已移除浏览器系统朗读（TTS）链路，页面上不再存在合成机器音。
- **旁白**：全剧 279 段非台词剧情文本（叙述、内心独白、事件与 22 段结局正文）统一由同一位沉稳中年男声讲述，逐段按语气生成；台词仍由 79 句原角色录音承担。\n- **跟读**：每句旁白/台词播放时，文字逐字亮起荧光并自动滚到眼前；上滑回看 5 秒无操作后自动归位。\n- **人物表演**：14 位角色共 65 张透明关键帧（含马塞洛、警察与白衣人），按 300 余条表演提示随剧情切换并叠加身体动效，支持段落级入退场。\n- **存档**：手动六格＋自动存档；每格记录「节点 + 选择链 + 时间」，读档回到该场景原样。
""")
    os.makedirs(OUT, exist_ok=True)
    md = "\n".join(parts)
    p = os.path.join(OUT, "满大人的铃v3.3-dsV4.1-极高-完整故事脚本.md")
    with open(p, "w", encoding="utf-8") as f:
        f.write(md)
    print("wrote", p, len(md))


def build_html():
    img = {}
    for s in SCENES.values():
        p = os.path.join(ROOT, "assets", "img", "opt", s["img"] + ".webp")
        if not os.path.exists(p):
            p = os.path.join(ROOT, "assets", "img", s["img"] + ".webp")
        img[s["img"]] = data_uri(p, "image/webp")
    performance.write_manifest()
    anim = {}
    ADIR = os.path.join(VDIR, "assets", "anim")
    for fn in sorted(set(v for mp in performance.ANIM.values() for v in mp.values())):
        p = os.path.join(ADIR, fn + ".webp")
        img["anim:" + fn] = data_uri(p, "image/webp")
    # v3.3：不再嵌入 16 张旧 char_* 静态立绘

    aud = {}
    # v3.3：配乐/音效只取本版本 assets/audio（仅 seed-audio 生成的 4 首配乐），不再读早期程序化合成素材
    AUDIO = os.path.join(VDIR, "assets", "audio")
    SEED_BGM = ("bgm_china", "bgm_fado", "bgm_temple", "bgm_white")
    for d in (AUDIO, VOICE):
        if not os.path.isdir(d):
            continue
        for fn in sorted(os.listdir(d)):
            if not fn.endswith(".mp3"):
                continue
            key = fn[:-4]
            if d == AUDIO and key not in SEED_BGM:
                continue
            aud[key] = data_uri(os.path.join(d, fn), "audio/mpeg")

    timing = {}
    tp = os.path.join(HERE, "timing.json")
    if os.path.exists(tp):
        with open(tp, encoding="utf-8") as f:
            timing = json.load(f)
    missing_t = [k for k in aud if (k.startswith("n_") or k.startswith("v_")) and k not in timing]
    if missing_t:
        print("WARN timing missing:", missing_t[:8], len(missing_t))
    data = {"nodes": NODES, "endings": ENDINGS, "refs": REFS, "cast": CAST,
            "scenes": SCENES, "mood": MOOD, "endingMood": ENDING_MOOD,
            "anim": performance.ANIM, "motion": performance.MOTION, "cue": performance.CUE,
            "timing": timing}

    with open(os.path.join(HERE, "template_ds.html"), encoding="utf-8") as f:
        tpl = f.read()
    html = tpl.replace("/*__DATA__*/", json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    html = html.replace("/*__IMG__*/", json.dumps(img, separators=(",", ":")))
    html = html.replace("/*__AUD__*/", json.dumps(aud, separators=(",", ":")))
    os.makedirs(OUT, exist_ok=True)
    out = os.path.join(OUT, "满大人的铃v3.3-dsV4.1-极高.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print("wrote", out, round(len(html) / 1024 / 1024, 2), "MB")


if __name__ == "__main__":
    validate()
    build_md()
    build_html()