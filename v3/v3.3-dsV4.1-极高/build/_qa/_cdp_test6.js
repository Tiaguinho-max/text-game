const { spawn } = require("child_process"); const fs = require("fs"), path = require("path"), os = require("os");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"; const URL0 = process.argv[2]; const PORT = 9341;
const SHOTS = path.join(__dirname, "..", "_qa_shots"); fs.mkdirSync(SHOTS, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp6_")); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ch = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--allow-file-access-from-files", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "--window-size=1280,720", "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const errs = [];
  ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") errs.push(JSON.stringify(m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text)); });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: `(()=>{${expr}})()`, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text }; return r.result.result.value; };
  const shot = async name => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.result.data, "base64")); };
  await send("Page.enable"); await send("Runtime.enable"); await send("Page.navigate", { url: URL0 }); await sleep(3000);
  const out = {};
  await ev(`try{localStorage.clear()}catch(e){}; location.reload(); return 1`); await sleep(2500);
  await ev(`document.querySelector('#coverStart').click(); return 1`); await sleep(700);
  // 找一个有多个角色+选项+较长正文的节点
  out.node = await ev(`
    const ks=Object.keys(NODES).filter(k=>{const n=NODES[k];const segs=(n.blocks||n.segs||[]).length;return n.choices&&n.choices.length&&(n.cast||[]).length>=1;});
    return ks.slice(0,8);`);
  const pick = out.node.find(k => k === "0-03") || out.node[0];
  await ev(`VOICE.stop(true); Journey.log=[{id:'${pick}',pick:null}]; Journey.pos=0; renderCurrent(); return 1`); await sleep(900);
  out.base = await ev(`return {actors:[...document.querySelectorAll('.actor')].map(a=>a.dataset.id), choices:document.querySelectorAll('#choices .choice').length}`);
  // 打开设置切分栏
  await ev(`document.querySelector('#btnSet').click(); return 1`); await sleep(400);
  out.hasLayoutBtns = await ev(`return {layout:[...document.querySelectorAll('[data-layout]')].length, ratio:[...document.querySelectorAll('[data-split]')].map(b=>b.textContent)}`);
  await shot("30_settings_layout.png");
  await ev(`document.querySelector('[data-layout="split"]').click(); document.querySelector('#drawer .dhead button').click(); return 1`); await sleep(600);
  const meas = `
    const st=document.querySelector('#stage'), r=st.getBoundingClientRect();
    const q=s=>document.querySelector(s), rect=s=>{const e=q(s); if(!e) return null; const b=e.getBoundingClientRect(); return {x:Math.round(b.x-r.x),y:Math.round(b.y-r.y),w:Math.round(b.width),h:Math.round(b.height)};};
    const cs=e=>getComputedStyle(q(e));
    const actors=[...document.querySelectorAll('.actor')].map(a=>{const b=a.getBoundingClientRect(); const rig=a.querySelector('.rig').getBoundingClientRect(); return {id:a.dataset.id, x:Math.round(b.x-r.x), w:Math.round(b.width), h:Math.round(b.height), rigW:Math.round(rig.width), rigH:Math.round(rig.height)};});
    return {
      cls: st.className, splitVar: st.style.getPropertyValue('--split-l'), stageW: Math.round(r.width), stageH: Math.round(r.height),
      bgwrap: rect('.bgwrap'), panel: rect('#panel'), textbox: rect('#textbox'), sheet: rect('#sheet'), choices: rect('#choices'),
      bgOverflow: cs('.bgwrap').overflow, bgSize: cs('#bgA').backgroundSize, bgPos: cs('#bgA').backgroundPosition, bgImg: cs('#bgA').backgroundImage.slice(0,30),
      panelBg: cs('#panel').backgroundColor, panelBgImg: cs('#panel').backgroundImage, panelLeftBorder: cs('#panel').borderLeftColor,
      tbBg: cs('#textbox').backgroundColor, tbBgImg: cs('#textbox').backgroundImage, tbFilter: cs('#textbox').backdropFilter, tbBorder: cs('#textbox').borderTopWidth,
      stageBg: cs('#stage').backgroundColor,
      expandDisplay: cs('#tbToggle').display, alphaDisplay: cs('.alphaWrap').display, moreDisplay: cs('#sheetMore').display,
      tbClass: q('#textbox').className, sheetMaxH: cs('#sheet').maxHeight, sheetOverflowY: cs('#sheet').overflowY, sheetScroll: q('#sheet').scrollHeight, sheetClient: q('#sheet').clientHeight, sheetFullText: q('#sheet').innerText.length,
      hint: q('#tbHint').textContent,
      actors, cast: rect('#cast'), rainW: Math.round(q('#rain').getBoundingClientRect().width),
    };`;
  out.s50 = await ev(meas); await shot("31_split50.png");
  // 选一个选项进入下一节点（验证选项在右栏可点）
  await ev(`const b=document.querySelector('#choices .choice'); if(b) b.click(); return 1`); await sleep(900);
  out.afterChoice = await ev(`return {node:Journey.log[Journey.pos].id, actors:document.querySelectorAll('.actor').length, choices:document.querySelectorAll('#choices .choice').length}`);
  await shot("32_split50_next.png");
  // 回到原节点测三档
  await ev(`VOICE.stop(true); Journey.log=[{id:'${pick}',pick:null}]; Journey.pos=0; renderCurrent(); return 1`); await sleep(700);
  await ev(`UI.split=25; saveUI(); applyLayout(); return 1`); await sleep(500); out.s25 = await ev(meas); await shot("33_split25.png");
  await ev(`UI.split=75; saveUI(); applyLayout(); return 1`); await sleep(500); out.s75 = await ev(meas); await shot("34_split75.png");
  // 键盘 F 不应折叠
  await ev(`const e=new KeyboardEvent('keydown',{key:'f',bubbles:true}); document.dispatchEvent(e); return 1`); await sleep(300);
  out.afterF = await ev(`return {cls:document.querySelector('#stage').className, tb:document.querySelector('#textbox').className}`);
  // 切回经典
  await ev(`UI.layout='classic'; saveUI(); applyLayout(); return 1`); await sleep(500);
  out.classic = await ev(`const r=document.querySelector('#stage').getBoundingClientRect(); const p=document.querySelector('#panel').getBoundingClientRect(); const c=document.querySelector('#cast').getBoundingClientRect(); return {cls:document.querySelector('#stage').className, panel:{x:Math.round(p.x-r.x),y:Math.round(p.y-r.y),w:Math.round(p.width),h:Math.round(p.height)}, cast:{x:Math.round(c.x-r.x),w:Math.round(c.width),h:Math.round(c.height)}, expandDisplay:getComputedStyle(document.querySelector('#tbToggle')).display};`);
  await shot("35_classic_back.png");
  // 窄窗口（手机竖屏）即使设置 split 也不启用
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await ev(`UI.layout='split'; UI.split=50; saveUI(); applyLayout(); window.dispatchEvent(new Event('resize')); return 1`); await sleep(500);
  out.mobile = await ev(`return {cls:document.querySelector('#stage').className, innerW:innerWidth, innerH:innerHeight, splitVar:document.querySelector('#stage').style.getPropertyValue('--split-l')}`);
  await shot("36_mobile_fallback.png");
  out.errs = errs;
  fs.writeFileSync(path.join(__dirname, "_out6.json"), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  ws.close(); ch.kill(); await sleep(200); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
