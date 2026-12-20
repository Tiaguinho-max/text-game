// v3.3 浏览器实测脚本：无依赖 CDP 驱动 headless Chrome
// 用法: node _cdp_test.js <url>
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const URL0 = process.argv[2];
const PORT = 9333;
const SHOTS = path.join(__dirname, "_shots");
fs.mkdirSync(SHOTS, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp_prof_"));

const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const ch = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--allow-file-access-from-files",
    "--autoplay-policy=no-user-gesture-required", "--remote-debugging-port=" + PORT,
    "--user-data-dir=" + profile, "--window-size=1280,720", "about:blank"], { stdio: "ignore" });
  let ver = null;
  for (let i = 0; i < 40; i++) { try { ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch (e) { await sleep(250); } }
  if (!ver) throw new Error("chrome not up");
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  let page = list.find(t => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r));
  let id = 0; const pending = new Map(); const errors = []; const logs = [];
  ws.addEventListener("message", ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errors.push("EXC: " + (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text));
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("CONSOLE: " + m.params.args.map(a => a.value || a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push("LOG: " + m.params.entry.text + " " + (m.params.entry.url || ""));
  });
  const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: `(()=>{${expr}})()`, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text };
    return r.result && r.result.result ? r.result.result.value : undefined;
  };
  const shot = async (name) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    if (r.result && r.result.data) fs.writeFileSync(path.join(SHOTS, name + ".png"), Buffer.from(r.result.data, "base64"));
  };
  await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: URL0 });
  await sleep(3500);
  const out = {};
  out.boot = await ev(`return {ready: document.readyState, title: document.title, errs: (window.__errs||[]), start: !!document.querySelector('#coverStart')}`);
  await shot("01_cover");

  // —— 点击开始游戏 ——
  await ev(`document.querySelector('#coverStart').click(); return 1;`);
  await sleep(1800);
  out.afterStart = await ev(`return {coverHide: document.querySelector('#cover').classList.contains('hide'), pos: Journey.pos, node: Journey.log[Journey.pos].id, title: document.querySelector('#chapTitle').textContent, segs: document.querySelectorAll('#sheet .seg').length, tl: document.querySelector('#textbox').className, toggle: document.querySelector('#tbToggle').textContent, more: document.querySelector('#sheetMore').textContent, actorN: document.querySelectorAll('#cast .actor').length, bgm: BGM.cur, panelH: getComputedStyle(document.documentElement).getPropertyValue('--panel-h'), stageStacking: document.querySelector('#stage').className}`);
  await shot("02_node01");

  // —— 布局度量：姓名标签 vs 文本框 ——
  out.geom = await ev(`
    const nt=document.querySelector('.nameTag'), tb=document.querySelector('#textbox'), cast=document.querySelector('#cast'), sheet=document.querySelector('#sheet');
    const nr=nt?nt.getBoundingClientRect():null, tr=tb.getBoundingClientRect(), cr=cast.getBoundingClientRect(), sr=sheet.getBoundingClientRect();
    const act=document.querySelector('.actor'); const ar=act?act.getBoundingClientRect():null;
    return {ntBottom:nr&&nr.bottom, tbTop:tr.top, gap: nr? tr.top-nr.bottom : null, castBottom:cr.bottom, castTop:cr.top, actorH: ar&&ar.height, sheetScroll: sheet.scrollHeight, sheetClient: sheet.clientHeight, fs:getComputedStyle(sheet).fontSize, lh:getComputedStyle(sheet).lineHeight};
  `);

  // —— 展开/收起 ——
  out.expandTest = {};
  if ((await ev(`return document.querySelector('#textbox').classList.contains('has-more')`))) {
    await ev(`document.querySelector('#tbToggle').click(); return 1;`);
    await sleep(700);
    out.expandTest = await ev(`const c=document.querySelector('#cast').getBoundingClientRect(), t=document.querySelector('#textbox').getBoundingClientRect(); return {expanded: document.querySelector('#textbox').classList.contains('expanded'), reading: document.querySelector('#stage').classList.contains('reading'), castTop:c.top, castBottom:c.bottom, castH:c.height, tbTop:t.top};`);
    await shot("03_expanded");
    await ev(`document.querySelector('#tbToggle').click(); return 1;`);
    await sleep(500);
  } else out.expandTest = { note: "0-01 页内容不足三行，已自动收起展开按钮" };

  // —— 连续推进：0-01 → 选翻页 → 0-02 → 0-03 ——
  const clickAdvance = async (n) => {
    for (let i = 0; i < n; i++) {
      const st = await ev(`return {choice: document.querySelectorAll('#choices .choice:not(.chosen)').length, cont: document.querySelector('#continueBar').style.display !== 'none', node: Journey.log[Journey.pos].id}`);
      if (st.choice > 0) await ev(`document.querySelector('#choices .choice:not(.chosen)').click(); return 1;`);
      else if (st.cont) await ev(`document.querySelector('#continueBar button, #continueBar .continueBtn, #continueBar').click(); return 1;`);
      await sleep(450);
    }
  };
  // 用一个通用「点继续/选项」循环直达 0-03
  for (let k = 0; k < 12; k++) {
    const cur = await ev(`return Journey.log[Journey.pos].id`);
    if (cur === "0-03") break;
    const st = await ev(`return {choice: document.querySelectorAll('#choices .choice:not(.chosen)').length, contDisplay: document.querySelector('#continueBar').style.display, node: Journey.log[Journey.pos].id, nodata: !NODES[Journey.log[Journey.pos].id]}`);
    if (st.contDisplay !== "none" && st.contDisplay !== "") await ev(`const b=document.querySelector('#continueBar button,#continueBar .cta,#continueBar span,#continueBar'); if(b) b.click(); return b?b.outerHTML.slice(0,80):'none'`);
    else if (st.choice > 0) await ev(`document.querySelector('#choices .choice:not(.chosen)').click(); return 1;`);
    await sleep(600);
  }
  out.at003 = await ev(`return {node: Journey.log[Journey.pos].id, title: document.querySelector('#chapTitle').textContent, cast:[...document.querySelectorAll('#cast .actor')].map(a=>a.dataset.id), bgm:BGM.cur, moodLine: document.querySelector('#textbox').className}`);
  await shot("04_node03");

  // 0-03 选“再看一眼桌上的东西”→“看 · 钟”（0-03La）检查动态下一跳与 cast
  await ev(`const cs=[...document.querySelectorAll('#choices .choice:not(.chosen)')]; const c=cs[1]||cs[0]; c.click(); return 1;`);
  await sleep(500);
  for (let k = 0; k < 8; k++) {
    const cur = await ev(`return {node: Journey.log[Journey.pos].id, ch: document.querySelectorAll('#choices .choice:not(.chosen)').length, cont: document.querySelector('#continueBar').style.display}`);
    if (cur.node === "0-03La") break;
    if (cur.ch > 0) await ev(`document.querySelector('#choices .choice:not(.chosen)').click(); return 1;`);
    else await ev(`const b=document.querySelector('#continueBar button,#continueBar .cta,#continueBar span,#continueBar'); if(b) b.click(); return 1;`);
    await sleep(600);
  }
  out.atLa = await ev(`return {node: Journey.log[Journey.pos].id, cast:[...document.querySelectorAll('#cast .actor')].map(a=>a.dataset.id+':'+a.dataset.emo), flags: flagsOf(Journey.log, Journey.pos).lookedCount}`);
  await shot("05_node03La");
  // 让 0-03La 前进（点继续）→ 应回 0-03b
  await ev(`const b=document.querySelector('#continueBar button,#continueBar .cta,#continueBar span,#continueBar'); if(b) b.click(); return !!b;`);
  await sleep(800);
  out.afterLa = await ev(`return {node: Journey.log[Journey.pos].id, choices:[...document.querySelectorAll('#choices .choice')].map(c=>c.textContent.trim().slice(0,20))}`);
  // 再选看 · 镜 → 0-03Lb → 前进应立即到 0-03c（看过两件）
  await ev(`const cs=[...document.querySelectorAll('#choices .choice:not(.chosen)')].filter(c=>c.textContent.includes('镜')); if(cs[0]) cs[0].click(); return !!cs[0];`);
  await sleep(700);
  out.atLb = await ev(`return {node: Journey.log[Journey.pos].id}`);
  await ev(`const b=document.querySelector('#continueBar button,#continueBar .cta,#continueBar span,#continueBar'); if(b) b.click(); return !!b;`);
  await sleep(900);
  out.afterLb = await ev(`return {node: Journey.log[Journey.pos].id, title: document.querySelector('#chapTitle').textContent}`);

  // —— 定向视觉验证：直接渲染关键节点 ——
  const goNode = async (id) => {
    await ev(`VOICE.stop(true); Journey.log=[{id:${JSON.stringify(id)},pick:null}]; Journey.pos=0; renderCurrent(); return 1;`);
    await sleep(900);
  };
  await goNode("甲2"); await shot("06_jia2_white"); out.jia2 = await ev(`return {cast:[...document.querySelectorAll('#cast .actor')].map(a=>a.dataset.id+'|'+a.dataset.base+'|'+a.dataset.emo), names:[...document.querySelectorAll('.nameTag')].map(n=>n.textContent), img: document.querySelector('#cast .actor img.on')&&document.querySelector('#cast .actor img.on').src.slice(-40)}`);
  await goNode("D-01");
  // 跳到最后一块看动态入退场
  await ev(`VOICE.stop(true); const s=document.querySelectorAll('#sheet .seg'); return s.length`);
  out.d01 = await ev(`return {cast:[...document.querySelectorAll('#cast .actor')].map(a=>a.dataset.id+':'+a.dataset.emo), acts:[...document.querySelectorAll('#cast .actor')].length}`);
  // 逐块触发 cue：直接调用 applyCue 验证动态进出
  out.d01cue = await ev(`
    applyCue('D-01:10'); const a=[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id);
    applyCue('D-01:17'); const b=[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id);
    return {after10:a, after17:b};`);
  await shot("07_d01_miguel");
  await goNode("D-03");
  out.d03 = await ev(`
    const before=[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id);
    applyCue('D-03:8'); const mid=[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id+':'+x.dataset.emo);
    applyCue('D-03:9'); return {before, mid, after:[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id+':'+x.dataset.emo)};`);
  await shot("08_d03_policeman");
  await goNode("D-07B"); out.d07b = await ev(`return {cast:[...document.querySelectorAll('#cast .actor')].map(a=>a.dataset.id+':'+a.dataset.emo), who: document.querySelector('#sheet .who')&&document.querySelector('#sheet .who').textContent}`);
  await goNode("甲7"); out.jia7 = await ev(`return {scene: document.querySelector('#bgA').classList.contains('on')?document.querySelector('#bgA').style.backgroundImage.slice(-30):document.querySelector('#bgB').style.backgroundImage.slice(-30), bgm: BGM.cur}`);
  await shot("09_jia7_portrait");
  // 甲1：_scene 北京段切换
  await goNode("甲1");
  out.jia1 = {};
  out.jia1.before = await ev(`return {sceneKey: currentSceneKey, cast:[...document.querySelectorAll('#cast .actor')].map(a=>a.dataset.id)}`);
  await ev(`applyCue('甲1:1'); return 1;`); await sleep(900);
  out.jia1.mid = await ev(`return {sceneKey: currentSceneKey, cast:[...document.querySelectorAll('#cast .actor')].map(a=>a.dataset.id), bgm: BGM.cur, rain: RAIN.on}`);
  await shot("10_jia1_beijing");
  await ev(`applyCue('甲1:2'); return 1;`); await sleep(900);
  out.jia1.after = await ev(`return {sceneKey: currentSceneKey, cast:[...document.querySelectorAll('#cast .actor')].map(a=>a.dataset.id)}`);

  // —— 结局页 ——
  await ev(`Journey.log=[{id:'甲1',pick:null}]; Journey.pos=0; showEnding('甲-A'); return 1;`);
  await sleep(1200);
  out.ending = await ev(`
    const e=document.querySelector('#ending'), hud=document.querySelector('#hud'), eb=document.querySelector('#endBody');
    const hr=hud.getBoundingClientRect(); const btn=document.querySelector('#btnSave'); const br=btn.getBoundingClientRect();
    const topEl=document.elementFromPoint(br.left+4, br.top+4);
    return {on:e.classList.contains('on'), ps: eb.querySelectorAll('p').length, chars: eb.querySelectorAll('.ch').length, hudZ:getComputedStyle(hud).zIndex, endZ:getComputedStyle(e).zIndex, hudClickable: topEl && (topEl.id==='btnSave' || !!topEl.closest('#hud')), bgm:BGM.cur, sceneKey: currentSceneKey};`);
  await shot("11_ending");

  // —— 路线树 / 抽屉 / 存档 ——
  await ev(`document.querySelector('#btnTree').click(); return 1;`); await sleep(600);
  out.tree = await ev(`return {drawerOn: document.querySelector('#drawer').classList.contains('on'), maskOn: document.querySelector('#drawerMask').classList.contains('on'), svg: !!document.querySelector('#drawerBody svg'), gs: document.querySelectorAll('#drawerBody g[data-node]').length, title: document.querySelector('#drawerTitle').textContent, visited: Object.keys(TREE.visited).length}`);
  await shot("12_tree");
  // 点一个已访问节点 → confirm → 确认
  out.treeJump = await ev(`
    const g=document.querySelector('#drawerBody g[data-node]'); if(!g) return {err:'no g'};
    const id=g.dataset.node; g.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    const on=document.querySelector('#confirm').classList.contains('on'); const txt=document.querySelector('#confirmText')&&document.querySelector('#confirmText').textContent;
    document.querySelector('#confirmYes') && document.querySelector('#confirmYes').click(); return {id, on, txt:(txt||'').slice(0,40), now: Journey.log[Journey.pos].id};`);
  await sleep(900);
  out.treeJump.after = await ev(`return {pos: Journey.pos, node: Journey.log[Journey.pos].id, endingOn: document.querySelector('#ending').classList.contains('on'), drawerOn: document.querySelector('#drawer').classList.contains('on')}`);
  await ev(`document.querySelector('#drawerMask').click(); return 1;`);
  await sleep(300);
  out.maskClose = await ev(`return document.querySelector('#drawer').classList.contains('on')`);
  // 设置抽屉打开 + 字号 22
  await ev(`document.querySelector('#btnSet').click(); return 1;`); await sleep(400);
  await shot("13_settings");
  await ev(`const r=document.querySelector('#setFs'); r.value=22; r.dispatchEvent(new Event('input',{bubbles:true})); return 1;`); await sleep(500);
  out.fs22 = await ev(`return {fs: UI.fs, sheetFs: getComputedStyle(document.querySelector('#sheet')).fontSize, overflowX: document.querySelector('#sheet').scrollWidth > document.querySelector('#sheet').clientWidth + 2, bodyOverflow: document.documentElement.scrollWidth > window.innerWidth+2}`);
  await shot("14_fs22");
  await ev(`document.querySelector('#drawerClose').click(); return 1;`);
  // 静音按钮
  await ev(`document.querySelector('#btnMute').click(); return 1;`); await sleep(300);
  out.mute = await ev(`return {muted:UI.muted, txt:document.querySelector('#btnMute').textContent, silent:document.querySelector('#stage').classList.contains('silent')}`);
  await ev(`document.querySelector('#btnMute').click(); return 1;`);

  // —— 移动端 390x844 ——
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await ev(`VOICE.stop(true); Journey.log=[{id:'0-03',pick:null}]; Journey.pos=0; renderCurrent(); return 1;`);
  await sleep(1500);
  out.mobile = await ev(`
    const h=document.querySelector('#hud').getBoundingClientRect(), st=document.querySelector('#stage').getBoundingClientRect(), tb=document.querySelector('#textbox').getBoundingClientRect(), al=document.querySelector('.alphaWrap');
    const btns=[...document.querySelectorAll('#hud .hbtn')].map(b=>{const r=b.getBoundingClientRect(); return {t:b.textContent, x:Math.round(r.left), r:Math.round(r.right), y:Math.round(r.top), vis: r.right<=innerWidth+1 && r.left>=-1};});
    return {win:[innerWidth,innerHeight], stage:[Math.round(st.width),Math.round(st.height)], hud:[Math.round(h.top),Math.round(h.bottom)], tb:[Math.round(tb.left),Math.round(tb.right),Math.round(tb.top),Math.round(tb.bottom)], alphaShown: al?getComputedStyle(al).display:'none', btns, docW: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight};`);
  await shot("15_mobile_003");

  // —— 单文件版冒烟 ——
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  if (process.argv[3]) {
    await send("Page.navigate", { url: process.argv[3] });
    await sleep(5000);
    out.single = await ev(`return {ready: document.readyState, start: !!document.querySelector('#coverStart'), data: typeof DATA !== 'undefined', timing: Object.keys(TIMING||{}).length, aud: Object.keys(AUD).length, img: Object.keys(IMG).length}`);
    await ev(`document.querySelector('#coverStart').click(); return 1;`);
    await sleep(1500);
    out.singleAfter = await ev(`return {hide: document.querySelector('#cover').classList.contains('hide'), node: Journey.log[Journey.pos].id, segs: document.querySelectorAll('#sheet .seg').length}`);
    await shot("16_single_afterStart");
  }
  out.errors = errors;
  console.log(JSON.stringify(out, null, 1));
  ws.close(); ch.kill();
  await sleep(300);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  process.exit(0);
})().catch(e => { console.error("FAIL", e); process.exit(1); });