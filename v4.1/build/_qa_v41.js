const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const URL0 = process.argv[2];
const PORT = 9391;
const SHOTS = path.join(__dirname, "_qa_shots");
fs.mkdirSync(SHOTS, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdpv41n_"));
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
  const pressKey = async (key, code, vk) => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
  };
  const pressEnter = () => pressKey("Enter", "Enter", 13);
  const pressSpace = () => pressKey(" ", "Space", 32);
  const shot = async name => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.result.data, "base64"));
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: URL0 });
  await sleep(1400);
  await ev(`localStorage.clear(); location.reload(); return 1`);
  await sleep(1400);
  await ev(`return document.fonts.ready.then(() => true)`);

  const report = {};
  report.cover = await ev(`return {
    visible: !document.querySelector('#cover').classList.contains('hide'),
    pendingTotal: Object.keys(PENDING).length,
    maxSlots: MAX_SLOTS,
    hasAudioBtn: !!document.querySelector('#btnMute'),
    fontLoaded: document.fonts.check('17px "RealTypeWriter"'),
    coverFont: getComputedStyle(document.querySelector('#cover h1')).fontFamily,
    coverBorderRadius: getComputedStyle(document.querySelector('.coverSheet')).borderRadius,
    startBtnRadius: getComputedStyle(document.querySelector('#coverStart')).borderRadius,
    startBtnBg: getComputedStyle(document.querySelector('#coverStart')).backgroundColor,
    startBtnColor: getComputedStyle(document.querySelector('#coverStart')).color,
    hasParchWide: getComputedStyle(document.querySelector('.coverSheet')).backgroundImage.includes('data:image/webp')
  }`);
  await shot("20_cover_letter.png");

  // 1. 开始游戏 -> 序-1，检查点击 #coverStart 后空格/回车直接推进（无按钮焦点劫持）+ 无框「继续」
  await ev(`document.querySelector('#coverStart').click(); return 1`);
  await sleep(550);
  const xu1Init = await ev(`
    const tbr = document.querySelector('#textbox').getBoundingClientRect();
    return {
      revealCount,
      pCount: document.querySelectorAll('#sheetInner p').length,
      tbTop: Number(tbr.top.toFixed(1)),
      tbHeight: Number(tbr.height.toFixed(1)),
      activeTag: document.activeElement ? document.activeElement.tagName : null
    };
  `);
  await pressSpace(); await sleep(220);
  const afterSpace = await ev(`return { revealCount, pCount: document.querySelectorAll('#sheetInner p').length }`);
  await pressEnter(); await sleep(220);
  const afterEnter = await ev(`return { revealCount, pCount: document.querySelectorAll('#sheetInner p').length }`);
  for (let i = 0; i < 4; i++) { await pressEnter(); await sleep(180); }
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
      color: cs.color,
      fontWeight: +cs.fontWeight
    };
  `);
  await shot("19_frameless_continue_split.png");

  // 2. B-02（双真实立绘），填满并滚动，验证「整张纸一起滚动 + 零穿线 + 统一深褐墨色」
  await ev(`Journey.log=[{id:'序-1',pick:0},{id:'序-2',pick:0},{id:'序-3',pick:1},{id:'B-01',pick:1},{id:'B-02',pick:null}]; Journey.pos=4; renderCurrent(999); return 1`);
  await sleep(650);
  report.themeAndScrollLock = await ev(`
    const sh = document.querySelector('#sheet');
    const inner = document.querySelector('#sheetInner');
    const csInner = getComputedStyle(inner);
    const lh = parseFloat(getComputedStyle(sh).lineHeight);
    const ps = [...inner.querySelectorAll('p')];
    const innerRect = inner.getBoundingClientRect();
    const badHeights = ps.filter(p => {
      const h = p.getBoundingClientRect().height;
      const rem = Math.abs(h / lh - Math.round(h / lh)) * lh;
      return rem > 1.2;
    }).length;
    const badBottoms = ps.filter(p => {
      const dist = innerRect.bottom - p.getBoundingClientRect().bottom;
      const rem = Math.abs(dist / lh - Math.round(dist / lh)) * lh;
      return rem > 1.2;
    }).length;
    const isLoudRed = c => {
      const m = (c || '').match(/\\d+/g);
      if (!m) return false;
      const [r,g] = [+m[0], +m[1]];
      return r > 110 && (r - g) > 50;
    };
    const hbtn = document.querySelector('#stage.split #hudBtns .hbtn');
    const fonts = [
      getComputedStyle(document.body).fontFamily,
      getComputedStyle(ps[0]).fontFamily,
      getComputedStyle(document.querySelector('#cover h1')).fontFamily,
      getComputedStyle(hbtn).fontFamily
    ];
    return {
      fontLoaded: document.fonts.check('17px "RealTypeWriter"'),
      allRealTypeWriter: fonts.every(f => /^"?RealTypeWriter/i.test(f)),
      noOldFonts: fonts.every(f => !/songti|noto serif|kaiti|xingkai|georgia/i.test(f)),
      noLoudRedOnUI: !isLoudRed(getComputedStyle(document.querySelector('#btnContinue')).color) &&
                     !isLoudRed(getComputedStyle(document.querySelector('#choicePrompt')).color) &&
                     !isLoudRed(getComputedStyle(document.querySelector('#coverStart')).color),
      hbtnBorderRadius: getComputedStyle(hbtn).borderRadius,
      hbtnBorderTop: getComputedStyle(hbtn).borderTopWidth,
      innerHasScrollPaper: csInner.backgroundImage.includes('data:image/webp'),
      innerRepeat: csInner.backgroundRepeat,
      lineHeightPx: Number(lh.toFixed(2)),
      paraGapPx: ps.length >= 2 ? Number((ps[1].getBoundingClientRect().top - ps[0].getBoundingClientRect().bottom).toFixed(2)) : null,
      pCount: ps.length,
      badHeights,
      badBottoms,
      sheetSB: getComputedStyle(sh).scrollbarWidth,
      widthDelta: sh.clientWidth - sh.clientWidth
    };
  `);
  await shot("11_split_scrolled_blur.png");

  // 模拟用户向上滑到中间回看
  await ev(`const sh = document.querySelector('#sheet'); sh.scrollTop = Math.max(0, Math.round((sh.scrollHeight - sh.clientHeight) * 0.35)); return sh.scrollTop;`);
  await sleep(350);
  await shot("24_split_midscroll_paper.png");

  // 2b. 键盘回看测试（B-02）：方向键仅前后/上下回看，绝不推进新剧情
  await ev(`document.querySelector('#sheet').scrollTop = document.querySelector('#sheet').scrollHeight; return 1`);
  await sleep(180);
  const beforeArrows = await ev(`return { pos: Journey.pos, revealCount, scrollTop: Math.round(document.querySelector('#sheet').scrollTop), inChoiceStage, reviewMode }`);
  await pressKey("ArrowRight", "ArrowRight", 39); await sleep(150);
  const afterRightAtFront = await ev(`return { pos: Journey.pos, revealCount, inChoiceStage, reviewMode }`);
  await pressKey("ArrowDown", "ArrowDown", 40); await sleep(150);
  const afterDownAtBottom = await ev(`return { pos: Journey.pos, revealCount, inChoiceStage, reviewMode }`);
  await pressKey("ArrowUp", "ArrowUp", 38); await sleep(280);
  await pressKey("ArrowUp", "ArrowUp", 38); await sleep(280);
  const afterUp = await ev(`return { pos: Journey.pos, revealCount, scrollTop: Math.round(document.querySelector('#sheet').scrollTop), reviewMode }`);
  await pressKey("ArrowDown", "ArrowDown", 40); await sleep(280);
  const afterDown = await ev(`return { pos: Journey.pos, revealCount, scrollTop: Math.round(document.querySelector('#sheet').scrollTop), reviewMode }`);
  await pressKey("ArrowLeft", "ArrowLeft", 37); await sleep(350);
  const afterLeft = await ev(`return {
    pos: Journey.pos,
    curNodeId,
    reviewMode,
    reviewBarOn: document.querySelector('#reviewBar').classList.contains('on'),
    reviewChoiceK: document.querySelector('#reviewChoice .choice .k') ? document.querySelector('#reviewChoice .choice .k').textContent : null
  }`);
  await pressKey("ArrowRight", "ArrowRight", 39); await sleep(350);
  const afterRightBack = await ev(`return { pos: Journey.pos, curNodeId, revealCount, reviewMode }`);

  // 3. 上下布局底部 1/3 + 人物零遮挡
  await ev(`UI.layout='classic'; saveUI(); applyLayout(); document.querySelector('#sheet').scrollTop = 99999; return 1`);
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
      topRatio: Number(((pn.top - st.top) / st.height).toFixed(4)),
      heightRatio: Number((pn.height / st.height).toFixed(4)),
      castClear: cs.bottom <= pn.top + 1.5,
      actorsClear: actors.every(a => a.bottom <= a.panelTop + 1.5 && a.top >= -1),
      textboxBorderRadius: getComputedStyle(document.querySelector('#textbox')).borderRadius,
      textboxBorderTop: getComputedStyle(document.querySelector('#textbox')).borderTopWidth,
      spkBoxes: document.querySelectorAll('#sheetInner .spk').length
    };
  `);
  await shot("12_classic_one_third.png");

  // 4. 4 选项矩阵（classic + split + 1280×720 + D-08甲 + fs=21 + narrow-right）
  await ev(`Journey.log=[{id:'序-1',pick:0},{id:'序-2',pick:0},{id:'序-3',pick:null}]; Journey.pos=2; renderCurrent(999); enterChoiceStage(); return 1`);
  await sleep(950);
  await shot("17_classic_4choices_noscroll.png");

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
      noClipClassic: lastR.bottom <= st.bottom - 4 && cast.bottom <= cs.top + 1.5,
      choiceRadius: ch.firstElementChild ? getComputedStyle(ch.firstElementChild).borderRadius : null
    };
  `);
  const matrix = {};
  matrix.classic_1440_xu3 = await measureChoices();

  await ev(`UI.layout='split'; saveUI(); applyLayout(); return 1`);
  await sleep(350);
  matrix.split_1440_xu3 = await measureChoices();
  await shot("18_split_4choices_noscroll.png");

  await ev(`Journey.log=[{id:'D-08甲',pick:null}]; Journey.pos=0; renderCurrent(999); enterChoiceStage(); return 1`);
  await sleep(250);
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await ev(`applyLayout(); return 1`);
  await sleep(350);
  matrix.split_1280_D08_fs17 = await measureChoices();
  await shot("21_split_1280_D08_noclip.png");

  await ev(`UI.fs=21; applyUI(); return 1`);
  await sleep(250);
  matrix.split_1280_D08_fs21 = await measureChoices();
  await ev(`UI.fs=17; applyUI(); return 1`);

  await ev(`Journey.log=[{id:'序-3',pick:null}]; Journey.pos=0; renderCurrent(999); enterChoiceStage(); UI.split=75; applyLayout(); return 1`);
  await sleep(250);
  matrix.split_1280_xu3_narrowRight = await measureChoices();

  await ev(`UI.split=50; UI.layout='classic'; applyLayout(); return 1`);
  await sleep(250);
  matrix.classic_1280_xu3 = await measureChoices();

  // 4b. 验证选项编号为 1,2,3,4 + 方向键/Enter/Space 不误选 + 按数字键 2 直选 B-01
  await ev(`Journey.log=[{id:'序-1',pick:0},{id:'序-2',pick:0},{id:'序-3',pick:null}]; Journey.pos=2; renderCurrent(999); enterChoiceStage(); return 1`);
  await sleep(250);
  const choiceLabels = await ev(`return {
    keys: [...document.querySelectorAll('#choices .choice .k')].map(el => el.textContent),
    hint: document.querySelector('#csHint') ? document.querySelector('#csHint').textContent : null
  }`);
  await pressKey("ArrowRight", "ArrowRight", 39); await sleep(120);
  await pressKey("ArrowDown", "ArrowDown", 40); await sleep(120);
  await pressSpace(); await sleep(120);
  await pressEnter(); await sleep(120);
  const stillInChoice = await ev(`return { curNodeId, pos: Journey.pos, inChoiceStage }`);
  await pressKey("2", "Digit2", 50); await sleep(350);
  const afterDigit2 = await ev(`return { curNodeId, pos: Journey.pos, picked: Journey.log[2] ? Journey.log[2].pick : null }`);
  report.keyboardAndNumericChoices = {
    xu1Init,
    afterSpace,
    afterEnter,
    spaceAdvances: afterSpace.revealCount === xu1Init.revealCount + 1,
    enterAdvances: afterEnter.revealCount === afterSpace.revealCount + 1,
    beforeArrows,
    afterRightAtFront,
    rightAtFrontNoop: afterRightAtFront.pos === beforeArrows.pos && afterRightAtFront.revealCount === beforeArrows.revealCount && !afterRightAtFront.reviewMode,
    afterDownAtBottom,
    downAtBottomNoop: afterDownAtBottom.pos === beforeArrows.pos && afterDownAtBottom.revealCount === beforeArrows.revealCount && !afterDownAtBottom.reviewMode,
    afterUp,
    upScrollsNoAdvance: afterUp.scrollTop < beforeArrows.scrollTop && afterUp.pos === beforeArrows.pos && afterUp.revealCount === beforeArrows.revealCount,
    afterDown,
    downScrollsNoAdvance: afterDown.scrollTop > afterUp.scrollTop && afterDown.pos === beforeArrows.pos && afterDown.revealCount === beforeArrows.revealCount,
    afterLeft,
    leftEntersReview: afterLeft.reviewMode && afterLeft.pos === beforeArrows.pos - 1 && afterLeft.reviewBarOn && afterLeft.reviewChoiceK === "2",
    afterRightBack,
    rightReturnsFront: !afterRightBack.reviewMode && afterRightBack.pos === beforeArrows.pos && afterRightBack.revealCount === beforeArrows.revealCount,
    choiceLabels,
    numericLabels1234: JSON.stringify(choiceLabels.keys) === JSON.stringify(["1","2","3","4"]),
    stillInChoice,
    choiceIgnoresArrowsSpaceEnter: stillInChoice.curNodeId === "序-3" && stillInChoice.pos === 2 && stillInChoice.inChoiceStage,
    afterDigit2,
    digit2SelectsB01: afterDigit2.curNodeId === "B-01" && afterDigit2.pos === 3 && afterDigit2.picked === 1
  };

  await ev(`Journey.log=[{id:'D-08甲',pick:null}]; Journey.pos=0; renderCurrent(999); enterChoiceStage(); return 1`);
  await sleep(250);
  matrix.classic_1280_D08 = await measureChoices();
  report.choiceClipMatrix = matrix;

  // 5. 存读档抽屉 + 路线树 + 结局书信 + 手机竖屏
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await ev(`UI.layout='split'; applyLayout(); Journey.log=[{id:'序-1',pick:0},{id:'序-2',pick:0},{id:'序-3',pick:1},{id:'B-01',pick:1},{id:'B-02',pick:null}]; Journey.pos=4; renderCurrent(4); showSave(); return 1`);
  await sleep(300);
  await ev(`document.querySelector('#btnNewSlot').click(); return 1`); await sleep(150);
  await ev(`document.querySelector('#btnNewSlot').click(); return 1`); await sleep(150);
  await ev(`document.querySelectorAll('#drawerBody .slotChk')[0].click(); return 1`); await sleep(150);
  report.drawer = await ev(`return {
    radius: getComputedStyle(document.querySelector('.drawer')).borderRadius,
    slotCount: document.querySelectorAll('#drawerBody .slot[data-slot]').length,
    summary: document.querySelector('.saveSummary').textContent
  }`);
  await shot("14_save_batch_183.png");

  await ev(`showTree('B'); return 1`);
  await sleep(300);
  await shot("22_tree_letter.png");
  await ev(`closeDrawer(); return 1`);

  await ev(`showEnding('结局五'); return 1`);
  await sleep(350);
  await shot("23_ending_letter.png");

  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await ev(`UI.layout='classic'; applyLayout(); Journey.log=[{id:'序-1',pick:0},{id:'序-2',pick:0},{id:'序-3',pick:null}]; Journey.pos=2; renderCurrent(999); enterChoiceStage(); return 1`);
  await sleep(450);
  report.mobile = await measureChoices();
  await shot("15_mobile_390_onethird.png");

  // 6. 验证清空结局图鉴 & 只读回看
  await ev(`localStorage.setItem(GAL_KEY, JSON.stringify(['结局 2'])); goHome(); return 1`);
  await sleep(200);
  await ev(`document.querySelector('#coverClearGallery').click(); return 1`); await sleep(150);
  await ev(`document.querySelector('#confirmYes').click(); return 1`); await sleep(200);
  report.clearAll = await ev(`return {
    galAfter: localStorage.getItem(GAL_KEY),
    treeAfter: localStorage.getItem(TREE_KEY),
    memVisitedN: Object.keys(TREE.visited).length
  }`);

  report.errs = errs;
  console.log(JSON.stringify(report, null, 2));

  ws.close();
  ch.kill();
  await sleep(250);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
