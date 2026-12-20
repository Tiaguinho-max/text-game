# -*- coding: utf-8 -*-
"""v3.1 配音流程（说明 + 可复现的命令）

问题根源（v3-dsV4.1-Flash-最高）：
  1. 只有 16 句是录音，其余 63 句由浏览器 speechSynthesis 现场合成 —— 同一个角色
     一句是真人音色、下一句变成系统机器音，听感就是「换人」。
  2. 青衣人、费利斯贝尔托的 prompt 里写了「带金属般的共鸣」，这就是那股电音。
  3. speechSynthesis 把 pitch 压到 0.52～1.16，共振峰被拉伸，几乎必然发闷或发尖。
  4. v_visitor_wine、v_visitor_choose 两句引用的文件根本不存在，只能落到机器音。

v3.1 的做法：
  A. 一个角色只用一个音源。青衣人八句 + 费利斯贝尔托两句，各自是**一次连续录制**
     后按语句切分的，天然同一个音色；其余角色各一句独立录制。
  B. 合成朗读默认关闭（UI.tts = false），pitch 固定 1.0，只调语速。
  C. 所有成品统一 loudnorm 到 -16 LUFS，音量不再忽大忽小。

复现：
  python make_voice.py <ffmpeg>            # 单句角色：下载 -> 测音高 -> 转 mp3
  python cut_generic.py <ffmpeg> <take.wav> "名:台词,名:台词"   # 连续录音切句
  python convert_cut.py <ffmpeg>           # 切好的片段转成品 mp3
  python analyze_voice.py <ffmpeg>         # 复查同一角色各句的音高/音色相似度
"""
import os, sys, wave, math, subprocess, urllib.request, statistics

HERE = os.path.dirname(os.path.abspath(__file__))
OUTDIR = os.path.join(os.path.dirname(HERE), "assets", "voice")
TMP = os.path.join(HERE, "_tmp")
FFMPEG = sys.argv[1] if len(sys.argv) > 1 else "ffmpeg"

# 一次连续录制的整段（青衣人、费利斯贝尔托），切分后写入 assets/voice
TAKES = {
    "visitor": ("https://example.invalid/removed",
                "v_visitor_ring:来吧，特奥多罗，我的朋友，伸手吧，敲钟吧，做个强者吧。"
                ",v_visitor_copy:你抄信，每封抄到第三行都停一停。停了三年了。"
                ",v_visitor_wine:听着，特奥多罗——你那两万雷阿尔，旁人还当是耻辱？哼，世间好东西多了去：波尔多的醇酒，巴黎伦敦造的舒适马车。如今的人一个个就图住得讲究、活得安逸。"
                ",v_visitor_100k:十万康托只是个开端。人本如衰病的满大人，官场里不过饿狗口中一粒石子；物质流转，此处枯花，彼处繁生。"
                ",v_visitor_cost:没有代价。1880 年，欧洲每天用电报做成几千笔看不见的生意。钱进银行，没有人管那叫代价。杀一个，算节制。"
                ",v_visitor_why:因为你会抄。抄东西的人，不问我抄的是什么。"
                ",v_visitor_prev:他还回来了。死的时候很穷，但很安静。"
                ",v_visitor_choose:选吧。"),
    "felisberto": ("https://example.invalid/removed",
                   "v_felis_1:你们这些拿钱办事的人，总以为只要把事情做完，就算尽了责任。"
                   ",v_felis_2:我可以给你加薪。你知道我的身体已经不行了。这里不能没有人。你若现在离开，我连夜里喝口水都要靠别人。"),
}

# 单句角色：一次录制就是全部台词
CLIPS = {
    "v_wife_1":     ("wife",       "https://example.invalid/removed"),
    "v_priest_job": ("priest",     "https://example.invalid/removed"),
    "v_miguel_1":   ("miguel",     "https://example.invalid/removed"),
    "v_teodoro_1":  ("you",        "https://example.invalid/removed"),
    "v_ferreira_1": ("ferreira",   "https://example.invalid/removed"),
    "v_sofia_1":    ("sofia",      "https://example.invalid/removed"),
    "v_policeman_1": ("policeman", "https://example.invalid/removed"),
    "v_marcelo_1":  ("marcelo",    "https://example.invalid/removed"),
}


def run(args):
    r = subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.decode("utf-8", "ignore")[-800:])


def f0_median(path8k):
    with wave.open(path8k, "rb") as w:
        sr = w.getframerate()
        raw = w.readframes(w.getnframes())
    import array
    a = array.array("h"); a.frombytes(raw)
    win, hop = int(sr * 0.040), int(sr * 0.020)
    lo, hi = int(sr / 400), int(sr / 70)
    vals = []
    for start in range(0, len(a) - win, hop):
        seg = a[start:start + win]
        if math.sqrt(sum(x * x for x in seg) / win) < 300:
            continue
        best, bestlag = 0.0, 0
        for lag in range(lo, hi):
            s = sum(seg[i] * seg[i + lag] for i in range(0, win - lag, 3))
            if s > best:
                best, bestlag = s, lag
        if bestlag:
            vals.append(sr / bestlag)
    return statistics.median(vals) if vals else 0.0


def main():
    os.makedirs(OUTDIR, exist_ok=True)
    os.makedirs(TMP, exist_ok=True)
    print("== 单句角色 ==")
    for name, (who, url) in CLIPS.items():
        raw = os.path.join(TMP, name + ".wav")
        if not os.path.exists(raw):
            urllib.request.urlretrieve(url, raw)
        small = os.path.join(TMP, name + "_8k.wav")
        run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", raw,
             "-ar", "8000", "-ac", "1", small])
        mp3 = os.path.join(OUTDIR, name + ".mp3")
        run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", raw,
             "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
             "-ac", "1", "-ar", "32000", "-b:a", "64k", mp3])
        print("%-13s %-16s F0=%6.1fHz %6.1fKB" % (who, name, f0_median(small),
                                                   os.path.getsize(mp3) / 1024))

    print("\n== 需要切分的整段录制 ==")
    for who, (url, spec) in TAKES.items():
        raw = os.path.join(TMP, who + "_take.wav")
        if not os.path.exists(raw):
            urllib.request.urlretrieve(url, raw)
        print("%-13s %s" % (who, raw))
        print("   python cut_generic.py <ffmpeg> \"%s\" \"%s\"" % (raw, spec))


if __name__ == "__main__":
    main()