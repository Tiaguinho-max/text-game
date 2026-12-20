# -*- coding: utf-8 -*-
"""生成配音试听页：按角色分组，逐条试听，便于核对音色是否统一。"""
import os, sys, json

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import nodes0, nodes1, nodes2, nodes3, nodes4, endings  # noqa: E402

NODES = {}
for m in (nodes0, nodes1, nodes2, nodes3, nodes4, endings):
    NODES.update(m.NODES)
import voice_map  # noqa: E402
VOICE_COUNTS = voice_map.assign(NODES)

CAST = {
    "visitor": "青衣人", "felisberto": "费利斯贝尔托老爷", "wife": "妻",
    "priest": "教会人士", "miguel": "米格尔", "ferreira": "预审官费雷拉",
    "sofia": "索菲娅", "you": "特奥多罗（你）", "policeman": "警察", "marcelo": "马塞洛",
}
ORDER = ["visitor", "felisberto", "you", "sofia", "priest", "miguel", "ferreira", "policeman", "marcelo", "wife"]

rows = []
for nid, n in NODES.items():
    for b in n["blocks"]:
        if b.get("t") == "line" and b.get("voice"):
            rows.append({"who": b["who"], "voice": b["voice"], "text": b["text"],
                         "node": nid, "title": n["title"]})

groups = {}
for r in rows:
    groups.setdefault(r["who"], []).append(r)

cards = []
for who in ORDER:
    if who not in groups:
        continue
    items = groups[who]
    inner = []
    for r in items:
        src = "assets/voice/%s.mp3" % r["voice"]
        size = os.path.getsize(os.path.join(VDIR, src)) // 1024
        inner.append(
            "<div class='item'><audio id='a_%s' preload='metadata' src='%s'></audio>"
            "<button class='play' onclick=\"p('%s',this)\">▶</button>"
            "<div class='tx'><div class='say'>「%s」</div>"
            "<div class='meta'>%s · %s · %d KB</div></div></div>"
            % (r["voice"], src, r["voice"], r["text"], r["node"], r["title"], size))
    cards.append(
        "<section class='cast'><h2>%s <span class='n'>%d 段</span></h2>%s</section>"
        % (CAST.get(who, who), len(items), "".join(inner)))

html = """<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>满大人的铃 v3.1 · 配音试听</title>
<style>
*{box-sizing:border-box}
body{margin:0;padding:46px 20px 80px;background:#12100d;color:#e8dcc2;
 font-family:"Songti SC","Noto Serif SC",serif;line-height:1.75}
.wrap{max-width:760px;margin:0 auto}
h1{font-size:24px;font-weight:400;letter-spacing:.08em;margin:0 0 10px}
.lead{font-size:13.5px;color:#9c8f78;margin:0 0 34px;line-height:1.9;
 border-left:2px solid #4a4132;padding-left:14px}
.cast{margin:0 0 30px;border-top:1px solid #2b261f;padding-top:20px}
h2{font-size:16px;font-weight:400;color:#d8c79f;margin:0 0 14px;letter-spacing:.06em}
h2 .n{font-size:11.5px;color:#7d7261;margin-left:8px}
.item{display:flex;gap:12px;align-items:flex-start;padding:11px 0;border-bottom:1px dashed #241f19}
.play{flex:0 0 34px;height:34px;margin-top:2px;border-radius:50%;cursor:pointer;
 background:#2a2419;border:1px solid #4d4331;color:#d8c79f;font-size:12px}
.play:hover{background:#3a3122}
.play.on{background:#6d5a33;color:#1a150e}
.tx{flex:1 1 auto}
.say{font-size:14.5px;color:#e8dcc2}
.meta{font-size:11px;color:#6f6553;margin-top:3px;letter-spacing:.03em}
</style></head><body><div class="wrap">
<h1>满大人的铃 v3.1 · 配音试听</h1>
<p class="lead">全剧 79 句台词全部为录音：每个角色的全部台词出自同一次整段连读录制，再按语音识别时间戳切分，所以同一个角色只有一个音色，各句之间只有语气随台词变化，音高与共鸣一致。下方按角色分组，逐条试听核对。</p>
__CARDS__
</div>
<script>
let cur=null;
function p(id,btn){
  const a=document.getElementById('a_'+id);
  if(cur&&cur.a!==a){cur.a.pause();cur.a.currentTime=0;cur.btn.classList.remove('on');}
  if(!a.paused){a.pause();a.currentTime=0;btn.classList.remove('on');cur=null;return;}
  a.play().catch(()=>{});btn.classList.add('on');cur={a,btn};
  a.onended=()=>{btn.classList.remove('on');cur=null;};
}
</script></body></html>"""

html = html.replace("__CARDS__", "\n".join(cards))
out = os.path.join(VDIR, "配音试听.html")
open(out, "w", encoding="utf-8").write(html)
print("wrote", out, len(html), "clips", len(rows))