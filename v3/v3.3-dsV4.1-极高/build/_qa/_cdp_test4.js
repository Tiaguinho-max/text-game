const { spawn } = require("child_process"); const fs = require("fs"), path = require("path"), os = require("os");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"; const URL0 = process.argv[2]; const PORT = 9336;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp4_")); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ch = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "--window-size=1280,720", "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const errs = [];
  ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 160)); });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: `(()=>{${expr}})()`, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text }; return r.result.result.value; };
  const shot = async n => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(__dirname, "..", "_qa_shots", n + ".png"), Buffer.from(r.result.data, "base64")); };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: URL0 }); await sleep(3200);
  const out = {};
  await ev(`try{localStorage.clear()}catch(e){}; document.querySelector('#coverStart').click(); return 1`); await sleep(1200);
  const measure = `const c=document.querySelector('#cast').getBoundingClientRect(), t=document.querySelector('#textbox').getBoundingClientRect(), a=document.querySelector('.actor').getBoundingClientRect(), n=document.querySelector('.nameTag').getBoundingClientRect(), s=document.querySelector('#sheet').getBoundingClientRect();
    return {castTop:Math.round(c.top), castBottom:Math.round(c.bottom), tbTop:Math.round(t.top), gap:Math.round(t.top-c.bottom), actorH:Math.round(a.height), actorTop:Math.round(a.top), nameBottom:Math.round(n.bottom), sheetH:Math.round(s.height), panelH:document.documentElement.style.getPropertyValue('--panel-h'), expanded:document.querySelector('#textbox').classList.contains('expanded'), reading:document.querySelector('#stage').classList.contains('reading')};`;
  out.collapsed = await ev(measure);
  await ev(`document.querySelector('#tbToggle').click(); return 1`); await sleep(900);
  out.expanded = await ev(measure);
  await shot("18_expanded_shrunk");
  // 0-03 两位角色展开后是否都在面板上方
  await ev(`VOICE.stop(true); Journey.log=[{id:'0-03',pick:null}]; Journey.pos=0; renderCurrent(); return 1`); await sleep(1000);
  await ev(`if(document.querySelector('#textbox').classList.contains('has-more') && document.querySelector('#textbox').classList.contains('expanded')===false){} return 1`);
  out.two_collapsed = await ev(measure);
  await ev(`document.querySelector('#tbToggle').click(); return 1`); await sleep(900);
  out.two_expanded = await ev(measure);
  await shot("19_two_expanded");
  // 移动端
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await ev(`UI.collapsed=true; syncExpandable(); updateLift(); return 1`); await sleep(700);
  out.m_collapsed = await ev(measure);
  await ev(`document.querySelector('#tbToggle').click(); return 1`); await sleep(900);
  out.m_expanded = await ev(measure);
  await shot("20_mobile_expanded");
  out.errs = errs;
  console.log(JSON.stringify(out, null, 1));
  ws.close(); ch.kill(); await sleep(200); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });