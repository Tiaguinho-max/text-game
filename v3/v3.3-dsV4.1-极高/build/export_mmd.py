# -*- coding: utf-8 -*-
import re, os
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
here = here
src = os.path.join(here, "满大人的铃v3.1-dsV4.1-极高-完整故事脚本.md")
s = open(src, encoding="utf-8").read()
m = re.search(r"```mermaid\n(.*?)```", s, re.S)
if not m:
    raise SystemExit("no mermaid block")
out = os.path.join(here, "满大人的铃v3.1-dsV4.1-极高-分支结构图.mmd")
open(out, "w", encoding="utf-8").write(m.group(1).strip() + "\n")
print("wrote", out, len(m.group(1)))