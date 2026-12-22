# -*- coding: utf-8 -*-
"""按剧本与 UI 模板实际用到的字符集对「迫真打字油印体」(RealTypeWriter.ttf) 做精准子集化，导出 WOFF。"""
import os
import sys
import json
from fontTools.ttLib import TTFont
from fontTools import subset

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
FONT_DIR = os.path.join(VDIR, "assets", "font")
SRC_TTF = os.path.join(FONT_DIR, "RealTypeWriter.ttf")
OUT_WOFF = os.path.join(FONT_DIR, "RealTypeWriter-subset.woff")

sys.path.insert(0, HERE)
import compile_story as CS


def collect_chars():
    chars = set()
    # 1. 可打印 ASCII + 常用标点/符号/中文标点/方框符号/日期
    for cp in range(0x20, 0x7F):
        chars.add(chr(cp))
    for cp in range(0x3000, 0x3040):
        chars.add(chr(cp))
    for cp in range(0xFF00, 0xFFF0):
        chars.add(chr(cp))
    extra = (
        "—…·‘’“”《》〈〉【】〔〕〖〗「」『』×＋−＝·•※§†‡°℃→←↑↓◀▶▸▾▴◆◇○●□■✓✔✗"
        "年月日时分秒上下左右中第处页条个张位组局版线幕章完已存读删全选取消清空确认"
        "回看补图设置原文路线树存档读档回到开始继续上次结局图鉴重新开始浏览空位编号"
        "批量删除预览纸浓字号布局叠放分栏比例暂无手动记录本机浏览器提示词复制成功"
        "只读模式不允许修改此刻你决定于是选择终局尾声回溯重选缩放查看打开关闭"
        "迫真打字油印体五线合编满大人的铃无声逐段书信羊皮纸版"
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
    )
    chars.update(extra)

    # 2. 全部剧本编译数据（183 节点、37 结局、8 引文、角色名、标签、路由名等）
    data, _, _ = CS.compile_data()
    chars.update(json.dumps(data, ensure_ascii=False))

    # 3. 模板 HTML（若已存在）
    tpl_path = os.path.join(HERE, "template_v41.html")
    if os.path.exists(tpl_path):
        with open(tpl_path, encoding="utf-8") as f:
            chars.update(f.read())

    # 去除控制字符
    chars = {c for c in chars if ord(c) >= 0x20 and c != "\x7f"}
    return chars


def main():
    if not os.path.exists(SRC_TTF):
        raise SystemExit("缺少源字体: " + SRC_TTF)

    # 验证源字体可读
    tt = TTFont(SRC_TTF)
    names = []
    for rec in tt["name"].names:
        if rec.nameID in (1, 2, 4, 6) and rec.platformID in (1, 3):
            try:
                names.append((rec.nameID, rec.toUnicode()))
            except Exception:
                pass
    cmap = tt.getBestCmap() or {}
    print("Source font:", SRC_TTF, f"({os.path.getsize(SRC_TTF)/1024/1024:.2f} MB)")
    print("Total glyphs in source:", len(tt.getGlyphOrder()), "| cmap entries:", len(cmap))
    print("Name records sample:", sorted(set(names))[:8])
    tt.close()

    chars = collect_chars()
    present = [c for c in sorted(chars) if ord(c) in cmap]
    missing = [c for c in sorted(chars) if ord(c) not in cmap]
    print(f"Requested unique chars: {len(chars)} | covered by font: {len(present)} | missing: {len(missing)}")
    if missing:
        print("Missing sample:", "".join(missing[:80]))

    opts = subset.Options()
    opts.flavor = "woff"
    opts.layout_features = ["*"]
    opts.hinting = True
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    opts.desubroutinize = False

    font = subset.load_font(SRC_TTF, opts)
    subsetter = subset.Subsetter(options=opts)
    subsetter.populate(text="".join(present))
    subsetter.subset(font)
    subset.save_font(font, OUT_WOFF, opts)
    print(f"Saved subset WOFF: {OUT_WOFF} ({os.path.getsize(OUT_WOFF)/1024/1024:.2f} MB)")


if __name__ == "__main__":
    main()
