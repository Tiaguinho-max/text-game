const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const URL0 = process.argv[2];
const PORT = 9388;
const SHOTS = path.join(__dirname, "_qa_shots");
fs.mkdirSync(SHOTS, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdpv41_"));
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const ch = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--no-sandbox", "--allow-file-access-from-files",
    "--remote-debugging-port=" + PORT,
    "--user-data-dir=" + profile,
    "--window-size=1440,900",
    "about:blank"
  ], { stdio: "ignore" });

  let ok = false;
  for (let i = 0; i < 40; i++) {
    try { await fetch(`http://127.0.0.1:${PORT}/json/version`); ok = true; break; } catch (e) { await sleep(250); }
  }
  if (!ok) throw new Error("Chrome CDP not ready");
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r));

  let id = 0;
  const pend = new Map();
  const errs = [];
  ws.addEventListener("message", e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    else if (m.method === "Runtime.exceptionThrown") {
      errs.push("EXC: " + ((m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description) || m.params.exceptionDetails.text));
    } else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") {
      errs.push("LOG: " + m.params.entry.text);
    }
  });
  const send = (method, params = {}) => new Promise(r => {
    const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params }));
  });
  const ev = async expr => {
    const r = await send("Runtime.evaluate", { expression: `(()=>{${expr}})()`, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text };
    return r.result && r.result.result ? r.result.result.value : undefined;
  };
  const pressEnter = async () => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  };
  const shot = async name => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.result.data, "base64"));
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: URL0 });
  await sleep(1200);
  await ev(`localStorage.clear(); location.reload(); return 1`);
  await sleep(1200);

  const report = {};
  report.cover = await ev(`return {
    visible: !document.querySelector('#cover').classList.contains('hide'),
    pendingTotal: Object.keys(PENDING).length,
    maxSlots: MAX_SLOTS,
    hasAudioBtn: !!document.querySelector('#btnMute'),
    hasRerunBtn: !!document.querySelector('#btnRerun'),
    hasBackBtn: !!document.querySelector('#btnBack'),
    coverFont: getComputedStyle(document.querySelector('#cover h1')).fontFamily,
    bodyFont: getComputedStyle(document.body).fontFamily,
    hasCoverSheet: !!document.querySelector('.coverSheet')
  }`);
  await shot("20_cover_letter.png");

  // 1. 开始游戏 -> 序-1，验证逐段按 Enter 推进 + 无框加粗「继续」浮现不顶起对话框
  await ev(`document.querySelector('#coverStart').click(); return 1`);
  await sleep(550);
  const xu1Init = await ev(`
    const tbr = document.querySelector('#textbox').getBoundingClientRect();
    return {
      pCount: document.querySelectorAll('#sheetInner p').length,
      contDisp: getComputedStyle(document.querySelector('#continueBar')).display,
      textAligns: [...document.querySelectorAll('#sheetInner p')].map(p => getComputedStyle(p).textAlign),
      spkBoxes: document.querySelectorAll('#sheetInner .spk').length,
      tbTop: Number(tbr.top.toFixed(1)),
      tbHeight: Number(tbr.height.toFixed(1))
    };
  `);
  await pressEnter(); await sleep(280);
  await pressEnter(); await sleep(280);
  const xu1After2 = await ev(`return {
    pCount: document.querySelectorAll('#sheetInner p').length,
    revealCount: revealCount,
    total: curVisibleBlocks.length
  }`);
  // 推到最后一段，使「继续」浮现，检查对话框零抖动 & 无框加粗
  for (let i = 0; i < 3; i++) { await pressEnter(); await sleep(200); }
  await sleep(300);
  report.continueStyle = await ev(`
    const tb = document.querySelector('#textbox').getBoundingClientRect();
    const btn = document.querySelector('#btnContinue');
    const cs = getComputedStyle(btn);
    return {
      contDisp: getComputedStyle(document.querySelector('#continueBar')).display,
      text: btn.textContent,
      tbTopDelta: Number((tb.top - ${xu1Init.tbTop}).toFixed(2)),
      tbHeightDelta: Number((tb.height - ${xu1Init.tbHeight}).toFixed(2)),
      borderTopWidth: cs.borderTopWidth,
      bgColor: cs.backgroundColor,
      fontWeight: +cs.fontWeight
    };
  `);
  await shot("19_frameless_continue_split.png");
  // 再按一次进入序-2
  await pressEnter(); await sleep(350);
  const xu1End = await ev(`return { node: Journey.log[Journey.pos].id, pCount: document.querySelectorAll('#sheetInner p').length }`);

  // 直接跳到 B-02（2 个真立绘：费利斯贝尔托 + 特奥多罗），验证说话放大 & 无方框人物名
  await ev(`Journey.log=[{id:'序-1',pick:0},{id:'序-2',pick:0},{id:'序-3',pick:1},{id:'B-01',pick:1},{id:'B-02',pick:null}]; Journey.pos=Journey.log.length-1; renderCurrent(); return 1`);
  await sleep(600);
  await pressEnter(); await sleep(650); // 第 2 段为费利斯贝尔托说话
  report.enterAndSpeaker = await ev(`
    const fel = document.querySelector('.actor[data-id="felisberto"]');
    const teo = document.querySelector('.actor[data-id="teodoro"]');
    const parseScale = el => {
      const t = getComputedStyle(el).transform;
      if (!t || t === 'none') return 1;
      const m = t.match(/matrix\\(([^,]+)/);
      return m ? parseFloat(m[1]) : 1;
    };
    return {
      node: Journey.log[Journey.pos].id,
      pCount: document.querySelectorAll('#sheetInner p').length,
      spkBoxes: document.querySelectorAll('#sheetInner .spk').length,
      allCenter: [...document.querySelectorAll('#sheetInner p')].every(p => getComputedStyle(p).textAlign === 'center'),
      felSpeaking: fel && fel.classList.contains('speaking'),
      felScale: fel ? Number(parseScale(fel).toFixed(3)) : null,
      teoDim: teo && teo.classList.contains('dim'),
      teoScale: teo ? Number(parseScale(teo).toFixed(3)) : null,
      pendingOnB02: currentPendingKeys()
    };
  `);
  await shot("10_split_real_chars_speaking.png");
  // 再推几段让文本填满并向上顶，同时验证无滚动条 & clientWidth 零变化（文字不左移）
  const widthBefore = await ev(`return { cw: document.querySelector('#sheet').clientWidth, overflow: document.querySelector('#sheet').scrollHeight > document.querySelector('#sheet').clientHeight }`);
  for (let i = 0; i < 6; i++) { await pressEnter(); await sleep(220); }
  await sleep(600);
  report.noScrollbarShift = await ev(`
    const sh = document.querySelector('#sheet');
    const dr = document.querySelector('.drawer .dbody');
    const eb = document.querySelector('#endBody');
    return {
      before: ${JSON.stringify(widthBefore)},
      afterCW: sh.clientWidth,
      widthDelta: sh.clientWidth - ${widthBefore.cw},
      didOverflow: sh.scrollHeight > sh.clientHeight,
      sheetSB: getComputedStyle(sh).scrollbarWidth,
      drawerSB: getComputedStyle(dr).scrollbarWidth,
      endSB: getComputedStyle(eb).scrollbarWidth
    };
  `);
  await shot("11_split_scrolled_blur.png");

  // 1b. 校验手写字体、泛黄横线信纸、无框按钮及分栏深墨对比度
  report.themeStyle = await ev(`
    const hbtn = document.querySelector('#hudBtns .hbtn');
    const hCol = getComputedStyle(hbtn).color;
    const m = hCol.match(/\\d+/g) || [255,255,255];
    const p = document.querySelector('#sheetInner p');
    const shBg = getComputedStyle(document.querySelector('#sheetInner')).backgroundImage;
    const panelBg = getComputedStyle(document.querySelector('#stage.split #panel')).backgroundImage;
    const allFonts = [
      getComputedStyle(document.body).fontFamily,
      p ? getComputedStyle(p).fontFamily : '',
      getComputedStyle(document.querySelector('#cover h1')).fontFamily,
      getComputedStyle(hbtn).fontFamily
    ];
    const noSerif = allFonts.every(f => !/songti|noto serif|source han serif|georgia|\\bserif\\b/i.test(f));
    const hasHand = allFonts.every(f => /kaiti|xingkai|print|ink free|cursive/i.test(f));
    return {
      noSerif,
      hasHand,
      bodyFont: allFonts[0],
      titleFont: allFonts[2],
      hbtnBorderTop: getComputedStyle(hbtn).borderTopWidth,
      splitHbtnColor: hCol,
      splitHbtnDarkInk: (+m[0]) < 90,
      hasRuledLines: /linear-gradient/i.test(shBg),
      hasPaperPanel: /#f6ecd4|rgb\\(246,\\s*236,\\s*212\\)/i.test(panelBg)
    };
  `);

  // 2. 验证上下排版（底部 1/3 + 人物零遮挡 + 4选项无滚动）
  await ev(`UI.layout='classic'; saveUI(); applyLayout(); return 1`);
  await sleep(500);
  report.classicGeometry = await ev(`
    const st = document.querySelector('#stage').getBoundingClientRect();
    const pn = document.querySelector('#panel').getBoundingClientRect();
    const cs = document.querySelector('#cast').getBoundingClientRect();
    const actors = [...document.querySelectorAll('#cast .actor')].map(a => {
      const r = a.getBoundingClientRect();
      return { id: a.dataset.id, top: Number((r.top - st.top).toFixed(1)), bottom: Number((r.bottom - st.top).toFixed(1)), panelTop: Number((pn.top - st.top).toFixed(1)) };
    });
    return {
      isSplit: document.querySelector('#stage').classList.contains('split'),
      topRatio: Number(((pn.top - st.top) / st.height).toFixed(4)),
      heightRatio: Number((pn.height / st.height).toFixed(4)),
      castClear: cs.bottom <= pn.top + 1.5,
      actorsClear: actors.every(a => a.bottom <= a.panelTop + 1.5 && a.top >= -1),
      actors,
      allCenter: [...document.querySelectorAll('#sheetInner p')].every(p => getComputedStyle(p).textAlign === 'center'),
      spkBoxes: document.querySelectorAll('#sheetInner .spk').length
    };
  `);
  await shot("12_classic_one_third.png");

  // 2b. 专门测试 4 选项节点 序-3（专属引导文字 + 选项页面，桌面上下 + 左右分栏）距下沿 1/3 且无滚动条
  await ev(`Journey.log=[{id:'序-1',pick:0},{id:'序-2',pick:0},{id:'序-3',pick:null}]; Journey.pos=2; renderCurrent(999); return 1`);
  await sleep(300);
  await pressEnter(); // 最后一段后按 Enter 进入专属选项页
  await sleep(450);
  report.classic4Choices = await ev(`
    const ch = document.querySelector('#choices');
    const cs = document.querySelector('#choiceStage');
    const tb = document.querySelector('#textbox');
    const st = document.querySelector('#stage').getBoundingClientRect();
    const cast = document.querySelector('#cast').getBoundingClientRect();
    const csr = cs.getBoundingClientRect();
    const cr = ch.getBoundingClientRect();
    return {
      tbHidden: getComputedStyle(tb).display === 'none',
      csVisible: getComputedStyle(cs).display !== 'none',
      prompt: document.querySelector('#choicePrompt').textContent,
      count: ch.children.length,
      colsClass: ch.className,
      overflowY: getComputedStyle(ch).overflowY,
      noScroll: ch.scrollHeight <= ch.clientHeight + 1,
      topRatio: Number(((csr.top - st.top) / st.height).toFixed(4)),
      heightRatio: Number((csr.height / st.height).toFixed(4)),
      castClear: cast.bottom <= csr.top + 1.5,
      choicesBottomOk: cr.bottom <= st.bottom + 1
    };
  `);
  await shot("17_classic_4choices_noscroll.png");
  // 测试「◀ 回看本页正文」
  await ev(`document.querySelector('#btnBackToText').click(); return 1`);
  await sleep(300);
  const backTextOk = await ev(`return getComputedStyle(document.querySelector('#textbox')).display !== 'none' && getComputedStyle(document.querySelector('#choiceStage')).display === 'none'`);
  await ev(`enterChoiceStage(); UI.layout='split'; saveUI(); applyLayout(); return 1`);
  await sleep(450);
  report.split4Choices = await ev(`
    const ch = document.querySelector('#choices');
    const cs = document.querySelector('#choiceStage');
    const st = document.querySelector('#stage').getBoundingClientRect();
    const csr = cs.getBoundingClientRect();
    const cr = ch.getBoundingClientRect();
    const lastR = ch.lastElementChild ? ch.lastElementChild.getBoundingClientRect() : cr;
    const ccs = ch.firstElementChild ? getComputedStyle(ch.firstElementChild) : null;
    return {
      backTextOk: ${backTextOk},
      tbHidden: getComputedStyle(document.querySelector('#textbox')).display === 'none',
      prompt: document.querySelector('#choicePrompt').textContent,
      count: ch.children.length,
      choiceBorderTop: ccs ? ccs.borderTopWidth : null,
      choiceFont: ccs ? ccs.fontFamily : null,
      topRatio: Number(((csr.top - st.top) / st.height).toFixed(4)),
      heightRatio: Number((csr.height / st.height).toFixed(4)),
      overflowY: getComputedStyle(ch).overflowY,
      bottomGapPx: Number((st.bottom - lastR.bottom).toFixed(1)),
      csTopClearHud: csr.top >= st.top + 40,
      noClip: lastR.bottom <= st.bottom - 8
    };
  `);
  await shot("18_split_4choices_noscroll.png");

  // 2c. 专项测试分栏与经典布局不裁切矩阵（含最长 4 选项节点 D-08甲、1280×720、大字号 21px、narrow-right 左 75%）
  const measureChoices = () => ev(`
    const st = document.querySelector('#stage').getBoundingClientRect();
    const cs = document.querySelector('#choiceStage').getBoundingClientRect();
    const cast = document.querySelector('#cast').getBoundingClientRect();
    const ch = document.querySelector('#choices');
    const lastR = ch.lastElementChild ? ch.lastElementChild.getBoundingClientRect() : cs;
    return {
      count: ch.children.length,
      stageH: Math.round(st.height),
      csTop: Math.round(cs.top - st.top),
      bottomGapPx: Number((st.bottom - lastR.bottom).toFixed(1)),
      castClear: cast.bottom <= cs.top + 1.5,
      overflowY: getComputedStyle(ch).overflowY,
      noClipSplit: lastR.bottom <= st.bottom - 8 && cs.top >= st.top + 40,
      noClipClassic: lastR.bottom <= st.bottom - 4 && cast.bottom <= cs.top + 1.5
    };
  `);
  const matrix = {};
  await ev(`Journey.log=[{id:'D-08甲',pick:null}]; Journey.pos=0; renderCurrent(999); enterChoiceStage(); return 1`);
  await sleep(300);
  matrix.split_1440_D08 = await measureChoices();

  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await ev(`applyLayout(); return 1`);
  await sleep(350);
  matrix.split_1280_D08_fs18 = await measureChoices();
  await shot("21_split_1280_D08_noclip.png");

  await ev(`UI.fs=21; applyUI(); return 1`);
  await sleep(250);
  matrix.split_1280_D08_fs21 = await measureChoices();
  await ev(`UI.fs=18; applyUI(); return 1`);

  await ev(`Journey.log=[{id:'序-3',pick:null}]; Journey.pos=0; renderCurrent(999); enterChoiceStage(); return 1`);
  await sleep(250);
  matrix.split_1280_xu3 = await measureChoices();

  await ev(`UI.split=75; applyLayout(); return 1`);
  await sleep(250);
  matrix.split_1280_xu3_narrowRight = await measureChoices();

  await ev(`UI.split=50; UI.layout='classic'; applyLayout(); return 1`);
  await sleep(250);
  matrix.classic_1280_xu3 = await measureChoices();

  await ev(`Journey.log=[{id:'D-08甲',pick:null}]; Journey.pos=0; renderCurrent(999); enterChoiceStage(); return 1`);
  await sleep(250);
  matrix.classic_1280_D08 = await measureChoices();

  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await ev(`applyLayout(); return 1`);
  await sleep(250);
  matrix.classic_1440_D08 = await measureChoices();
  report.choiceClipMatrix = matrix;

  await ev(`UI.layout='classic'; saveUI(); applyLayout(); Journey.log=[{id:'序-1',pick:0},{id:'序-2',pick:0},{id:'序-3',pick:1},{id:'B-01',pick:1},{id:'B-02',pick:null}]; Journey.pos=4; renderCurrent(4); return 1`);
  await sleep(450);

  // 3. 验证按钮回退只读回看（不可修改，无重新选择按钮）
  await ev(`document.querySelector('#btnBack').click(); return 1`);
  await sleep(500);
  report.readOnlyReview = await ev(`
    const beforeLen = Journey.log.length;
    const ch = document.querySelector('#choices .choice');
    if (ch) ch.click();
    return {
      reviewMode: reviewMode,
      pos: Journey.pos,
      barOn: document.querySelector('#reviewBar').classList.contains('on'),
      hasRerunBtn: !!document.querySelector('#btnRerun'),
      logUnchanged: Journey.log.length === beforeLen,
      lockedChoices: [...document.querySelectorAll('#choices .choice')].every(b => b.classList.contains('locked'))
    };
  `);
  await shot("13_readonly_review.png");
  await ev(`document.querySelector('#btnFront').click(); return 1`);
  await sleep(350);

  // 4. 验证存读档合二为一（顶栏单按钮 + 条目右侧并排存档/读档）+ 上限 = 183 + 批量删除
  const hudSaveCheck = await ev(`return {
    hasUnified: !!document.querySelector('#btnSaveLoad'),
    hasOldSave: !!document.querySelector('#btnSave'),
    hasOldLoad: !!document.querySelector('#btnLoad')
  }`);
  await ev(`showSave(); return 1`);
  await sleep(350);
  await ev(`document.querySelector('#btnNewSlot').click(); return 1`); await sleep(180);
  await ev(`document.querySelector('#btnNewSlot').click(); return 1`); await sleep(180);
  await ev(`document.querySelector('#btnNewSlot').click(); return 1`); await sleep(180);
  const saveBefore = await ev(`return {
    summary: document.querySelector('.saveSummary').textContent,
    slotCount: document.querySelectorAll('#drawerBody .slot[data-slot]').length,
    slotHasBothBtns: document.querySelectorAll('#drawerBody .slot[data-slot] [data-save]').length === 3 && document.querySelectorAll('#drawerBody .slot[data-slot] [data-load]').length === 3
  }`);
  await ev(`document.querySelectorAll('#drawerBody .slotChk')[0].click(); return 1`); await sleep(150);
  await ev(`document.querySelectorAll('#drawerBody .slotChk')[1].click(); return 1`); await sleep(150);
  await shot("14_save_batch_183.png");
  await ev(`document.querySelector('#btnDelPicked').click(); return 1`); await sleep(200);
  await ev(`document.querySelector('#confirmYes').click(); return 1`); await sleep(250);
  const saveAfter = await ev(`return {
    slotCount: document.querySelectorAll('#drawerBody .slot[data-slot]').length,
    summary: document.querySelector('.saveSummary').textContent
  }`);
  report.batchSave = { hudSaveCheck, saveBefore, saveAfter };
  await ev(`showTree('B'); return 1`);
  await sleep(350);
  await shot("22_tree_letter.png");
  await ev(`closeDrawer(); return 1`);

  // 4b. 验证「清空结局图鉴」同步清空路线树全部已点亮历史与自动存档
  await ev(`localStorage.setItem(GAL_KEY, JSON.stringify(['结局 2','结局甲-1'])); goHome(); return 1`);
  await sleep(300);
  const beforeClear = await ev(`return { visitedN: Object.keys(TREE.visited).length, edgesN: TREE.edges.length, galLen: JSON.parse(localStorage.getItem(GAL_KEY)||'[]').length }`);
  await ev(`document.querySelector('#coverClearGallery').click(); return 1`); await sleep(200);
  await ev(`document.querySelector('#confirmYes').click(); return 1`); await sleep(300);
  report.clearAll = await ev(`return {
    beforeClear: ${JSON.stringify(beforeClear)},
    galAfter: localStorage.getItem(GAL_KEY),
    treeAfter: localStorage.getItem(TREE_KEY),
    autoAfter: localStorage.getItem(SAVE_KEY),
    memVisitedN: Object.keys(TREE.visited).length,
    memEdgesN: TREE.edges.length,
    continueBtnHidden: getComputedStyle(document.querySelector('#coverContinue')).display === 'none'
  }`);
  await ev(`document.querySelector('#coverStart').click(); return 1`); await sleep(350);

  // 5. 手机竖屏 390x844 检查底部 1/3 + 人物零遮挡 + 专属选项页 4 选项无滚动
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await ev(`Journey.log=[{id:'序-1',pick:0},{id:'序-2',pick:0},{id:'序-3',pick:null}]; Journey.pos=2; renderCurrent(999); enterChoiceStage(); return 1`);
  await sleep(550);
  report.mobile = await ev(`
    const st = document.querySelector('#stage').getBoundingClientRect();
    const cs = document.querySelector('#choiceStage').getBoundingClientRect();
    const cast = document.querySelector('#cast').getBoundingClientRect();
    const ch = document.querySelector('#choices');
    return {
      isSplit: document.querySelector('#stage').classList.contains('split'),
      tbHidden: getComputedStyle(document.querySelector('#textbox')).display === 'none',
      prompt: document.querySelector('#choicePrompt').textContent,
      topRatio: Number(((cs.top - st.top) / st.height).toFixed(4)),
      heightRatio: Number((cs.height / st.height).toFixed(4)),
      castClear: cast.bottom <= cs.top + 1.5,
      choicesCount: ch.children.length,
      noScroll: ch.scrollHeight <= ch.clientHeight + 1,
      choicesBottomOk: ch.getBoundingClientRect().bottom <= st.bottom + 1,
      overflowY: getComputedStyle(ch).overflowY
    };
  `);
  await shot("15_mobile_390_onethird.png");

  // 6. 顺便拍一张真场景+真立绘：C-14（罗安达病房 + 伊内丝）与 尾声（罗安达蓝门 + 伊内丝）
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await ev(`UI.layout='classic'; saveUI(); applyLayout(); Journey.log=[{id:'序-1',pick:0},{id:'序-2',pick:0},{id:'序-3',pick:1},{id:'B-01',pick:0},{id:'B-02',pick:0},{id:'C-01',pick:0},{id:'尾声',pick:null}]; Journey.pos=Journey.log.length-1; renderCurrent(4); return 1`);
  await sleep(600);
  await shot("16_epilogue_bluedoor_classic.png");
  await ev(`showEnding('结局五'); return 1`);
  await sleep(450);
  await shot("23_ending_letter.png");

  report.xu1Init = xu1Init;
  report.xu1After2 = xu1After2;
  report.xu1End = xu1End;
  report.errs = errs;
  console.log(JSON.stringify(report, null, 2));

  ws.close();
  ch.kill();
  await sleep(250);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
