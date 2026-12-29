// 《满大人的铃》 V4.4 引擎（Seed-Audio 1.5 全量重制声景版）
// - 全量接入 413 条动态语速对白配音 + 15 首原声 BGM/结局短曲 + 20 条音效/环境音
// - Web Audio 三级 GainNode 混音器（masterGain × duckGain × fadeGain）+ 双 Audio 兜底
// - 显式 AUDIO_CONFIG（home / archive / bgm / byNode / endingTone / endingSting / sfx / blockSfx）
// - 舞台演出精修（pose 温和回退、cue.temp 生效）
// - 手稿风内置确认弹窗替代全部原生 alert/confirm
// - 停止首页/后台/减少动态时的 60fps 空转 rAF，修复 B-04B 回溯存档膨胀

const el = id => document.getElementById(id);
const home = el('home');
const game = el('game');
const world = el('world');
const scene = el('scene');
const cast = el('cast');
const chapter = el('chapter');
const options = el('options');
const speech = el('speech');
const pauseBtn = el('pauseBtn');
const next = el('next');
const modal = el('modal');
const panel = el('panel');
const resume = el('resume');
const dust = el('dust');

// Safe storage wrapper with in-memory fallback (never crashes in private mode / iframes)
const memoryStore = new Map();
let storageWarned = false;
function read(k) {
  const key = 'bell1.' + k;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return memoryStore.has(key) ? memoryStore.get(key) : null;
  }
}
function save(k, v) {
  const key = 'bell1.' + k;
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    memoryStore.set(key, v);
    if (!storageWarned && typeof announce === 'function') {
      storageWarned = true;
      announce('无法写入本地存储，本局进度暂存于内存');
    }
  }
}

// Resolve split static assets cleanly
function asset(p) {
  if (!p) return '';
  if (p.startsWith('assets/')) return p;
  if (/^m[0-5]\.wav$/.test(p)) return 'assets/audio/bgm/' + p;
  if (p === 'm6.wav') return 'assets/audio/sfx/' + p;
  if (p === 'cover.png') return 'assets/images/cover.webp';
  return 'assets/images/' + p;
}

const defaults = {
  font: 24,
  line: 1.9,
  spacing: 0.05,
  reveal: 3,
  roll: 3,
  alpha: 82,
  music: 24,
  voiceMute: false,
  voice: 90,
  voiceRate: 1.0,
  fx: 45,
  reduced: false,
  mute: false
};
const opt = { ...defaults, ...read('ink-options') };

// ---------- Stage Portrait Performance ----------
const stageImages = new Map();
const activePlayers = new Map();
const envelopes = new Map();
let shot = null;
let stageLoop = 0;
let lastDraw = 0;

function artImage(src) {
  if (!stageImages.has(src)) {
    const img = new Image();
    img.src = src;
    stageImages.set(src, img);
  }
  return stageImages.get(src);
}
function warmPose(key) {
  if (!portraits[key]) return;
  artImage(portraits[key].src);
  for (const patch of Object.values(patches[key])) artImage(patch[4]);
}
function pose(actor, mood, gesture) {
  const prefix = players[actor][0];
  const variants = Object.keys(portraits).filter(k => k.startsWith(prefix + '_'));
  let order;
  if (gesture === 'reach' && actor === 'v') {
    order = ['smile', 'calm'];
  } else if (mood === 'warm') {
    order = ['warm', 'smile', 'calm', 'weak'];
  } else if (mood === 'sly') {
    order = ['sly', 'smile', 'calm', 'cold'];
  } else if (mood === 'angry') {
    order = ['angry', 'cold', 'calm', 'weak'];
  } else if (mood === 'shock' || mood === 'fear') {
    order = [mood, 'shock', 'worry', 'cold', 'calm', 'weak'];
  } else if (['guilt', 'sad', 'tired'].includes(mood)) {
    order = [mood, 'sad', 'weak', 'calm', 'cold'];
  } else if (['think', 'ask', 'hesitant'].includes(mood)) {
    order = [mood, 'calm', 'weak', 'cold', 'warm'];
  } else {
    order = ['calm', 'weak', 'warm', 'smile', 'cold'];
  }
  return order.map(v => prefix + '_' + v).find(k => portraits[k]) || variants[0];
}
function stageLabel(actor, id, index) {
  if (id === 'A-02' && actor === 'l' && index < 2) return '胖先生';
  if (id === 'C-06' && actor === 'i' && index === 1) return '栗色裙子的姑娘';
  if (id === 'C-04' && actor === 'e' && index === 3) return '费雷拉';
  if (id === '序·客' && actor === 'v' && index === 0) return '桌对面的人';
  if (id === 'D-02' && actor === 'd') return index < 7 ? '你' : '镜中的老人';
  return players[actor][1];
}
function clearStage() {
  cancelAnimationFrame(stageLoop);
  stageLoop = 0;
  shot = null;
  activePlayers.clear();
  cast.replaceChildren();
}
function cutPerformance() {
  if (!shot) return;
  shot.tempUntil = 0;
  for (const item of activePlayers.values()) {
    item.key = '';
    item.fig.classList.remove('speaks');
  }
}
function performParagraph(state, index, live) {
  const id = state.id;
  const originalId = (id === bookId || id === guestId) ? '序' : id;
  const block = state.page.blocks[index];
  const raw = originalId === '序' ? originalOpening : nodes[id].blocks;
  const pos = raw.findIndex(b => b.text === block.text && b.kind === block.kind);
  const sheet = direction[originalId];
  const cue = sheet?.[pos] || { actors: '', mood: 'calm', gesture: 'rest' };
  if (shot?.state === state && shot.index === index) return;
  const now = performance.now();
  cast.style.setProperty('--warmth', [0, 4, 7, 9, 10].includes(place) ? '.10' : '.025');
  cast.style.setProperty('--illumination', [0, 5, 7].includes(place) ? '.93' : '1.01');
  shot = { state, index, cue, at: now, tempUntil: live && cue.temp ? now + Math.min(6500, Math.max(900, block.text.length * 130)) : 0 };
  for (const [actor, item] of activePlayers) {
    if (cue.actors.includes(actor)) continue;
    activePlayers.delete(actor);
    item.fig.classList.remove('speaks');
    if (live && !opt.reduced) {
      item.fig.classList.add('exits');
      setTimeout(() => item.fig.remove(), 240);
    } else {
      item.fig.remove();
    }
  }
  const figCount = cue.actors.length;
  for (const [slot, actor] of [...cue.actors].entries()) {
    const primary = cue.subject === actor;
    const mood = primary ? cue.mood : 'calm';
    const gesture = primary ? cue.gesture : 'rest';
    const key = pose(actor, mood, gesture);
    warmPose(key);
    let item = activePlayers.get(actor);
    if (!item) {
      const fig = document.createElement('figure');
      const canvas = document.createElement('canvas');
      const caption = document.createElement('figcaption');
      canvas.width = 760;
      canvas.height = 1013;
      fig.append(canvas, caption);
      cast.append(fig);
      const buffer = document.createElement('canvas');
      buffer.width = 760;
      buffer.height = 1013;
      item = { fig, canvas, caption, buffer, work: buffer.getContext('2d'), ctx: canvas.getContext('2d'), seed: actor.charCodeAt(0) * 0.731 };
      activePlayers.set(actor, item);
    }
    Object.assign(item, { pose: key, key: '', mood, gesture, actor });
    item.fig.dataset.actor = actor;
    item.fig.classList.toggle('vision', !!cue.vision && actor !== 't');
    item.caption.textContent = stageLabel(actor, id, index);
    // Keep 2-portrait composition safely framed inside #illustration with no edge clipping
    const xPct = figCount === 1 ? 50 : (figCount === 2 ? (slot === 0 ? 27 : 73) : ((slot + 0.5) * 100 / figCount));
    const spanPct = figCount === 1 ? 72 : Math.min(48, 96 / figCount);
    item.fig.style.setProperty('--x', xPct + '%');
    item.fig.style.setProperty('--span', spanPct + '%');
    item.fig.style.setProperty('--deep', figCount > 2 && slot % 2 === 0 ? '.86' : '1');
  }
  if (sheet?.[pos + 1]) {
    for (const actor of sheet[pos + 1].actors) warmPose(pose(actor, 'calm', 'rest'));
  }
  if (!stageLoop) stageLoop = requestAnimationFrame(stageTick);
}
function patchFrame(ctx, patch, k) {
  if (!k) return;
  const [x, y, w, h, src] = patch;
  const img = artImage(src);
  if (!img.complete || !img.naturalWidth) return;
  ctx.clearRect(x, y, w, h);
  ctx.drawImage(img, w * k, 0, w, h, x, y, w, h);
}
function lipsFor(clip, time) {
  if (!envelopes.has(clip.i)) envelopes.set(clip.i, atob(rhythm[clip.i] || ''));
  const bytes = envelopes.get(clip.i);
  const sample = bytes.charCodeAt(Math.floor(time / 0.03)) || 0;
  const power = sample >> 3;
  const shape = sample & 7;
  if (power < 2) return 0;
  if (power < 5) return 7;
  if (power < 9) return 1;
  if (shape >= 5) return 6;
  if (shape <= 1 && power >= 13) return 5;
  return power > 24 ? 4 : power > 16 ? 3 : 2;
}
function renderActor(item, lip, blink, arm, nod, breathe, turn) {
  const src = artImage(portraits[item.pose].src);
  const a = patches[item.pose];
  const ctx = item.ctx;
  const work = item.work;
  if (!src.complete || !src.naturalWidth) return;
  const key = [item.pose, lip, blink, arm, item.mood].join('/');
  if (item.key !== key) {
    if (Object.values(a).some(p => !artImage(p[4]).complete)) return;
    work.clearRect(0, 0, 760, 1013);
    work.drawImage(src, 0, 0);
    patchFrame(work, a.arm, arm);
    patchFrame(work, a.eye, blink);
    patchFrame(work, a.brow, ({ angry: 2, fear: 1, shock: 1, ask: 3, sly: 3, hesitant: 3 })[item.mood] || 0);
    patchFrame(work, a.lip, lip);
    item.key = key;
  }
  const neck = portraits[item.pose].mouth[1] * 1013 + 72;
  ctx.clearRect(0, 0, 760, 1013);
  function edge(y) {
    const neckWeight = Math.max(0, Math.min(1, (neck + 90 - y) / 110));
    const chest = Math.exp(-((y - neck - 125) ** 2) / 26000);
    return [turn * neckWeight, nod * neckWeight - breathe * chest, chest * breathe * 0.65];
  }
  for (let y = 0; y < 1013; y += 22) {
    const end = Math.min(y + 22, 1013);
    const [x, dy, expand] = edge(y);
    const nextEdge = edge(end);
    ctx.drawImage(item.buffer, 0, y, 760, end - y, x - expand, y + dy, 760 + expand * 2, Math.max(1, end - y + nextEdge[1] - dy + 0.25));
  }
}
function stageTick(now) {
  stageLoop = 0;
  if (!shot || !activePlayers.size) return;
  stageLoop = requestAnimationFrame(stageTick);
  if (now - lastDraw < 34 || document.hidden) return;
  lastDraw = now;
  const hist = viewing >= 0 || shot.index !== reading.unlockedIndex || reading.isReviewing;
  const clip = !hist && part >= 0 && !voice.paused && !modal.open ? queue[part] : null;
  const current = clip ? speakerByClip[clip.i] : '';
  const memory = shot.state.frames?.[shot.index];
  if (current && activePlayers.has(current) && memory) memory.performer = current;
  for (const [actor, item] of activePlayers) {
    const speak = current === actor;
    const tempHighlight = !clip && !hist && shot.cue.temp === actor && now < shot.tempUntil;
    const selected = speak || tempHighlight || (hist && (memory?.performer || shot.cue.spoken) === actor);
    item.fig.classList.toggle('speaks', !!selected);
    const age = (now - shot.at) / 1000;
    const seed = item.seed;
    const slow = actor === 'v' ? 0.65 : actor === 'f' ? 0.78 : 1;
    const phase = (hist || opt.reduced) ? 1.2 : age * slow;
    const beat = (phase + seed) % (3.7 + (seed % 2.6));
    const blink = (hist || opt.reduced) ? 0 : (beat < 0.21 ? Math.round(3 * Math.sin(beat / 0.21 * Math.PI)) : 0);
    const eyes = blink || ({ shock: 4, fear: 4, guilt: 2, sad: 1, tired: 2, think: 6, ask: 7, hesitant: 6, angry: 1 }[item.mood] || 0);
    const lip = (speak && clip) ? lipsFor(clip, voice.currentTime) : 0;
    const gesture = item.gesture;
    const progress = (hist || opt.reduced) ? 1 : Math.min(1, age / 0.55);
    const arm = gesture === 'reach' ? Math.round(5 * progress) : (gesture === 'strike' ? Math.round(5 * Math.sin(Math.min(1, age / 0.68) * Math.PI)) : 0);
    const nod = ({ bow: 8, lift: -6, sigh: 4 }[gesture] || (['sad', 'guilt', 'tired'].includes(item.mood) ? 4 : 0)) * progress;
    const turn = gesture === 'turn' ? 9 * progress : (gesture === 'shake' ? 6 * Math.sin(phase * 11) * Math.max(0, 1 - age / 1.25) : (item.mood === 'ask' ? 2 : 0));
    const breath = (hist || opt.reduced) ? 0 : Math.sin(phase * (1.3 + seed % 1) + seed) * (actor === 'f' ? 1.9 : 1.1) + (current && !speak ? 0.8 : 0);
    renderActor(item, lip, eyes, arm, nod, breath, turn);
  }
}

// ---------- Story Initialization ----------
const opening = nodes[story.start];
const originalOpening = opening.blocks;
const questions = originalOpening.findIndex(b => b.text === '书页上的那一问');
const visitor = originalOpening.findIndex(b => b.text === '青衣人');
const bookId = '序·书';
const guestId = '序·客';
const turn = to => [{ label: '', text: '继续', to }];
nodes[guestId] = { ...opening, id: guestId, title: '青衣人', blocks: originalOpening.slice(visitor + 1) };
nodes[bookId] = { ...opening, id: bookId, title: '书上的那一问', blocks: originalOpening.slice(questions + 1, visitor), choices: turn(guestId) };
opening.blocks = originalOpening.slice(0, questions);
opening.choices = turn(bookId);

const ends = Object.values(nodes).filter(node => node.type !== 'gate' && !node.choices.length);
const endingRoute = Object.fromEntries(ends.map(node => [node.id, node.route]));
endingRoute['结局五'] = 'C';
const album = read('album') || {};
let journal = [], viewing = -1, bookmark = null, restoring = false, picked = -1;
const albumVoice = new Audio();
let galleryRoute = 'A', dialogSection = '', guideStart = false, notificationTimer;

const pictureOrder = ['结局甲-1', '结局甲-2', '结局甲-3', '结局甲-4', '结局甲-5', '结局甲-6', '结局甲-7', '结局 1', '结局 2', '结局 3', '结局 4', '结局 5', '结局 6', '结局7', '结局一', '结局二', '结局三', '结局四', '尾声', '结局六', '结局七', '结局八', '结局D-1', '结局D-2', '结局D-3', '结局D-4', '结局D-5', '结局D-6', '结局D-7', '结局D-8', '结局E-1', '结局E-2', '结局E-3', '结局E-4', '结局E-5', '结局E-6', '结局E-7'];
ends.sort((a, b) => pictureOrder.indexOf(a.id) - pictureOrder.indexOf(b.id));
function vignette(id) {
  const k = pictureOrder.indexOf(id);
  return '<div class="etching" style="background-position:' + (k % 5 * 25) + '% ' + (Math.floor(k / 5) * 100 / 7) + '%"></div>';
}
function cleanEndingTitle(title) {
  return String(title || '').replace(/[。.]$/, '');
}
function announce(message) {
  const toast = el('notice');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(notificationTimer);
  notificationTimer = setTimeout(() => { toast.hidden = true; }, 2600);
}

// Manuscript-styled in-page confirm / alert dialog (replaces native alert/confirm)
const promptDialog = el('promptDialog');
function openPrompt({ title, message, confirmLabel = '确定', cancelLabel = '取消', danger = false, onConfirm = null }) {
  el('promptTitle').textContent = title;
  el('promptBody').textContent = message;
  const actions = el('promptActions');
  actions.replaceChildren();
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.textContent = confirmLabel;
  if (danger) ok.className = 'prompt-danger';
  ok.onclick = () => { promptDialog.close(); if (onConfirm) onConfirm(); };
  actions.append(ok);
  if (cancelLabel) {
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = cancelLabel;
    cancel.onclick = () => promptDialog.close();
    actions.append(cancel);
  }
  if (!promptDialog.open) promptDialog.showModal();
  ok.focus({ preventScroll: true });
}
function askConfirm(title, message, onConfirm, confirmLabel = '确定', danger = false) {
  openPrompt({ title, message, confirmLabel, cancelLabel: '取消', danger, onConfirm });
}
function askAlert(title, message) {
  openPrompt({ title, message, confirmLabel: '知道了', cancelLabel: '', danger: false, onConfirm: null });
}

// Web Audio SFX with proper AudioContext.resume() protection
let soundContext = null;
function getSoundContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  soundContext ||= new AC();
  if (soundContext.state === 'suspended') soundContext.resume().catch(() => {});
  return soundContext;
}
function paperSound(reward = false) {
  if (opt.mute || !opt.fx) return;
  if (AUDIO_CONFIG.sfx?.page_turn?.length) {
    playSfxById('page_turn', 0.52, { rateJitter: 0.04 });
    if (reward) playSfxById('bell_tap', 0.5);
    return;
  }
  try {
    const c = getSoundContext();
    if (!c) return;
    const t = c.currentTime;
    const d = 0.27;
    const buffer = c.createBuffer(1, Math.floor(c.sampleRate * d), c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const x = i / data.length;
      data[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * x) ** 2 * (0.45 + 0.55 * Math.cos(x * 18) ** 2);
    }
    const noise = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    noise.buffer = buffer;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3200, t);
    filter.frequency.exponentialRampToValueAtTime(900, t + d);
    gain.gain.value = opt.fx * 0.00095;
    noise.connect(filter).connect(gain).connect(c.destination);
    noise.start(t);
    if (reward) playSfxById('bell_tap', 0.5);
  } catch {}
}

let endingTimer = 0, endingOwner = null;
function cancelEnding() { clearTimeout(endingTimer); endingTimer = 0; }
function readyForEnding() {
  return r && r.page.end && p === r.page.blocks.length - 1 && viewing < 0 && !reading.isReviewing && !reading.isAnimating && !modal.open && part < 0 && !gesture && !wheelMode && !document.hidden;
}
function buildEndingSections(state) {
  const prev = journal.at(-2);
  if (state.id === '结局 1' && prev) {
    return [{ id: prev.id, title: prev.page.title, blocks: prev.page.blocks.filter(b => b.kind !== 'prompt') }];
  }
  const sections = [{ id: state.id, title: state.page.title, blocks: state.page.blocks }];
  if (prev && state.id === '尾声') {
    sections.unshift({ id: prev.id, title: prev.page.title, blocks: prev.page.blocks.filter(b => b.kind !== 'prompt') });
  }
  return sections;
}
function normalizeEndingSections(rawSections) {
  if (!Array.isArray(rawSections)) return [];
  const filtered = rawSections.filter(sec => {
    const isStop = sec && (sec.id === '结局 1' || nodes[sec.id]?.type === 'stop');
    const blocks = Array.isArray(sec?.blocks) ? sec.blocks : [];
    const isPlaceholder = blocks.length === 0 || (blocks.length === 1 && blocks[0].kind === 'heading' && blocks[0].text === '终');
    return !(isStop && isPlaceholder);
  });
  return filtered.length ? filtered : rawSections;
}
function recordEnding() {
  if (!readyForEnding() || endingOwner === r || endingTimer) return;
  const owner = r;
  endingTimer = setTimeout(() => {
    endingTimer = 0;
    if (owner !== r || !readyForEnding()) return;
    endingOwner = r;
    r.completed = true;
    const prev = journal.at(-2);
    const rawTitle = (r.id === '尾声' && prev?.id === '结局五') ? prev.page.title : r.page.title;
    const title = cleanEndingTitle(rawTitle);
    const sections = buildEndingSections(r);
    const tone = AUDIO_CONFIG.endingTone[r.id] || 'warm';
    const isFirst = !album[r.id];
    el('earnedTitle').textContent = '《' + title + '》';
    el('earned').dataset.tone = tone === 'somber' ? 'somber' : 'quiet';
    el('earned').showModal();
    stopAmbience();
    bgmStop(1.0);
    if (isFirst) {
      playSfxById('ui_unlock', 0.60);
      setTimeout(() => { if (owner === r && el('earned').open) endingChord(tone); }, 220);
    } else {
      endingChord(tone);
    }
    if (isFirst) {
      album[r.id] = { time: Date.now(), sections };
      save('album', album);
    }
    chapter.textContent = title;
  }, 1000);
}
function endingChord(tone) {
  if (opt.mute || !opt.music) return;
  stopSting();
  const stingUrl = AUDIO_CONFIG.endingSting?.[tone];
  if (stingUrl) {
    try {
      const a = new Audio(stingUrl);
      a.volume = Math.min(1, opt.music / 100 * 1.1);
      activeSting = a;
      a.onended = a.onerror = () => { if (activeSting === a) activeSting = null; };
      a.play().catch(() => {});
      return;
    } catch {}
  }
  try {
    const c = getSoundContext();
    if (!c) return;
    const t = c.currentTime;
    const notes = tone === 'somber'
      ? [146.83, 174.61, 220.00]
      : (tone === 'hollow' ? [164.81, 246.94, 329.63] : [196.00, 246.94, 293.66]);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    filter.connect(c.destination);
    for (const [i, f] of notes.entries()) {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.frequency.value = f;
      osc.type = 'triangle';
      g.gain.setValueAtTime(0.0001, t + i * 0.22);
      g.gain.linearRampToValueAtTime(opt.music * 0.0014, t + i * 0.22 + 0.16);
      g.gain.exponentialRampToValueAtTime(0.00001, t + 2.8);
      osc.connect(g).connect(filter);
      osc.start(t + i * 0.22);
      osc.stop(t + 2.9);
    }
    paperSound();
  } catch {}
}
function endingAction(action) {
  el('earned').close();
  if (action === 'detail') {
    if (!album[r.id]) {
      album[r.id] = { time: Date.now(), sections: buildEndingSections(r) };
      save('album', album);
    }
    endingPage(r.id);
    return;
  }
  if (action === 'gallery') { gallery(nodes[r.id].route); return; }
  if (action === 'journey') { arrowNode(-1); return; }
  if (action === 'save') { slots(); return; }
  menu();
}
function safeTitle(state) {
  return (endingRoute[state.id] || state.id === 'B-04B') && endingOwner !== state ? '终章' : cleanEndingTitle(state.page.title);
}
function normalizeSave(s) {
  if (!s || s.edition === 2) return s;
  const offset = s.p >= visitor ? visitor : (s.p >= questions ? questions : 0);
  const count = s.path.length ? 2 : (offset === visitor ? 2 : (offset === questions ? 1 : 0));
  const local = i => (s.path.length || !offset) ? i : Math.max(0, i - offset - 1);
  return {
    ...s,
    edition: 2,
    path: [...Array(count).fill(0), ...s.path],
    p: local(s.p),
    focus: local(s.focus ?? s.p),
    scrolls: s.path.length ? s.scrolls : s.scrolls?.slice(offset ? offset + 1 : 0),
    historyNode: undefined
  };
}
function stopAlbumAudio() {
  albumVoice.onended = null;
  albumVoice.pause();
}

// ---------- Gallery ----------
function gallery(route = galleryRoute) {
  galleryRoute = route;
  if (AUDIO_CONFIG.archive && track !== AUDIO_CONFIG.archive) {
    if (!prevBgmBeforeArchive) prevBgmBeforeArchive = track || (!r ? AUDIO_CONFIG.home : '');
    bgmSetTrack(AUDIO_CONFIG.archive, 0);
  }
  const group = ends.filter(e => e.route === route);
  show('结局图鉴', '<p class="collectionCount">已收录 ' + ends.filter(e => album[e.id]).length + ' / ' + ends.length + '</p><div class="routes"></div><div class="leaves"></div><button type="button" id="clearAlbum">清空结局图鉴</button>');
  dialogSection = 'gallery';
  for (const key of 'ABCDE') {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = ends.some(e => e.route === key && album[e.id]) ? story.routes[key] + '线' : '？？？';
    button.textContent += '　' + ends.filter(e => e.route === key && album[e.id]).length + ' / ' + ends.filter(e => e.route === key).length;
    button.setAttribute('aria-pressed', String(key === route));
    button.onclick = () => gallery(key);
    panel.querySelector('.routes').append(button);
  }
  for (const item of group) {
    const entry = album[item.id];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'leaf';
    if (entry) {
      const title = cleanEndingTitle(entry.sections[0].id === '结局五' ? entry.sections[0].title : item.title);
      button.innerHTML = vignette(item.id) + '<b>' + title + '</b><small>' + story.routes[route] + ' · ' + new Date(entry.time).toLocaleDateString() + '</small>';
      button.onclick = () => endingPage(item.id);
    } else {
      button.disabled = true;
      button.innerHTML = '<i class="lock"></i><b>尚未解锁</b>';
    }
    panel.querySelector('.leaves').append(button);
  }
  el('clearAlbum').onclick = () => {
    askConfirm('清空结局图鉴', '确定清空所有已收录的结局？此操作无法撤销。', () => {
      for (const k of Object.keys(album)) delete album[k];
      save('album', album);
      gallery(route);
    }, '确认清空', true);
  };
}
function endingPage(id) {
  const entry = album[id];
  if (!entry) return;
  const sections = normalizeEndingSections(entry.sections);
  const pageTitle = cleanEndingTitle(sections[0]?.id === '结局五' ? sections[0].title : nodes[id].title);
  show(pageTitle, vignette(id) + '<small>' + story.routes[nodes[id].route] + ' · 首次收录于 ' + new Date(entry.time).toLocaleString() + '</small><div id="endingText"></div><div id="leafActions"></div>');
  dialogSection = 'detail';
  const voices = [];
  for (const section of sections) {
    const sectionTitle = cleanEndingTitle(section.title);
    if (sections.length > 1 && sectionTitle && sectionTitle !== pageTitle) {
      const h = document.createElement('h3');
      h.textContent = sectionTitle;
      el('endingText').append(h);
    }
    for (const block of (section.blocks || [])) {
      const line = document.createElement('p');
      line.textContent = block.text;
      el('endingText').append(line);
      voices.push(...clips.filter(c => c.id === section.id && c.t === block.text));
    }
  }
  function action(text, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.onclick = fn;
    el('leafActions').append(b);
    return b;
  }
  if (voices.length) {
    const b = action('重播结局对白', () => {
      if (!albumVoice.paused) {
        stopAlbumAudio();
        b.textContent = '重播结局对白';
        return;
      }
      let i = 0;
      function playClip() {
        if (!voices[i]) { b.textContent = '重播结局对白'; return; }
        const clip = voices[i++];
        albumVoice.src = asset('assets/audio/voices/' + voiceFile[clip.i] + '.mp3');
        albumVoice.volume = (opt.mute || opt.voiceMute) ? 0 : opt.voice / 100 * voiceGain[clip.i];
        albumVoice.defaultPlaybackRate = albumVoice.playbackRate = opt.voiceRate || 1.0;
        albumVoice.preservesPitch = true;
        albumVoice.onended = playClip;
        albumVoice.play().catch(() => {});
        b.textContent = '停止配音';
      }
      playClip();
    });
  }
  action('名著原文', () => {
    books(false, nodes[id].route);
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = '返回结局';
    b.onclick = () => endingPage(id);
    panel.append(b);
  });
  action('返回图鉴', () => gallery(nodes[id].route));
}

// ---------- Guide Modal (with Touch Guidance & Clean Hit Targets) ----------
function guide(begin = false) {
  if (begin && read('skipGuide')) { start([]); return; }
  guideStart = begin;
  show(
    '阅读与操作',
    '<p>在翻开这本书以前，请记住这几种翻阅它的方式。</p>'
    + '<p class="touch-tip">触屏操作：轻点画面或正文继续，上下滑动回看，轻点选项抉择</p>'
    + '<dl class="keys">'
    + [
      ['Enter / 空格', '阅读下一段'],
      ['←　→', '翻阅故事章节'],
      ['↑　↓', '回看文字或切换选项'],
      ['1 2 3 4', '直接选择对应选项'],
      ['A B C D', '直接选择对应选项'],
      ['Enter', '确认当前选中的选项'],
      ['鼠标滚轮', '上下翻阅已出现的文字'],
      ['鼠标点击', '继续阅读或选择选项'],
      ['Esc', '关闭当前窗口'],
      ['连续按下 Enter', '快速推进剧情']
    ].map(([k, v]) => '<dt><kbd>' + k + '</kbd></dt><dd>' + v + '</dd>').join('')
    + '</dl>'
    + '<div class="skip-wrap"><label class="skip"><input type="checkbox" id="skipGuide"><span>下次不再显示</span></label></div>'
    + '<button type="button" id="openBook">' + (begin ? '〔 开始阅读 〕' : '〔 返回设置 〕') + '</button>'
  );
  dialogSection = 'guide';
  el('skipGuide').checked = !!read('skipGuide');
  el('skipGuide').onchange = e => save('skipGuide', e.target.checked);
  el('openBook').onclick = () => { if (begin) start([]); else settings(); };
}

// ---------- Decision & Wheel Reader ----------
const reading = {
  unlockedIndex: -1,
  focusedIndex: -1,
  speakingIndex: -1,
  isReviewing: false,
  isAnimating: false,
  readingHistory: []
};
const wheel = el('readingWheel');
const layers = el('readingLayers');
const scrollCue = el('scrollCue');
const previous = el('previous');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function syncScrollCue() {
  if (!scrollCue) return;
  const decisionOpen = !el('decision').hidden;
  const moving = !!motion || gesture?.mode === 'history' || wheelMode === 'history';
  const remainingBelow = para ? (para.scrollHeight - para.clientHeight - para.scrollTop) : 0;
  const show = !!r && !game.hidden && !decisionOpen && !moving && remainingBelow > 4;
  scrollCue.hidden = !show;
  if (show) {
    const half = Math.round(para.offsetHeight / 2);
    scrollCue.style.setProperty('--para-half', half + 'px');
  }
}

function displayDecision() {
  const unit = el('decision');
  const last = rows.at(-1);
  const available = options.children.length && last && !reading.isReviewing && !(motion && motion !== 'unlock' && goal !== reading.unlockedIndex);
  unit.hidden = !available;
  wheel.classList.toggle('decision-open', !!available);
  syncScrollCue();
  if (!available) return;
  last.element.style.visibility = 'hidden';
  const t = motion === 'unlock' ? arrival : 1;
  unit.style.transform = 'translateY(calc(-50% + ' + ((1 - t) * height * 0.52) + 'px))';
  unit.style.opacity = t;
}
function interruptTurn(preserve = false) {
  if (!reading.isAnimating) return;
  const lastPosition = position;
  const lastMotion = motion;
  cancelAnimationFrame(frame);
  settle(goal);
  if (preserve && lastMotion === 'unlock' && lastPosition >= 0) position = clamp(lastPosition, 0, centers.at(-1));
}
function pageEffect(direction) {
  const paper = document.querySelector('#game article');
  paper.getAnimations().forEach(a => a.cancel());
  if (!opt.reduced && !reducedMotion.matches) {
    paper.animate(
      [{ transform: 'perspective(900px) rotateY(' + direction * 8 + 'deg)', filter: 'brightness(.88)' }, { transform: 'none', filter: 'brightness(1)' }],
      { duration: 340, easing: 'ease-out' }
    );
  }
  paperSound();
}
function arrowNode(direction) {
  cancelEnding();
  if (!r || modal.open) return;
  const idx = viewing >= 0 ? viewing : journal.length - 1;
  const target = idx + direction;
  if (target < 0 || target >= journal.length) return;
  interruptTurn();
  if (viewing < 0) {
    bookmark = snapshot();
    bookmark.part = -1;
  } else {
    storeScroll();
    r.cursor = { focus: reading.focusedIndex, scrolls: reading.readingHistory.map(b => b.scroll) };
  }
  const saved = bookmark;
  if (target === journal.length - 1) {
    viewing = -1;
    bookmark = null;
    restoring = true;
    start(saved.path, saved.p, saved);
    restoring = false;
  } else {
    viewing = target;
    resetGestures();
    stopVoice();
    stopAmbience();
    const state = journal[target];
    r = state;
    p = state.page.blocks.length - 1;
    reading.readingHistory = state.page.blocks.map(b => makeEntry(b, state.id));
    reading.unlockedIndex = p;
    reading.focusedIndex = p;
    reading.isReviewing = false;
    for (const [i, entry] of reading.readingHistory.entries()) entry.scroll = r.cursor?.scrolls?.[i] || 0;
    preparePage();
    mountReader(clamp(r.cursor?.focus ?? p, 0, p));
    historyArt();
  }
  pageEffect(direction);
}
function historyArt() {
  if (!r) return;
  const i = reading.focusedIndex;
  if (i >= 0 && i <= p) renderFrame(i, false);
}
function advance() {
  if (!r || modal.open) return;
  if (viewing >= 0) { arrowNode(journal.length - 1 - viewing); return; }
  interruptTurn(true);
  forward();
}

let armed = false;
function markChoice() {
  Array.from(options.children).forEach((b, i) => b.classList.toggle('marked', i === picked));
}
function keyboard(e) {
  if (el('earned').open) return;
  if (promptDialog.open) {
    if (e.key === 'Escape') { e.preventDefault(); promptDialog.close(); }
    return;
  }
  if (modal.open) {
    if (e.key === 'Escape') { e.preventDefault(); modal.close(); return; }
    if (dialogSection === 'guide' && e.key === 'Enter' && !e.repeat && e.target.tagName !== 'INPUT') {
      e.preventDefault();
      el('openBook').click();
    }
    return;
  }
  if (!r || e.ctrlKey || e.metaKey || e.altKey) return;
  const keys = ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape', '1', '2', '3', '4', 'a', 'b', 'c', 'd', 'A', 'B', 'C', 'D'];
  if (!keys.includes(e.key)) return;
  if (e.repeat) { e.preventDefault(); return; }
  if (e.key === 'Enter' && document.activeElement.matches('nav button:focus-visible,footer button:focus-visible') && document.activeElement !== next) return;
  e.preventDefault();
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { arrowNode(e.key === 'ArrowLeft' ? -1 : 1); return; }
  if (e.key === 'Escape') {
    if (viewing >= 0) arrowNode(journal.length - 1 - viewing);
    else askConfirm('返回首页', '当前进度已自动保存，是否返回首页？', () => menu(), '返回首页');
    return;
  }
  const choice = options.children.length && !reading.isReviewing && viewing < 0;
  if (choice) {
    interruptTurn();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const buttons = Array.from(options.children);
      const nextPicked = picked < 0 ? (e.key === 'ArrowUp' ? buttons.length - 1 : 0) : (picked + (e.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
      if (nextPicked !== picked) {
        picked = nextPicked;
        playSfxById('ui_hover', 0.28);
      }
      armed = true;
      markChoice();
      buttons[picked].focus();
    } else if (/^[1-4a-d]$/i.test(e.key)) {
      const i = /^[1-4]$/.test(e.key) ? Number(e.key) - 1 : e.key.toLowerCase().charCodeAt(0) - 97;
      options.children[i]?.click();
    } else if (e.key === 'Enter' && armed && picked >= 0) {
      options.children[picked]?.click();
    }
    return;
  }
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    interruptTurn();
    const index = clamp(reading.focusedIndex + (e.key === 'ArrowUp' ? -1 : 1), 0, reading.unlockedIndex);
    if (index !== reading.focusedIndex) {
      manualUntil = Date.now() + 3000;
      animateTo(index, 'snap');
    }
  } else if (e.key === 'Enter' || e.key === ' ') {
    advance();
  }
}

function isBranchPoint(state, choiceIndex) {
  const node = nodes[state.id];
  return state.page.choices.length > 1 || node.choices.length > 1 || !!node.choices[choiceIndex]?.rewind;
}
function makeEntry(block, nodeId) {
  return { block, clips: clips.filter(clip => clip.id === ([bookId, guestId].includes(nodeId) ? story.start : nodeId) && clip.t === block.text), scroll: 0 };
}

let para = document.createElement('div');
let position = 0, height = 0, spacing = 0, rows = [], centers = [], goal = 0;
let frame = 0, manualUntil = 0, gesture, wheelMode, wheelTimeout;
let motion = '', outgoing = [], anchor = 0, arrival = 1;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function edgeInk(node) {
  const remaining = node.scrollHeight - node.clientHeight;
  node.toggleAttribute('data-overflow', remaining > 1);
  if (remaining < 2) {
    if (node === para) syncScrollCue();
    return;
  }
  node.style.setProperty('--top-ink', Math.max(0, 1 - node.scrollTop / 16));
  node.style.setProperty('--bottom-ink', Math.max(0, 1 - (remaining - node.scrollTop) / 16));
  if (node === para) syncScrollCue();
}
function buildRow(entry) {
  const element = document.createElement('div');
  element.className = 'arc-line';
  element.addEventListener('scroll', () => edgeInk(element), { passive: true });
  fillParagraph(element, entry);
  entry.element = element;
  return element;
}
function size() {
  document.documentElement.style.setProperty('--alpha', String(opt.alpha / 100));
  document.body.style.setProperty('--alpha', String(opt.alpha / 100));
  document.body.style.setProperty('--reader-font', opt.font + 'px');
  document.body.classList.toggle('still', !!opt.reduced);
  document.body.style.setProperty('--leading', opt.line);
  document.body.style.setProperty('--tracking', opt.spacing + 'em');
  wheel.style.fontSize = opt.font + 'px';
  wheel.style.lineHeight = opt.line;
  volumes();
  if (typeof syncDustLoop === 'function') syncDustLoop();
  if (r && rows.length) measure();
}
function measure() {
  height = wheel.clientHeight;
  if (!height || !rows.length) return;
  const line = parseFloat(getComputedStyle(wheel).lineHeight);
  spacing = clamp(line * 0.62, 12, 32);
  const oldIndex = nearest(position);
  const before = centers[oldIndex] ?? 0;
  const limit = Math.max(1, Math.floor(height * 0.7 / line));
  const maxHeight = Math.min(height * 0.74, Math.ceil(line * limit));
  for (const row of rows) {
    const isQuestion = options.childElementCount > 0 && row === rows.at(-1);
    const cap = isQuestion ? Math.min(maxHeight, Math.max(line, height * 0.44)) : maxHeight;
    row.element.style.maxHeight = cap + 'px';
  }
  centers = [];
  let previousHeight = 0;
  for (const [i, row] of rows.entries()) {
    row.h = (row === rows.at(-1) && options.children.length && viewing < 0) ? Math.max(row.element.offsetHeight, el('decision').offsetHeight) : row.element.offsetHeight;
    centers[i] = i ? centers[i - 1] + (previousHeight + row.h) / 2 + spacing : 0;
    previousHeight = row.h;
  }
  for (const row of rows) {
    row.element.scrollTop = row.scroll;
    row.scroll = row.element.scrollTop;
    edgeInk(row.element);
  }
  if (motion || gesture || wheelMode) position += (centers[oldIndex] ?? 0) - before;
  else position = centers[anchor] ?? 0;
  paint();
}
function nearest(pixel) {
  let best = 0;
  for (let i = 1; i < centers.length; i++) {
    if (Math.abs(centers[i] - pixel) < Math.abs(centers[best] - pixel)) best = i;
  }
  return best;
}
function scaleAt(distance) {
  return 1 - 0.4 * Math.min(1, Math.abs(distance) / Math.max(1, height / 2));
}
function separation(i, j, base, direction) {
  const edge = rows[i].h * scaleAt(base) / 2;
  const gap = spacing;
  let distance = edge + gap + rows[j].h / 2;
  for (let k = 0; k < 5; k++) distance = edge + gap + rows[j].h * scaleAt(base + direction * distance) / 2;
  return distance;
}
function paint() {
  if (!rows.length || !height) return;
  const radius = height / 2;
  const offsets = [];
  let a = 0;
  while (a + 1 < rows.length && centers[a + 1] <= position) a++;
  offsets[a] = 0;
  if (a + 1 < rows.length) {
    const b = a + 1;
    const fraction = clamp((position - centers[a]) / (centers[b] - centers[a]), 0, 1);
    let distance = centers[b] - centers[a];
    for (let k = 0; k < 6; k++) {
      distance = spacing + (rows[a].h * scaleAt(distance * fraction) + rows[b].h * scaleAt(distance * (1 - fraction))) / 2;
    }
    offsets[a] = -fraction * distance;
    offsets[b] = (1 - fraction) * distance;
  }
  for (let i = a - 1; i >= 0; i--) offsets[i] = offsets[i + 1] - separation(i + 1, i, offsets[i + 1], -1);
  for (let i = a + 2; i < rows.length; i++) offsets[i] = offsets[i - 1] + separation(i - 1, i, offsets[i - 1], 1);
  if (!outgoing.length && (motion === 'snap' || motion === 'return' || gesture?.mode === 'history' || wheelMode === 'history')) {
    let closest = 0;
    for (let index = 1; index < offsets.length; index++) {
      if (Math.abs(offsets[index]) < Math.abs(offsets[closest])) closest = index;
    }
    if (closest !== reading.focusedIndex) {
      focusAt(closest);
      historyArt();
    }
  }
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const node = row.element;
    const incoming = i === rows.length - 1 && motion === 'unlock';
    const y = offsets[i] + (incoming ? (1 - arrival) * (radius + row.h * 0.3) : 0);
    const d = Math.abs(y);
    const progress = Math.min(1, d / radius);
    const scale = scaleAt(y);
    const excess = Math.max(0, d - radius);
    const opacity = (0.09 + 0.91 * Math.pow(1 - progress, 1.65)) * Math.max(0, 1 - excess / Math.max(1, row.h * 0.3));
    const dim = 1 - progress * 0.17;
    const rgb = [44, 27, 16].map((v, k) => v + progress * ([128, 106, 81][k] - v));
    node.style.transform = 'translate3d(0,calc(-50% + ' + y + 'px),0) scale(' + scale + ')';
    node.style.opacity = opacity * (incoming ? Math.min(1, arrival * (0.8 + 0.25 * opt.reveal)) : 1);
    node.style.color = 'rgb(' + rgb.map(channel => Math.round(channel * dim)).join(',') + ')';
    node.style.visibility = opacity <= 0 ? 'hidden' : 'visible';
  }
  displayDecision();
}
function refreshControls() {
  const moving = reading.isAnimating || !!gesture?.mode || !!wheelMode;
  const live = !reading.isReviewing && !moving;
  const choices = options.childElementCount > 0;
  options.inert = !live;
  options.classList.toggle('choice-hidden', !live);
  options.classList.toggle('choices-visible', live && choices);
  previous.disabled = reading.focusedIndex === 0 || moving;
  speech.hidden = viewing >= 0 || reading.isReviewing || !queue.length;
  speech.inert = !live;
  next.hidden = viewing < 0 && choices && !reading.isReviewing;
  next.disabled = !!gesture?.mode || !!wheelMode;
  const ending = p === r.page.blocks.length - 1 && r.page.end;
  next.textContent = viewing >= 0 ? '返回当前进度 ›' : (reading.isReviewing ? '返回最新段落 ›' : (ending ? (endingOwner === r ? '查看结局' : '读至篇末') : '继续 ›'));
}
function storeScroll() {
  for (const entry of reading.readingHistory) {
    if (entry.element) entry.scroll = entry.element.scrollTop;
  }
}
function focusAt(index) {
  reading.focusedIndex = index;
  reading.isReviewing = index < reading.unlockedIndex;
  para.removeAttribute('id');
  para = reading.readingHistory[index].element;
  para.id = 'para';
  anchor = outgoing.length + index;
  for (const row of rows) row.element.setAttribute('aria-hidden', String(row.element !== para));
  syncScrollCue();
}
function settle(index) {
  if (outgoing.length) {
    for (const row of outgoing) row.element.remove();
    rows = reading.readingHistory.slice();
    const shift = centers[outgoing.length];
    centers = centers.slice(outgoing.length).map(y => y - shift);
    outgoing = [];
  }
  motion = '';
  reading.isAnimating = false;
  focusAt(index);
  position = centers[anchor];
  paint();
  refreshControls();
  historyArt();
  displayDecision();
  followVoice();
  syncScrollCue();
  recordEnding();
  autosave();
}
function mountReader(focus) {
  rows = reading.readingHistory.slice();
  layers.replaceChildren(...rows.map(buildRow));
  focusAt(focus);
  size();
  settle(focus);
}
function animateTo(index, kind = 'return') {
  cancelAnimationFrame(frame);
  const target = outgoing.length + index;
  const start = position;
  const startTime = performance.now();
  const duration = (kind === 'snap' ? 310 : 610) * (1.55 - 0.18 * opt.roll);
  goal = index;
  motion = kind;
  reading.isAnimating = true;
  refreshControls();
  if (opt.reduced || reducedMotion.matches || Math.abs(centers[target] - start) < 0.15) {
    settle(index);
    return;
  }
  function update(now) {
    const t = clamp((now - startTime) / duration, 0, 1);
    const eased = 1 - Math.pow(1 - t, 3.7);
    position = start + (centers[target] - start) * eased;
    arrival = eased;
    paint();
    if (t < 1) frame = requestAnimationFrame(update);
    else settle(index);
  }
  update(startTime);
}
function resetGestures() {
  cancelAnimationFrame(frame);
  clearTimeout(wheelTimeout);
  gesture = wheelMode = undefined;
  reading.isAnimating = false;
  manualUntil = 0;
  motion = '';
  rows = [];
  centers = [];
  outgoing = [];
  anchor = position = 0;
  layers.replaceChildren();
  wheel.classList.remove('decision-open');
  syncScrollCue();
}
function beginGesture(delta) {
  manualUntil = Date.now() + 3000;
  para.scrollTo({ top: para.scrollTop, behavior: 'instant' });
  const inside = delta > 0 ? para.scrollTop + para.clientHeight < para.scrollHeight - 1 : para.scrollTop > 1;
  return inside ? 'paragraph' : 'history';
}
function moveReading(delta, mode) {
  manualUntil = Date.now() + 3000;
  if (mode === 'paragraph') { para.scrollTop += delta; return; }
  position = clamp(position + delta, 0, centers.at(-1));
  paint();
  refreshControls();
}
function finishGesture(mode) {
  manualUntil = Date.now() + 3000;
  if (mode === 'history') animateTo(nearest(position), 'snap');
  else { refreshControls(); autosave(); }
}
function canDrag() {
  if (motion === 'unlock') return false;
  if (reading.isAnimating) {
    cancelAnimationFrame(frame);
    motion = '';
    reading.isAnimating = false;
    focusAt(nearest(position));
    historyArt();
  }
  return true;
}
el('readingBody').addEventListener('wheel', event => {
  if (!r || modal.open || event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  const decision = el('decision');
  if (decision.contains(event.target) && decision.scrollHeight > decision.clientHeight + 1) {
    if ((event.deltaY < 0 && decision.scrollTop > 1) || (event.deltaY > 0 && decision.scrollTop + decision.clientHeight < decision.scrollHeight - 1)) return;
  }
  event.preventDefault();
  if (gesture || !canDrag()) return;
  const unit = event.deltaMode === 1 ? parseFloat(getComputedStyle(wheel).lineHeight) : (event.deltaMode === 2 ? height : 1);
  const delta = event.deltaY * unit;
  if (!wheelMode) wheelMode = beginGesture(delta);
  moveReading(delta, wheelMode);
  clearTimeout(wheelTimeout);
  wheelTimeout = setTimeout(() => {
    const mode = wheelMode;
    wheelMode = undefined;
    finishGesture(mode);
  }, 145);
}, { passive: false });
wheel.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0 || modal.open || wheelMode || !canDrag()) return;
  manualUntil = Date.now() + 3000;
  gesture = { id: event.pointerId, last: event.clientY };
  wheel.setPointerCapture(event.pointerId);
});
wheel.addEventListener('pointermove', event => {
  if (gesture?.id !== event.pointerId) return;
  const delta = gesture.last - event.clientY;
  if (!gesture.mode) {
    if (Math.abs(delta) < 5) return;
    gesture.mode = beginGesture(delta);
  }
  gesture.last = event.clientY;
  moveReading(delta, gesture.mode);
});
function releasePointer(event) {
  if (gesture?.id !== event.pointerId) return;
  const mode = gesture.mode;
  gesture = undefined;
  if (mode) finishGesture(mode);
  else if (event.type === 'pointerup') forward();
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) wheel.addEventListener(name, releasePointer);
if (scrollCue) {
  scrollCue.addEventListener('click', event => {
    event.stopPropagation();
    if (!para) return;
    manualUntil = Date.now() + 3000;
    const line = parseFloat(getComputedStyle(wheel).lineHeight) || 36;
    const step = Math.max(line * 2.5, para.clientHeight * 0.65);
    para.scrollBy({ top: step, behavior: (opt.reduced || reducedMotion.matches) ? 'instant' : 'smooth' });
  });
}

function back() {
  previous.blur();
  if (busy() || !reading.focusedIndex) return;
  storeScroll();
  manualUntil = Date.now() + 3000;
  animateTo(reading.focusedIndex - 1);
}
new ResizeObserver(() => {
  if (r && rows.length && wheel.clientHeight) measure();
}).observe(wheel);

// ---------- Web Audio 3-Stage BGM Mixer + Dual-Audio Fallback ----------
let path = [], p = 0, r, expanded = false, queue = [], track = '', part = -1, paused = false, place = -1;
let voiceFrame = 0, lockUntil = 0;
const voice = new Audio();
const activeAmbience = new Set();
let activeSting = null;
let prevBgmBeforeArchive = '';
function stopAmbience() {
  for (const a of activeAmbience) {
    try { a.pause(); } catch {}
  }
  activeAmbience.clear();
}
function stopSting() {
  if (activeSting) {
    try { activeSting.pause(); } catch {}
    activeSting = null;
  }
}

const bgmBuffers = new Map();
const bgmMixer = {
  master: null,
  duck: null,
  source: null,
  fade: null,
  url: '',
  startedAt: 0,
  startOffset: 0,
  token: 0,
  usingFallback: false,
  pair: [new Audio(), new Audio()],
  activeIdx: 0,
  fadeTimer: 0
};
bgmMixer.pair[0].loop = true;
bgmMixer.pair[1].loop = true;

function ensureBgmNodes() {
  const c = getSoundContext();
  if (!c) return null;
  if (!bgmMixer.master) {
    bgmMixer.master = c.createGain();
    bgmMixer.duck = c.createGain();
    bgmMixer.master.gain.value = opt.mute ? 0 : opt.music / 100;
    bgmMixer.duck.gain.value = 1;
    bgmMixer.duck.connect(bgmMixer.master).connect(c.destination);
  }
  return c;
}
function isVoiceActive() {
  return !voice.paused && !voice.muted && voice.volume > 0 && part >= 0;
}
function bgmSyncVolumes() {
  const base = opt.mute ? 0 : opt.music / 100;
  const duckTarget = isVoiceActive() ? 0.355 : 1; // -9 dB voice pocket ducking
  const c = soundContext;
  if (c && bgmMixer.master && bgmMixer.duck && !bgmMixer.usingFallback) {
    const t = c.currentTime;
    bgmMixer.master.gain.cancelScheduledValues(t);
    bgmMixer.master.gain.setValueAtTime(bgmMixer.master.gain.value, t);
    bgmMixer.master.gain.linearRampToValueAtTime(base, t + 0.08);
    bgmMixer.duck.gain.cancelScheduledValues(t);
    bgmMixer.duck.gain.setValueAtTime(bgmMixer.duck.gain.value, t);
    bgmMixer.duck.gain.linearRampToValueAtTime(duckTarget, t + (duckTarget < 1 ? 0.3 : 0.6));
  } else {
    bgmMixer.pair[bgmMixer.activeIdx].volume = clamp(base * duckTarget, 0, 1);
  }
}
function bgmCurrentTime() {
  if (bgmMixer.source && soundContext && !bgmMixer.usingFallback) {
    const buf = bgmMixer.source.buffer;
    const elapsed = Math.max(0, soundContext.currentTime - bgmMixer.startedAt) + bgmMixer.startOffset;
    return buf && buf.duration ? elapsed % buf.duration : elapsed;
  }
  return bgmMixer.pair[bgmMixer.activeIdx].currentTime || 0;
}
function bgmFallbackPlay(url, startOffset = 0) {
  bgmMixer.usingFallback = true;
  clearInterval(bgmMixer.fadeTimer);
  const prev = bgmMixer.pair[bgmMixer.activeIdx];
  bgmMixer.activeIdx = 1 - bgmMixer.activeIdx;
  const nextA = bgmMixer.pair[bgmMixer.activeIdx];
  nextA.src = url;
  nextA.currentTime = startOffset || 0;
  nextA.volume = 0;
  nextA.play().catch(() => {});
  const startV = prev.volume;
  const targetV = (opt.mute ? 0 : opt.music / 100) * (isVoiceActive() ? 0.355 : 1);
  const started = performance.now();
  bgmMixer.fadeTimer = setInterval(() => {
    const k = clamp((performance.now() - started) / 500, 0, 1);
    prev.volume = clamp(startV * (1 - k), 0, 1);
    nextA.volume = clamp(targetV * k, 0, 1);
    if (k >= 1) {
      clearInterval(bgmMixer.fadeTimer);
      prev.pause();
    }
  }, 25);
}
async function bgmSetTrack(url, startOffset = 0) {
  if (!url) { bgmStop(0.6); return; }
  const myToken = ++bgmMixer.token;
  bgmMixer.url = url;
  track = url;
  const c = ensureBgmNodes();
  if (!c) { bgmFallbackPlay(url, startOffset); return; }
  try {
    let buf = bgmBuffers.get(url);
    if (!buf) {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      buf = await c.decodeAudioData(await res.arrayBuffer());
      bgmBuffers.set(url, buf);
    }
    if (myToken !== bgmMixer.token) return;
    bgmMixer.usingFallback = false;
    bgmMixer.pair[0].pause();
    bgmMixer.pair[1].pause();
    const now = c.currentTime;
    if (bgmMixer.source && bgmMixer.fade) {
      const oldSrc = bgmMixer.source;
      const oldFade = bgmMixer.fade;
      oldFade.gain.cancelScheduledValues(now);
      oldFade.gain.setValueAtTime(oldFade.gain.value, now);
      oldFade.gain.linearRampToValueAtTime(0.0001, now + 0.5);
      try { oldSrc.stop(now + 0.55); } catch {}
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const fade = c.createGain();
    fade.gain.setValueAtTime(0.0001, now);
    fade.gain.linearRampToValueAtTime(1, now + 0.5);
    src.connect(fade).connect(bgmMixer.duck);
    const offset = buf.duration ? (Math.max(0, startOffset || 0) % buf.duration) : 0;
    src.start(now, offset);
    bgmMixer.source = src;
    bgmMixer.fade = fade;
    bgmMixer.startedAt = now;
    bgmMixer.startOffset = offset;
    bgmSyncVolumes();
  } catch {
    if (myToken === bgmMixer.token) bgmFallbackPlay(url, startOffset);
  }
}
function bgmStop(fadeSec = 0.4) {
  bgmMixer.token++;
  track = '';
  const c = soundContext;
  if (bgmMixer.source && bgmMixer.fade && c) {
    const now = c.currentTime;
    const oldSrc = bgmMixer.source;
    const oldFade = bgmMixer.fade;
    bgmMixer.source = null;
    bgmMixer.fade = null;
    oldFade.gain.cancelScheduledValues(now);
    oldFade.gain.setValueAtTime(oldFade.gain.value, now);
    oldFade.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    try { oldSrc.stop(now + fadeSec + 0.05); } catch {}
  }
  clearInterval(bgmMixer.fadeTimer);
  bgmMixer.pair[0].pause();
  bgmMixer.pair[1].pause();
}
function playSfxById(id, gainScale = 1, { rate = 1, rateJitter = 0 } = {}) {
  if (opt.mute || !opt.fx) return;
  const entry = AUDIO_CONFIG.sfx?.[id];
  if (!entry) return;
  const url = Array.isArray(entry) ? (entry.length ? entry[Math.floor(Math.random() * entry.length)] : '') : entry;
  if (!url) return;
  try {
    const isAmb = id.startsWith('amb_');
    if (isAmb) stopAmbience();
    const a = new Audio(url);
    a.volume = clamp(opt.fx / 100 * gainScale, 0, 1);
    const r = rate + (rateJitter ? (Math.random() * 2 - 1) * rateJitter : 0);
    if (r !== 1) a.playbackRate = clamp(r, 0.75, 1.35);
    if (isAmb) {
      activeAmbience.add(a);
      a.onended = a.onerror = () => activeAmbience.delete(a);
    }
    a.play().catch(() => { if (isAmb) activeAmbience.delete(a); });
  } catch {}
}
function duckMusic() { bgmSyncVolumes(); }
function volumes() {
  voice.volume = (opt.mute || opt.voiceMute) ? 0 : opt.voice / 100 * (voiceGain[queue[part]?.i] ?? 1);
  voice.defaultPlaybackRate = voice.playbackRate = opt.voiceRate || 1.0;
  voice.preservesPitch = true;
  bgmSyncVolumes();
}

function fillParagraph(container, entry, activeClip = -1) {
  container.replaceChildren();
  container.dataset.kind = entry.block.kind;
  const text = entry.block.text;
  if (activeClip < 0) {
    container.textContent = text;
    return;
  }
  let offset = 0;
  for (const [index, clip] of entry.clips.entries()) {
    const start = text.indexOf(clip.s, offset);
    if (start < 0) continue;
    container.append(text.slice(offset, start));
    if (index === activeClip) {
      const segments = timings[clip.i];
      if (Array.isArray(segments) && segments.length) {
        for (const [time, phrase, end] of segments) {
          const span = document.createElement('span');
          span.dataset.time = time;
          span.dataset.end = end;
          span.textContent = phrase;
          container.append(span);
        }
      } else {
        // Sentence-level highlight fallback when word timestamps are absent
        const span = document.createElement('span');
        span.className = 'lit-sentence';
        span.dataset.time = 0;
        span.dataset.end = 999999;
        span.textContent = clip.s;
        container.append(span);
      }
    } else {
      container.append(clip.s);
    }
    offset = start + clip.s.length;
  }
  container.append(text.slice(offset));
}
function syncHighlight() {
  const current = reading.readingHistory[reading.speakingIndex];
  if (!current?.element) return;
  const node = current.element;
  const scroll = node.scrollTop;
  fillParagraph(node, current, part);
  node.scrollTop = scroll;
  storeScroll();
  measure();
  followVoice();
}
let followAfter = 0;
function followVoice() {
  if (!r || reading.speakingIndex < 0 || modal.open) return;
  const node = reading.readingHistory[reading.speakingIndex]?.element;
  if (!node) return;
  let current = null;
  for (const span of node.children) {
    if (Number(span.dataset.time) > voice.currentTime) break;
    current = voice.currentTime < Number(span.dataset.end) ? span : null;
  }
  const old = node.querySelector('.lit');
  if (old !== current) {
    old?.classList.remove('lit');
    current?.classList.add('lit');
  }
  if (voice.paused || gesture || wheelMode || reading.isAnimating || Date.now() < manualUntil) return;
  if (reading.isReviewing) {
    storeScroll();
    animateTo(reading.unlockedIndex);
    return;
  }
  if (!current || performance.now() < followAfter || node.scrollHeight <= node.clientHeight) return;
  const bounds = node.getBoundingClientRect();
  const rect = current.getBoundingClientRect();
  if (rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1) {
    const lineHeight = parseFloat(getComputedStyle(node).lineHeight);
    const margin = Math.max(0, (bounds.height - rect.height) / 2);
    const raw = node.scrollTop + rect.top - bounds.top - margin;
    const target = clamp(Math.round(raw / lineHeight) * lineHeight, 0, node.scrollHeight - node.clientHeight);
    if (Math.abs(node.scrollTop - target) > 1) {
      node.scrollTo({ top: target, behavior: opt.reduced ? 'instant' : 'smooth' });
      followAfter = performance.now() + 380;
    }
  }
}
function voiceTick() {
  followVoice();
  if (!voice.paused && part >= 0) voiceFrame = requestAnimationFrame(voiceTick);
}
function stopVoice() {
  cutPerformance();
  voice.onended = null;
  voice.pause();
  cancelAnimationFrame(voiceFrame);
  part = -1;
  reading.speakingIndex = -1;
  layers.querySelector('.lit')?.classList.remove('lit');
  pauseBtn.textContent = '播放';
  volumes();
}
function speak(index, time = 0, wait = false) {
  stopVoice();
  if (!queue[index]) { recordEnding(); return; }
  part = index;
  reading.speakingIndex = reading.unlockedIndex;
  voice.src = asset('assets/audio/voices/' + voiceFile[queue[index].i] + '.mp3');
  voice.currentTime = time;
  volumes();
  followAfter = 0;
  voice.onended = () => { if (voice.ended && part === index) speak(index + 1); };
  if (!wait) voice.play().catch(() => {});
  syncHighlight();
}
voice.onplaying = () => {
  pauseBtn.textContent = '暂停';
  volumes();
  cancelAnimationFrame(voiceFrame);
  voiceTick();
};
voice.onpause = () => { pauseBtn.textContent = '播放'; volumes(); };
function pauseVoice() {
  if (part < 0) speak(0);
  else if (voice.paused) voice.play().catch(() => {});
  else voice.pause();
}

// ---------- Save / Load ----------
function snapshot() {
  if (viewing >= 0 && bookmark) return { ...bookmark, historyNode: viewing, historyFocus: reading.focusedIndex, historyY: para.scrollTop };
  storeScroll();
  return {
    version: 1,
    edition: 2,
    visits: journal.map(s => ({
      id: s.id,
      frames: s.frames,
      selected: s.selected,
      completed: !!s.completed,
      flags: s.flags,
      blocks: s.page.blocks.map(b => nodes[s.id].blocks.findIndex(raw => raw.kind === b.kind && raw.text === b.text)),
      choices: s.page.choices.map(c => c.index),
      cursor: s.cursor
    })),
    picked,
    armed,
    path: [...path],
    p,
    expanded,
    y: para.scrollTop,
    focus: reading.focusedIndex,
    scrolls: reading.readingHistory.map(x => x.scroll),
    part,
    time: voice.currentTime,
    music: bgmCurrentTime(),
    paused: modal.open ? !paused : voice.paused,
    date: new Date().toLocaleString(),
    place
  };
}
function autosave() {
  if (r && viewing < 0 && !restoring) save('auto', snapshot());
}

function start(a, i = 0, state) {
  getSoundContext();
  clearStage();
  cancelEnding();
  endingOwner = null;
  viewing = -1;
  bookmark = null;
  journal = Array.from({ length: a.length + 1 }, (_, d) => {
    const visit = state?.visits?.[d];
    const node = visit && Object.hasOwn(nodes, visit.id) ? nodes[visit.id] : null;
    if (!node || !Array.isArray(visit.blocks) || !Array.isArray(visit.choices)) return readPage(a.slice(0, d));
    const blocks = visit.blocks.map(idx => {
      const b = node.blocks[idx];
      if (b) return { kind: b.kind, text: b.text };
      if (node.type === 'stop' && idx === -1) return { kind: 'heading', text: '终' };
      throw Error('无效段落');
    });
    const choices = visit.choices.map(index => {
      const { label, text } = node.choices[index];
      return { label, text, index };
    });
    return { id: node.id, completed: !!visit.completed, flags: visit.flags || [], cursor: visit.cursor, page: { title: node.title, blocks, choices, end: !node.choices.length } };
  });
  for (const [d, statePage] of journal.entries()) {
    const visit = state?.visits?.[d];
    if (visit?.id === statePage.id) {
      statePage.frames = visit.frames?.map(f => f && Number.isInteger(f.scene) && f.scene >= 0 && f.scene <= 12 && Number.isInteger(f.music) && f.music >= 0 && f.music < 6 ? f : null);
    }
    statePage.selected = a[d];
  }
  if (modal.open) { paused = false; modal.close(); }
  resetGestures();
  stopVoice();
  stopAmbience();
  stopSting();
  prevBgmBeforeArchive = '';
  home.hidden = true;
  game.hidden = false;
  path = [...a];
  p = i;
  r = journal.at(-1);
  if (r.completed) {
    endingOwner = r;
    el('earnedTitle').textContent = '《' + cleanEndingTitle(r.id === '尾声' ? nodes['结局五'].title : r.page.title) + '》';
  }
  const history = r.page.blocks.slice(0, p + 1).map(b => makeEntry(b, r.id));
  for (const [index, entry] of history.entries()) {
    const scroll = state?.scrolls?.[index];
    entry.scroll = Number.isFinite(scroll) ? scroll : 0;
  }
  const latest = history.length - 1;
  const focus = Number.isInteger(state?.focus) ? Math.min(latest, Math.max(0, state.focus)) : latest;
  if (!state?.scrolls && state?.y) history[focus].scroll = state.y;
  reading.readingHistory = history;
  reading.unlockedIndex = latest;
  reading.focusedIndex = focus;
  reading.isReviewing = focus < latest;
  expanded = !!state?.expanded;
  if (reading.isReviewing) manualUntil = Date.now() + 3000;
  preparePage();
  if (state) { picked = state.picked ?? -1; armed = !!state.armed; markChoice(); }
  if (state && state.music && bgmMixer.url) bgmSetTrack(bgmMixer.url, state.music);
  mountReader(focus);
  if (!restoring && queue.length && state?.part !== -1) speak(state?.part || 0, state?.time || 0, !!state?.paused);
  syncDustLoop();
  recordEnding();
  if (state && Number.isInteger(state.historyNode) && state.historyNode >= 0 && state.historyNode < journal.length - 1) {
    arrowNode(state.historyNode - journal.length + 1);
    settle(clamp(state.historyFocus || 0, 0, reading.unlockedIndex));
    para.scrollTop = state.historyY || 0;
  }
  autosave();
}

function preparePage() {
  fitScene();
  document.querySelector('article').scrollTop = 0;
  document.activeElement?.blur();
  chapter.textContent = safeTitle(r) + (viewing >= 0 ? ' · 正在回看' : '');
  queue = reading.readingHistory[reading.unlockedIndex].clips;
  armed = false;
  picked = -1;
  options.replaceChildren();
  el('decision').hidden = true;
  wheel.classList.remove('decision-open');
  options.className = 'choice-hidden';
  options.inert = true;
  const last = p === r.page.blocks.length - 1;
  const choices = r.page.choices;
  if (last && (choices.length > 1 || (choices.length === 1 && choices[0].text !== '继续'))) {
    const source = r;
    el('question').textContent = r.page.blocks[p].text;
    el('decision').hidden = false;
    for (const c of choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = (c.label || String.fromCharCode(65 + options.children.length)) + '.　' + c.text;
      if (viewing >= 0) {
        button.disabled = true;
        if (c.index === r.selected) {
          button.className = 'remembered';
          button.prepend('✓　');
        }
      } else {
        const i = options.children.length;
        button.onpointermove = () => { if (picked !== i) { picked = i; armed = false; markChoice(); } };
        button.onclick = () => { if (source === r && viewing < 0) { interruptTurn(); choose(c.index); } };
      }
      options.append(button);
    }
  }
  renderFrame(p, viewing < 0 && !restoring);
}

function unlock(choice) {
  storeScroll();
  stopVoice();
  const cut = choice !== undefined;
  if (cut) stopAmbience();
  const initialPosition = position;
  if (choice !== undefined) {
    const choiceDef = nodes[r.id]?.choices?.[choice];
    if (choiceDef?.rewind) {
      // Collapse rewind loops instead of infinitely growing path/journal
      const targetIdx = journal.findLastIndex(item => item.id === choiceDef.to);
      if (targetIdx >= 0) {
        path = path.slice(0, targetIdx);
        journal = journal.slice(0, targetIdx + 1);
        r = journal[targetIdx];
        p = 0;
      } else {
        r.selected = choice;
        path = [...path, choice];
        r = readPage(path);
        journal.push(r);
        p = 0;
      }
    } else {
      r.selected = choice;
      path = [...path, choice];
      r = readPage(path);
      journal.push(r);
      p = 0;
    }
    pageEffect(1);
  } else {
    p++;
  }
  if (cut) {
    outgoing = reading.readingHistory.slice();
    reading.readingHistory = [];
  }
  const history = reading.readingHistory;
  history.push(makeEntry(r.page.blocks[p], r.id));
  reading.unlockedIndex = history.length - 1;
  reading.focusedIndex = reading.unlockedIndex;
  reading.isReviewing = false;
  manualUntil = 0;
  expanded = false;
  preparePage();
  lockUntil = performance.now() + 380;
  const entry = history.at(-1);
  rows.push(entry);
  layers.append(buildRow(entry));
  measure();
  position = initialPosition;
  animateTo(reading.unlockedIndex, 'unlock');
  if (queue.length) speak(0);
  recordEnding();
  autosave();
}
function busy() {
  return !r || modal.open || reading.isAnimating || gesture || wheelMode;
}
function choose(index) {
  if (busy() || reading.isReviewing || p !== r.page.blocks.length - 1 || !r.page.choices.some(choice => choice.index === index)) return;
  if (r.page.choices.length > 1 || r.page.choices[0]?.text !== '继续') playSfxById('ui_choice', 0.52);
  unlock(index);
}
function forward() {
  if (viewing >= 0) { arrowNode(journal.length - 1 - viewing); return; }
  if (reading.isAnimating) interruptTurn(true);
  if (busy()) return;
  if (reading.isReviewing) {
    storeScroll();
    manualUntil = 0;
    lockUntil = performance.now() + 380;
    animateTo(reading.unlockedIndex);
    return;
  }
  if (options.children.length) return;
  if (p + 1 < r.page.blocks.length) unlock();
  else if (r.page.end) {
    stopVoice();
    if (endingOwner === r) el('earned').showModal();
    else recordEnding();
  } else {
    choose(r.page.choices[0].index);
  }
}
function menu() {
  clearStage();
  cancelEnding();
  autosave();
  viewing = -1;
  bookmark = null;
  resetGestures();
  stopVoice();
  stopAmbience();
  stopSting();
  prevBgmBeforeArchive = '';
  bgmStop(0.5);
  r = null;
  reading.readingHistory = [];
  reading.focusedIndex = reading.unlockedIndex = -1;
  home.hidden = false;
  game.hidden = true;
  resume.disabled = !read('auto');
  resume.title = resume.disabled ? '暂无自动存档' : '从上次自动保存处继续';
  syncDustLoop();
  if (AUDIO_CONFIG.home) bgmSetTrack(AUDIO_CONFIG.home, 0);
}

onkeydown = keyboard;
addEventListener('pagehide', autosave);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) autosave();
  else recordEnding();
  syncDustLoop();
});

function show(title, html) {
  stopAlbumAudio();
  dialogSection = title;
  const wasOpen = modal.open;
  if (!wasOpen) {
    paused = !voice.paused;
    voice.pause();
    modal.showModal();
    playSfxById('ui_modal', 0.40);
  }
  panel.innerHTML = '<h2>' + title + '</h2>' + html;
  const scroller = el('modalScroll');
  if (scroller) {
    scroller.scrollTop = 0;
    scroller.focus({ preventScroll: true });
    requestAnimationFrame(() => { scroller.scrollTop = 0; });
  }
}
modal.onclose = () => {
  stopAlbumAudio();
  dialogSection = '';
  playSfxById('ui_modal', 0.30, { rate: 0.92 });
  if (prevBgmBeforeArchive) {
    const backTrack = prevBgmBeforeArchive;
    prevBgmBeforeArchive = '';
    if (backTrack !== track) bgmSetTrack(backTrack, 0);
  }
  if (paused && part >= 0) voice.play().catch(() => {});
  paused = false;
  document.activeElement?.blur();
  recordEnding();
};
onresize = () => {
  if (r) { size(); fitScene(); }
};
document.querySelector('article').addEventListener('click', event => {
  if (event.target.matches('article,#readingBody')) forward();
});

// ---------- Scene & Music ----------
function renderFrame(i, live) {
  const route = nodes[r.id].route;
  const t = r.page.blocks[i].text;
  const pLocal = i + (r.id === bookId ? questions + 1 : (r.id === guestId ? visitor + 1 : 0));
  const frames = r.frames ||= [];
  const existing = frames[i];
  const chapterText = r.page.title + ' ' + t;
  let j = ({ 序: 0, A: 3, BC: r.id === 'B-02' ? 5 : 0, B: 5, C: 6, D: 9, E: 11 })[route];
  if (route === '序') j = pLocal >= 29 ? 12 : 0;
  else {
    for (const [re, k] of [[/孔塞桑巷|阁楼/, 0], [/港口|船舶|流放|码头/, 8], [/教堂|弥撒|祈祷/, 7], [/剧院|后台|舞台|剧场/, 4], [/财政局|办公室|警察局/, 2], [/街道|广场|街头/, 1], [/纸鸢|竹篾|书房/, 10], [/病床|卧室|汤碗/, 5], [/画像|画室/, 11]]) {
      if (re.test(chapterText)) { j = k; break; }
    }
  }
  if (route === 'D' && /烫手|等粥|马尔克斯/.test(chapterText)) j = 0;
  const m = existing ? existing.music : Math.max(0, ' ABCDE'.indexOf(route));
  if (existing) {
    j = existing.scene;
  } else {
    frames[i] = { scene: j, music: m };
  }
  if (place !== j) {
    place = j;
    fitScene();
    const sceneUrl = j === 12
      ? asset('cover.png')
      : ('assets/images/places/place_' + String(j).padStart(2, '0') + '.webp');
    scene.style.backgroundImage = 'url(' + sceneUrl + ')';
    scene.style.backgroundSize = 'cover';
    scene.style.backgroundPosition = 'center';
    scene.getAnimations().forEach(a => a.cancel());
    if (!opt.reduced) scene.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 530 });
  }
  performParagraph(r, i, live);
  const bgmUrl = AUDIO_CONFIG.byNode?.[r.id] || AUDIO_CONFIG.bgm[String(m)] || asset('m' + m + '.wav');
  if (bgmUrl !== track) bgmSetTrack(bgmUrl, 0);
  if (live) {
    const cues = AUDIO_CONFIG.blockSfx?.[r.id + '#' + i];
    if (cues?.length) {
      for (const cue of cues) {
        if (cue.delayMs) setTimeout(() => playSfxById(cue.id, cue.gain ?? 1), cue.delayMs);
        else playSfxById(cue.id, cue.gain ?? 1);
      }
    }
  }
}

// ---------- Settings & About/License ----------
function settings() {
  const rowsHtml = [
    ['font', '正文字号', 16, 38, 1],
    ['line', '行距', 1.3, 2.8, 0.05],
    ['spacing', '字距', 0, 0.2, 0.01],
    ['reveal', '文字出现速度', 1, 5, 1],
    ['roll', '文本滚动速度', 1, 5, 1],
    ['alpha', '纸面明暗', 20, 95, 1],
    ['voiceMute', '人物配音静音'],
    ['voice', '人物对白', 0, 100, 1],
    ['voiceRate', '配音语速', 0.8, 1.3, 0.05],
    ['music', '背景音乐', 0, 100, 1],
    ['fx', '音效（铃声/翻页/环境）', 0, 100, 1],
    ['mute', '全部静音'],
    ['reduced', '减少动态效果']
  ].map(([k, name, min, max, step]) =>
    '<label class="setting-row"><span>' + name + '</span><output>' + (step ? (k === 'voiceRate' ? Number(opt[k]).toFixed(2).replace(/\.?0+$/, '') + 'x' : opt[k]) : '') + '</output><input data-key="' + k + '" '
    + (step ? 'type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + opt[k] + '"' : 'type="checkbox" ' + (opt[k] ? 'checked' : ''))
    + '></label>'
  ).join('');
  show(
    '设置',
    '<div class="settings-list">' + rowsHtml + '</div>'
    + '<p id="readSample">你把这一页读了两遍。</p>'
    + '<div class="panel-actions">'
    + '<button type="button" onclick="guide(false)">阅读之前</button>'
    + '<button type="button" onclick="aboutLicense()">关于与字体许可</button>'
    + '<button type="button" onclick="resetSettings()">恢复默认值</button>'
    + '</div>'
  );
  panel.querySelectorAll('input').forEach(a => a.oninput = () => {
    const check = a.type === 'checkbox';
    opt[a.dataset.key] = check ? a.checked : +a.value;
    if (!check) a.previousElementSibling.textContent = a.dataset.key === 'voiceRate' ? Number(a.value).toFixed(2).replace(/\.?0+$/, '') + 'x' : a.value;
    save('ink-options', opt);
    size();
  });
}
function resetSettings() {
  Object.assign(opt, defaults);
  save('ink-options', opt);
  size();
  settings();
}
async function aboutLicense() {
  show('关于与字体许可', '<p><strong>《满大人的铃》V4.4</strong> · 五线合编 Seed-Audio 1.5 全量配音互动文学游戏</p><p>正文字体采用「霞鹜文楷 / LXGW WenKai」（基于 SIL Open Font License 1.1 子集化用于网页渲染）。</p><pre id="licenseText" class="license-pre">正在加载许可文本…</pre><div class="panel-actions"><button type="button" onclick="settings()">返回设置</button></div>');
  try {
    const res = await fetch('assets/fonts/OFL-LICENSE.txt');
    el('licenseText').textContent = res.ok ? await res.text() : '请查阅项目目录 assets/fonts/OFL-LICENSE.txt';
  } catch {
    el('licenseText').textContent = '请查阅项目目录 assets/fonts/OFL-LICENSE.txt';
  }
}

// ---------- Fault-Tolerant Save Slots ----------
function restore(s) {
  try {
    s = normalizeSave(s);
    if (!s || s.version !== 1 || !Array.isArray(s.path) || !s.path.every(Number.isInteger) || !readPage(s.path).page.blocks[s.p]) throw Error();
    start(s.path, Number(s.p), s);
  } catch {
    askAlert('读取失败', '无法读取此存档，文件可能已损坏或版本不兼容。');
  }
}
function slots() {
  const rawList = read('slots');
  const list = Array.isArray(rawList) ? rawList : [];
  show('存读档', (r ? '<button type="button" id="newSave">新建存档</button>' : '') + '<button type="button" onclick="el(\'importer\').click()">导入 JSON</button><input hidden type="file" id="importer" accept=".json">');
  el('importer').onchange = async e => {
    try {
      const f = e.target.files?.[0];
      if (!f) return;
      restore(JSON.parse(await f.text()));
    } catch {
      askAlert('无效文件', '请选择有效的 JSON 存档文件。');
    }
  };
  function update() { save('slots', list); slots(); }
  function write(i) { list[i] = { ...snapshot(), date: new Date().toLocaleString() }; update(); }
  if (r) el('newSave').onclick = () => write(list.length);
  [read('auto'), ...list].forEach((raw, j) => {
    if (!raw) return;
    const div = document.createElement('div');
    div.append(document.createElement('hr'));
    function add(name, fn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.onclick = fn;
      div.append(b);
    }
    try {
      const s = normalizeSave(raw);
      const savedState = readPage(s.path);
      const title = safeTitle(savedState);
      div.append((j ? j + '　' : '自动　') + title + ' · 第' + (s.p + 1) + '段', document.createElement('br'), s.date || '', document.createElement('br'));
      add('读取', () => restore(s));
      add('导出', () => {
        const a = document.createElement('a');
        a.download = '满大人的铃-' + j + '.json';
        a.href = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }));
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      });
    } catch {
      const warn = document.createElement('p');
      warn.className = 'save-card-bad';
      warn.textContent = (j ? j + '　' : '自动　') + '存档数据已损坏（无法读取，可删除）';
      div.append(warn);
    }
    if (j) {
      if (r) add('覆盖', () => askConfirm('覆盖书签', '确定用当前进度覆盖这份书签？', () => write(j - 1), '确认覆盖'));
      add('删除', () => askConfirm('删除书签', '确定删除这份书签？删除后无法恢复。', () => { list.splice(j - 1, 1); update(); }, '确认删除', true));
    }
    panel.append(div);
  });
}

// ---------- Literary Sources (Cleaned Copy + Stable Wikisource Link) ----------
function books(all, selectedRoute) {
  const items = [
    ['埃萨·德·克罗兹《满大人》· 第一章', 'Para que tu herdes os seus cabedaes infindaveis, basta que toques essa campainha, posta a teu lado, sobre um livro.', '要继承他无尽的财富，你只须摇响身旁放在书上的那只小铃。', '一只铃把遥远陌生人的性命和眼前的财富连在一起。', 'https://www.gutenberg.org/cache/epub/16384/pg16384-images.html'],
    ['马查多·德·阿西斯《男看护》· 第176页', 'Naquele mês de agosto de 1859, recebeu ele uma carta de um vigário de certa vila do interior', '1859 年八月，他收到内地某个镇上一位神父的信。', '一份看护工作让普通人走进一间封闭的病房。', 'https://pt.wikisource.org/wiki/Página:Várias_histórias.djvu/176'],
    ['陀思妥耶夫斯基《罪与罚》· 第六部（英译本）', 'Aren’t you half expiating your crime by facing the suffering?', '你肯面对苦难，难道不已赎了一半的罪吗？', '坦白与承担后果之间，还隔着怎样的一步？', 'https://www.gutenberg.org/cache/epub/2554/pg2554-images.html'],
    ['蒲松龄《聊斋志异》· 卷四《续黄粱》', '福建曾孝廉，捷南宮時，與二三同年，遨遊郭外。', '', '借梦中的另一重身份，重新看待清醒时的欲望。', 'https://zh.wikisource.org/wiki/%E8%81%8A%E9%BD%8B%E8%AA%8C%E7%95%B0/%E7%AC%AC04%E5%8D%B7/%E7%BA%8C%E9%BB%83%E6%A2%81'],
    ['奥斯卡·王尔德《道林·格雷的画像》· 第二章', 'I shall grow old, and horrible, and dreadful. But this picture will remain always young.', '我会老去，变得丑陋、可怕。这幅画却会永远年轻。', '人的容貌和画布上的时间，哪一个能留下行为的痕迹？', 'https://www.gutenberg.org/cache/epub/174/pg174-images.html']
  ];
  const route = all ? '' : (selectedRoute || nodes[r.id].route);
  if (all && AUDIO_CONFIG.archive && track !== AUDIO_CONFIG.archive) {
    if (!prevBgmBeforeArchive) prevBgmBeforeArchive = track || (!r ? AUDIO_CONFIG.home : '');
    bgmSetTrack(AUDIO_CONFIG.archive, 0);
  }
  const routeMap = { 序: [0], A: [0], BC: [1, 2], B: [1], C: [2], D: [3, 0], E: [4, 0] };
  show(
    all ? '名著与作品介绍' : '名著原文',
    items.filter((_, i) => all || routeMap[route].includes(i))
      .map(([name, q, tr, n, url]) => '<hr><p class="gold">' + name + '</p><p>' + q + '</p>' + (tr ? '<p>本作自译　' + tr + '</p>' : '') + '<p>主题关联　' + n + '</p><a target="_blank" rel="noopener noreferrer" href="' + url + '">查阅出处 ↗</a>')
      .join('')
    + '<p class="books-note">以上为本作五条故事线对应的文学源流与经典选段。</p>'
  );
}

// ---------- Ambient Dust & Scene Fit ----------
const ctx = dust.getContext('2d');
const points = Array.from({ length: 58 }, () => [Math.random(), Math.random(), Math.random()]);
let dustFrame = 0;
function syncDustLoop() {
  const shouldRun = !game.hidden && !document.hidden && !opt.reduced;
  if (shouldRun && !dustFrame) {
    dustFrame = requestAnimationFrame(draw);
  } else if (!shouldRun && dustFrame) {
    cancelAnimationFrame(dustFrame);
    dustFrame = 0;
    ctx.clearRect(0, 0, dust.width, dust.height);
  }
}
function draw(ms) {
  dustFrame = 0;
  if (game.hidden || document.hidden || opt.reduced) {
    ctx.clearRect(0, 0, dust.width, dust.height);
    return;
  }
  const innerWidth = dust.clientWidth;
  const innerHeight = dust.clientHeight;
  if (dust.width !== innerWidth || dust.height !== innerHeight) {
    dust.width = innerWidth;
    dust.height = innerHeight;
  }
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const [x, y, z] of points) {
    ctx.fillStyle = 'rgba(255,213,132,' + (0.27 + 0.22 * Math.sin(ms / 1240 + z * 43)) + ')';
    ctx.beginPath();
    ctx.arc(x * innerWidth + 17 * Math.sin(ms / 3500 + y * 18), ((1 + y - ms * (1 + z) / 85000) % 1 + 1) % 1 * innerHeight, 0.5 + 1.2 * z, 0, Math.PI * 2);
    ctx.fill();
  }
  if (r && !cast.children.length && /纸鸢|风筝/.test(r.page.blocks[reading.focusedIndex]?.text) && /飞|天上|空中|放起|升起/.test(r.page.blocks[reading.focusedIndex]?.text)) {
    const x = innerWidth * 0.69 + Math.sin(ms / 1750) * 36;
    const y = innerHeight * 0.23 + Math.sin(ms / 1090) * 14;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 40, y + 150, innerWidth * 0.22, innerHeight * 0.83);
    ctx.strokeStyle = '#ffe6b99e';
    ctx.stroke();
    ctx.translate(x, y);
    ctx.rotate(0.3 * Math.sin(ms / 1300));
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -36);
      ctx.lineTo(31 * d, 0);
      ctx.lineTo(0, 47);
      ctx.closePath();
      ctx.fillStyle = d === 1 ? '#c69754' : '#903c29';
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, 47);
    for (let i = 1; i < 62; i++) ctx.lineTo(Math.sin(ms / 360 - i / 11) * i * 0.23, 47 + i);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#a3442e';
    ctx.stroke();
    ctx.restore();
  }
  dustFrame = requestAnimationFrame(draw);
}
function fitScene() {
  scene.classList.toggle('bell-closeup', place === 12);
  const width = world.clientWidth;
  const height = world.clientHeight;
  const ratio = 16 / 9;
  scene.style.width = (place === 12 ? width : Math.max(width, height * ratio)) + 'px';
  scene.style.height = (place === 12 ? height : Math.max(height, width / ratio)) + 'px';
}
function readPage(a) {
  const state = play(a);
  if (nodes[state.id].type === 'stop' && !state.page.blocks.length) state.page.blocks.push({ kind: 'heading', text: '终' });
  return state;
}

// Unlock Web Audio & start home theme on first user interaction
for (const evt of ['pointerdown', 'keydown']) {
  addEventListener(evt, () => {
    if (soundContext?.state === 'suspended') soundContext.resume().catch(() => {});
    if (!r && !home.hidden && AUDIO_CONFIG.home && !bgmMixer.source && bgmMixer.pair[bgmMixer.activeIdx].paused && !modal.open) {
      bgmSetTrack(AUDIO_CONFIG.home, 0);
    }
  }, { passive: true });
}

// Initialize app & dismiss boot loader
document.fonts.ready.then(() => { if (r) size(); });
size();
menu();
const loader = el('bootLoader');
if (loader) {
  loader.classList.add('done');
  setTimeout(() => loader.remove(), 350);
}
