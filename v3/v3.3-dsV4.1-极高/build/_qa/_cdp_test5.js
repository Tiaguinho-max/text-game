const { spawn } = require("child_process"); const fs = require("fs"), path = require("path"), os = require("os");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"; const URL0 = process.argv[2]; const PORT = 9337;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp5_")); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ch = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--allow-file-access-from-files", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "--window-size=1280,720", "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const errs = [];
  ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") errs.push(1); });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: `(()=>{${expr}})()`, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text }; return r.result.result.value; };
  await send("Page.enable"); await send("Runtime.enable"); await send("Page.navigate", { url: URL0 }); await sleep(3000);
  const out = {};
  await ev(`try{localStorage.clear()}catch(e){}; document.querySelector('#coverStart').click(); return 1`); await sleep(900);
  await ev(`VOICE.stop(true); Journey.log=[{id:'0-03',pick:null}]; Journey.pos=0; renderCurrent(); return 1`); await sleep(900);
  out.badCues = await ev(`return Object.entries(CUE).filter(([k,v])=>v._fx==='flash'||v._fx==='curtain').map(([k,v])=>k+':'+v._fx)`);
  out.c003 = await ev(`
    applyCue('0-03:3'); const f=document.querySelector('#flash'), c=document.querySelector('#curtain');
    const st=()=>({flashAnim:getComputedStyle(f).animationName, curtainAnim:getComputedStyle(c).animationName, flashOp:getComputedStyle(f).opacity, curtainOp:getComputedStyle(c).opacity});
    return {after:st(), teodoroState:document.querySelector('.actor[data-id="teodoro"]').dataset.state};`);
  await sleep(250);
  out.c003mid = await ev(`const f=document.querySelector('#flash'), c=document.querySelector('#curtain'); return {flashOp:getComputedStyle(f).opacity, curtainOp:getComputedStyle(c).opacity}`); 
  // 0-03d 选敲钟不再整屏白闪
  await ev(`VOICE.stop(true); Journey.log=[{id:'0-03d',pick:null}]; Journey.pos=0; renderCurrent(); return 1`); await sleep(600);
  out.bell = await ev(`const b=[...document.querySelectorAll('#choices .choice')].find(x=>x.textContent.includes('敲钟')||x.textContent.includes('摇')); if(b) b.click(); const f=document.querySelector('#flash'); return {clicked:!!b, flashAnim:getComputedStyle(f).animationName};`);
  await sleep(250);
  out.bellMid = await ev(`return {flashOp:getComputedStyle(document.querySelector('#flash')).opacity, node:Journey.log[Journey.pos].id}`);
  // 场景切换仍保留幕布
  await ev(`VOICE.stop(true); Journey.log=[{id:'甲1',pick:null}]; Journey.pos=0; renderCurrent(); return 1`); await sleep(600);
  out.sceneCue = await ev(`applyCue('甲1:1'); return {curtainAnim:getComputedStyle(document.querySelector('#curtain')).animationName, scene: currentSceneKey, cast: document.querySelectorAll('#cast .actor').length};`);
  out.errs = errs;
  console.log(JSON.stringify(out, null, 1));
  ws.close(); ch.kill(); await sleep(200); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });