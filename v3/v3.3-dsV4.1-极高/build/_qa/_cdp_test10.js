const { spawn } = require("child_process"); const fs = require("fs"), path = require("path"), os = require("os");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"; const URL0 = process.argv[2]; const PORT = 9357;
const SHOTS = path.join(__dirname, "..", "_qa_shots"); const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp10_")); const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const ch = spawn(CHROME, ["--headless=new","--disable-gpu","--no-sandbox","--allow-file-access-from-files","--remote-debugging-port="+PORT,"--user-data-dir="+profile,"--window-size=1280,720","about:blank"], {stdio:"ignore"});
  for(let i=0;i<40;i++){ try{ await fetch(`http://127.0.0.1:${PORT}/json/version`); break;}catch(e){ await sleep(250);} }
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const ws = new WebSocket(list.find(t=>t.type==="page").webSocketDebuggerUrl); await new Promise(r=>ws.addEventListener("open",r));
  let id=0; const pend=new Map(); const errs=[];
  ws.addEventListener("message", e=>{const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);} else if(m.method==="Runtime.exceptionThrown") errs.push(JSON.stringify(m.params.exceptionDetails.exception&&m.params.exceptionDetails.exception.description||m.params.exceptionDetails.text));});
  const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
  const ev=async expr=>{const r=await send("Runtime.evaluate",{expression:`(()=>{${expr}})()`,returnByValue:true,awaitPromise:true}); if(r.result.exceptionDetails) return {__err:(r.result.exceptionDetails.exception&&r.result.exceptionDetails.exception.description)||r.result.exceptionDetails.text}; return r.result.result.value;};
  const shot=async name=>{const r=await send("Page.captureScreenshot",{format:"png"}); fs.writeFileSync(path.join(SHOTS,name),Buffer.from(r.result.data,"base64"));};
  await send("Page.enable"); await send("Runtime.enable"); await send("Page.navigate",{url:URL0}); await sleep(2500);
  const out={};
  await ev(`try{localStorage.clear()}catch(e){}; location.reload(); return 1`); await sleep(2200);
  out.cover = await ev(`return {btns:[...document.querySelectorAll('#cover .cbtns button')].map(b=>b.id+':'+b.textContent.trim()), visible:!document.querySelector('#cover').classList.contains('hide')}`);
  await shot("40_cover_buttons.png");
  // 清空图鉴流程
  await ev(`localStorage.setItem(GAL_KEY, JSON.stringify(['甲-A','乙-B','隐-1'])); document.querySelector('#coverClearGallery').click(); return 1`); await sleep(300);
  out.confirm = await ev(`return {on:document.querySelector('#confirm').classList.contains('on'), text:document.querySelector('#confirmText').textContent}`);
  await ev(`document.querySelector('#confirmYes').click(); return 1`); await sleep(400);
  out.afterClear = await ev(`return {gal:localStorage.getItem(GAL_KEY), btn:document.querySelector('#coverClearGallery').textContent, confirmOn:document.querySelector('#confirm').classList.contains('on')}`);
  // 开始游戏 → 进到有配乐/语音的节点
  await ev(`document.querySelector('#coverStart').click(); return 1`); await sleep(800);
  await ev(`VOICE.stop(true); Journey.log=[{id:'甲5',pick:null}]; Journey.pos=0; renderCurrent(); return 1`); await sleep(500);
  out.inGame = await ev(`return {coverHide:document.querySelector('#cover').classList.contains('hide'), bgm:BGM.cur, homeBtn:!!document.querySelector('#btnHome'), homeText:document.querySelector('#btnHome')&&document.querySelector('#btnHome').textContent}`);
  await shot("41_hud_home_btn.png");
  // 点回到开始
  await ev(`document.querySelector('#btnHome').click(); return 1`); await sleep(500);
  out.afterHome = await ev(`return {coverVisible:!document.querySelector('#cover').classList.contains('hide'), coverHide:document.querySelector('#cover').classList.contains('hide'), bgm:BGM.cur, pausedA:BGM.A.paused, pausedB:BGM.B.paused, voicePlaying:VOICE.playing, continueDisp:getComputedStyle(document.querySelector('#coverContinue')).display, autoLog:(JSON.parse(localStorage.getItem(SAVE_KEY)||'null')||{log:[]}).log.length}`);
  await shot("42_back_to_cover.png");
  // 继续上次
  await ev(`document.querySelector('#coverContinue').click(); return 1`); await sleep(700);
  out.afterContinue = await ev(`return {coverHide:document.querySelector('#cover').classList.contains('hide'), node:Journey.log[Journey.pos].id, bgm:BGM.cur, actors:document.querySelectorAll('.actor').length}`);
  out.errs=errs; console.log(JSON.stringify(out,null,1));
  ws.close(); ch.kill(); await sleep(200); try{fs.rmSync(profile,{recursive:true,force:true});}catch(e){} process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
