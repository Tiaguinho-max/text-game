# -*- coding: utf-8 -*-
"""《满大人的铃 v4.1》羊皮纸 UI 素材色键抠图与衍生无缝滚动纸卷工具。

输出（v4.1/assets/ui/）：
1. ui_parchment_tall.webp          — 竖幅撕边横线羊皮纸
2. ui_parchment_wide.webp          — 横幅撕边横线羊皮纸
3. ui_parchment_strip.webp         — 撕边纸签条
4. ui_parchment_unlined_tall.webp  — 同源去横线竖幅底纸（保留撕边/卷角/茶渍/折痕）
5. ui_parchment_unlined_wide.webp  — 同源去横线横幅底纸（保留撕边/卷角/茶渍/折痕）
6. ui_parchment_scroll.webp        — 900×320 无缝纵向平铺滚动横线纸卷（8 行 × 40px）
"""
import os
import shutil
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
VDIR = os.path.dirname(HERE)
RAW_UI = os.path.join(VDIR, "assets", "raw", "ui")
OUT_UI = os.path.join(VDIR, "assets", "ui")
BRAIN_DIR = os.environ.get("BRAIN_DIR", r"<本地图片生成输出目录>")  # 已脱敏：原为本地绝对路径

os.makedirs(RAW_UI, exist_ok=True)
os.makedirs(OUT_UI, exist_ok=True)

SOURCES = {
    "ui_parchment_tall": ("ui_parchment_tall_1797920007112.jpg", 920),
    "ui_parchment_wide": ("ui_parchment_wide_1797920027977.jpg", 1400),
    "ui_parchment_strip": ("ui_parchment_strip_1797920019043.jpg", 720),
}


def cutout_green_sheet(src, dst, max_w):
    im = Image.open(src).convert("RGBA")
    arr = np.array(im, dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    h, w = r.shape

    pad = max(8, min(h, w) // 40)
    corners = np.concatenate([
        arr[:pad, :pad, :3].reshape(-1, 3),
        arr[:pad, -pad:, :3].reshape(-1, 3),
        arr[-pad:, :pad, :3].reshape(-1, 3),
        arr[-pad:, -pad:, :3].reshape(-1, 3),
    ], axis=0)
    bg_rgb = np.median(corners, axis=0)
    dist = np.sqrt((r - bg_rgb[0]) ** 2 + (g - bg_rgb[1]) ** 2 + (b - bg_rgb[2]) ** 2)
    ks = g - np.maximum(r, b)

    cand = (dist < 72.0) | (ks > 32.0)

    def flood_binary(cm):
        m = np.zeros_like(cm, dtype=bool)
        m[0, :] = cm[0, :]
        m[-1, :] = cm[-1, :]
        m[:, 0] |= cm[:, 0]
        m[:, -1] |= cm[:, -1]
        prev = -1
        for _ in range(400):
            nxt = m.copy()
            nxt[1:, :] |= m[:-1, :]
            nxt[:-1, :] |= m[1:, :]
            nxt[:, 1:] |= m[:, :-1]
            nxt[:, :-1] |= m[:, 1:]
            nxt &= cm
            s = int(nxt.sum())
            m = nxt
            if s == prev:
                break
            prev = s
        return m

    sh, sw = max(64, h // 4), max(64, w // 4)
    cand_s = np.array(Image.fromarray(cand.astype(np.uint8) * 255, "L").resize((sw, sh), Image.NEAREST)) > 127
    bg_s = flood_binary(cand_s)
    bg = (np.array(Image.fromarray(bg_s.astype(np.uint8) * 255, "L").resize((w, h), Image.NEAREST)) > 127) & cand
    for _ in range(12):
        nxt = bg.copy()
        nxt[1:, :] |= bg[:-1, :]
        nxt[:-1, :] |= bg[1:, :]
        nxt[:, 1:] |= bg[:, :-1]
        nxt[:, :-1] |= bg[:, 1:]
        bg = nxt & cand
    bg |= (dist < 62.0) | (ks > 56.0)

    alpha = np.where(bg, 0.0, 255.0).astype(np.float32)
    alpha = np.array(Image.fromarray(alpha.astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(radius=0.8)), dtype=np.float32)

    dil = np.array(Image.fromarray(bg.astype(np.uint8) * 255, "L").filter(ImageFilter.MaxFilter(7))) > 0
    edge = dil & (~bg)
    spill = np.clip(g - np.maximum(r, b), 0, 255)
    g_out = np.where(edge | (ks > 8), g - spill * 0.95, g)
    r_out = np.where(edge & (ks > 12), np.minimum(255, r + spill * 0.08), r)
    alpha = np.where(edge & (ks > 22), alpha * np.clip(1.0 - (ks - 22) / 48.0, 0.0, 1.0), alpha)

    out_arr = np.stack([
        np.clip(r_out, 0, 255).astype(np.uint8),
        np.clip(g_out, 0, 255).astype(np.uint8),
        np.clip(b, 0, 255).astype(np.uint8),
        np.clip(alpha, 0, 255).astype(np.uint8),
    ], axis=-1)
    cut = Image.fromarray(out_arr, "RGBA")
    bbox = cut.split()[-1].point(lambda v: 255 if v > 20 else 0).getbbox()
    if not bbox:
        raise RuntimeError("Empty alpha after cutout: " + src)
    cut = cut.crop(bbox)
    cw, ch = cut.size
    if cw > max_w:
        nh = max(1, int(ch * max_w / cw))
        cut = cut.resize((max_w, nh), Image.LANCZOS)
    cut.save(dst, "WEBP", quality=86, method=6)
    print(f"Cutout UI: {os.path.basename(dst)} -> {cut.size} ({os.path.getsize(dst)/1024:.1f} KB)")


def vertical_median_filter(rgb, win=17):
    """快速 numpy 1D 纵向中值滤波：去除细横线，同时保留茶渍/折痕/大块色阶。"""
    half = win // 2
    padded = np.pad(rgb, ((half, half), (0, 0), (0, 0)), mode="edge")
    # 构造窗口切片数组 (win, H, W, 3) -> 沿 axis=0 求中值
    slices = np.stack([padded[i:i + rgb.shape[0]] for i in range(win)], axis=0)
    return np.median(slices, axis=0)


def make_unlined_parchment(src_webp, dst_webp, seed=11, margin_frac=(0.075, 0.065), win=19):
    """保留撕边/卷角/茶渍边缘/alpha，柔和清除中央细横线并补回纸纤维颗粒。"""
    im = Image.open(src_webp).convert("RGBA")
    arr = np.array(im, dtype=np.float32)
    rgb = arr[..., :3]
    alpha = arr[..., 3]
    h, w, _ = rgb.shape

    # 1D 纵向中值平滑细横线（横向不模糊，保留纵向裂纹与自然纸色起伏）
    # 分块计算防内存峰值
    med = np.zeros_like(rgb)
    step = 160
    half = win // 2
    pad = np.pad(rgb, ((half, half), (0, 0), (0, 0)), mode="edge")
    for y0 in range(0, h, step):
        y1 = min(h, y0 + step)
        sl = np.stack([pad[y0 + i:y1 + i] for i in range(win)], axis=0)
        med[y0:y1] = np.median(sl, axis=0)

    # 再做极轻的局部均化仅压制极深细横线残留（亮度明显低于中值处替换）
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    mlum = 0.299 * med[..., 0] + 0.587 * med[..., 1] + 0.114 * med[..., 2]
    is_line = (mlum - lum) > 6.5
    cleaned = np.where(is_line[..., None], med, rgb * 0.22 + med * 0.78)

    # 补回轻微纸纤维噪点
    rng = np.random.default_rng(seed)
    grain = rng.normal(0.0, 2.2, size=(h, w, 1)).astype(np.float32)
    cleaned = np.clip(cleaned + grain, 0, 255)

    # 内缩羽化蒙版：外圈 7%~9% 撕边、卷角、深茶渍边缘完全原样保留
    mx = max(14, int(w * margin_frac[0]))
    my = max(14, int(h * margin_frac[1]))
    fy = np.ones(h, dtype=np.float32)
    fx = np.ones(w, dtype=np.float32)
    fy[:my] = np.linspace(0, 1, my) ** 1.5
    fy[-my:] = np.linspace(1, 0, my) ** 1.5
    fx[:mx] = np.linspace(0, 1, mx) ** 1.5
    fx[-mx:] = np.linspace(1, 0, mx) ** 1.5
    # 保护右上角卷角
    mask = (fy[:, None] * fx[None, :])
    corner_y = int(h * 0.14)
    corner_x = int(w * 0.14)
    yy, xx = np.mgrid[0:corner_y, 0:corner_x]
    c_fade = np.clip((yy / corner_y + (corner_x - 1 - xx) / corner_x) * 0.9, 0, 1)
    mask[:corner_y, w - corner_x:] *= c_fade
    mask *= (alpha > 200).astype(np.float32)

    out_rgb = rgb * (1.0 - mask[..., None]) + cleaned * mask[..., None]
    out = np.concatenate([np.clip(out_rgb, 0, 255), alpha[..., None]], axis=-1).astype(np.uint8)
    Image.fromarray(out, "RGBA").save(dst_webp, "WEBP", quality=86, method=6)
    print(f"Derived unlined: {os.path.basename(dst_webp)} -> {(w, h)} ({os.path.getsize(dst_webp)/1024:.1f} KB)")
    return out_rgb


def make_scrolling_paper_roll(unlined_tall_path, dst_webp):
    """生成 900×320 无缝纵向平铺滚动羊皮纸卷（8 行 × 40px，横线位于 y=k*40+33）。"""
    SW, SH = 900, 320
    ROWS, ROW_H, LINE_OFF = 8, 40, 36

    im = Image.open(unlined_tall_path).convert("RGB")
    arr = np.array(im, dtype=np.float32)
    h, w, _ = arr.shape
    # 从去横线竖幅上方平滑区域取色（避开中央大折痕与右侧裂纹），确保纵向平铺无重复裂纹破绽
    cx0, cx1 = int(w * 0.14), int(w * 0.72)
    cy0, cy1 = int(h * 0.18), int(h * 0.42)
    patch = arr[cy0:cy1, cx0:cx1]
    mean_col = np.median(patch.reshape(-1, 3), axis=0)
    # 以纸张真实基色铺底 + 多频周期性柔和云纹，绝无接缝或重复裂痕
    base = np.broadcast_to(mean_col.reshape(1, 1, 3), (SH, SW, 3)).astype(np.float32).copy()
    base = np.clip(base * 1.01 + np.array([3.0, 1.5, -1.5], dtype=np.float32), 0, 255)

    # 加入纵向严格周期的柔和茶渍云纹与纤维颗粒，使滚动时明显看出“整张纸在动”而无重复假折痕
    y = np.arange(SH, dtype=np.float32)[:, None]
    x = np.arange(SW, dtype=np.float32)[None, :]
    ang = 2.0 * np.pi * y / SH
    xn = x / SW

    # 低频柔和斑驳茶渍与纸张起伏（多谐波错位避免规整条纹）
    stain = (
        4.2 * np.sin(ang * 1.0 + xn * 5.2) * np.cos(ang * 2.0 - xn * 3.1)
        + 3.1 * np.cos(ang * 3.0 + xn * 8.4 + 0.7)
        + 2.8 * np.sin(ang * 2.0 + xn * 2.6 + 1.1)
        + 2.0 * np.cos(ang * 1.0 - xn * 11.0)
    )
    # 轻微有机折痕起伏（极柔和，不重复抢眼）
    fold_dist = np.sin(ang * 1.0 + (xn - 0.5) * 0.7 - 0.6)
    fold_shade = np.clip(1.0 - np.abs(fold_dist) * 12.0, 0.0, 1.0) * (-3.2)
    fold_hi = np.clip(1.0 - np.abs(fold_dist - 0.05) * 16.0, 0.0, 1.0) * 2.2

    # 边缘微暗茶渍包浆
    edge_x = np.abs(xn - 0.5) * 2.0
    edge_vig = -14.0 * (edge_x ** 2.6)

    delta = (stain + fold_shade + fold_hi + edge_vig)[..., None]
    base += delta * np.array([1.0, 1.18, 1.42], dtype=np.float32)

    rng = np.random.default_rng(4109)
    # 纸张纤维颗粒
    fiber_fine = rng.normal(0.0, 2.8, size=(SH, SW, 1)).astype(np.float32)
    base += fiber_fine

    # 绘制 8 条有机磨损、略带断墨感的深褐横线（严格匹配参考图 1 的旧信纸横线质感）
    line_alpha = np.zeros((SH, SW), dtype=np.float32)
    line_col = np.array([104.0, 72.0, 44.0], dtype=np.float32)  # 暖褐旧墨线

    for k in range(ROWS):
        ly = k * ROW_H + LINE_OFF
        # 横向有机粗糙度与断墨强度变化
        n1 = np.array(Image.fromarray(rng.integers(0, 255, (1, 24), dtype=np.uint8), "L").resize((SW, 1), Image.BICUBIC))[0].astype(np.float32) / 255.0
        n2 = np.array(Image.fromarray(rng.integers(0, 255, (1, 96), dtype=np.uint8), "L").resize((SW, 1), Image.BICUBIC))[0].astype(np.float32) / 255.0
        # 中央略淡、两侧略浓，模拟图 1 磨损破损的油印横线
        margin_boost = 0.42 + 0.58 * (edge_x[0] ** 1.4)
        strength = np.clip((0.36 + 0.48 * n1 + 0.30 * n2) * margin_boost, 0.14, 0.92)
        # 少量自然断墨小缺口（主要在中间，避免整条断开看不清行位）
        gap = (n1 < 0.24) & (edge_x[0] < 0.72)
        strength = np.where(gap, strength * 0.28, strength)
        # 随机 1px 上下轻微毛边抖动（极克制，绝不影响对齐视觉）
        line_alpha[ly] = np.maximum(line_alpha[ly], strength * 0.85)
        line_alpha[(ly - 1) % SH] = np.maximum(line_alpha[(ly - 1) % SH], strength * np.where(n2 > 0.62, 0.38, 0.14))
        line_alpha[(ly + 1) % SH] = np.maximum(line_alpha[(ly + 1) % SH], strength * np.where(n1 > 0.56, 0.42, 0.16))
        # 极少数左右茶渍渗墨小斑点贴在线上
        blot = (n2 > 0.88) & (edge_x[0] > 0.62)
        if blot.any():
            for dy in (-2, 2):
                line_alpha[(ly + dy) % SH] = np.maximum(line_alpha[(ly + dy) % SH], np.where(blot, 0.34, 0.0))

    # 合成横线到纸面
    la = np.clip(line_alpha, 0, 0.88)[..., None]
    out_rgb = base * (1.0 - la) + line_col[None, None, :] * la

    # 左右各 5.5% 柔化羽化至透明，使其无缝融入底纸茶渍撕边
    fx = np.ones(SW, dtype=np.float32)
    fw = int(SW * 0.055)
    fx[:fw] = np.linspace(0, 1, fw) ** 1.4
    fx[-fw:] = np.linspace(1, 0, fw) ** 1.4
    alpha = (fx[None, :] * 255.0).repeat(SH, axis=0)

    rgba = np.concatenate([np.clip(out_rgb, 0, 255), np.clip(alpha, 0, 255)[..., None]], axis=-1).astype(np.uint8)
    Image.fromarray(rgba, "RGBA").save(dst_webp, "WEBP", quality=84, method=6)
    print(f"Derived scroll roll: {os.path.basename(dst_webp)} -> {(SW, SH)} ({os.path.getsize(dst_webp)/1024:.1f} KB)")


def main():
    for key, (fn, max_w) in SOURCES.items():
        src = os.path.join(BRAIN_DIR, fn)
        raw_dst = os.path.join(RAW_UI, key + ".jpg")
        if os.path.exists(src) and not os.path.exists(raw_dst):
            shutil.copyfile(src, raw_dst)
        out_dst = os.path.join(OUT_UI, key + ".webp")
        if not os.path.exists(out_dst):
            cutout_green_sheet(raw_dst, out_dst, max_w)
        else:
            print(f"Skip existing: {os.path.basename(out_dst)}")

    # 衍生去横线底纸 + 无缝滚动横线纸卷
    tall_webp = os.path.join(OUT_UI, "ui_parchment_tall.webp")
    wide_webp = os.path.join(OUT_UI, "ui_parchment_wide.webp")
    unlined_tall = os.path.join(OUT_UI, "ui_parchment_unlined_tall.webp")
    unlined_wide = os.path.join(OUT_UI, "ui_parchment_unlined_wide.webp")
    scroll_webp = os.path.join(OUT_UI, "ui_parchment_scroll.webp")

    # 保护右侧重度做旧斑驳边缘与左上角，仅平滑中间阅读区细横线
    make_unlined_parchment(tall_webp, unlined_tall, seed=11, margin_frac=(0.115, 0.065), win=19)
    make_unlined_parchment(wide_webp, unlined_wide, seed=23, margin_frac=(0.065, 0.085), win=19)
    make_scrolling_paper_roll(unlined_tall, scroll_webp)


if __name__ == "__main__":
    main()
