import re,os,sys,subprocess
HERE=os.getcwd(); VDIR=os.path.dirname(HERE)
html=open(os.path.join(VDIR,"满大人的铃v3.1-dsV4.1-极高.html"),encoding="utf-8").read()
blocks=re.findall(r"<script[^>]*>(.*?)</script>",html,re.S)
print("script blocks:",len(blocks))
tmp=os.path.join(HERE,"_tmp"); os.makedirs(tmp,exist_ok=True)
for i,b in enumerate(blocks):
    if "JSON" in b[:40]: continue
    p=os.path.join(tmp,"b%d.js"%i); open(p,"w",encoding="utf-8").write(b)
    r=subprocess.run(["node","--check",p],capture_output=True,text=True)
    print(i,len(b),"OK" if r.returncode==0 else "FAIL "+r.stderr[:300])
print("残留 speechSynthesis 引用:", len(re.findall(r"speechSynthesis|SpeechSynthesisUtterance|speak\(", html)))
# 配音覆盖检查
sys.path.insert(0,HERE)
import nodes0,nodes1,nodes2,nodes3,nodes4,endings,voice_map
NODES={}
for m in (nodes0,nodes1,nodes2,nodes3,nodes4,endings): NODES.update(m.NODES)
cnt=voice_map.assign(NODES)
have={f[:-4] for f in os.listdir(os.path.join(VDIR,"assets","voice")) if f.endswith(".mp3")}
lines=[b for n in NODES.values() for b in n["blocks"] if b.get("t")=="line"]
miss=[(b.get("who"),b.get("voice")) for b in lines if not b.get("voice") or b["voice"] not in have]
used={b["voice"] for b in lines if b.get("voice")}
print("台词总数:",len(lines),"按角色:",cnt)
print("缺失配音:",miss or "无","| 多余配音文件:",sorted(have-used) or "无")