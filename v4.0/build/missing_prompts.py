# -*- coding: utf-8 -*-
"""《满大人的铃 v4.0》缺失图片（7 张场景 + 23 张人物立绘 = 共 30 张）Nano 3 完整提示词与占位映射表。

当未来补齐某张图片时，只需将生成的原图放入：
- 场景图：v4.0/assets/raw/scenes/<key>.png 或 .jpg
- 人物图：v4.0/assets/raw/chars/<key>.png 或 .jpg
然后依次运行：
  python v4.0/build/cutout_frames.py
  python v4.0/build/build_v4.py
系统会自动将真图转码/抠图并替换对应占位图，且自动从网页「待补提示词」清单中消项。
"""

STYLE_SCENE_PREFIX = (
    "19th-century dark classical oil painting and literary book illustration, "
    "atmospheric chiaroscuro lighting, rich textured oil brushwork, muted "
    "sepia-amber-ochre-charcoal palette, subtle antique film patina, museum-grade "
    "composition, NO text, NO letters, NO watermarks, NO speech bubbles, NO foreground human faces. "
)

STYLE_CHAR_BASE = (
    "19th-century dark classical oil painting character portrait for a literary visual novel, "
    "rich textured brushwork with crisp silhouette edges, atmospheric warm chiaroscuro rim lighting, "
    "muted historical sepia-amber-ochre palette, 3:4 vertical standing three-quarter-to-full-body portrait, "
    "head and full shoulders comfortably framed with generous headroom at top, centered horizontally, "
    "lower hem cleanly reaching bottom edge of canvas, NO text, NO watermarks, NO frame, NO props extending outside silhouette, "
    "NO floor shadow, NO gradient background. "
)

BG_GREEN = (
    "Isolate the character completely on a solid flat uniform bright chroma-key green (#00FF00) studio backdrop "
    "with sharp clean edges and zero green cast spilled onto the clothing or hair."
)

BG_MAGENTA = (
    "Isolate the character completely on a solid flat uniform bright chroma-key magenta (#FF00FF) studio backdrop "
    "with sharp clean edges and zero magenta cast spilled onto the clothing or hair."
)

# 7 张待补场景图
MISSING_SCENES = {
    "scene_manor_bedroom": {
        "kind": "scene",
        "key": "scene_manor_bedroom",
        "sceneId": "manor_bedroom",
        "name": "乡间宅邸 · 老人的卧室",
        "targetFile": "v4.0/assets/raw/scenes/scene_manor_bedroom.jpg",
        "ratio": "16:9（输出转码为 1600×900 RGB WebP）",
        "routes": "B 线男看护 / C 线罪与罚（B-02~06、C-03~03丙、结局 3/7）",
        "summary": "压抑昏暗的葡萄牙乡间宅邸大卧室：四柱帷幔病床、紫檀药柜、斜靠床头的硬木拐杖、微弱烛火与褪色花纹墙纸。",
        "prompt": (
            STYLE_SCENE_PREFIX
            + "16:9 wide horizontal cinematic interior of an oppressive, dimly lit bedroom inside a "
            "19th-century Portuguese rural country manor at night. Heavy dark canopy four-poster wooden bed "
            "with rumpled pale linen, tall rosewood medicine cabinet stocked with amber glass apothecary bottles, "
            "heavy wooden bedside chair, a thick polished hardwood walking cane leaning ominously against the headboard, "
            "faint flickering bedside tallow candle casting elongated twisted shadows across faded floral wallpaper. "
            "Darker shadowed lower-center foreground space reserved for character portrait overlays, upper-middle focal point."
        ),
    },
    "scene_manor_study": {
        "kind": "scene",
        "key": "scene_manor_study",
        "sceneId": "manor_study",
        "name": "乡间宅邸 · 朝南书房",
        "targetFile": "v4.0/assets/raw/scenes/scene_manor_study.jpg",
        "ratio": "16:9（输出转码为 1600×900 RGB WebP）",
        "routes": "B 线男看护 / C 线罪与罚（B-07~10、C-01/01乙/02、结局六）",
        "summary": "朝南暗色调高利贷书房：厚重橡木书桌、账簿、铺开且带红铅笔圈记的里斯本旧地图、黄铜镇纸与斜射午后阳光。",
        "prompt": (
            STYLE_SCENE_PREFIX
            + "16:9 wide horizontal cinematic interior of a south-facing shadowy study inside a "
            "19th-century Portuguese country manor. Massive dark oak writing desk strewn with old moneylender "
            "account ledgers, an antique unfolded paper map of Lisbon subtly marked with faint red pencil circles, "
            "a heavy brass paperweight, ceramic inkwell and wooden pen, tall floor-to-ceiling bookcases receding into deep umber shadow, "
            "dusty shaft of late afternoon amber sunlight slanting across the desk. "
            "Darker shadowed lower-center foreground space reserved for character portrait overlays."
        ),
    },
    "scene_cemetery_river": {
        "kind": "scene",
        "key": "scene_cemetery_river",
        "sceneId": "cemetery_river",
        "name": "特茹河畔 · 墓园与小屋",
        "targetFile": "v4.0/assets/raw/scenes/scene_cemetery_river.jpg",
        "ratio": "16:9（输出转码为 1600×900 RGB WebP）",
        "routes": "C 线罪与罚（C-07/07乙/09/09甲/09乙/10）",
        "summary": "黄昏高处墓园石墙与柏树剪影，远眺特茹河面上的点点小白帆，氛围沉静哀而不伤。",
        "prompt": (
            STYLE_SCENE_PREFIX
            + "16:9 wide horizontal poetic landscape view from a 19th-century Lisbon hilltop cemetery overlook "
            "at late golden-blue twilight. Weathered stone parapet walls, antique iron gate corner, and somber dark cypress trees "
            "framing a sweeping misty panoramic view far below of the wide Tagus River dotted with tiny distant white sailboats "
            "under pale amber and slate-blue evening clouds. Quiet solemn melancholy. "
            "Darker lower-center stone terrace foreground space reserved for character portrait overlays."
        ),
    },
    "scene_luanda_bluedoor": {
        "kind": "scene",
        "key": "scene_luanda_bluedoor",
        "sceneId": "luanda_bluedoor",
        "name": "罗安达 · 港口蓝门",
        "targetFile": "v4.0/assets/raw/scenes/scene_luanda_bluedoor.jpg",
        "ratio": "16:9（输出转码为 1600×900 RGB WebP）",
        "routes": "C 线罪与罚（结局四、尾声《礼拜天下午》、结局八）",
        "summary": "安哥拉罗安达港口高处白墙小屋、斑驳淡蓝色木门、枝叶婆娑的无花果树与温暖金色海风夕阳。",
        "prompt": (
            STYLE_SCENE_PREFIX
            + "16:9 wide horizontal cinematic painting of a peaceful hillside cottage doorway overlooking "
            "the harbor of Luanda, Angola on a calm Sunday afternoon in the late 19th century. "
            "Weathered whitewashed adobe wall with an old faded dusty-blue painted wooden door, a sprawling gnarled fig tree "
            "casting dappled warm shadows across a worn stone stoop, distant sunlit Atlantic bay and tiny moored wooden boats "
            "shimmering through warm amber sea mist, quiet hopeful warmth. "
            "Darker shadowed lower-center foreground space reserved for character portrait overlays."
        ),
    },
    "scene_lisbon_salon": {
        "kind": "scene",
        "key": "scene_lisbon_salon",
        "sceneId": "lisbon_salon",
        "name": "里斯本 · 午宴客厅",
        "targetFile": "v4.0/assets/raw/scenes/scene_lisbon_salon.jpg",
        "ratio": "16:9（输出转码为 1600×900 RGB WebP）",
        "routes": "E 线画像（E-05乙~E-08乙、E-11甲）",
        "summary": "1880 年代里斯本中产优雅客厅与午宴长桌：米白亚麻桌布、瓷盘银器、橄榄碗、靠墙立式钢琴与柔和吊灯。",
        "prompt": (
            STYLE_SCENE_PREFIX
            + "16:9 wide horizontal cinematic interior of an elegant 1880s Lisbon bourgeois parlor and Sunday luncheon room. "
            "Long dining table draped in cream linen cloth set with fine porcelain plates, silver cutlery, crystal wine glasses, "
            "and a small ceramic bowl of olives catching warm afternoon light through tall curtained windows; "
            "an antique upright mahogany piano against muted damask-papered wall, hanging brass chandelier glowing softly. "
            "Darker shadowed lower-center foreground space reserved for character portrait overlays."
        ),
    },
    "scene_lapa_room": {
        "kind": "scene",
        "key": "scene_lapa_room",
        "sceneId": "lapa_room",
        "name": "拉帕 · 十二年后的寓所",
        "targetFile": "v4.0/assets/raw/scenes/scene_lapa_room.jpg",
        "ratio": "16:9（输出转码为 1600×900 RGB WebP）",
        "routes": "E 线画像（E-12~13丙、E-16/17、结局E-2）",
        "summary": "十二年后体面却冷清的拉帕区寓所：大理石壁炉余烬、冷掉的晚餐盘、被深布遮住的小像画架与昏暗楼梯门洞。",
        "prompt": (
            STYLE_SCENE_PREFIX
            + "16:9 wide horizontal cinematic interior of a refined yet melancholic late 19th-century apartment living room "
            "in Lisbon's Lapa district, twelve years later. Marble hearth fireplace with low dying embers, a small side table holding "
            "a cold forgotten supper plate and flickering taper candle, a small antique wooden portrait easel partially draped with dark cloth "
            "beside heavy curtains, dimly lit tall doorway leading to a shadowed stairwell landing. "
            "Darker shadowed lower-center foreground space reserved for character portrait overlays."
        ),
    },
    "scene_sintra_house": {
        "kind": "scene",
        "key": "scene_sintra_house",
        "sceneId": "sintra_house",
        "name": "辛特拉 · 朝北小屋",
        "targetFile": "v4.0/assets/raw/scenes/scene_sintra_house.jpg",
        "ratio": "16:9（输出转码为 1600×900 RGB WebP）",
        "routes": "E 线画像（E-15、结局E-6）",
        "summary": "辛特拉山间清冷朝北小屋：雨湿高窗外是蓝灰色绣球花与山雾松林，室内素墙挂着翻面朝墙的小像框。",
        "prompt": (
            STYLE_SCENE_PREFIX
            + "16:9 wide horizontal cinematic interior of a cool quiet north-facing cottage room in the misty hills of Sintra, Portugal. "
            "Rain-damp tall wooden window overlooking muted blue hydrangeas and dense silver mountain fog among dark pine trees, "
            "sparse humble room with a plain oak desk and chair, and on the weathered plaster wall a small antique oval framed portrait "
            "deliberately turned face-to-the-wall showing only its yellowed paper backing. "
            "Cool muted slate-blue and sepia charcoal palette, darker lower-center foreground space reserved for character overlays."
        ),
    },
}

# 23 张待补人物立绘（15 位角色分层关键帧）
MISSING_CHARS = {
    # 1. 特奥多罗 (3帧，绿幕)
    "teodoro_calm": {
        "kind": "char", "key": "teodoro_calm", "charId": "teodoro", "expr": "calm",
        "name": "特奥多罗 · 平静/疲惫", "targetFile": "v4.0/assets/raw/chars/teodoro_calm.png",
        "backdrop": "green", "refFrame": None,
        "routes": "序、A/B/C/E 线全篇主角",
        "summary": "30 岁葡萄牙财政局男抄写员，清瘦斯文、眼下微带疲惫阴影，深褐灰旧呢西装、微旧白硬领、系细领带，手里轻夹旧书或账本。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A slender 30-year-old 1880s Portuguese male government clerk (Teodoro), pale tired complexion, "
            "neat dark-brown wavy hair slightly tousled, subtle dark mustache, deep observant brown eyes with gentle weariness. "
            "Wearing a slightly worn charcoal-brown wool frock coat over a buttoned dark waistcoat, crisp slightly frayed white wing-collar shirt "
            "and thin dark necktie, calm composed posture facing slightly left-of-center. "
            + BG_GREEN
        ),
    },
    "teodoro_shock": {
        "kind": "char", "key": "teodoro_shock", "charId": "teodoro", "expr": "shock",
        "name": "特奥多罗 · 惊愕/不安", "targetFile": "v4.0/assets/raw/chars/teodoro_shock.png",
        "backdrop": "green", "refFrame": "teodoro_calm.png",
        "routes": "序-3、A-01/02/12/14、B-04/05/06、C-04/05/09/10、D-12、E-01/10/13/17",
        "summary": "以 teodoro_calm 为参考：同一张脸同一套深褐灰旧西装，改为瞳孔微扩、眉心紧锁、略微后仰护住胸口的惊愕不安神态。",
        "prompt": (
            "Use reference image teodoro_calm.png to keep the EXACT SAME face, hair, mustache, and worn charcoal-brown 1880s clerk suit. "
            "Change only expression and pose: widened startled eyes, tense furrowed brows, slightly parted lips, shoulders drawn back nervously "
            "with one hand raised near his chest in shock and unease. "
            + STYLE_CHAR_BASE + BG_GREEN
        ),
    },
    "teodoro_cold": {
        "kind": "char", "key": "teodoro_cold", "charId": "teodoro", "expr": "cold",
        "name": "特奥多罗 · 冷峻/沉郁", "targetFile": "v4.0/assets/raw/chars/teodoro_cold.png",
        "backdrop": "green", "refFrame": "teodoro_calm.png",
        "routes": "A-01甲/02甲/02乙/03甲/04/06/07/10/15乙、B-03B/07、C-01乙/02/03/05乙、E-07乙/09/12/15",
        "summary": "以 teodoro_calm 为参考：同一张脸同一套衣服，改为下巴微抬、眼神冷淡疏离、嘴角紧抿、双手背在身后或插袋的沉郁矜持神态。",
        "prompt": (
            "Use reference image teodoro_calm.png to keep the EXACT SAME face, hair, mustache, and charcoal-brown 1880s suit. "
            "Change only expression and pose: chin slightly lifted, guarded cold distant eyes, tightly pressed lips, aloof calculating demeanor, "
            "arms calmly crossed or hands tucked back behind his coat in quiet tension. "
            + STYLE_CHAR_BASE + BG_GREEN
        ),
    },

    # 2. 青衣人 (2帧，品红幕)
    "visitor_calm": {
        "kind": "char", "key": "visitor_calm", "charId": "visitor", "expr": "calm",
        "name": "青衣人 · 端坐/凝视", "targetFile": "v4.0/assets/raw/chars/visitor_calm.png",
        "backdrop": "magenta", "refFrame": None,
        "routes": "序-3、B-01、D-01/09乙/10",
        "summary": "高瘦苍白的神秘来客（魔鬼）：一身墨青长呢大衣、高筒黑礼帽、无胡须、锋利鹰钩鼻、铜铸双唇、一字浓眉、戴黑手套双手拄黑伞。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A tall gaunt mysterious 19th-century European gentleman devil (the Man in Green-Blue Coat). "
            "Clean-shaven, sharply sculpted pale marble-like face with faint bluish veins, bold straight dark eyebrows, "
            "piercing hawk-like glowing eyes, prominent aquiline hooked nose, firm bronze-cast lips. "
            "Wearing a dark teal-blue tailored Victorian frock coat, tall dark silk top hat, stiff white cravat, "
            "and black leather gloves leaning heavily with both hands upon a closed dark umbrella cane. "
            + BG_MAGENTA
        ),
    },
    "visitor_smile": {
        "kind": "char", "key": "visitor_smile", "charId": "visitor", "expr": "smile",
        "name": "青衣人 · 微笑/引诱", "targetFile": "v4.0/assets/raw/chars/visitor_smile.png",
        "backdrop": "magenta", "refFrame": "visitor_calm.png",
        "routes": "A-01、结局甲-3、D-08甲/09甲/13、E-01",
        "summary": "以 visitor_calm 为参考：同一张脸同一身青衣高筒帽，改为略微前倾、唇角勾起讽刺浅笑、一手黑手套轻托小铜钟的引诱姿态。",
        "prompt": (
            "Use reference image visitor_calm.png to keep the EXACT SAME pale hawk-nosed clean-shaven face, top hat, teal-blue frock coat, and black gloves. "
            "Change only expression and pose: subtle knowing sardonic half-smile, head tilted slightly forward, one black-gloved hand raised slightly "
            "presenting a tiny walnut-sized tarnished bronze bell between thumb and forefinger. "
            + STYLE_CHAR_BASE + BG_MAGENTA
        ),
    },

    # 3. 坎迪达 (2帧，绿幕)
    "candida_calm": {
        "kind": "char", "key": "candida_calm", "charId": "candida", "expr": "calm",
        "name": "坎迪达 · 明艳/倔强", "targetFile": "v4.0/assets/raw/chars/candida_calm.png",
        "backdrop": "green", "refFrame": None,
        "routes": "A-06/07丁、E-03/04/07甲/08甲/18/结局E-1",
        "summary": "金发年轻葡萄牙女伶：黑色修身天鹅绒长裙，领口别一朵白布山茶花，盘起的金发柔和反光，神情聪慧倔强带一丝戏谑。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A graceful young 1880s Portuguese opera and fado singer woman (Candida), luminous golden-blonde hair "
            "swept up softly in period fashion, porcelain skin, expressive dark-amber eyes showing intelligence and quiet pride. "
            "Wearing a modest fitted matte-black velvet evening dress with high lace collar pinned by a single delicate white cloth camellia blossom. "
            "Poised composed three-quarter stance. "
            + BG_GREEN
        ),
    },
    "candida_sad": {
        "kind": "char", "key": "candida_sad", "charId": "candida", "expr": "sad",
        "name": "坎迪达 · 淡漠/伤感", "targetFile": "v4.0/assets/raw/chars/candida_sad.png",
        "backdrop": "green", "refFrame": "candida_calm.png",
        "routes": "A-07甲/07乙/07丙、E-05丙/08乙/16/17",
        "summary": "以 candida_calm 为参考：同一张脸同一套黑裙白山茶花，改为低眉沉静、目光微冷淡漠、手指轻理手套或袖口的疏离神态。",
        "prompt": (
            "Use reference image candida_calm.png to keep the EXACT SAME face, golden-blonde hairstyle, black velvet dress, and white camellia pin. "
            "Change only expression and pose: quiet guarded melancholy, softly lowered gaze, slight wistful composure, hands calmly smoothing her cuff or holding a folded dark lace glove. "
            + STYLE_CHAR_BASE + BG_GREEN
        ),
    },

    # 4. 静和 (2帧，品红幕)
    "jinghe_calm": {
        "kind": "char", "key": "jinghe_calm", "charId": "jinghe", "expr": "calm",
        "name": "静和 · 素雅/沉静", "targetFile": "v4.0/assets/raw/chars/jinghe_calm.png",
        "backdrop": "magenta", "refFrame": None,
        "routes": "A-08/09甲/09乙、D-05/09乙",
        "summary": "三十岁上下晚清女子（满大人之女）：素雅灰布大襟长衫、朴素乌发低髻、神情清冷克制、端庄静穆。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A poised dignified 30-year-old late Qing dynasty Chinese woman (Jinghe, daughter of the mandarin). "
            "Jet-black hair gathered neatly in a low modest chignon, refined serene features, calm clear dark eyes with quiet strength and restraint. "
            "Wearing an austere humble slate-grey cotton traditional side-buttoned Chinese robe (ao-qun style) with simple dark trim, "
            "standing upright with hands gently folded before her waist. "
            + BG_MAGENTA
        ),
    },
    "jinghe_warm": {
        "kind": "char", "key": "jinghe_warm", "charId": "jinghe", "expr": "warm",
        "name": "静和 · 柔和/浅笑", "targetFile": "v4.0/assets/raw/chars/jinghe_warm.png",
        "backdrop": "magenta", "refFrame": "jinghe_calm.png",
        "routes": "A-09丁、D-08/09丙/09丁/11/结局D-2/D-3/D-8",
        "summary": "以 jinghe_calm 为参考：同一张脸同一件素灰布衫，改为微露温柔释然浅笑、双手轻捧一只青花小碟的柔和神态。",
        "prompt": (
            "Use reference image jinghe_calm.png to keep the EXACT SAME face, low black chignon, and austere slate-grey late Qing Chinese cotton robe. "
            "Change only expression and pose: softened gentle dark eyes, faint tender relieved smile, holding a small antique blue-and-white porcelain saucer delicately with both hands. "
            + STYLE_CHAR_BASE + BG_MAGENTA
        ),
    },

    # 5. 费利斯贝尔托 (2帧，绿幕)
    "felisberto_angry": {
        "kind": "char", "key": "felisberto_angry", "charId": "felisberto", "expr": "angry",
        "name": "费利斯贝尔托 · 暴躁/挥杖", "targetFile": "v4.0/assets/raw/chars/felisberto_angry.png",
        "backdrop": "green", "refFrame": None,
        "routes": "B-02/03B/05、C-03丙/03乙",
        "summary": "六十多岁花白胡须暴躁老绅士：深酒红旧锦缎睡袍/晨衣内衬白睡衫，浓眉倒竖怒目圆睁，枯瘦右手紧握硬木拐杖。",
        "prompt": (
            STYLE_CHAR_BASE
            + "An irascible wealthy 19th-century Portuguese elderly gentleman invalid in his late 60s (Felisberto). "
            "Gaunt flushed angry face, disheveled silver-grey hair and bushy white side-whiskers/mustache, fierce glaring dark eyes, snarling furrowed brows. "
            "Wearing a dark burgundy velvet Victorian dressing gown over a cream nightshirt, clutching a thick polished hardwood walking cane tightly in his right hand. "
            + BG_GREEN
        ),
    },
    "felisberto_weak": {
        "kind": "char", "key": "felisberto_weak", "charId": "felisberto", "expr": "weak",
        "name": "费利斯贝尔托 · 衰弱/阴沉", "targetFile": "v4.0/assets/raw/chars/felisberto_weak.png",
        "backdrop": "green", "refFrame": "felisberto_angry.png",
        "routes": "B-03A/04/06、C-03/03甲",
        "summary": "以 felisberto_angry 为参考：同一张老绅士脸与暗红晨衣，改为苍白枯槁、双肩微微佝偻、呼吸虚弱却眼神阴沉疑虑的病态神情。",
        "prompt": (
            "Use reference image felisberto_angry.png to keep the EXACT SAME elderly face, white hair/mustache, and dark burgundy dressing gown. "
            "Change only expression and pose: pale sunken exhausted complexion, slumped frail shoulders, slightly parted mouth struggling for breath, "
            "half-lidded suspicious brooding eyes, leaning heavily on the hardwood cane for support. "
            + STYLE_CHAR_BASE + BG_GREEN
        ),
    },

    # 6. 伊内丝 (2帧，绿幕)
    "ines_calm": {
        "kind": "char", "key": "ines_calm", "charId": "ines", "expr": "calm",
        "name": "伊内丝 · 朴素/坚定", "targetFile": "v4.0/assets/raw/chars/ines_calm.png",
        "backdrop": "green", "refFrame": None,
        "routes": "C-06/07乙/09/09乙、结局七/八",
        "summary": "朴素温柔的里斯本年轻缝衣妇：深栗色旧长裙与浅麻色围裙、深棕发挽成简单发髻，眉眼清澈坚定、温厚善良。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A modest humble 1880s Lisbon working-class young seamstress woman (Inês). "
            "Warm olive-fair skin, dark chestnut hair tied simply back in a low bun, compassionate steady dark brown eyes, gentle plain features with quiet dignity. "
            "Wearing a worn chestnut-brown wool ankle-length dress with a clean muted cream linen collar and simple dark shawl draped over her shoulders. "
            + BG_GREEN
        ),
    },
    "ines_warm": {
        "kind": "char", "key": "ines_warm", "charId": "ines", "expr": "warm",
        "name": "伊内丝 · 含泪浅笑/宽慰", "targetFile": "v4.0/assets/raw/chars/ines_warm.png",
        "backdrop": "green", "refFrame": "ines_calm.png",
        "routes": "C-07/09甲/10/14、结局四/五/尾声",
        "summary": "以 ines_calm 为参考：同一张脸同一件栗色旧裙，改为眼含微光温柔浅笑、一只手轻轻向前伸出宽慰对方的神态。",
        "prompt": (
            "Use reference image ines_calm.png to keep the EXACT SAME face, low chestnut bun, worn brown dress, and simple shawl. "
            "Change only expression and pose: glistening tender eyes with a forgiving gentle smile, slight warmth in her cheeks, "
            "one humble working hand slightly extended forward in quiet reassurance and compassion. "
            + STYLE_CHAR_BASE + BG_GREEN
        ),
    },

    # 7. 狄鑫福 (2帧，品红幕)
    "dixinfu_calm": {
        "kind": "char", "key": "dixinfu_calm", "charId": "dixinfu", "expr": "calm",
        "name": "狄鑫福 · 威仪/恍惚", "targetFile": "v4.0/assets/raw/chars/dixinfu_calm.png",
        "backdrop": "magenta", "refFrame": None,
        "routes": "D-02/02甲/03/04乙/04丙/06/06乙/07/07甲/07丙/08甲/09甲/结局D-1/D-7",
        "summary": "六十多岁晚清富贵官绅（满大人）：暗金赭石暗纹丝绸长袍与深藏青马褂，留花白短须，神情兼具老绅士威仪与一丝梦醒般的恍惚。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A dignified wealthy late Qing dynasty (1880s) elderly Chinese mandarin gentleman in his late 60s (Di Xinfu). "
            "Refined weathered face with neat grey-white beard and mustache, dark thoughtful eyes tinged with faint bewildered melancholy, traditional skullcap (guapimao). "
            "Wearing an opulent muted ochre-gold patterned silk changshan robe beneath a deep charcoal-navy silk riding jacket (magua), "
            "hands tucked serenely inside wide silk sleeves. "
            + BG_MAGENTA
        ),
    },
    "dixinfu_warm": {
        "kind": "char", "key": "dixinfu_warm", "charId": "dixinfu", "expr": "warm",
        "name": "狄鑫福 · 慈和/欣然", "targetFile": "v4.0/assets/raw/chars/dixinfu_warm.png",
        "backdrop": "magenta", "refFrame": "dixinfu_calm.png",
        "routes": "D-02乙/04甲/05/06甲/06丙/07乙/08/09丙/09丁/10/11/结局D-2/D-3/D-4/D-8",
        "summary": "以 dixinfu_calm 为参考：同一位老绅士与丝绸袍褂，改为慈祥温和微露笑意、仿佛端详纸鸢或听女儿说话的柔和神情。",
        "prompt": (
            "Use reference image dixinfu_calm.png to keep the EXACT SAME elderly mandarin face, grey beard, skullcap, and muted ochre-gold silk robe with navy magua jacket. "
            "Change only expression and pose: relaxed kindly eyes, gentle warm grandfatherly smile, slightly inclined head as if listening fondly to his daughter. "
            + STYLE_CHAR_BASE + BG_MAGENTA
        ),
    },

    # 8-15. 单帧精绘配角 (8帧)
    "sato_calm": {
        "kind": "char", "key": "sato_calm", "charId": "sato", "expr": "calm",
        "name": "萨托 · 精明通事", "targetFile": "v4.0/assets/raw/chars/sato_calm.png",
        "backdrop": "magenta", "refFrame": None,
        "routes": "A-08/09乙/09丙/09戊/11甲/11丙/12甲",
        "summary": "精明幽默的晚清北京通事/翻译：四十岁左右，青布长衫，嘴角带一丝洞悉世情的淡淡调侃。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A clever observant middle-aged late Qing dynasty Chinese interpreter and guide (Sato). "
            "Shrewd dark eyes with dry subtle humor, faint knowing half-smile, traditional braided queue tucked neatly over shoulder. "
            "Wearing a humble muted slate-blue cotton Chinese scholar long gown (changshan) with neat dark cloth vest, folded paper notes tucked at his sash. "
            + BG_MAGENTA
        ),
    },
    "gabriel_worry": {
        "kind": "char", "key": "gabriel_worry", "charId": "gabriel", "expr": "worry",
        "name": "加百列 · 局促忧愁", "targetFile": "v4.0/assets/raw/chars/gabriel_worry.png",
        "backdrop": "green", "refFrame": None,
        "routes": "A-03乙/04甲/04乙/05甲/05乙/05戊",
        "summary": "瘦削局促的中年老同事：磨旧褐色呢大衣、微微驼背、双手卑微地捧着一顶旧毡帽，眉宇满是担忧与自尊。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A thin weathered 40s 1880s Portuguese fellow clerk (Gabriel) burdened by poverty and a sick child. "
            "Haggard earnest face, thinning dark-brown hair, anxious pleading eyes mixed with humble pride. "
            "Wearing a threadbare faded brown overcoat slightly too large, holding a worn crushed dark felt hat tightly with both hands against his chest. "
            + BG_GREEN
        ),
    },
    "coseiro_calm": {
        "kind": "char", "key": "coseiro_calm", "charId": "coseiro", "expr": "calm",
        "name": "科塞罗中尉 · 坦荡军官", "targetFile": "v4.0/assets/raw/chars/coseiro_calm.png",
        "backdrop": "green", "refFrame": None,
        "routes": "A-05丙、E-02甲/07丙/12/13甲/13乙/13丙",
        "summary": "风度潇洒正直的葡萄牙军官：深藏青铜扣军装礼服，短须整洁，眼神坦荡爽朗又带洞察力。",
        "prompt": (
            STYLE_CHAR_BASE
            + "An upright frank 1880s Portuguese army lieutenant in his mid-30s (Lieutenant Coseiro). "
            "Trim neat dark mustache, steady candid dark eyes, dignified composed features. "
            "Wearing a tailored dark charcoal-navy 19th-century military frock uniform with subdued antique brass buttons and modest collar braid, "
            "one hand calmly resting on his belt or holding a leather sketchbook. "
            + BG_GREEN
        ),
    },
    "ferreira_calm": {
        "kind": "char", "key": "ferreira_calm", "charId": "ferreira", "expr": "calm",
        "name": "费雷拉 · 冷静预审官", "targetFile": "v4.0/assets/raw/chars/ferreira_calm.png",
        "backdrop": "magenta", "refFrame": None,
        "routes": "C-05/05乙/05丙/08/结局二",
        "summary": "精明冷静的预审官（类似波尔菲里）：四十余岁，灰褐礼服大衣，圆润面庞带着看似随和实则犀利的审视目光，指间夹一支削尖铅笔。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A shrewd calm late 19th-century Lisbon examining magistrate detective in his late 40s (Ferreira). "
            "Slightly weary intelligent face, neatly parted graying hair, sharp piercing eyes disguised beneath polite mild brows. "
            "Wearing a sober muted slate-grey Victorian frock suit with dark waistcoat, calmly holding a freshly sharpened wooden pencil between his fingers. "
            + BG_MAGENTA
        ),
    },
    "priest_calm": {
        "kind": "char", "key": "priest_calm", "charId": "priest", "expr": "calm",
        "name": "神父 · 严肃介绍人", "targetFile": "v4.0/assets/raw/chars/priest_calm.png",
        "backdrop": "green", "refFrame": None,
        "routes": "B-01B、结局D-6",
        "summary": "清癯严肃的 19 世纪葡萄牙天主教神父：黑色长袍配白色硬罗马领，眼神沉静微带哀悯。",
        "prompt": (
            STYLE_CHAR_BASE
            + "An austere slender 19th-century Portuguese Catholic priest in his 50s. "
            "Gaunt thoughtful face, receding silver hair, quiet solemn dark eyes with restrained pity. "
            "Wearing a plain matte-black wool cassock robe with crisp white Roman clerical collar, hands lightly clasped holding a small dark folded paper slip. "
            + BG_GREEN
        ),
    },
    "cabrita_sly": {
        "kind": "char", "key": "cabrita_sly", "charId": "cabrita", "expr": "sly",
        "name": "卡布里塔 · 圆滑熟人", "targetFile": "v4.0/assets/raw/chars/cabrita_sly.png",
        "backdrop": "green", "refFrame": None,
        "routes": "E-03/05乙/06/07丙/11甲/结局E-4",
        "summary": "圆滑爱吹牛的微胖里斯本熟人/报人：花格呢背心、深棕便装外套、手拄细木手杖、带一丝自得世故的笑意。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A jovial worldly slightly stout 1880s Lisbon journalist and gossip acquaintance (Cabrita). "
            "Round expressive face, manicured upturned mustache, twinkling opportunistic eyes, sly self-satisfied grin. "
            "Wearing a warm brown tweed sack coat over a muted plaid wool waistcoat with brass watch chain, gripping a thin wooden walking stick. "
            + BG_GREEN
        ),
    },
    "joao_calm": {
        "kind": "char", "key": "joao_calm", "charId": "joao", "expr": "calm",
        "name": "若昂 · 剧场木匠", "targetFile": "v4.0/assets/raw/chars/joao_calm.png",
        "backdrop": "green", "refFrame": None,
        "routes": "E-14、结局E-1",
        "summary": "朴实倔强的年轻剧场木匠（坎迪达的弟弟）：深褐粗布工装与卷袖白衬衣、眉眼坦直微带戒备，腰间插小锤或木工尺。",
        "prompt": (
            STYLE_CHAR_BASE
            + "An earnest stubborn young 1880s Portuguese theater carpenter in his early 20s (João, brother of Candida). "
            "Honest sun-tanned face, dark tousled hair, direct slightly wary dark eyes. "
            "Wearing a rolled-sleeve muted cream linen work shirt under a worn dark brown canvas carpenter vest and trousers, "
            "simple sturdy posture with wooden hands folded firmly. "
            + BG_GREEN
        ),
    },
    "silvestre_bow": {
        "kind": "char", "key": "silvestre_bow", "charId": "silvestre", "expr": "bow",
        "name": "西尔韦斯特雷 · 汇票代理人", "targetFile": "v4.0/assets/raw/chars/silvestre_bow.png",
        "backdrop": "green", "refFrame": None,
        "routes": "A-02/02乙",
        "summary": "秃顶发亮、穿小牛皮短靴的恭敬胖绅士：双排扣深色礼服、手持大号封印汇票信封，微微欠身鞠躬。",
        "prompt": (
            STYLE_CHAR_BASE
            + "A plump obsequious 1880s Portuguese financial agent and bank representative (Mr. Silvestre). "
            "Shiny balding dome head with neatly trimmed grey side hair, polite eager smile, round spectacles, small side-whiskers. "
            "Wearing a formal black double-breasted frock coat with dark waistcoat and gold watch fob, slightly bowing forward while holding a cream sealed bank draft envelope with both hands. "
            + BG_GREEN
        ),
    },
}

ALL_PENDING = {}
ALL_PENDING.update(MISSING_SCENES)
ALL_PENDING.update(MISSING_CHARS)


def export_markdown(out_path):
    import os, json
    vdir = os.path.dirname(os.path.abspath(out_path))
    status_path = os.path.join(vdir, "assets", "asset_status.json")
    status = {"scenes": {}, "chars": {}}
    if os.path.exists(status_path):
        with open(status_path, encoding="utf-8") as f:
            status = json.load(f)

    pend_scenes = {k: v for k, v in MISSING_SCENES.items() if status.get("scenes", {}).get(k, "placeholder") == "placeholder"}
    pend_chars = {k: v for k, v in MISSING_CHARS.items() if status.get("chars", {}).get(k, "placeholder") == "placeholder"}
    done_scenes = 22 - len(pend_scenes)
    done_chars = 23 - len(pend_chars)
    total_pend = len(pend_scenes) + len(pend_chars)

    lines = [
        "# 《满大人的铃 v4.0》缺失图片 Nano 3 完整提示词清单",
        "",
        f"> 当前状态：**场景图 {done_scenes} / 22 已就绪**；**人物立绘 {done_chars} / 23 已就绪**；**剩余待补 {total_pend} 张**（{len(pend_scenes)} 场景 + {len(pend_chars)} 立绘）。",
        "> 本项目未引用任何 `v3.3/` 旧图。所有待补图片目前在网页中均为**古典暗金风格占位图**，并已通过 `DATA.pendingPrompts` 与网页右上角「补图」抽屉精确一一映射（可一键复制 Prompt）。",
        "",
        "## 一、如何用新生成的图片无缝替换占位图",
        "",
        "1. 按下方每条提示词调用 Nano 3（或任意支持参考图的文生图工具）生成图片。",
        "2. 将生成的原图（`.png` 或 `.jpg` 均可）按指定的「目标文件」路径放入：",
        "   - 场景图放入 `v4.0/assets/raw/scenes/scene_<key>.jpg`（或 `.png`）",
        "   - 人物图放入 `v4.0/assets/raw/chars/<key>.png`（或 `.jpg`）",
        "3. **重要抠图规范**：人物立绘必须严格保留纯平幕布背景（暖色系角色用纯绿幕 `#00FF00`，青/绿/蓝灰系角色用纯品红幕 `#FF00FF`），无地板阴影、无渐变、无文字。",
        "4. **变体帧一致性**：标记了 `参考基础帧` 的表情变体帧，生成时请同时上传对应的基础帧作为参考图。",
        "5. 放好任意一张或全部图片后，运行以下两条命令即可自动转码/抠图并重新打包（已补齐的条目会自动从本清单及网页「补图」抽屉消项）：",
        "",
        "```powershell",
        "python v4.0/build/cutout_frames.py",
        "python v4.0/build/missing_prompts.py",
        "python v4.0/build/build_v4.py",
        "```",
        "",
        "---",
        "",
        f"## 二、待补场景图（{len(pend_scenes)} 张 · 16:9 横图）",
        "",
    ]
    if not pend_scenes:
        lines.append("全部 22 张场景图均已由 Nano 3 生成并入库完毕！\n")
    for i, (k, item) in enumerate(pend_scenes.items(), 1):
        lines += [
            f"### {i}. `{k}` — {item['name']}",
            f"- **目标文件**：`{item['targetFile']}`",
            f"- **画幅规格**：{item['ratio']}",
            f"- **涉及剧情**：{item['routes']}",
            f"- **画面摘要**：{item['summary']}",
            "",
            "```text",
            item["prompt"],
            "```",
            "",
        ]

    lines += [
        "---",
        "",
        f"## 三、待补人物立绘（{len(pend_chars)} 张 · 3:4 竖图 · 纯色幕布抠图）",
        "",
    ]
    if not pend_chars:
        lines.append("全部 23 张人物立绘均已由 Nano 3 生成并入库完毕！\n")
    for i, (k, item) in enumerate(pend_chars.items(), 1):
        bd = "纯绿幕 `#00FF00`" if item["backdrop"] == "green" else "纯品红幕 `#FF00FF`"
        ref_info = f"`{item['refFrame']}`（**生成时请附上该基础帧作为参考图**）" if item["refFrame"] else "无（基础帧）"
        lines += [
            f"### {i}. `{k}` — {item['name']}",
            f"- **目标文件**：`{item['targetFile']}`",
            f"- **幕布色键**：{bd}",
            f"- **参考基础帧**：{ref_info}",
            f"- **涉及剧情**：{item['routes']}",
            f"- **形象摘要**：{item['summary']}",
            "",
            "```text",
            item["prompt"],
            "```",
            "",
        ]

    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print(f"Exported prompt sheet ({total_pend} pending):", out_path)


if __name__ == "__main__":
    import os
    here = os.path.dirname(os.path.abspath(__file__))
    vdir = os.path.dirname(here)
    export_markdown(os.path.join(vdir, "缺失图片Nano3提示词清单.md"))
