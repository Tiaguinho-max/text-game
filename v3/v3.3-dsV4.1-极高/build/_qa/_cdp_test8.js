const { spawn } = require("child_process"); const fs = require("fs"), path = require("path"), os = require("os");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"; const URL0 = process.argv[2]; const PORT = 9353;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp8_")); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ch = spawn(CHROME, ["--headless=new","--disable-gpu","--no-sandbox","--allow-file-access-from-files","--remote-debugging-port="+PORT,"--user-data-dir="+profile,"--window-size=1280,720","about:blank"], {stdio:"ignore"});
  for(let i=0;i<40;i++){ try{ await fetch(`http://127.0.0.1:${PORT}/json/version`); break;}catch(e){ await sleep(250);} }
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(list.find(t=>t.type==="page").webSocketDebuggerUrl); await new Promise(r=>ws.addEventListener("open",r));
  let id=0; const pend=new Map(); const errs=[];
  ws.addEventListener("message", e=>{const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);} else if(m.method==="Runtime.exceptionThrown") errs.push(JSON.stringify(m.params.exceptionDetails.exception&&m.params.exceptionDetails.exception.description||m.params.exceptionDetails.text));});
  const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
  const ev=async expr=>{const r=await send("Runtime.evaluate",{expression:`(()=>{${expr}})()`,returnByValue:true,awaitPromise:true}); if(r.result.exceptionDetails) return {__err:(r.result.exceptionDetails.exception&&r.result.exceptionDetails.exception.description)||r.result.exceptionDetails.text}; return r.result.result.value;};
  await send("Page.enable"); await send("Runtime.enable"); await send("Page.navigate",{url:URL0}); await sleep(2500);
  const out={};
  out.mood = await ev(`return {empty:Object.keys(MOOD).filter(k=>!MOOD[k]), play:Object.keys(MOOD).filter(k=>MOOD[k]).map(k=>k+'='+MOOD[k])}`);
  await ev(`try{localStorage.clear()}catch(e){}; document.querySelector('#coverStart').click(); return 1`); await sleep(600);
  await ev(`VOICE.stop(true); Journey.log=[{id:'甲1',pick:null}]; Journey.pos=0; renderCurrent(); return 1`); await sleep(500);
  out.atChina = await ev(`return {bgm:BGM.cur, mood: NODES['甲1'].mood, hasSrc: !!(BGM.live && BGM.live.getAttribute('src'))}`);
  await ev(`VOICE.stop(true); Journey.log.push({id:'0-03',pick:null}); Journey.pos=1; renderCurrent(); return 1`); await sleep(500);
  out.atEmpty = await ev(`return {bgm:BGM.cur, curMood:NODES['0-03'].mood, pausedA:BGM.A.paused, pausedB:BGM.B.paused, srcA:BGM.A.getAttribute('src'), srcB:BGM.B.getAttribute('src')}`);
  out.errs=errs;
  console.log(JSON.stringify(out));
  ws.close(); ch.kill(); await sleep(200); try{fs.rmSync(profile,{recursive:true,force:true});}catch(e){} process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
