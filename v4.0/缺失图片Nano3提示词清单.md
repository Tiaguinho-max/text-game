# 《满大人的铃 v4.0》缺失图片 Nano 3 完整提示词清单

> 当前状态：**场景图 22 / 22 已就绪**；**人物立绘 21 / 23 已就绪**；**剩余待补 2 张**（0 场景 + 2 立绘）。
> 本项目未引用任何 `v3.3/` 旧图。所有待补图片目前在网页中均为**古典暗金风格占位图**，并已通过 `DATA.pendingPrompts` 与网页右上角「补图」抽屉精确一一映射（可一键复制 Prompt）。

## 一、如何用新生成的图片无缝替换占位图

1. 按下方每条提示词调用 Nano 3（或任意支持参考图的文生图工具）生成图片。
2. 将生成的原图（`.png` 或 `.jpg` 均可）按指定的「目标文件」路径放入：
   - 场景图放入 `v4.0/assets/raw/scenes/scene_<key>.jpg`（或 `.png`）
   - 人物图放入 `v4.0/assets/raw/chars/<key>.png`（或 `.jpg`）
3. **重要抠图规范**：人物立绘必须严格保留纯平幕布背景（暖色系角色用纯绿幕 `#00FF00`，青/绿/蓝灰系角色用纯品红幕 `#FF00FF`），无地板阴影、无渐变、无文字。
4. **变体帧一致性**：标记了 `参考基础帧` 的表情变体帧，生成时请同时上传对应的基础帧作为参考图。
5. 放好任意一张或全部图片后，运行以下两条命令即可自动转码/抠图并重新打包（已补齐的条目会自动从本清单及网页「补图」抽屉消项）：

```powershell
python v4.0/build/cutout_frames.py
python v4.0/build/missing_prompts.py
python v4.0/build/build_v4.py
```

---

## 二、待补场景图（0 张 · 16:9 横图）

全部 22 张场景图均已由 Nano 3 生成并入库完毕！

---

## 三、待补人物立绘（2 张 · 3:4 竖图 · 纯色幕布抠图）

### 1. `cabrita_sly` — 卡布里塔 · 圆滑熟人
- **目标文件**：`v4.0/assets/raw/chars/cabrita_sly.png`
- **幕布色键**：纯绿幕 `#00FF00`
- **参考基础帧**：无（基础帧）
- **涉及剧情**：E-03/05乙/06/07丙/11甲/结局E-4
- **形象摘要**：圆滑爱吹牛的微胖里斯本熟人/报人：花格呢背心、深棕便装外套、手拄细木手杖、带一丝自得世故的笑意。

```text
19th-century dark classical oil painting character portrait for a literary visual novel, rich textured brushwork with crisp silhouette edges, atmospheric warm chiaroscuro rim lighting, muted historical sepia-amber-ochre palette, 3:4 vertical standing three-quarter-to-full-body portrait, head and full shoulders comfortably framed with generous headroom at top, centered horizontally, lower hem cleanly reaching bottom edge of canvas, NO text, NO watermarks, NO frame, NO props extending outside silhouette, NO floor shadow, NO gradient background. A jovial worldly slightly stout 1880s Lisbon journalist and gossip acquaintance (Cabrita). Round expressive face, manicured upturned mustache, twinkling opportunistic eyes, sly self-satisfied grin. Wearing a warm brown tweed sack coat over a muted plaid wool waistcoat with brass watch chain, gripping a thin wooden walking stick. Isolate the character completely on a solid flat uniform bright chroma-key green (#00FF00) studio backdrop with sharp clean edges and zero green cast spilled onto the clothing or hair.
```

### 2. `silvestre_bow` — 西尔韦斯特雷 · 汇票代理人
- **目标文件**：`v4.0/assets/raw/chars/silvestre_bow.png`
- **幕布色键**：纯绿幕 `#00FF00`
- **参考基础帧**：无（基础帧）
- **涉及剧情**：A-02/02乙
- **形象摘要**：秃顶发亮、穿小牛皮短靴的恭敬胖绅士：双排扣深色礼服、手持大号封印汇票信封，微微欠身鞠躬。

```text
19th-century dark classical oil painting character portrait for a literary visual novel, rich textured brushwork with crisp silhouette edges, atmospheric warm chiaroscuro rim lighting, muted historical sepia-amber-ochre palette, 3:4 vertical standing three-quarter-to-full-body portrait, head and full shoulders comfortably framed with generous headroom at top, centered horizontally, lower hem cleanly reaching bottom edge of canvas, NO text, NO watermarks, NO frame, NO props extending outside silhouette, NO floor shadow, NO gradient background. A plump obsequious 1880s Portuguese financial agent and bank representative (Mr. Silvestre). Shiny balding dome head with neatly trimmed grey side hair, polite eager smile, round spectacles, small side-whiskers. Wearing a formal black double-breasted frock coat with dark waistcoat and gold watch fob, slightly bowing forward while holding a cream sealed bank draft envelope with both hands. Isolate the character completely on a solid flat uniform bright chroma-key green (#00FF00) studio backdrop with sharp clean edges and zero green cast spilled onto the clothing or hair.
```
