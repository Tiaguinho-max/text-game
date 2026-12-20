# -*- coding: utf-8 -*-
"""把切好的青衣人片段转成成品 mp3（统一响度与采样率）。"""
import os, sys, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
FFMPEG = sys.argv[1]
CUT = os.path.join(HERE, "_cut")
OUT = os.path.join(os.path.dirname(HERE), "assets", "voice")

os.makedirs(OUT, exist_ok=True)
for fn in sorted(os.listdir(CUT)):
    if not fn.endswith(".wav"):
        continue
    name = fn[:-4]
    mp3 = os.path.join(OUT, name + ".mp3")
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i",
                    os.path.join(CUT, fn),
                    "-af", "loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.03,areverse,afade=t=in:st=0:d=0.05,areverse",
                    "-ac", "1", "-ar", "32000", "-b:a", "64k", mp3], check=True)
    print("%-16s %6.1f KB" % (name, os.path.getsize(mp3) / 1024))