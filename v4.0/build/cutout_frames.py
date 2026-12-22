# -*- coding: utf-8 -*-
"""《满大人的铃 v4.0》图片入库、色键抠图与占位图生成工具。

功能：
1. 将已生成的 15 张 Nano 3 场景图拷贝至 v4.0/assets/raw/scenes/ 并转码为 1600×900 RGB WebP。
2. 对尚无原图的 7 张场景，生成古典暗金风格 1600×900 RGB WebP 占位图（与真场景色调和谐）。
3. 对 v4.0/assets/raw/chars/ 中已有原图的人物执行绿幕/品红幕边界泛洪抠图 + 去溢色 + 760×1013 底部居中透明 RGBA WebP；
   对尚无原图的人物（目前 26 张），生成精致透明底古典烫金拱门剪影立绘占位卡（标注角色名、表情、目标文件名与提示词键）。
4. 输出 v4.0/assets/asset_status.json，精确记录每张素材是 "ready" 还是 "placeholder"。
5. 输出 v4.0/assets/raw/_preview/contact_sheet.png 供质检。
"""
import os
import json
import shutil
import sys
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
ASSETS = os.path.join(VDIR, "assets")
IMG_OUT = os.path.join(ASSETS, "img")
ANIM_OUT = os.path.join(ASSETS, "anim")
RAW_SCENES = os.path.join(ASSETS, "raw", "scenes")
RAW_CHARS = os.path.join(ASSETS, "raw", "chars")
PREVIEW_DIR = os.path.join(ASSETS, "raw", "_preview")

for d in (IMG_OUT, ANIM_OUT, RAW_SCENES, RAW_CHARS, PREVIEW_DIR):
    os.makedirs(d, exist_ok=True)

sys.path.insert(0, HERE)
import story_meta as M
import missing_prompts as MP

# 15 张已生成的 Nano 3 场景原图映射（brain 目录）
BRAIN_DIR = os.environ.get("BRAIN_DIR", r"<本地图片生成输出目录>")  # 已脱敏：原为本地绝对路径
READY_SCENE_SOURCES = {
    "scene_attic": "lisbon_attic_dusk_1880s_1797843101369.jpg",
    "scene_table": "study_still_life_bell_1797843107002.jpg",
    "scene_office_lisbon": "lisbon_finance_bureau_1880s_1797843109153.jpg",
    "scene_mansion_loreto": "loreto_drawing_room_1797843105588.jpg",
    "scene_theater": "teatro_sao_carlos_box_night_1797843093245.jpg",
    "scene_beijing_garden": "qing_courtyard_kite_pavilion_1797843114266.jpg",
    "scene_temple_beijing": "nunnery_courtyard_1880s_v2_1797843159971.jpg",
    "scene_embassy_winter": "beijing_russian_embassy_parlor_1880s_1797843114850.jpg",
    "scene_china_road": "late_qing_beijing_rural_dusk_bg_1797843106758.jpg",
    "scene_suez_ship": "suez_canal_steamship_night_1797843103225.jpg",
    "scene_white_city": "lisbon_warehouse_shelter_1797843117278.jpg",
    "scene_lisbon_street": "lisbon_1880s_alleyway_1797843106657.jpg",
    "scene_church": "lisbon_church_interior_1797843120393.jpg",
    "scene_police_office": "lisbon_interrogation_office_bg_1797843124183.jpg",
    "scene_luanda_camp": "luanda_penal_infirmary_ward_1797843130004.jpg",
    # 第 2 轮补齐（全部 22/22 场景完成！）
    "scene_manor_bedroom": "portuguese_manor_bedroom_night_1797862686242.jpg",
    "scene_manor_study": "portuguese_manor_study_bg_1797862699230.jpg",
    "scene_cemetery_river": "lisbon_cemetery_overlook_twilight_1797862682195.jpg",
    "scene_luanda_bluedoor": "luanda_sunday_cottage_harbor_1797862677291.jpg",
    "scene_lisbon_salon": "lisbon_parlor_luncheon_1880s_1797862684308.jpg",
    "scene_lapa_room": "lapa_apartment_living_room_1797862680986.jpg",
    "scene_sintra_house": "sintra_cottage_interior_1797862684124.jpg",
}

READY_CHAR_SOURCES = {
    "teodoro_calm": "teodoro_clerk_portrait_1797862813001.jpg",
    "visitor_calm": "man_in_green_blue_coat_1797862796802.jpg",
    "candida_calm": "candida_portrait_1797862793334.jpg",
    "jinghe_calm": "jinghe_portrait_1797862802418.jpg",
    "ines_calm": "ines_seamstress_portrait_1797862795800.jpg",
    "felisberto_angry": "felisberto_portrait_chroma_1797862973401.jpg",
    # 第 3 轮补齐（15 张；仅剩 cabrita_sly、silvestre_bow 触发配额上限）
    "teodoro_shock": "teodoro_shock_1797898276416.jpg",
    "teodoro_cold": "teodoro_cold_1797898276495.jpg",
    "visitor_smile": "visitor_smile_1797898277341.jpg",
    "dixinfu_calm": "dixinfu_calm_1797898276327.jpg",
    "candida_sad": "candida_sad_1797898277419.jpg",
    "ines_warm": "ines_warm_1797898276791.jpg",
    "dixinfu_warm": "dixinfu_warm_1797898320510.jpg",
    "jinghe_warm": "jinghe_warm_1797898318520.jpg",
    "felisberto_weak": "felisberto_weak_1797898321351.jpg",
    "sato_calm": "sato_calm_1797898320955.jpg",
    "coseiro_calm": "coseiro_calm_1797898318444.jpg",
    "gabriel_worry": "gabriel_worry_1797898319373.jpg",
    "ferreira_calm": "ferreira_calm_1797898358230.jpg",
    "joao_calm": "joao_calm_1797898359606.jpg",
    "priest_calm": "priest_calm_1797898361445.jpg",
}

SW, SH = 1600, 900
CW, CH = 760, 1013


def find_font(size, bold=False):
    candidates = [
        r"C:\Windows\Fonts\msyhbd.ttc" if bold else r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\simsun.ttc",
        r"C:\Windows\Fonts\simhei.ttf",
        r"C:\Windows\Fonts\STSONG.TTF",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    return ImageFont.load_default()


def hex_to_rgb(hx):
    hx = hx.lstrip("#")
    return tuple(int(hx[i:i + 2], 16) for i in (0, 2, 4))


def find_raw_file(folder, stem):
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = os.path.join(folder, stem + ext)
        if os.path.exists(p):
            return p
    return None


def transcode_scene(src, dst):
    im = Image.open(src).convert("RGB")
    w, h = im.size
    target_r = SW / SH
    cur_r = w / h
    if cur_r > target_r:
        nw = int(h * target_r)
        left = (w - nw) // 2
        im = im.crop((left, 0, left + nw, h))
    elif cur_r < target_r:
        nh = int(w / target_r)
        top = (h - nh) // 2
        im = im.crop((0, top, w, top + nh))
    im = im.resize((SW, SH), Image.LANCZOS)
    im.save(dst, "WEBP", quality=82, method=6)


def make_scene_placeholder(key, meta, dst):
    """生成古典暗调羊皮纸风格的 1600×900 场景占位图。"""
    y = np.linspace(0, 1, SH)[:, None]
    x = np.linspace(0, 1, SW)[None, :]
    # 径向暗角底色：暖炭褐 → 深夜黑
    dist = np.sqrt((x - 0.5) ** 2 * 1.15 + (y - 0.42) ** 2 * 1.6)
    vign = np.clip(1.0 - dist * 0.92, 0.14, 1.0)
    r = (48 * vign + 8).clip(0, 255).astype(np.uint8)
    g = (38 * vign + 7).clip(0, 255).astype(np.uint8)
    b = (28 * vign + 6).clip(0, 255).astype(np.uint8)
    arr = np.stack([r, g, b], axis=-1)
    # 轻微画布颗粒
    rng = np.random.default_rng(abs(hash(key)) % (2 ** 32))
    noise = rng.integers(-4, 5, size=arr.shape, dtype=np.int16)
    arr = np.clip(arr.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    im = Image.fromarray(arr, "RGB")
    draw = ImageDraw.Draw(im)

    gold = (200, 162, 92)
    gold_dim = (118, 96, 60)
    cream = (232, 218, 188)
    muted = (176, 158, 128)

    # 双线古典油画边框
    draw.rectangle([42, 42, SW - 42, SH - 42], outline=gold_dim, width=2)
    draw.rectangle([58, 58, SW - 58, SH - 58], outline=(78, 64, 42), width=1)
    # 四角饰线
    for cx, cy in [(58, 58), (SW - 58, 58), (58, SH - 58), (SW - 58, SH - 58)]:
        sx = 1 if cx < SW / 2 else -1
        sy = 1 if cy < SH / 2 else -1
        draw.line([cx, cy, cx + sx * 42, cy], fill=gold, width=3)
        draw.line([cx, cy, cx, cy + sy * 42], fill=gold, width=3)

    # 中央偏上古典菱形徽章与文字（避免被底部立绘遮挡）
    mx, my = SW // 2, 162
    draw.polygon([(mx, my - 38), (mx + 38, my), (mx, my + 38), (mx - 38, my)], outline=gold_dim, width=2)
    draw.polygon([(mx, my - 24), (mx + 24, my), (mx, my + 24), (mx - 24, my)], outline=gold, width=1)
    draw.ellipse([mx - 5, my - 5, mx + 5, my + 5], fill=gold)

    f_tag = find_font(22)
    f_title = find_font(50, bold=True)
    f_sub = find_font(24)
    f_file = find_font(20)

    def center_text(yy, txt, font, fill):
        bb = draw.textbbox((0, 0), txt, font=font)
        tw = bb[2] - bb[0]
        draw.text(((SW - tw) // 2, yy), txt, font=font, fill=fill)

    center_text(222, "NANO 3 · 待补场景占位", f_tag, gold)
    center_text(266, meta["name"], f_title, cream)
    # 细分隔线
    draw.line([SW // 2 - 210, 342, SW // 2 + 210, 342], fill=gold_dim, width=2)
    summary = meta.get("summary", "")
    if len(summary) > 34:
        summary = summary[:34] + "……"
    center_text(364, summary, f_sub, muted)
    center_text(412, f"目标：{meta['key']}.webp  ｜  点击「补图」复制完整 Prompt", f_file, (154, 138, 110))
    im.save(dst, "WEBP", quality=82, method=6)


def chroma_cutout(src, dst, backdrop="green"):
    """纯色幕布（绿幕或品红幕）四角采样 + 边界泛洪抠图 + 软边去溢色 + 760×1013 底部居中 RGBA WebP。"""
    im = Image.open(src).convert("RGBA")
    arr = np.array(im, dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    h, w = r.shape

    # 从四个边角采样实际背景色（兼容 JPEG 轻微偏色）
    pad = max(8, min(h, w) // 40)
    corners = np.concatenate([
        arr[:pad, :pad, :3].reshape(-1, 3),
        arr[:pad, -pad:, :3].reshape(-1, 3),
        arr[-pad:, :pad, :3].reshape(-1, 3),
        arr[-pad:, -pad:, :3].reshape(-1, 3),
    ], axis=0)
    bg_rgb = np.median(corners, axis=0)
    dist = np.sqrt((r - bg_rgb[0]) ** 2 + (g - bg_rgb[1]) ** 2 + (b - bg_rgb[2]) ** 2)

    if backdrop == "magenta":
        key_score = np.minimum(r, b) - g
    else:
        key_score = g - np.maximum(r, b)

    # 向量化边界泛洪抠图：用 4-邻域膨胀从边界快速传播，比 Python BFS 快 50 倍
    cand = (dist < 62.0) | (key_score > 42.0)
    bg = np.zeros((h, w), dtype=bool)
    bg[0, :] = cand[0, :]
    bg[-1, :] = cand[-1, :]
    bg[:, 0] |= cand[:, 0]
    bg[:, -1] |= cand[:, -1]
    # 使用 PIL MaxFilter(5) 或 numpy 邻域迭代直到收敛
    # 先降采样到 1/2 判断大连通域更稳更快，再在原分辨率细化
    from PIL import ImageChops
    def flood_binary(cand_mask):
        # 迭代 numpy 4-邻域扩张（通常几十到百次即可完全穿透纯色背景）
        m = np.zeros_like(cand_mask, dtype=bool)
        m[0, :] = cand_mask[0, :]
        m[-1, :] = cand_mask[-1, :]
        m[:, 0] |= cand_mask[:, 0]
        m[:, -1] |= cand_mask[:, -1]
        for _ in range(4):
            # 行/列扫描加速传播
            prev_sum = -1
            for _step in range(300):
                nxt = m.copy()
                nxt[1:, :] |= m[:-1, :]
                nxt[:-1, :] |= m[1:, :]
                nxt[:, 1:] |= m[:, :-1]
                nxt[:, :-1] |= m[:, 1:]
                nxt &= cand_mask
                s = int(nxt.sum())
                m = nxt
                if s == prev_sum:
                    break
                prev_sum = s
            if prev_sum >= 0:
                break
        return m

    # 在 1/4 尺寸做快速泛洪再上采样细化，避免全分辨率 200 万像素慢循环
    sh, sw = max(64, h // 4), max(64, w // 4)
    cand_small = np.array(Image.fromarray(cand.astype(np.uint8) * 255, "L").resize((sw, sh), Image.NEAREST)) > 127
    bg_small = flood_binary(cand_small)
    bg = (np.array(Image.fromarray(bg_small.astype(np.uint8) * 255, "L").resize((w, h), Image.NEAREST)) > 127) & cand
    # 再做 12 轮原分辨率边界贴合扩张
    for _ in range(12):
        nxt = bg.copy()
        nxt[1:, :] |= bg[:-1, :]
        nxt[:-1, :] |= bg[1:, :]
        nxt[:, 1:] |= bg[:, :-1]
        nxt[:, :-1] |= bg[:, 1:]
        bg = nxt & cand
    # 额外清除人物臂弯/衣褶等封闭孔洞内残留的高纯度纯色幕布（如绿幕/品红幕）
    bg |= (dist < 62.0) | (key_score > 68.0)

    alpha = np.where(bg, 0.0, 255.0).astype(np.float32)
    # 轻微羽化 + 仅对前景紧邻背景的过渡边缘做软 alpha 扣除与强去溢色
    a_img = Image.fromarray(alpha.astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(radius=0.9))
    alpha = np.array(a_img, dtype=np.float32)
    # 扩大 2px 的边界带用于去溢色
    dil = np.array(Image.fromarray(bg.astype(np.uint8) * 255, "L").filter(ImageFilter.MaxFilter(5))) > 0
    edge = dil & (~bg)

    if backdrop == "magenta":
        spill = np.clip(np.minimum(r, b) - g, 0, 255)
        r_out = np.where(edge | (key_score > 16), r - spill * 0.82, r)
        b_out = np.where(edge | (key_score > 16), b - spill * 0.82, b)
        g_out = g
        # 边界极强品红残留像素进一步压低不透明度
        alpha = np.where(edge & (key_score > 26), alpha * np.clip(1.0 - (key_score - 26) / 60.0, 0.0, 1.0), alpha)
    else:
        spill = np.clip(g - np.maximum(r, b), 0, 255)
        g_out = np.where(edge | (key_score > 16), g - spill * 0.88, g)
        r_out = r
        b_out = b
        alpha = np.where(edge & (key_score > 26), alpha * np.clip(1.0 - (key_score - 26) / 60.0, 0.0, 1.0), alpha)

    out_arr = np.stack([
        np.clip(r_out, 0, 255).astype(np.uint8),
        np.clip(g_out, 0, 255).astype(np.uint8),
        np.clip(b_out, 0, 255).astype(np.uint8),
        np.clip(alpha, 0, 255).astype(np.uint8),
    ], axis=-1)
    cut = Image.fromarray(out_arr, "RGBA")
    bbox = cut.split()[-1].point(lambda v: 255 if v > 20 else 0).getbbox()
    if not bbox:
        raise RuntimeError("抠图后 alpha 为空: " + src)
    cut = cut.crop(bbox)
    cw, ch = cut.size
    if cw / ch > 0.84:
        nw = int(CW * 0.96); nh = int(ch * nw / cw)
    else:
        nh = int(CH * 0.985); nw = int(cw * nh / ch)
    if nw > CW:
        nw = CW; nh = int(ch * nw / cw)
    cut = cut.resize((max(1, nw), max(1, nh)), Image.LANCZOS)
    canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    canvas.alpha_composite(cut, ((CW - nw) // 2, CH - nh))
    canvas.save(dst, "WEBP", quality=84, method=6)


def make_char_placeholder(key, meta, dst):
    """生成精致的 760×1013 透明 RGBA 古典拱门剪影立绘占位卡。"""
    canvas = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)

    char_info = M.CAST.get(meta["charId"], {"name": meta["charId"], "sub": "", "color": "#c8a25c"})
    accent = hex_to_rgb(char_info.get("color", "#c8a25c"))
    accent_a = accent + (195,)
    accent_soft = accent + (85,)
    border_col = accent + (165,)

    # 拱门外框卡片（留出底部自然衔接）
    x0, y0, x1, y1 = 120, 76, CW - 120, CH - 12
    arch_r = (x1 - x0) // 2

    # 柔和半透明暗色拱门底
    card = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.pieslice([x0, y0, x1, y0 + arch_r * 2], 180, 360, fill=(18, 14, 11, 210))
    cd.rectangle([x0, y0 + arch_r, x1, y1], fill=(18, 14, 11, 210))
    # 拱门边线
    cd.arc([x0, y0, x1, y0 + arch_r * 2], 180, 360, fill=border_col, width=3)
    cd.line([x0, y0 + arch_r, x0, y1], fill=border_col, width=3)
    cd.line([x1, y0 + arch_r, x1, y1], fill=border_col, width=3)
    cd.line([x0, y1, x1, y1], fill=accent + (120,), width=2)
    # 内饰细线
    pad = 14
    cd.arc([x0 + pad, y0 + pad, x1 - pad, y0 + arch_r * 2 - pad], 180, 360, fill=accent_soft, width=1)
    cd.line([x0 + pad, y0 + arch_r, x0 + pad, y1 - 8], fill=accent_soft, width=1)
    cd.line([x1 - pad, y0 + arch_r, x1 - pad, y1 - 8], fill=accent_soft, width=1)

    # 优雅人物半身剪影
    cx = CW // 2
    sil_col = (accent[0] // 3 + 22, accent[1] // 3 + 19, accent[2] // 3 + 16, 170)
    # 头部轮廓
    cd.ellipse([cx - 64, 240, cx + 64, 386], fill=sil_col, outline=accent + (110,), width=2)
    # 若是青衣人画一顶礼帽轮廓，女性画低髻轮廓
    if meta["charId"] == "visitor":
        cd.rectangle([cx - 56, 174, cx + 56, 250], fill=sil_col, outline=accent + (120,), width=2)
        cd.rectangle([cx - 90, 244, cx + 90, 258], fill=sil_col, outline=accent + (120,), width=2)
    elif meta["charId"] in ("candida", "jinghe", "ines"):
        cd.ellipse([cx - 72, 232, cx + 72, 340], fill=sil_col)
        cd.ellipse([cx - 32, 206, cx + 32, 252], fill=sil_col)
    # 颈部与肩胸
    cd.rectangle([cx - 24, 378, cx + 24, 424], fill=sil_col)
    cd.pieslice([cx - 172, 412, cx + 172, 760], 180, 360, fill=sil_col, outline=accent + (95,), width=2)
    cd.rectangle([cx - 172, 586, cx + 172, 860], fill=sil_col)

    # 顶部小标签与底部铭牌
    f_badge = find_font(19)
    f_name = find_font(44, bold=True)
    f_expr = find_font(24)
    f_file = find_font(18)

    def ctext(yy, txt, font, fill):
        bb = cd.textbbox((0, 0), txt, font=font)
        tw = bb[2] - bb[0]
        cd.text((cx - tw // 2, yy), txt, font=font, fill=fill)

    ctext(148, "NANO 3 · 立绘占位", f_badge, accent_a)
    # 底部铭牌区（压深底便于文字阅读）
    cd.rectangle([x0 + 20, 690, x1 - 20, 882], fill=(10, 8, 6, 224), outline=accent + (140,), width=1)
    ctext(708, char_info["name"], f_name, (242, 230, 204, 255))
    expr_label = meta["name"].split("·")[-1].strip() if "·" in meta["name"] else meta["expr"]
    ctext(770, f"表情：{expr_label}  ({meta['expr']})", f_expr, accent_a)
    bd_cn = "绿幕 #00FF00" if meta["backdrop"] == "green" else "品红幕 #FF00FF"
    ctext(810, f"目标：{key}.png  ｜  {bd_cn}", f_file, (186, 170, 142, 235))
    if meta.get("refFrame"):
        ctext(840, f"需参考基础帧：{meta['refFrame']}", f_file, (164, 148, 122, 220))

    canvas.alpha_composite(card)
    canvas.save(dst, "WEBP", quality=84, method=6)


def make_contact_sheet():
    """生成 26 张立绘与 7 张待补场景的缩略图拼图预览。"""
    # 人物拼图（深背景上核查透明边缘）
    keys = list(MP.MISSING_CHARS.keys())
    cols = 6
    rows = (len(keys) + cols - 1) // cols
    tw, th = 190, 253
    sheet = Image.new("RGB", (cols * tw + 20, rows * th + 20), (24, 20, 16))
    for i, k in enumerate(keys):
        p = os.path.join(ANIM_OUT, k + ".webp")
        if os.path.exists(p):
            im = Image.open(p).convert("RGBA").resize((tw - 10, th - 10), Image.LANCZOS)
            r, c = divmod(i, cols)
            sheet.paste(im, (10 + c * tw + 5, 10 + r * th + 5), im)
    sheet.save(os.path.join(PREVIEW_DIR, "chars_contact_sheet.png"))

    # 场景拼图（22 张）
    skeys = [s["img"] for s in M.SCENES.values()]
    scols = 5
    srows = (len(skeys) + scols - 1) // scols
    stw, sth = 320, 180
    ssheet = Image.new("RGB", (scols * stw + 20, srows * sth + 20), (14, 12, 10))
    for i, sk in enumerate(skeys):
        p = os.path.join(IMG_OUT, sk + ".webp")
        if os.path.exists(p):
            im = Image.open(p).convert("RGB").resize((stw - 8, sth - 8), Image.LANCZOS)
            r, c = divmod(i, scols)
            ssheet.paste(im, (10 + c * stw + 4, 10 + r * sth + 4))
    ssheet.save(os.path.join(PREVIEW_DIR, "scenes_contact_sheet.png"))


def main():
    status = {"scenes": {}, "chars": {}}

    # 1. 拷贝已生成的 Nano 3 场景图与人物原图
    copied = 0
    for sk, fn in READY_SCENE_SOURCES.items():
        src = os.path.join(BRAIN_DIR, fn)
        dst_raw = os.path.join(RAW_SCENES, sk + ".jpg")
        if os.path.exists(src) and not os.path.exists(dst_raw):
            shutil.copyfile(src, dst_raw)
            copied += 1
    copied_c = 0
    for ck, fn in READY_CHAR_SOURCES.items():
        src = os.path.join(BRAIN_DIR, fn)
        dst_raw = os.path.join(RAW_CHARS, ck + ".jpg")
        if os.path.exists(src) and not os.path.exists(dst_raw):
            shutil.copyfile(src, dst_raw)
            copied_c += 1
    print(f"Copied {copied} ready scenes and {copied_c} ready chars into raw/")

    # 2. 处理全部 22 张场景图
    ready_s = 0
    ph_s = 0
    for s in M.SCENES.values():
        sk = s["img"]
        raw = find_raw_file(RAW_SCENES, sk)
        out = os.path.join(IMG_OUT, sk + ".webp")
        if raw:
            if not (os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(raw)):
                transcode_scene(raw, out)
            status["scenes"][sk] = "ready"
            ready_s += 1
        else:
            make_scene_placeholder(sk, MP.MISSING_SCENES[sk], out)
            status["scenes"][sk] = "placeholder"
            ph_s += 1

    # 3. 处理全部 26 张人物立绘
    all_anim_keys = sorted(set(v for mp in M.ANIM.values() for v in mp.values()))
    ready_c = 0
    ph_c = 0
    for ck in all_anim_keys:
        raw = find_raw_file(RAW_CHARS, ck)
        out = os.path.join(ANIM_OUT, ck + ".webp")
        meta = MP.MISSING_CHARS[ck]
        if raw:
            if not (os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(raw)):
                chroma_cutout(raw, out, meta.get("backdrop", "green"))
            status["chars"][ck] = "ready"
            ready_c += 1
        else:
            make_char_placeholder(ck, meta, out)
            status["chars"][ck] = "placeholder"
            ph_c += 1

    with open(os.path.join(ASSETS, "asset_status.json"), "w", encoding="utf-8") as f:
        json.dump(status, f, ensure_ascii=False, indent=2)

    make_contact_sheet()
    print(f"Scenes: {ready_s} ready, {ph_s} placeholder | Chars: {ready_c} ready, {ph_c} placeholder")


if __name__ == "__main__":
    main()
