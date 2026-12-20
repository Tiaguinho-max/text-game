const { spawn } = require("child_process"); const fs = require("fs"), path = require("path"), os = require("os");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"; const URL0 = process.argv[2]; const PORT = 9355;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp9_")); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ch = spawn(CHROME, ["--headless=new","--disable-gpu","--no-sandbox","--allow-file-access-from-files","--remote-debugging-port="+PORT,"--user-data-dir="+profile,"--window-size=1280,720","about:blank"], {stdio:"ignore"});
  for(let i=0;i<40;i++){ try{ await fetch(`http://127.0.0.1:${PORT}/json/version`); break;}catch(e){ await sleep(250);} }
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(list.find(t=>t.type==="page").webSocketDebuggerUrl); await new Promise(r=>ws.addEventListener("open",r));
  let id=0; const pend=new Map(); const errs=[];
  ws.addEventListener("message", e=>{const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);} else if(m.method==="Runtime.exceptionThrown") errs.push(1);});
  const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
  const ev=async expr=>{const r=await send("Runtime.evaluate",{expression:`(()=>{${expr}})()`,returnByValue:true,awaitPromise:true}); if(r.result.exceptionDetails) return {__err:(r.result.exceptionDetails.exception&&r.result.exceptionDetails.exception.description)||r.result.exceptionDetails.text}; return r.result.result.value;};
  await send("Page.enable"); await send("Runtime.enable"); await send("Page.navigate",{url:URL0}); await sleep(2500);
  const out={};
  await ev(`try{localStorage.clear()}catch(e){}; document.querySelector('#coverStart').click(); return 1`); await sleep(600);
  out.found = await ev(`const r={}; Object.keys(NODES).forEach(k=>{const n=NODES[k], b=n.mood&&MOOD[n.mood]; if(b&&!r[b]) r[b]=k;}); return r;`);
  out.steps=[];
  for (const k of ["bgm_china","bgm_temple","bgm_white","bgm_fado"]) {
    await ev(`VOICE.stop(true); Journey.log=[{id:'${out.found[k]}',pick:null}]; Journey.pos=0; renderCurrent(); return 1`); await sleep(350);
    out.steps.push(await ev(`return {want:'${k}', bgm:BGM.cur, mood:NODES['${out.found[k]}'].mood}`));
  }
  const anyEmpty = await ev(`return Object.keys(NODES).find(k=>NODES[k].mood&&!MOOD[NODES[k].mood]);`);
  await ev(`VOICE.stop(true); Journey.log.push({id:'${anyEmpty}',pick:null}); Journey.pos=1; renderCurrent(); return 1`); await sleep(350);
  out.afterEmpty = await ev(`return {node:'${anyEmpty}', mood:NODES['${anyEmpty}'].mood, bgm:BGM.cur, pausedA:BGM.A.paused, pausedB:BGM.B.paused, srcA:BGM.A.getAttribute('src'), srcB:BGM.B.getAttribute('src')}`);
  out.errs=errs; console.log(JSON.stringify(out));
  ws.close(); ch.kill(); await sleep(200); try{fs.rmSync(profile,{recursive:true,force:true});}catch(e){} process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
