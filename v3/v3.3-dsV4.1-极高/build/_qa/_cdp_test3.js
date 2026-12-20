const { spawn } = require("child_process"); const fs = require("fs"), path = require("path"), os = require("os");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"; const URL0 = process.argv[2]; const PORT = 9335;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp3_")); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ch = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-sandbox", "--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "--window-size=1280,720", "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch (e) { await sleep(250); } }
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const errs = [];
  ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 200)); });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: `(()=>{${expr}})()`, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) return { __err: (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description) || r.result.exceptionDetails.text }; return r.result.result.value; };
  const shot = async n => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(__dirname, "_shots", n + ".png"), Buffer.from(r.result.data, "base64")); };
  await send("Page.enable"); await send("Runtime.enable"); await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: URL0 }); await sleep(3000);
  const out = {};
  await ev(`try{localStorage.clear()}catch(e){}; document.querySelector('#coverStart').click(); return 1`); await sleep(3200);
  out.play = await ev(`
    const seg=VOICE.segs&&VOICE.segs[VOICE.i]; const on=document.querySelectorAll('#sheet .ch.on').length;
    return {playing:VOICE.playing, i:VOICE.i, key:seg&&seg.key, audioKey:seg&&seg.audioKey, t:+(VOICE.el.currentTime||0).toFixed(2), dur:+(VOICE.el.duration||0).toFixed(2), lit:on, bgm: BGM.cur, bgmPaused: BGM.live.paused, bgmVol:+(BGM.live.volume||0).toFixed(2), voiceVol:+VOICE.el.volume.toFixed(2), silent: document.querySelector('#stage').classList.contains('silent')};`);
  out.map = await ev(`
    const seg=VOICE.segs[0], tm=TIMING[seg.audioKey];
    const litAt=(ms)=>{ let E=0,total=0; for(const s of tm.sp){ total+=s[1]-s[0]; if(ms>=s[1]) E+=s[1]-s[0]; else if(ms>s[0]){E+=ms-s[0];break;} else break; } const prog=Math.max(0,Math.min(1,E/total)); return {ms,prog:+prog.toFixed(3), lit: seg.chars.filter(ch=>parseFloat(ch.dataset.w||0)<=prog*seg.total).length}; };
    return {d:tm.d, nSpans:tm.sp.length, first:tm.sp[0], last:tm.sp[tm.sp.length-1], samples:[litAt(5),litAt(400),litAt(tm.sp[0][1]-50),litAt(tm.sp[0][1]+20),litAt(tm.d-30)]};`);
  // 等待语音推进到下一段
  await sleep(6000);
  out.after6s = await ev(`return {i:VOICE.i, key:VOICE.segs[VOICE.i]&&VOICE.segs[VOICE.i].key, t:+(VOICE.el.currentTime||0).toFixed(1), lit:document.querySelectorAll('#sheet .ch.on').length, past:document.querySelectorAll('#sheet .seg.past').length, cur:document.querySelectorAll('#sheet .seg.cur-seg').length}`);
  // 安静无错时切到静音：文字全亮
  await ev(`document.querySelector('#btnMute').click(); return 1`); await sleep(400);
  out.mute = await ev(`const c=document.querySelector('#sheet .seg .ch:not(.on)'); const cs=c?getComputedStyle(c):null; return {muted:UI.muted, paused:VOICE.el.paused, unmutedColor:cs&&cs.color, opacity:cs&&cs.opacity, stageSilent:document.querySelector('#stage').classList.contains('silent')};`);
  await ev(`document.querySelector('#btnMute').click(); return 1`); await sleep(300);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await ev(`UI.fs=17; applyUI(); saveUI(); VOICE.stop(true); Journey.log=[{id:'0-03',pick:null}]; Journey.pos=0; renderCurrent(); return 1`); await sleep(1600);
  out.mobileHud = await ev(`
    const h=document.querySelector('#hud').getBoundingClientRect(); const tt=document.querySelector('#chapTitle').getBoundingClientRect(); const nm=document.querySelector('#chapName').getBoundingClientRect();
    return {hudH:Math.round(h.height), chapNameH:Math.round(nm.height), titleH:Math.round(tt.height), titleOneLine: tt.height < 24, titleText: document.querySelector('#chapTitle').textContent, docW: document.documentElement.scrollWidth, docH: document.documentElement.scrollHeight};`);
  await shot("17_mobile_003_fixed");
  out.errs = errs;
  console.log(JSON.stringify(out, null, 1));
  ws.close(); ch.kill(); await sleep(200); try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });