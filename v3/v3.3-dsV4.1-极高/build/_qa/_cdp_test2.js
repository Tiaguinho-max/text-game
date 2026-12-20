// 定向逻辑测试：0-03b 两件上限、refuseDoor、动态进退场、音效/对白状态
const { spawn } = require("child_process");
const fs = require("fs"), path = require("path"), os = require("os");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const URL0 = process.argv[2]; const PORT = 9334;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp_prof2_"));
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ch = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required",
    "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "--window-size=1280,720", "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const errs = [];
  ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 300)); });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: `(()=>{${expr}})()`, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text }; return r.result.result.value; };
  await send("Page.enable"); await send("Runtime.enable"); await send("Page.navigate", { url: URL0 }); await sleep(3000);
  const out = {};
  await ev(`document.querySelector('#coverStart').click(); return 1`); await sleep(800);

  // 0-03b 门禁：只有 lookedBell 时
  out.gate1 = await ev(`
    Journey.log=[{id:'0-03',pick:0},{id:'0-03La',pick:null},{id:'0-03b',pick:null}]; Journey.pos=2; renderCurrent();
    return {choices:[...document.querySelectorAll('#choices .choice')].map(c=>c.textContent.trim().slice(0,18)), f:(({lookedCount,lookedTwo,canLook})=>({lookedCount,lookedTwo,canLook}))(Flags)};`);
  // 看过两件：0-03Lb 的 nextOf 应为 0-03c
  out.gate2 = await ev(`
    Journey.log=[{id:'0-03',pick:0,ff:1},{id:'0-03La',pick:null},{id:'0-03b',pick:1},{id:'0-03Lb',pick:null}]; Journey.pos=3; renderCurrent();
    const f=Flags; return {lookedCount:f.lookedCount, lookedTwo:f.lookedTwo, next: nextOf('0-03Lb', NODES['0-03Lb'], f), contDisplay: document.querySelector('#continueBar').style.display, btn: !!document.querySelector('#btnContinue')};`);
  await ev(`document.querySelector('#btnContinue').click(); return 1`); await sleep(600);
  out.afterContinue = await ev(`return Journey.log[Journey.pos].id`);
  // 真实点击链路：0-03 → 看 → 0-03La → 继续 → 0-03b 只剩两项
  out.flow = await ev(`
    Journey.log=[{id:'0-03',pick:null}]; Journey.pos=0; renderCurrent();
    const items=[...document.querySelectorAll('#choices .choice')].map(c=>c.textContent.trim().slice(0,14)); return items;`);
  await ev(`const c=[...document.querySelectorAll('#choices .choice')].find(x=>x.textContent.includes('按下去')); (c||document.querySelector('#choices .choice')).click(); return 1`);
  await sleep(700);
  out.flow2 = await ev(`return {node: Journey.log[Journey.pos].id, choices:[...document.querySelectorAll('#choices .choice')].map(c=>c.textContent.trim().slice(0,12))}`);
  await ev(`const c=[...document.querySelectorAll('#choices .choice')].find(x=>x.textContent.includes('铜钟')); if(c) c.click(); return c?1:0`);
  await sleep(700);
  out.flow3 = await ev(`return {node: Journey.log[Journey.pos].id, flags: (({lookedBell,lookedCount})=>({lookedBell,lookedCount}))(flagsOf(Journey.log, Journey.pos)), cast:[...document.querySelectorAll('#cast .actor')].map(a=>a.dataset.id+':'+a.dataset.emo)}`);
  await ev(`document.querySelector('#btnContinue').click(); return 1`); await sleep(700);
  out.flow4 = await ev(`return {node: Journey.log[Journey.pos].id, cnt: document.querySelectorAll('#choices .choice').length, hasBell: [...document.querySelectorAll('#choices .choice')].some(c=>c.textContent.includes('铜钟'))}`);

  // 甲4 / 甲6 refuseDoor
  out.refuse = await ev(`
    const c4=NODES['甲4'].choices.map(c=>c.fx); const c6=NODES['甲6'].choices.map(c=>c.fx);
    return {jia4: c4.map(x=>x&&x.refuseDoor), jia6: c6.filter(x=>x&&x.nun).map(x=>x.refuseDoor)};`);

  // 动态进退场（修重）
  out.d_dyn = await ev(`
    Journey.log=[{id:'D-01',pick:null}]; Journey.pos=0; renderCurrent();
    const a=[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id);
    applyCue('D-01:10'); const b=[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id+':'+x.dataset.emo);
    applyCue('D-01:17'); const c=[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id+':'+x.dataset.emo);
    Journey.log=[{id:'D-03',pick:null}]; Journey.pos=0; renderCurrent();
    const d=[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id);
    applyCue('D-03:8'); const e=[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id+':'+x.dataset.emo);
    applyCue('D-03:9'); const f=[...document.querySelectorAll('#cast .actor')].map(x=>x.dataset.id+':'+x.dataset.emo);
    return {d01start:a, after10:b, after17:c, d03start:d, after8:e, after9:f};`);

  // 表演动效：still/breathe 类与 enterUp 只在入场
  out.motion = await ev(`
    Journey.log=[{id:'0-03',pick:null}]; Journey.pos=0; renderCurrent();
    const acts=[...document.querySelectorAll('#cast .actor')];
    const info=acts.map(a=>({id:a.dataset.id, cls:a.className, anim:getComputedStyle(a).animationName, transform:getComputedStyle(a).transform}));
    return info;`);

  // 音字对齐：TIMING 映射
  out.timing = await ev(`
    const tm=TIMING['n_0001']; return {keys:Object.keys(TIMING).length, first:tm.sp[0], last:tm.sp[tm.sp.length-1], d:tm.d, ok: tm.sp.every(s=>s[1]>s[0] && s[1]<=tm.d+2)};`);

  // 回看重播保留前文高亮 + 从此重新选择
  out.replay = await ev(`
    Journey.log=[{id:'0-03',pick:0},{id:'0-03La',pick:null}]; Journey.pos=1; renderCurrent();
    VOICE.stop(true); const n1=SEGS.length; VOICE.startAt(SEGS,0); return {segs:n1, rerunBtn: getComputedStyle(document.querySelector('#btnRerun')).display};`);

  // 结局页 & 回看按钮
  out.endingRerun = await ev(`
    Journey.log=[{id:'0-03',pick:0},{id:'0-03La',pick:null}]; Journey.pos=0; renderCurrent();
    return {btnRerun: getComputedStyle(document.querySelector('#btnRerun')).display, bar: document.querySelector('#reviewBar').classList.contains('on'), txt: document.querySelector('#reviewTxt').textContent};`);
  await ev(`document.querySelector('#btnRerun').click(); return 1`); await sleep(300);
  out.rerunConfirm = await ev(`return document.querySelector('#confirm').classList.contains('on')`);
  await ev(`document.querySelector('#confirmYes').click(); return 1`); await sleep(700);
  out.rerunAfter = await ev(`return {pos:Journey.pos, node:Journey.log[Journey.pos].id, pick:Journey.log[Journey.pos].pick, choices:document.querySelectorAll('#choices .choice').length, bar:document.querySelector('#reviewBar').classList.contains('on')}`);

  // 自动档在存档页需确认
  await ev(`document.querySelector('#btnSave').click(); return 1`); await sleep(400);
  await ev(`document.querySelector('#slotAuto').click(); return 1`); await sleep(300);
  out.autoConfirm = await ev(`return {on:document.querySelector('#confirm').classList.contains('on'), txt:(document.querySelector('#confirmText')||{}).textContent}`);
  await ev(`document.querySelector('#confirmNo') && document.querySelector('#confirmNo').click(); document.querySelector('#drawerClose').click(); return 1`);

  // 无语音段（❖ 类）与 .novoice
  out.audio = await ev(`const bad=Object.keys(AUD).filter(k=>(k.startsWith('n_')||k.startsWith('v_')) && !TIMING[k]); return {audTotal:Object.keys(AUD).length, noTiming:bad.length, sample:bad.slice(0,5)};`);
  out.errs = errs;
  console.log(JSON.stringify(out, null, 1));
  ws.close(); ch.kill(); await sleep(300); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });