import os,sys,json,collections
sys.path.insert(0,os.getcwd())
import nodes0,nodes1,nodes2,nodes3,nodes4,endings
NODES={}
for m in (nodes0,nodes1,nodes2,nodes3,nodes4,endings): NODES.update(m.NODES)
order=["visitor","you","sofia","priest","felisberto","miguel","ferreira","policeman","marcelo","wife"]
by=collections.defaultdict(list)
for nid,n in NODES.items():
    for b in n["blocks"]:
        if b.get("t")=="line":
            by[b["who"]].append((nid,b["text"],b.get("voice")))
total=0
for w in order:
    ls=by[w]; c=sum(len(t) for _,t,_ in ls); total+=c
    print("%s  %d句 %d字"%(w,len(ls),c))
    for i,(nid,t,v) in enumerate(ls,1):
        print("   %02d [%s] (%d字) %s"%(i,nid,len(t),t))
print("合计",total,"字")
