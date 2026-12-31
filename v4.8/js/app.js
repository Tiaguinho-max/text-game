// 《凡夫俗子》 V4.7 引擎（首页重塑、全量统一“钟”与页脚防跳动版）
// - 全量接入 409 条动态语速对白配音 + 15 首原声 BGM/结局短曲 + 20 条音效/环境音
// - Web Audio 三级 GainNode 混音器（masterGain × duckGain × fadeGain）+ 双 Audio 兜底
// - 显式 AUDIO_CONFIG（home / archive / bgm / byNode / endingTone / endingSting / sfx / blockSfx）
// - 舞台演出精修（pose 温和回退、cue.temp 生效）
// - 手稿风内置确认弹窗替代全部原生 alert/confirm
// - 停止首页/后台/减少动态时的 60fps 空转 rAF，修复 B-04B 回溯存档膨胀

const el = id => document.getElementById(id);
const home = el('home');
const homeCard = el('homeCard');
const homeEnterHint = el('homeEnterHint');
const prologue = el('prologue');
const game = el('game');
const world = el('world');
const scene = el('scene');
const cast = el('cast');
const offstageTag = el('offstageTag');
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
function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
const memoryStore = new Map();
let storageWarned = false;
function read(k) {
  const key = 'bell1.' + k;
  if (memoryStore.has(key)) {
    try {
      return JSON.parse(memoryStore.get(key));
    } catch {
      return null;
    }
  }
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function save(k, v) {
  const key = 'bell1.' + k;
  const serialized = JSON.stringify(v);
  try {
    localStorage.setItem(key, serialized);
    memoryStore.delete(key);
  } catch {
    memoryStore.set(key, serialized);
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
const optRanges = {
  font: [16, 38],
  line: [1.3, 2.8],
  spacing: [0, 0.2],
  reveal: [1, 5],
  roll: [1, 5],
  alpha: [20, 95],
  music: [0, 100],
  voice: [0, 100],
  voiceRate: [0.8, 1.3],
  fx: [0, 100]
};
function normalizeOptions(raw) {
  const result = { ...defaults };
  if (!isPlainObject(raw)) return result;
  for (const key of Object.keys(defaults)) {
    if (!Object.hasOwn(raw, key)) continue;
    const defVal = defaults[key];
    const val = raw[key];
    if (typeof defVal === 'boolean') {
      if (typeof val === 'boolean') result[key] = val;
    } else if (typeof defVal === 'number') {
      if (typeof val === 'number' && Number.isFinite(val)) {
        const range = optRanges[key];
        result[key] = range ? Math.min(range[1], Math.max(range[0], val)) : val;
      }
    }
  }
  return result;
}
const opt = normalizeOptions(read('ink-options'));

// ---------- Stage Portrait Performance ----------
const stageImages = new Map();
const failedArt = new Set();
const activePlayers = new Map();
const envelopes = new Map();
let shot = null;
let stageLoop = 0;
let lastDraw = 0;
let stageDirty = false;

function artImage(src) {
  if (!stageImages.has(src)) {
    const img = new Image();
    img.onload = () => ensureStageTick();
    img.onerror = () => { failedArt.add(src); ensureStageTick(); };
    img.src = src;
    stageImages.set(src, img);
  }
  return stageImages.get(src);
}
function isArtSettled(src) {
  if (failedArt.has(src)) return true;
  const img = artImage(src);
  return img.complete && img.naturalWidth > 0;
}
function ensureStageTick() {
  if (!stageLoop && shot && activePlayers.size && !document.hidden && !game.hidden && !modal.open) {
    stageLoop = requestAnimationFrame(stageTick);
  }
}
const offstageSpeaker = {
  15: '马尔克斯太太', 18: '车夫', 24: '管门仆人', 29: '黑衣老妇人', 502: '侍者',
  56: '抱孩子的女人', 57: '老匠人', 58: '卡米洛夫将军', 60: '卡米洛夫将军',
  74: '侍者', 76: '侍者', 77: '侍者', 79: '众人', 80: '织匠的妻子',
  81: '排字工人', 84: '小女佣', 89: '法官', 90: '法官', 94: '织匠的妻子',
  95: '织匠的妻子', 104: '马尔克斯太太', 105: '马尔克斯太太', 106: '马尔克斯太太',
  107: '马尔克斯太太', 108: '后排男人', 121: '女主人', 122: '女主人', 123: '女主人',
  132: '乐谱老板', 133: '邮局职员', 513: '学徒', 164: '老板', 167: '年轻抄写员',
  168: '年轻抄写员', 172: '排字工人', 175: '楼下房客', 189: '厨娘', 190: '洗衣妇',
  191: '厨娘', 192: '洗衣妇', 194: '洗衣妇', 195: '姑娘的母亲', 244: '警员',
  253: '隔床老人', 255: '隔床老人', 258: '隔床老人', 260: '隔床老人', 262: '隔床老人',
  280: '小姑娘', 286: '书记员', 299: '马尔克斯太太', 302: '小厮', 304: '小厮',
  523: '小厮', 524: '小厮', 310: '账房先生', 312: '账房先生', 525: '账房先生',
  314: '账房先生', 315: '文书', 317: '文书', 318: '电报局伙计', 893: '电报局伙计',
  322: '小厮', 333: '老匠人', 334: '老匠人', 336: '老匠人', 338: '老匠人',
  529: '小厮', 530: '小厮', 403: '马尔克斯太太', 415: '新门房', 538: '小姑娘',
  428: '马尔克斯太太'
};
const SCENE_OVERRIDES = {
  // 显式节点级场景覆盖（优先于旧存档缓存与正则默认匹配）
  'A-01乙': 0, 'A-02': 0, 'A-02乙': 0, 'A-05戊': 2,
  'A-08': 9, 'A-09甲': 9, 'A-09乙': 9, 'A-09丙': 9, 'A-09丁': 13, 'A-09戊': 9,
  'A-11甲': 9, 'A-11乙': 9, 'A-11丙': 9,
  'A-12甲': 9, 'A-12乙': 9, 'A-12丙': 9, 'A-12丁': 9, 'A-12戊': 9,
  'A-13': 14, 'A-13甲': 14, 'A-13乙': 14,
  'A-14': 2, 'A-15甲': 2, 'A-15乙': 2, 'A-15丙': 2, 'A-16甲': 2, 'A-16乙': 2,
  '结局甲-5': 2, '结局甲-6': 1, '结局甲-7': 2,
  'B-04B': 0, '结局 2': 0, '结局 3': 0, '结局 4': 3, '结局 5': 3,
  'C-01乙': 6,
  'C-05': 0, 'C-05乙': 0, 'C-05丙': 0, 'C-06': 7, 'C-07': 7,
  'C-11': 2, 'C-11乙': 2, '结局二': 2,
  'C-12': 8, 'C-13': 8, 'C-13乙': 8, 'C-13丙': 8, 'C-14': 8, '结局五': 8, '结局七': 8, '结局八': 8,
  'D-04丙': 9, 'D-08': 10,
  'E-02乙': 0, 'E-02丙': 0, 'E-03': 4, 'E-10乙': 0, 'E-16': 4, 'E-17': 4
};
const BLOCK_SCENE_OVERRIDES = {
  // 显式段落级场景覆盖（按 rawBlockRef 原始段号索引，不受条件段落影响）
  'A-01甲#1': 1, 'A-01甲#2': 1, 'A-01甲#3': 1, 'A-01甲#4': 1, 'A-01甲#5': 1,
  'A-02甲#0': 1, 'A-02甲#1': 1, 'A-02甲#2': 1, 'A-02甲#3': 1, 'A-02甲#5': 1,
  'A-06#2': 3, 'A-06#3': 3, 'A-06#4': 3,
  'A-07甲#5': 3,
  'A-07乙#6': 4, 'A-07乙#7': 4,
  'A-07丙#1': 4,
  'A-07丁#0': 4, 'A-07丁#2': 1, 'A-07丁#3': 1, 'A-07丁#4': 1,
  'A-16丙#0': 2, 'A-16丙#1': 1, 'A-16丙#2': 3, 'A-16丙#3': 3,
  '结局甲-2#2': 2, '结局甲-2#3': 2,
  '结局甲-3#3': 3,
  '结局甲-7#7': 0,
  'B-01#7': 0,
  'B-01B#2': 7, 'B-01B#3': 7, 'B-01B#4': 7, 'B-01B#5': 7,
  'C-02#1': 6, 'C-10#1': 6,
  'D-02#7': 9, 'D-02甲#1': 9, 'D-03#7': 9, 'D-04甲#7': 9,
  'D-06#0': 9, 'D-06甲#1': 9, 'D-06丙#4': 9,
  'D-07甲#6': 9, 'D-07乙#0': 9, 'D-08甲#4': 12,
  'D-09乙#5': 9, 'D-09丙#2': 9, 'D-09丁#2': 9,
  'D-10#0': 12,
  'D-13#0': 0, 'D-13#1': 0, 'D-13#2': 0, 'D-13#3': 0, 'D-13#4': 0, 'D-13#5': 0, 'D-13#6': 0,
  '结局D-4#2': 9, '结局D-4#4': 0, '结局D-4#5': 0, '结局D-4#6': 0,
  '结局D-5#0': 0, '结局D-5#1': 0, '结局D-5#2': 0,
  '结局D-6#0': 0, '结局D-6#1': 0, '结局D-6#2': 0, '结局D-6#3': 0, '结局D-6#4': 0, '结局D-6#5': 0, '结局D-6#7': 0,
  '结局D-7#0': 0, '结局D-7#1': 0, '结局D-7#3': 0, '结局D-7#4': 0, '结局D-7#5': 0, '结局D-7#7': 0, '结局D-7#8': 0,
  '结局D-8#0': 0, '结局D-8#1': 0, '结局D-8#2': 0, '结局D-8#3': 0, '结局D-8#4': 0, '结局D-8#5': 0,
  'E-05乙#1': 11, 'E-06#5': 11, 'E-07乙#3': 2, 'E-09#2': 11, 'E-15#4': 11
};
// 无损 CSS 水平镜像白名单（右偏主体避开右侧羊皮纸文本框遮挡）
const FLIP_SCENES = new Set([1, 6, 7, 8, 11, 12]);
function updateOffstageTag(label = '') {
  if (!offstageTag) return;
  if (label) {
    offstageTag.textContent = label;
    offstageTag.hidden = false;
  } else {
    offstageTag.hidden = true;
    offstageTag.textContent = '';
  }
}
function warmPose(key) {
  if (!portraits[key]) return;
  artImage(portraits[key].src);
  const p = patches[key];
  if (p?.arm) artImage(p.arm[4]);
  if (p?.brow) artImage(p.brow[4]);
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
  updateOffstageTag('');
}
function cutPerformance() {
  if (!shot) return;
  shot.tempUntil = 0;
  stageDirty = true;
  for (const item of activePlayers.values()) {
    item.key = '';
    item.glow = 0;
    item.fig.style.setProperty('--voice-glow', '0');
    item.fig.classList.remove('speaks');
  }
  updateOffstageTag('');
}
function rawBlockRef(state, index) {
  const id = state.id;
  const originalId = (id === bookId || id === guestId) ? '序' : id;
  const block = state.page.blocks[index];
  const raw = originalId === '序' ? originalOpening : nodes[id].blocks;
  const pos = block ? raw.findIndex(b => b.text === block.text && b.kind === block.kind) : -1;
  return { originalId, pos };
}
function performParagraph(state, index, live) {
  const id = state.id;
  const block = state.page.blocks[index];
  const { originalId, pos } = rawBlockRef(state, index);
  const sheet = direction[originalId];
  const cue = sheet?.[pos] || { actors: '', mood: 'calm', gesture: 'rest' };
  if (shot?.state === state && shot.index === index) return;
  const now = performance.now();
  cast.style.setProperty('--warmth', [0, 4, 7, 9, 10].includes(place) ? '.10' : '.025');
  cast.style.setProperty('--illumination', [0, 5, 7].includes(place) ? '.93' : '1.01');
  shot = { state, index, cue, at: now, tempUntil: cue.temp ? now + Math.min(6500, Math.max(900, block.text.length * 130)) : 0 };
  for (const [actor, item] of activePlayers) {
    if (cue.actors.includes(actor)) continue;
    activePlayers.delete(actor);
    item.fig.classList.remove('speaks');
    if (live && !isStill()) {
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
    const isVision = typeof cue.vision === 'string' ? cue.vision.includes(actor) : (!!cue.vision && actor !== 't');
    item.fig.classList.toggle('vision', isVision);
    item.caption.textContent = stageLabel(actor, id, index);
    // Keep 2-portrait composition safely framed inside #illustration with no edge clipping
    const xPct = figCount === 1 ? 50 : (figCount === 2 ? (slot === 0 ? 27 : 73) : ((slot + 0.5) * 100 / figCount));
    const spanPct = figCount === 1 ? 72 : Math.min(48, 96 / figCount);
    item.fig.style.setProperty('--x', xPct + '%');
    item.fig.style.setProperty('--span', spanPct + '%');
    item.fig.style.setProperty('--deep', figCount > 2 && slot % 2 === 0 ? '.86' : '1');
  }
  if (sheet?.[pos + 1]) {
    const nextCue = sheet[pos + 1];
    for (const actor of nextCue.actors) {
      const nextPrimary = nextCue.subject === actor;
      warmPose(pose(actor, nextPrimary ? nextCue.mood : 'calm', nextPrimary ? nextCue.gesture : 'rest'));
    }
  }
  ensureStageTick();
}
function patchFrame(ctx, patch, k) {
  if (!k) return;
  const [x, y, w, h, src] = patch;
  const img = artImage(src);
  if (!img.complete || !img.naturalWidth) return;
  ctx.clearRect(x, y, w, h);
  ctx.drawImage(img, w * k, 0, w, h, x, y, w, h);
}
function voiceEnergyFor(clip, time) {
  if (!clip) return 0;
  if (!envelopes.has(clip.i)) envelopes.set(clip.i, atob(rhythm[clip.i] || ''));
  const bytes = envelopes.get(clip.i);
  const sample = bytes.charCodeAt(Math.floor(time / 0.03)) || 0;
  const power = sample >> 3;
  return Math.max(0, Math.min(1, (power - 2) / 22));
}
function isPatchReady(poseKey) {
  const p = patches[poseKey];
  if (!p) return true;
  if (p.arm && !isArtSettled(p.arm[4])) return false;
  if (p.brow && !isArtSettled(p.brow[4])) return false;
  return true;
}
function renderActor(item, arm, nod, breathe, turn) {
  const portraitSrc = portraits[item.pose].src;
  if (failedArt.has(portraitSrc)) return;
  const src = artImage(portraitSrc);
  const a = patches[item.pose];
  const ctx = item.ctx;
  const work = item.work;
  if (!src.complete || !src.naturalWidth) return;
  const armReady = !a?.arm || isArtSettled(a.arm[4]);
  const browReady = !a?.brow || isArtSettled(a.brow[4]);
  const key = [item.pose, arm, item.mood, armReady ? 1 : 0, browReady ? 1 : 0].join('/');
  if (item.key !== key) {
    work.clearRect(0, 0, 760, 1013);
    work.drawImage(src, 0, 0);
    if (a?.arm && armReady) patchFrame(work, a.arm, arm);
    if (a?.brow && browReady) patchFrame(work, a.brow, ({ angry: 2, fear: 1, shock: 1, ask: 3, sly: 3, hesitant: 3 })[item.mood] || 0);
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
  if (!shot || !activePlayers.size || document.hidden || game.hidden || modal.open) return;
  const still = isStill();
  const activeClip = part >= 0 && !voice.paused && !modal.open && reading.speakingIndex === shot.index ? queue[part] : null;
  const needsTemp = shot.tempUntil > now;
  const anyPendingBefore = [...activePlayers.values()].some(item => {
    if (!item.key) return !failedArt.has(portraits[item.pose].src);
    if (!isArtSettled(portraits[item.pose].src)) return true;
    return !isPatchReady(item.pose);
  });
  const anyGlowBefore = [...activePlayers.values()].some(item => (item.glow || 0) > 0);
  if (!stageDirty && now - lastDraw < 34 && !anyPendingBefore) {
    if (!still || activeClip || needsTemp || anyGlowBefore) stageLoop = requestAnimationFrame(stageTick);
    return;
  }
  stageDirty = false;
  lastDraw = now;
  const current = activeClip ? speakerByClip[activeClip.i] : '';
  const isOffstage = !!activeClip && (!current || !activePlayers.has(current));
  if (isOffstage) {
    const name = offstageSpeaker[activeClip.i] || players[current]?.[1] || '旁人';
    updateOffstageTag('画外 · ' + name);
  } else {
    updateOffstageTag('');
  }
  const memory = shot.state.frames?.[shot.index];
  if (current && activePlayers.has(current) && memory) memory.performer = current;
  let anyLoading = false;
  let anyGlow = false;
  for (const [actor, item] of activePlayers) {
    const speak = !isOffstage && current === actor;
    const tempHighlight = !activeClip && shot.cue.temp === actor && needsTemp;
    const selected = speak || tempHighlight || (!activeClip && (memory?.performer || shot.cue.spoken) === actor);
    item.fig.classList.toggle('speaks', !!selected);
    const targetGlow = (speak && activeClip) ? voiceEnergyFor(activeClip, voice.currentTime) : 0;
    item.glow = still ? targetGlow : (item.glow || 0) * 0.65 + targetGlow * 0.35;
    if (item.glow < 0.01) item.glow = 0;
    if (item.glow > 0) anyGlow = true;
    item.fig.style.setProperty('--voice-glow', item.glow.toFixed(3));
    const age = (now - shot.at) / 1000;
    const seed = item.seed;
    const slow = actor === 'v' ? 0.65 : actor === 'f' ? 0.78 : 1;
    const phase = still ? 1.2 : age * slow;
    const gesture = item.gesture;
    const progress = still ? 1 : Math.min(1, age / 0.55);
    const arm = gesture === 'reach' ? Math.round(5 * progress) : (gesture === 'strike' ? Math.round(5 * Math.sin(Math.min(1, age / 0.68) * Math.PI)) : 0);
    const nod = (({ bow: 8, lift: -6, sigh: 4 }[gesture] || (['sad', 'guilt', 'tired'].includes(item.mood) ? 4 : 0)) * progress) + (still ? 0 : item.glow * 1.1);
    const turn = gesture === 'turn' ? 9 * progress : (gesture === 'shake' ? 6 * Math.sin(phase * 11) * Math.max(0, 1 - age / 1.25) : (item.mood === 'ask' ? 2 : 0));
    const breath = still ? 0 : Math.sin(phase * (1.3 + seed % 1) + seed) * (actor === 'f' ? 1.9 : 1.1) + (current && !speak ? 0.8 : 0);
    renderActor(item, arm, nod, breath, turn);
    if (!isArtSettled(portraits[item.pose].src) || !isPatchReady(item.pose)) {
      anyLoading = true;
    }
  }
  if (!still || anyLoading || activeClip || needsTemp || anyGlow) {
    stageLoop = requestAnimationFrame(stageTick);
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
nodes[bookId] = { ...opening, id: bookId, title: '书页上的那一问', blocks: originalOpening.slice(questions + 1, visitor), choices: turn(guestId) };
opening.blocks = originalOpening.slice(0, questions);
opening.choices = turn(bookId);

const ends = Object.values(nodes).filter(node => node.type !== 'gate' && !node.choices.length);
const endingRoute = Object.fromEntries(ends.map(node => [node.id, node.route]));
endingRoute['结局五'] = 'C';
const rawAlbum = read('album');
const album = isPlainObject(rawAlbum) ? rawAlbum : {};
let journal = [], viewing = -1, bookmark = null, restoring = false, picked = -1;
const albumVoice = new Audio();
let galleryRoute = 'A', dialogSection = '', notificationTimer;
let modalReturnFocus = null, promptReturnFocus = null;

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
function restoreFocusSafe(node) {
  if (node && node.isConnected && !node.disabled && typeof node.focus === 'function' && node.offsetParent !== null) {
    try { node.focus({ preventScroll: true }); } catch {}
  }
}
promptDialog.onclose = () => {
  const target = promptReturnFocus;
  promptReturnFocus = null;
  restoreFocusSafe(target);
  recordEnding();
};
function openPrompt({ title, message, confirmLabel = '确定', cancelLabel = '取消', danger = false, onConfirm = null }) {
  if (!promptDialog.open) promptReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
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
  return r && r.page.end && p === r.page.blocks.length - 1 && viewing < 0 && !reading.isReviewing && !reading.isAnimating && !modal.open && !promptDialog.open && !el('earned').open && part < 0 && !gesture && !wheelMode && !document.hidden;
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
function endingStingUrlFor(endingId) {
  const tone = AUDIO_CONFIG.endingTone?.[endingId] || 'warm';
  return AUDIO_CONFIG.endingSting?.[tone] || '';
}
function playEndingLoop(endingId) {
  stopSting();
  const url = endingStingUrlFor(endingId);
  if (url) {
    if (track !== url) bgmSetTrack(url, 0);
  } else {
    endingChord(AUDIO_CONFIG.endingTone?.[endingId] || 'warm');
  }
}
function openEarnedCard(state, { playUnlock = false } = {}) {
  if (!state) return;
  const prev = journal.at(-2);
  const rawTitle = (state.id === '尾声' && prev?.id === '结局五') ? prev.page.title : state.page.title;
  const title = cleanEndingTitle(rawTitle);
  const tone = AUDIO_CONFIG.endingTone?.[state.id] || 'warm';
  el('earnedTitle').textContent = '《' + title + '》';
  el('earned').dataset.tone = tone === 'somber' ? 'somber' : 'quiet';
  if (!el('earned').open) el('earned').showModal();
  stopAmbience();
  if (playUnlock) {
    bgmStop(0.5);
    playSfxById('ui_unlock', 0.60);
    setTimeout(() => { if (state === r && el('earned').open) playEndingLoop(state.id); }, 220);
  } else {
    playEndingLoop(state.id);
  }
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
    const isFirst = !album[r.id];
    openEarnedCard(r, { playUnlock: isFirst });
    if (isFirst) {
      album[r.id] = { time: Date.now(), sections };
      save('album', album);
    }
    chapter.textContent = title;
    autosave();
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
      a.play().catch(() => { if (activeSting === a) activeSting = null; });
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
function isEmptyStopState(state) {
  return !!(state && (state.id === '结局 1' || (state.page.blocks.length === 1 && state.page.blocks[0].kind === 'heading' && state.page.blocks[0].text === '终')));
}
function endingAction(action) {
  if (action === 'detail') {
    returnToEarnedAfterModal = true;
    el('earned').close();
    if (!album[r.id]) {
      album[r.id] = { time: Date.now(), sections: buildEndingSections(r) };
      save('album', album);
    }
    endingPage(r.id);
    return;
  }
  if (action === 'gallery') {
    returnToEarnedAfterModal = true;
    el('earned').close();
    gallery(nodes[r.id].route);
    return;
  }
  if (action === 'save') {
    returnToEarnedAfterModal = true;
    el('earned').close();
    slots();
    return;
  }
  returnToEarnedAfterModal = false;
  prevBgmBeforeArchive = null;
  stopSting();
  el('earned').close();
  if (action === 'journey') {
    if (isEmptyStopState(r) && hasPrevChapter()) {
      arrowNode(-1, 'end');
    } else if (r) {
      if (centers.length > reading.focusedIndex && reading.focusedIndex >= 0) {
        position = centers[reading.focusedIndex];
        paint();
      }
      renderFrame(reading.focusedIndex, false);
      refreshControls();
    }
    return;
  }
  menu();
}
function safeTitle(state) {
  return (endingRoute[state.id] || state.id === 'B-04B') && endingOwner !== state ? '终章' : cleanEndingTitle(state.page.title);
}
function mergeImportedAlbum(rawAlbum) {
  if (!isPlainObject(rawAlbum)) return false;
  let changed = false;
  for (const [id, entry] of Object.entries(rawAlbum)) {
    if (!Object.hasOwn(nodes, id) || album[id]) continue;
    if (!isPlainObject(entry) || !Array.isArray(entry.sections) || !entry.sections.length) continue;
    album[id] = {
      time: Number.isFinite(entry.time) ? entry.time : Date.now(),
      sections: normalizeEndingSections(entry.sections)
    };
    changed = true;
  }
  if (changed) save('album', album);
  return changed;
}
function normalizeSave(s) {
  if (!isPlainObject(s) || s.version !== 1 || !Array.isArray(s.path) || !s.path.every(Number.isInteger) || !Number.isInteger(s.p) || s.p < 0) {
    return null;
  }
  if (s.edition !== 2) {
    const offset = s.p >= visitor ? visitor : (s.p >= questions ? questions : 0);
    const count = s.path.length ? 2 : (offset === visitor ? 2 : (offset === questions ? 1 : 0));
    const local = i => (s.path.length || !offset) ? i : Math.max(0, i - offset - 1);
    return {
      ...s,
      edition: 2,
      path: [...Array(count).fill(0), ...s.path],
      p: local(s.p),
      focus: local(s.focus ?? s.p),
      scrolls: s.path.length ? s.scrolls : (Array.isArray(s.scrolls) ? s.scrolls.slice(offset ? offset + 1 : 0) : undefined),
      visits: undefined,
      historyNode: undefined
    };
  }
  try {
    readPage(s.path);
  } catch {
    if (s.path.length > 0) {
      const migrated = [0, 0, ...s.path];
      try {
        readPage(migrated);
        return { ...s, path: migrated, visits: undefined, historyNode: undefined };
      } catch {}
    }
  }
  return s;
}
function stopAlbumAudio() {
  albumVoice.onended = null;
  albumVoice.pause();
  bgmSyncVolumes();
}
albumVoice.onplay = albumVoice.onplaying = albumVoice.onpause = () => bgmSyncVolumes();

// ---------- Gallery ----------
function gallery(route = galleryRoute) {
  galleryRoute = route;
  if (AUDIO_CONFIG.archive && track !== AUDIO_CONFIG.archive) {
    if (!returnToEarnedAfterModal && prevBgmBeforeArchive === null) {
      prevBgmBeforeArchive = { url: track || (!r ? AUDIO_CONFIG.home : ''), offset: track ? bgmCurrentTime() : 0 };
    }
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
    const validEntry = isPlainObject(entry) && Array.isArray(entry.sections) && entry.sections.length > 0;
    if (validEntry) {
      const firstSec = entry.sections[0];
      const title = cleanEndingTitle(firstSec?.id === '结局五' ? firstSec.title : item.title);
      const dateStr = Number.isFinite(entry.time) ? new Date(entry.time).toLocaleDateString() : '';
      button.innerHTML = vignette(item.id) + '<b>' + title + '</b><small>' + story.routes[route] + (dateStr ? ' · ' + dateStr : '') + '</small>';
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
  if (!isPlainObject(entry) || !Array.isArray(entry.sections) || !entry.sections.length) return;
  const stingUrl = endingStingUrlFor(id);
  if (stingUrl && track !== stingUrl) {
    if (!returnToEarnedAfterModal && prevBgmBeforeArchive === null) {
      prevBgmBeforeArchive = { url: track || (!r ? AUDIO_CONFIG.home : ''), offset: track ? bgmCurrentTime() : 0 };
    }
    bgmSetTrack(stingUrl, 0);
  }
  const sections = normalizeEndingSections(entry.sections);
  const pageTitle = cleanEndingTitle(sections[0]?.id === '结局五' ? sections[0].title : nodes[id].title);
  const timeStr = Number.isFinite(entry.time) ? new Date(entry.time).toLocaleString() : '';
  show(pageTitle, vignette(id) + '<small>' + story.routes[nodes[id].route] + (timeStr ? ' · 首次收录于 ' + timeStr : '') + '</small><div id="endingText"></div><div id="leafActions"></div>');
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
        if (!voices[i]) { b.textContent = '重播结局对白'; bgmSyncVolumes(); return; }
        const clip = voices[i++];
        albumVoice.src = asset('assets/audio/voices/' + voiceFile[clip.i] + '.mp3');
        albumVoice.volume = (opt.mute || opt.voiceMute) ? 0 : opt.voice / 100 * voiceGain[clip.i];
        albumVoice.defaultPlaybackRate = albumVoice.playbackRate = opt.voiceRate || 1.0;
        albumVoice.preservesPitch = true;
        albumVoice.onended = albumVoice.onerror = playClip;
        const p = albumVoice.play();
        if (p && typeof p.then === 'function') {
          p.then(() => { if (!albumVoice.paused) b.textContent = '停止配音'; })
            .catch(() => { stopAlbumAudio(); b.textContent = '重播结局对白'; });
        } else {
          b.textContent = '停止配音';
        }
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
  if (begin && !prologue.hidden) return;
  if (begin) {
    warmAfterCover();
    warmPrologueAudio([0, 1]);
  }
  if (begin && read('skipGuide')) { openPrologue(); return; }
  show(
    '阅读与操作',
    '<p>在翻开这本书以前，请记住这几种翻阅它的方式。</p>'
    + '<dl class="keys">'
    + [
      ['<kbd>点击屏幕</kbd> / <kbd>Enter</kbd> / <kbd>空格</kbd>', '阅读下一段（连按可快进）'],
      ['<kbd>上下滑动</kbd> / <kbd>滚轮</kbd> / <kbd>↑</kbd> <kbd>↓</kbd>', '回看前文、下拉长文或切换选项'],
      ['<kbd>点击选项</kbd> / <kbd>1–4</kbd> / <kbd>A–D</kbd>', '作出抉择'],
      ['<kbd>上一段</kbd> / <kbd>←</kbd> <kbd>→</kbd>', '退回上段或翻阅已读章节'],
      ['<kbd>关闭</kbd> / <kbd>Esc</kbd>', '关闭当前窗口']
    ].map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>').join('')
    + '</dl>'
    + '<div class="skip-wrap"><label class="skip"><input type="checkbox" id="skipGuide"><span>下次不再显示</span></label></div>'
    + '<button type="button" id="openBook">' + (begin ? '〔 开始阅读 〕' : '〔 返回设置 〕') + '</button>'
  );
  dialogSection = 'guide';
  el('skipGuide').checked = !!read('skipGuide');
  el('skipGuide').onchange = e => save('skipGuide', e.target.checked);
  el('openBook').onclick = () => { if (begin) openPrologue(); else settings(); };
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
const decisionMeta = el('decisionMeta');
const decisionCue = el('decisionCue');
const previous = el('previous');
const jumpLatest = el('jumpLatest');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const isStill = () => opt.reduced || reducedMotion.matches;
reducedMotion.addEventListener?.('change', () => {
  syncDustLoop();
  ensureStageTick();
});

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

function syncDecisionCue() {
  const unit = el('decision');
  if (!unit || unit.hidden || options.children.length <= 1) {
    if (decisionMeta) decisionMeta.hidden = true;
    if (decisionCue) decisionCue.hidden = true;
    return;
  }
  const total = options.children.length;
  const overflow = unit.scrollHeight - unit.clientHeight > 4;
  const remaining = unit.scrollHeight - unit.clientHeight - unit.scrollTop;
  if (decisionMeta) {
    decisionMeta.textContent = overflow && remaining > 4 ? '共 ' + total + ' 项 · 可下滑查看更多' : '共 ' + total + ' 项';
    decisionMeta.hidden = false;
  }
  if (decisionCue) {
    decisionCue.hidden = !(overflow && remaining > 4);
  }
}

function displayDecision() {
  const unit = el('decision');
  const last = rows.at(-1);
  const available = options.children.length && last && !reading.isReviewing && !(motion && motion !== 'unlock' && goal !== reading.unlockedIndex);
  unit.hidden = !available;
  wheel.classList.toggle('decision-open', !!available);
  syncScrollCue();
  syncDecisionCue();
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
function hasPrevChapter() {
  return (viewing >= 0 ? viewing : journal.length - 1) > 0;
}
function arrowNode(direction, landing = 'cursor', { silent = false, focusOverride = null } = {}) {
  cancelEnding();
  if (!r || modal.open) return;
  const idx = viewing >= 0 ? viewing : journal.length - 1;
  const target = idx + direction;
  if (target < 0 || target >= journal.length) return;
  interruptTurn();
  if (viewing < 0) {
    bookmark = snapshot();
  } else {
    storeScroll();
    r.cursor = { focus: reading.focusedIndex, scrolls: reading.readingHistory.map(b => b.scroll) };
  }
  const saved = bookmark;
  if (target === journal.length - 1) {
    viewing = -1;
    bookmark = null;
    restoring = true;
    const targetState = landing === 'start'
      ? { ...saved, focus: 0 }
      : (landing === 'end' ? { ...saved, focus: saved.p } : saved);
    start(saved.path, saved.p, targetState);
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
    const targetFocus = Number.isInteger(focusOverride)
      ? clamp(focusOverride, 0, p)
      : (landing === 'start' ? 0 : (landing === 'end' ? p : clamp(r.cursor?.focus ?? p, 0, p)));
    mountReader(targetFocus);
  }
  if (!silent) pageEffect(direction);
}
function jumpToLatest() {
  if (jumpLatest) jumpLatest.blur();
  if (!r || modal.open) return;
  if (reading.isAnimating) interruptTurn(true);
  if (busy()) return;
  if (viewing >= 0) {
    arrowNode(journal.length - 1 - viewing, 'end');
    if (isEmptyStopState(r) && endingOwner === r) openEarnedCard(r, { playUnlock: false });
    return;
  }
  if (reading.isReviewing) {
    storeScroll();
    manualUntil = 0;
    animateTo(reading.unlockedIndex, 'return');
  }
}
function historyArt() {
  if (!r) return;
  const i = reading.focusedIndex;
  if (i >= 0 && i <= p) renderFrame(i, false);
}
function advance() {
  if (!r || modal.open) return;
  interruptTurn(true);
  forward(true);
}

let armed = false, keyScrollTimer = 0;
function scrollParagraphByKey(dir, repeating = false) {
  if (!para || para.scrollHeight <= para.clientHeight + 1) return false;
  const canScroll = dir > 0
    ? para.scrollTop + para.clientHeight < para.scrollHeight - 1
    : para.scrollTop > 1;
  if (!canScroll) return false;
  interruptTurn();
  manualUntil = Date.now() + 3000;
  const line = parseFloat(getComputedStyle(para).lineHeight) || parseFloat(getComputedStyle(wheel).lineHeight) || 36;
  const step = repeating
    ? Math.max(line * 1.4, Math.round(para.clientHeight * 0.25))
    : Math.max(line * 2.2, Math.round(para.clientHeight * 0.45));
  para.scrollBy({ top: dir * step, behavior: (repeating || isStill()) ? 'instant' : 'smooth' });
  edgeInk(para);
  clearTimeout(keyScrollTimer);
  keyScrollTimer = setTimeout(() => { storeScroll(); autosave(); }, 180);
  return true;
}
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
    if (dialogSection === 'guide' && e.key === 'Enter' && !e.repeat && (!e.target.closest('input,button,a') || e.target === el('openBook'))) {
      e.preventDefault();
      e.stopPropagation();
      const btn = el('openBook');
      if (btn) btn.click();
    }
    return;
  }
  if (!r) {
    if (!prologue.hidden && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === 'Escape') {
        e.preventDefault();
        menu({ cover: false });
        return;
      }
      if (e.key === ' ' && !e.repeat) {
        e.preventDefault();
        if (!prologueState.finished) finishPrologue();
        else enterStoryFromPrologue();
        return;
      }
      if (e.key === 'Enter' && !e.repeat) {
        e.preventDefault();
        if (!prologueState.finished) advancePrologueParagraph();
        else enterStoryFromPrologue();
        return;
      }
      return;
    }
    if (!home.hidden && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (home.dataset.phase === 'cover') {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          revealHomeMenu();
        }
        return;
      }
      if (e.key.startsWith('Arrow')) {
        const items = Array.from(home.querySelectorAll('.home-actions button:not(:disabled)'));
        if (items.length) {
          e.preventDefault();
          const cur = items.indexOf(document.activeElement);
          const step = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
          const idx = cur < 0 ? 0 : (cur + items.length + step) % items.length;
          items[idx].focus({ preventScroll: true });
        }
        return;
      }
      if (e.key === 'Enter' && !e.repeat) {
        if (document.activeElement?.matches('#home button:not(.primary)')) return;
        e.preventDefault();
        guide(true);
      }
    }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const keys = ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape', '1', '2', '3', '4', 'a', 'b', 'c', 'd', 'A', 'B', 'C', 'D'];
  if (!keys.includes(e.key)) return;
  const choice = options.children.length && !reading.isReviewing && viewing < 0;
  if (e.repeat) {
    e.preventDefault();
    if (!choice && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      scrollParagraphByKey(e.key === 'ArrowDown' ? 1 : -1, true);
    }
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.matches('nav button:focus-visible,footer button:focus-visible') && document.activeElement !== next) return;
  e.preventDefault();
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { arrowNode(e.key === 'ArrowLeft' ? -1 : 1); return; }
  if (e.key === 'Escape') {
    if (viewing >= 0) arrowNode(journal.length - 1 - viewing, 'end');
    else askConfirm('返回首页', '当前进度已自动保存，是否返回首页？', () => menu(), '返回首页');
    return;
  }
  if (choice) {
    interruptTurn();
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const buttons = Array.from(options.children);
      if (e.key === 'ArrowUp') {
        if (picked <= 0 && reading.focusedIndex > 0) {
          picked = -1;
          armed = false;
          markChoice();
          document.activeElement?.blur();
          manualUntil = Date.now() + 3000;
          animateTo(reading.focusedIndex - 1, 'snap');
          return;
        }
        const nextPicked = picked > 0 ? picked - 1 : 0;
        if (nextPicked !== picked) {
          picked = nextPicked;
          playSfxById('ui_hover', 0.28);
        }
      } else {
        const nextPicked = picked < 0 ? 0 : Math.min(buttons.length - 1, picked + 1);
        if (nextPicked !== picked) {
          picked = nextPicked;
          playSfxById('ui_hover', 0.28);
        }
      }
      armed = true;
      markChoice();
      buttons[picked].focus();
      buttons[picked].scrollIntoView({ block: 'nearest' });
    } else if (/^[1-4a-d]$/i.test(e.key)) {
      const i = /^[1-4]$/.test(e.key) ? Number(e.key) - 1 : e.key.toLowerCase().charCodeAt(0) - 97;
      options.children[i]?.click();
    } else if (e.key === 'Enter' && armed && picked >= 0) {
      options.children[picked]?.click();
    }
    return;
  }
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (scrollParagraphByKey(e.key === 'ArrowDown' ? 1 : -1, false)) return;
    interruptTurn();
    if (e.key === 'ArrowUp') {
      if (reading.focusedIndex > 0) {
        manualUntil = Date.now() + 3000;
        animateTo(reading.focusedIndex - 1, 'snap');
      } else if (hasPrevChapter()) {
        arrowNode(-1, 'end');
      }
    } else {
      if (reading.focusedIndex < reading.unlockedIndex) {
        manualUntil = Date.now() + 3000;
        animateTo(reading.focusedIndex + 1, 'snap');
      } else if (viewing >= 0) {
        arrowNode(1, 'start');
      }
    }
  } else if (e.key === 'Enter' || e.key === ' ') {
    advance();
  }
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
  syncDecisionCue();
  ensureStageTick();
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
  const canPrevChapter = hasPrevChapter();
  previous.disabled = (reading.focusedIndex === 0 && !canPrevChapter) || moving;
  previous.textContent = (reading.focusedIndex === 0 && canPrevChapter) ? '‹ 上一章' : '‹ 上一段';
  const isBacktracking = viewing >= 0 || reading.isReviewing;
  const latestState = viewing >= 0 ? journal.at(-1) : r;
  const isEndedReview = !!(latestState && latestState.page.end && (latestState.completed || endingOwner === latestState));
  if (jumpLatest) {
    jumpLatest.hidden = !isBacktracking;
    jumpLatest.disabled = !isBacktracking || moving;
    jumpLatest.textContent = isEndedReview ? '回到结尾' : '回到最新进度';
  }
  speech.hidden = !queue.length;
  speech.inert = moving;
  next.hidden = viewing < 0 && choices && !reading.isReviewing;
  next.disabled = !!gesture?.mode || !!wheelMode;
  const ending = p === r.page.blocks.length - 1 && r.page.end;
  next.textContent = viewing >= 0
    ? (reading.focusedIndex < reading.unlockedIndex ? '下一段 ›' : '下一章 ›')
    : (reading.isReviewing ? '下一段 ›' : (ending ? (endingOwner === r ? '查看结局' : '读至篇末') : '继续 ›'));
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
  syncReviewVoice(index, { replay: !restoring });
  displayDecision();
  followVoice();
  syncScrollCue();
  syncDecisionCue();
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
  voicedState = null;
  voicedIndex = -1;
  layers.replaceChildren();
  wheel.classList.remove('decision-open');
  syncScrollCue();
  syncDecisionCue();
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
  if (!event.isPrimary || event.button !== 0 || modal.open || wheelMode || pointerStartedOnChoice || performance.now() < choiceLockUntil || !canDrag()) return;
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
const decisionEl = el('decision');
if (decisionEl) {
  decisionEl.addEventListener('scroll', syncDecisionCue, { passive: true });
}
if (decisionCue) {
  decisionCue.addEventListener('click', event => {
    event.stopPropagation();
    const unit = el('decision');
    if (!unit) return;
    const step = Math.max(88, unit.clientHeight * 0.65);
    unit.scrollBy({ top: step, behavior: (opt.reduced || reducedMotion.matches) ? 'instant' : 'smooth' });
  });
}

function back() {
  previous.blur();
  if (busy()) return;
  if (reading.focusedIndex > 0) {
    storeScroll();
    manualUntil = Date.now() + 3000;
    animateTo(reading.focusedIndex - 1);
  } else if (hasPrevChapter()) {
    arrowNode(-1, 'end');
  }
}
new ResizeObserver(() => {
  if (r && rows.length && wheel.clientHeight) measure();
  syncDecisionCue();
}).observe(wheel);

// ---------- Web Audio 3-Stage BGM Mixer + Dual-Audio Fallback ----------
let path = [], p = 0, r, queue = [], track = '', part = -1, wasPlayingBeforeModal = false, place = -1;
let voiceFrame = 0, choiceLockUntil = 0, pointerStartedOnChoice = false, pointerResetTimer = 0;
document.addEventListener('pointerdown', event => {
  clearTimeout(pointerResetTimer);
  pointerStartedOnChoice = !!(event.target instanceof Element && event.target.closest('#decision'));
}, true);
for (const name of ['pointerup', 'pointercancel']) {
  document.addEventListener(name, () => {
    clearTimeout(pointerResetTimer);
    pointerResetTimer = setTimeout(() => { pointerStartedOnChoice = false; }, 0);
  }, true);
}
const voice = new Audio();
const activeAmbience = new Map();
const activeOneShots = new Set();
const sfxTimers = new Set();
let activeSting = null;
let prevBgmBeforeArchive = null;
let returnToEarnedAfterModal = false;
let suppressModalClose = false;
let voicedState = null, voicedIndex = -1;
function clearSfxTimers() {
  for (const tid of sfxTimers) clearTimeout(tid);
  sfxTimers.clear();
}
function stopAmbienceBeds() {
  for (const a of activeAmbience.keys()) {
    try { a.pause(); } catch {}
  }
  activeAmbience.clear();
}
function stopAmbience() {
  clearSfxTimers();
  stopAmbienceBeds();
}
function stopSting() {
  if (activeSting) {
    try { activeSting.pause(); } catch {}
    activeSting = null;
  }
}

const bgmBuffers = new Map();
const bgmPending = new Map();
let bgmWarmTimer = 0;
function bgmUrlsForNode(nodeId, seen = new Set()) {
  if (!nodeId || seen.has(nodeId)) return [];
  seen.add(nodeId);
  const node = nodes[nodeId];
  if (!node) return [];
  if (node.type === 'gate') {
    const out = [];
    for (const rule of (node.rules || [])) out.push(...bgmUrlsForNode(rule.to, seen));
    if (node.default) out.push(...bgmUrlsForNode(node.default, seen));
    return out;
  }
  const m = Math.max(0, ' ABCDE'.indexOf(node.route));
  const url = AUDIO_CONFIG.byNode?.[nodeId] || AUDIO_CONFIG.bgm[String(m)];
  return url ? [url] : [];
}
function preloadBgm(url) {
  if (!url || bgmBuffers.has(url)) return Promise.resolve(bgmBuffers.get(url) || null);
  if (bgmPending.has(url)) return bgmPending.get(url);
  const c = ensureBgmNodes();
  if (!c) return Promise.resolve(null);
  const promise = fetch(url)
    .then(res => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.arrayBuffer();
    })
    .then(ab => c.decodeAudioData(ab))
    .then(buf => {
      bgmBuffers.set(url, buf);
      return buf;
    })
    .catch(() => null)
    .finally(() => { bgmPending.delete(url); });
  bgmPending.set(url, promise);
  return promise;
}
function warmUpcomingBgm(nodeId = '') {
  const targets = new Set();
  if (!nodeId) {
    if (AUDIO_CONFIG.bgm['0']) targets.add(AUDIO_CONFIG.bgm['0']);
  } else {
    const node = nodes[nodeId];
    for (const ch of (node?.choices || [])) {
      for (const u of bgmUrlsForNode(ch.to)) targets.add(u);
    }
    if (node?.choices?.length === 1 && node.choices[0].to) {
      const nextNode = nodes[node.choices[0].to];
      for (const ch of (nextNode?.choices || [])) {
        for (const u of bgmUrlsForNode(ch.to)) targets.add(u);
      }
    }
    if (!node?.choices?.length) {
      const stingUrl = endingStingUrlFor(nodeId);
      if (stingUrl) targets.add(stingUrl);
    }
  }
  const list = [...targets].filter(u => u && u !== track && !bgmBuffers.has(u) && !bgmPending.has(u));
  if (!list.length) return;
  clearTimeout(bgmWarmTimer);
  const run = () => { list.forEach(u => preloadBgm(u)); };
  const delay = !nodeId ? 2200 : 120;
  if (typeof requestIdleCallback === 'function') {
    bgmWarmTimer = setTimeout(() => requestIdleCallback(run, { timeout: 600 }), delay);
  } else {
    bgmWarmTimer = setTimeout(run, delay);
  }
}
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
  pendingResume: false,
  fadeActive: false,
  pair: [new Audio(), new Audio()],
  activeIdx: 0,
  fadeTimer: 0
};
bgmMixer.pair[0].loop = true;
bgmMixer.pair[1].loop = true;
bgmMixer.pair[0].preload = 'auto';
bgmMixer.pair[1].preload = 'auto';

function ensureBgmNodes() {
  const c = getSoundContext();
  if (!c) return null;
  if (!bgmMixer.master) {
    bgmMixer.master = c.createGain();
    bgmMixer.duck = c.createGain();
    bgmMixer.master.gain.value = opt.mute ? 0 : opt.music / 100;
    bgmMixer.duck.gain.value = 1;
    bgmMixer.duck.connect(bgmMixer.master).connect(c.destination);
    c.onstatechange = () => {
      if (c.state === 'running') {
        bgmMixer.pendingResume = false;
        bgmSyncVolumes();
      }
    };
  }
  return c;
}
function isVoiceActive() {
  return (!voice.paused && !voice.muted && voice.volume > 0 && part >= 0)
    || (!albumVoice.paused && !albumVoice.muted && albumVoice.volume > 0)
    || (prologueState.active && !prologueVoice.paused && !prologueVoice.muted && prologueVoice.volume > 0);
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
  } else if (!bgmMixer.fadeActive) {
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
function safeSeek(audio, offset) {
  if (audio._pendingSeek) {
    audio.removeEventListener('loadedmetadata', audio._pendingSeek);
    audio._pendingSeek = null;
  }
  const target = Math.max(0, Number.isFinite(offset) ? offset : 0);
  if (target <= 0) return;
  const apply = () => {
    audio._pendingSeek = null;
    try { audio.currentTime = target; } catch {}
  };
  if (audio.readyState >= 1) apply();
  else {
    audio._pendingSeek = apply;
    audio.addEventListener('loadedmetadata', apply, { once: true });
  }
}
function bgmFallbackPlay(url, startOffset = 0) {
  bgmMixer.usingFallback = true;
  bgmMixer.fadeActive = true;
  clearInterval(bgmMixer.fadeTimer);
  const prev = bgmMixer.pair[bgmMixer.activeIdx];
  bgmMixer.activeIdx = 1 - bgmMixer.activeIdx;
  const nextA = bgmMixer.pair[bgmMixer.activeIdx];
  nextA.src = url;
  safeSeek(nextA, startOffset);
  nextA.volume = 0;
  const p = nextA.play();
  if (p && typeof p.then === 'function') {
    p.then(() => { bgmMixer.pendingResume = false; }).catch(() => { bgmMixer.pendingResume = true; });
  }
  const startV = prev.volume;
  const started = performance.now();
  bgmMixer.fadeTimer = setInterval(() => {
    const k = clamp((performance.now() - started) / 220, 0, 1);
    const targetV = (opt.mute ? 0 : opt.music / 100) * (isVoiceActive() ? 0.355 : 1);
    prev.volume = clamp(startV * (1 - k), 0, 1);
    nextA.volume = clamp(targetV * k, 0, 1);
    if (k >= 1) {
      clearInterval(bgmMixer.fadeTimer);
      bgmMixer.fadeActive = false;
      prev.pause();
      bgmSyncVolumes();
    }
  }, 25);
}
async function bgmSetTrack(url, startOffset = 0) {
  if (!url) { bgmStop(0.22); return; }
  const isSwitch = bgmMixer.url !== url;
  const myToken = ++bgmMixer.token;
  bgmMixer.url = url;
  track = url;
  const c = ensureBgmNodes();
  if (!c) { bgmFallbackPlay(url, startOffset); return; }
  // Streaming-first: if buffer is not yet decoded in memory, stream immediately via HTMLAudioElement
  // instead of awaiting the full 1.15 MB download+decode (avoids 4-6s silence & duplicate download).
  if (!bgmBuffers.has(url)) {
    if (isSwitch && bgmMixer.source && bgmMixer.fade) {
      const now = c.currentTime;
      const oldSrc = bgmMixer.source;
      const oldFade = bgmMixer.fade;
      bgmMixer.source = null;
      bgmMixer.fade = null;
      oldFade.gain.cancelScheduledValues(now);
      oldFade.gain.setValueAtTime(oldFade.gain.value, now);
      oldFade.gain.linearRampToValueAtTime(0.0001, now + 0.22);
      try { oldSrc.stop(now + 0.25); } catch {}
    }
    bgmFallbackPlay(url, startOffset);
    return;
  }
  try {
    const buf = bgmBuffers.get(url);
    if (myToken !== bgmMixer.token) return;
    bgmMixer.usingFallback = false;
    bgmMixer.fadeActive = false;
    clearInterval(bgmMixer.fadeTimer);
    bgmMixer.pair[0].pause();
    bgmMixer.pair[1].pause();
    const now = c.currentTime;
    if (bgmMixer.source && bgmMixer.fade) {
      const oldSrc = bgmMixer.source;
      const oldFade = bgmMixer.fade;
      oldFade.gain.cancelScheduledValues(now);
      oldFade.gain.setValueAtTime(oldFade.gain.value, now);
      oldFade.gain.linearRampToValueAtTime(0.0001, now + 0.22);
      try { oldSrc.stop(now + 0.25); } catch {}
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const fade = c.createGain();
    fade.gain.setValueAtTime(0.0001, now);
    fade.gain.linearRampToValueAtTime(1, now + 0.22);
    src.connect(fade).connect(bgmMixer.duck);
    const offset = buf.duration ? (Math.max(0, startOffset || 0) % buf.duration) : 0;
    src.start(now, offset);
    bgmMixer.source = src;
    bgmMixer.fade = fade;
    bgmMixer.startedAt = now;
    bgmMixer.startOffset = offset;
    bgmSyncVolumes();
    if (c.state === 'suspended') {
      bgmMixer.pendingResume = true;
      c.resume().catch(() => {});
      const probe = bgmMixer.pair[bgmMixer.activeIdx];
      probe.src = url;
      safeSeek(probe, offset);
      probe.volume = clamp((opt.mute ? 0 : opt.music / 100) * (isVoiceActive() ? 0.355 : 1), 0, 1);
      const pr = probe.play();
      if (pr && typeof pr.then === 'function') {
        pr.then(() => {
          if (myToken !== bgmMixer.token || c.state === 'running') {
            probe.pause();
            return;
          }
          try { src.stop(); } catch {}
          if (bgmMixer.source === src) { bgmMixer.source = null; bgmMixer.fade = null; }
          bgmMixer.usingFallback = true;
          bgmMixer.pendingResume = false;
          bgmSyncVolumes();
        }).catch(() => {
          if (myToken === bgmMixer.token) probe.pause();
        });
      }
    } else {
      bgmMixer.pendingResume = false;
    }
  } catch {
    if (myToken === bgmMixer.token) {
      try { bgmFallbackPlay(url, startOffset); } catch {}
    }
  }
}
function bgmStop(fadeSec = 0.4) {
  bgmMixer.token++;
  bgmMixer.pendingResume = false;
  bgmMixer.fadeActive = false;
  bgmMixer.url = '';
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
    if (isAmb) stopAmbienceBeds();
    const a = new Audio(url);
    a.volume = clamp(opt.fx / 100 * gainScale, 0, 1);
    const r = rate + (rateJitter ? (Math.random() * 2 - 1) * rateJitter : 0);
    if (r !== 1) a.playbackRate = clamp(r, 0.75, 1.35);
    if (isAmb) {
      activeAmbience.set(a, gainScale);
      a.onended = a.onerror = () => activeAmbience.delete(a);
    } else {
      const rec = { a, gainScale };
      activeOneShots.add(rec);
      a.onended = a.onerror = () => activeOneShots.delete(rec);
    }
    a.play().catch(() => {
      if (isAmb) activeAmbience.delete(a);
      else for (const rec of activeOneShots) if (rec.a === a) activeOneShots.delete(rec);
    });
  } catch {}
}
function volumes() {
  voice.volume = (opt.mute || opt.voiceMute) ? 0 : opt.voice / 100 * (voiceGain[queue[part]?.i] ?? 1);
  voice.defaultPlaybackRate = voice.playbackRate = opt.voiceRate || 1.0;
  voice.preservesPitch = true;
  if (!albumVoice.paused) {
    albumVoice.volume = (opt.mute || opt.voiceMute) ? 0 : opt.voice / 100;
    albumVoice.defaultPlaybackRate = albumVoice.playbackRate = opt.voiceRate || 1.0;
  }
  if (prologueState.active) {
    prologueVoice.volume = (opt.mute || opt.voiceMute) ? 0 : clamp(opt.voice / 100, 0, 1);
    prologueVoice.defaultPlaybackRate = prologueVoice.playbackRate = opt.voiceRate || 1.0;
    prologueVoice.preservesPitch = true;
    if (opt.mute || !opt.fx) setPrologueScratch(0);
  }
  for (const [a, gainScale] of activeAmbience) {
    a.volume = (opt.mute || !opt.fx) ? 0 : clamp(opt.fx / 100 * gainScale, 0, 1);
  }
  for (const rec of activeOneShots) {
    rec.a.volume = (opt.mute || !opt.fx) ? 0 : clamp(opt.fx / 100 * rec.gainScale, 0, 1);
  }
  if (activeSting) {
    activeSting.volume = (opt.mute || !opt.music) ? 0 : Math.min(1, opt.music / 100 * 1.1);
  }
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
  const nextLit = current && !current.classList.contains('lit-sentence') ? current : null;
  if (old !== nextLit) {
    old?.classList.remove('lit');
    nextLit?.classList.add('lit');
  }
  if (voice.paused || gesture || wheelMode || reading.isAnimating || Date.now() < manualUntil) return;
  if (reading.speakingIndex !== reading.focusedIndex) return;
  if (!current || performance.now() < followAfter || node.scrollHeight <= node.clientHeight) return;
  const bounds = node.getBoundingClientRect();
  const rect = current.getBoundingClientRect();
  if (rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1) {
    const lineHeight = parseFloat(getComputedStyle(node).lineHeight);
    const margin = Math.max(0, (bounds.height - rect.height) / 2);
    const raw = node.scrollTop + rect.top - bounds.top - margin;
    const target = clamp(Math.round(raw / lineHeight) * lineHeight, 0, node.scrollHeight - node.clientHeight);
    if (Math.abs(node.scrollTop - target) > 1) {
      node.scrollTo({ top: target, behavior: isStill() ? 'instant' : 'smooth' });
      followAfter = performance.now() + 380;
    }
  }
}
function voiceTick() {
  followVoice();
  if (!voice.paused && part >= 0) voiceFrame = requestAnimationFrame(voiceTick);
}
function stopVoice() {
  const prevSpeaking = reading.speakingIndex;
  cutPerformance();
  voice.onended = null;
  voice.onerror = null;
  if (voice._pendingSeek) {
    voice.removeEventListener('loadedmetadata', voice._pendingSeek);
    voice._pendingSeek = null;
  }
  voice.pause();
  cancelAnimationFrame(voiceFrame);
  part = -1;
  reading.speakingIndex = -1;
  layers.querySelectorAll('.lit, .lit-sentence').forEach(node => node.classList.remove('lit', 'lit-sentence'));
  if (prevSpeaking >= 0) {
    const entry = reading.readingHistory[prevSpeaking];
    if (entry?.element) {
      const scroll = entry.element.scrollTop;
      fillParagraph(entry.element, entry, -1);
      entry.element.scrollTop = scroll;
    }
  }
  pauseBtn.textContent = '播放';
  volumes();
  ensureStageTick();
}
function syncReviewVoice(index, { replay = true } = {}) {
  if (!r) return;
  queue = reading.readingHistory[index]?.clips || [];
  if (voicedState === r && voicedIndex === index) {
    refreshControls();
    return;
  }
  stopVoice();
  voicedState = r;
  voicedIndex = index;
  if (replay && queue.length && !modal.open) {
    speak(0, 0, false, index);
  }
  refreshControls();
}
const voicePreloader = new Audio();
voicePreloader.preload = 'auto';
let preloadedVoiceUrl = '';
function warmNextVoice(index, state, blockIdx) {
  let nextUrl = '';
  if (queue[index + 1]) {
    nextUrl = asset('assets/audio/voices/' + voiceFile[queue[index + 1].i] + '.mp3');
  } else {
    const nextBlock = state?.page?.blocks?.[blockIdx + 1];
    if (nextBlock) {
      const targetId = [bookId, guestId].includes(state.id) ? story.start : state.id;
      const nextClip = clips.find(clip => clip.id === targetId && clip.t === nextBlock.text);
      if (nextClip) nextUrl = asset('assets/audio/voices/' + voiceFile[nextClip.i] + '.mp3');
    }
  }
  if (nextUrl && nextUrl !== preloadedVoiceUrl) {
    preloadedVoiceUrl = nextUrl;
    voicePreloader.src = nextUrl;
  }
}

function speak(index, time = 0, wait = false, targetIndex = reading.focusedIndex) {
  stopVoice();
  if (!queue[index]) { recordEnding(); return; }
  part = index;
  reading.speakingIndex = targetIndex;
  voicedState = r;
  voicedIndex = targetIndex;
  voice.src = asset('assets/audio/voices/' + voiceFile[queue[index].i] + '.mp3');
  safeSeek(voice, time);
  warmNextVoice(index, r, targetIndex);
  volumes();
  followAfter = 0;
  voice.onended = () => { if (voice.ended && part === index) speak(index + 1, 0, false, targetIndex); };
  voice.onerror = () => {
    if (part !== index) return;
    if (queue[index + 1]) speak(index + 1, 0, false, targetIndex);
    else { stopVoice(); recordEnding(); }
  };
  if (!wait) {
    const p = voice.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (!voice.paused && part === index) {
          pauseBtn.textContent = '暂停';
          volumes();
          ensureStageTick();
        }
      }).catch(() => {});
    }
  }
  syncHighlight();
  ensureStageTick();
}
function onVoiceActive() {
  if (!voice.paused && part >= 0) pauseBtn.textContent = '暂停';
  volumes();
  cancelAnimationFrame(voiceFrame);
  voiceTick();
  ensureStageTick();
}
voice.onplay = onVoiceActive;
voice.onplaying = onVoiceActive;
voice.onpause = () => { if (voice.paused) pauseBtn.textContent = '播放'; volumes(); ensureStageTick(); };
function pauseVoice() {
  if (part < 0) speak(0);
  else if (voice.paused) voice.play().catch(() => {});
  else voice.pause();
}

// ---------- Save / Load ----------
function snapshot() {
  if (viewing >= 0 && bookmark) return { ...bookmark, date: new Date().toLocaleString(), historyNode: viewing, historyFocus: reading.focusedIndex, historyY: para.scrollTop };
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
    y: para.scrollTop,
    focus: reading.focusedIndex,
    scrolls: reading.readingHistory.map(x => x.scroll),
    part,
    time: voice.currentTime,
    music: bgmCurrentTime(),
    paused: modal.open ? !wasPlayingBeforeModal : voice.paused,
    date: new Date().toLocaleString(),
    place
  };
}
function autosave() {
  if (r && viewing < 0 && !restoring) save('auto', snapshot());
}

function start(a, i = 0, state) {
  closePrologue();
  getSoundContext();
  clearStage();
  cancelEnding();
  endingOwner = null;
  viewing = -1;
  bookmark = null;
  journal = Array.from({ length: a.length + 1 }, (_, d) => {
    const expected = readPage(a.slice(0, d));
    const visit = state?.visits?.[d];
    const node = visit && visit.id === expected.id && Object.hasOwn(nodes, visit.id) && nodes[visit.id].type !== 'gate' ? nodes[visit.id] : null;
    if (!node || !Array.isArray(visit.blocks) || !Array.isArray(visit.choices)) return expected;
    const blocks = [];
    for (const idx of visit.blocks) {
      const b = Number.isInteger(idx) ? node.blocks[idx] : null;
      if (b) blocks.push({ kind: b.kind, text: b.text });
      else if (node.type === 'stop' && idx === -1) blocks.push({ kind: 'heading', text: '终' });
      else return expected;
    }
    const choices = [];
    for (const index of visit.choices) {
      const ch = Number.isInteger(index) ? node.choices[index] : null;
      if (!ch) return expected;
      choices.push({ label: ch.label, text: ch.text, index });
    }
    const safeCursor = isPlainObject(visit.cursor) && Number.isInteger(visit.cursor.focus)
      ? { focus: visit.cursor.focus, scrolls: Array.isArray(visit.cursor.scrolls) ? visit.cursor.scrolls.map(x => Number.isFinite(x) ? x : 0) : [] }
      : (Number.isInteger(visit.cursor) ? { focus: visit.cursor, scrolls: [] } : undefined);
    return {
      id: node.id,
      completed: !!visit.completed,
      flags: Array.isArray(visit.flags) ? visit.flags : expected.flags,
      cursor: safeCursor,
      page: { title: node.title, blocks, choices, end: !node.choices.length }
    };
  });
  for (const [d, statePage] of journal.entries()) {
    const visit = state?.visits?.[d];
    if (visit?.id === statePage.id && Array.isArray(visit.frames)) {
      statePage.frames = visit.frames.map(f => f && Number.isInteger(f.scene) && f.scene >= 0 && f.scene <= 14 && Number.isInteger(f.music) && f.music >= 0 && f.music < 6 ? f : null);
    }
    statePage.selected = a[d];
  }
  returnToEarnedAfterModal = false;
  prevBgmBeforeArchive = null;
  if (modal.open) {
    suppressModalClose = true;
    modalReturnFocus = null;
    wasPlayingBeforeModal = false;
    modal.close();
  }
  resetGestures();
  stopVoice();
  stopAmbience();
  stopSting();
  prevBgmBeforeArchive = null;
  home.hidden = true;
  game.hidden = false;
  path = [...a];
  p = i;
  r = journal.at(-1);
  if (r.completed) {
    endingOwner = r;
    el('earnedTitle').textContent = '《' + cleanEndingTitle(r.id === '尾声' ? nodes['结局五'].title : r.page.title) + '》';
    if (r.page.end && !album[r.id]) {
      album[r.id] = { time: Date.now(), sections: buildEndingSections(r) };
      save('album', album);
    }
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
  if (reading.isReviewing) manualUntil = Date.now() + 3000;
  const willJumpHistory = !!(state && Number.isInteger(state.historyNode) && state.historyNode >= 0 && state.historyNode < journal.length - 1);
  const safeMusic = Number.isFinite(state?.music) && state.music >= 0 ? state.music : 0;
  preparePage(safeMusic, !willJumpHistory);
  if (state) { picked = Number.isInteger(state.picked) ? state.picked : -1; armed = !!state.armed; markChoice(); }
  mountReader(focus);
  queue = reading.readingHistory[focus]?.clips || [];
  voicedState = r;
  voicedIndex = focus;
  if (!willJumpHistory) {
    if (restoring) {
      if (queue.length) speak(0, 0, false, focus);
    } else if (queue.length && state?.part !== -1) {
      const safePart = Number.isInteger(state?.part) && state.part >= 0 && state.part < queue.length ? state.part : 0;
      const safeTime = Number.isFinite(state?.time) && state.time >= 0 ? state.time : 0;
      speak(safePart, safeTime, !!state?.paused, focus);
    }
  }
  refreshControls();
  syncDustLoop();
  if (!willJumpHistory) recordEnding();
  if (willJumpHistory) {
    const targetFocus = clamp(Number.isInteger(state.historyFocus) ? state.historyFocus : 0, 0, journal[state.historyNode].page.blocks.length - 1);
    arrowNode(state.historyNode - journal.length + 1, 'cursor', { silent: true, focusOverride: targetFocus });
    para.scrollTop = Number.isFinite(state.historyY) && state.historyY >= 0 ? state.historyY : 0;
    if (!restoring) save('auto', snapshot());
  } else {
    autosave();
  }
}

function preparePage(musicOffset = 0, allowLive = true) {
  fitScene();
  document.querySelector('article').scrollTop = 0;
  document.activeElement?.blur();
  chapter.textContent = safeTitle(r) + (viewing >= 0 ? ' · 正在回看' : '');
  queue = reading.readingHistory[reading.unlockedIndex].clips;
  armed = false;
  picked = -1;
  options.replaceChildren();
  el('decision').hidden = true;
  if (decisionMeta) decisionMeta.hidden = true;
  if (decisionCue) decisionCue.hidden = true;
  wheel.classList.remove('decision-open');
  options.className = 'choice-hidden';
  options.inert = true;
  const last = p === r.page.blocks.length - 1;
  const choices = r.page.choices;
  if (last && (choices.length > 1 || (choices.length === 1 && choices[0].text !== '继续'))) {
    const source = r;
    el('question').textContent = r.page.blocks[p].text;
    el('decision').hidden = false;
    el('decision').scrollTop = 0;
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
        let lastX = null, lastY = null;
        button.onpointermove = e => {
          const moved = lastX === null || Math.hypot(e.clientX - lastX, e.clientY - lastY) > 6;
          lastX = e.clientX;
          lastY = e.clientY;
          if (picked !== i) {
            picked = i;
            if (moved) armed = false;
            markChoice();
          } else if (moved && armed) {
            armed = false;
          }
        };
        button.onclick = () => { if (source === r && viewing < 0) { interruptTurn(); choose(c.index); } };
      }
      options.append(button);
    }
  }
  syncDecisionCue();
  renderFrame(p, allowLive && viewing < 0 && !restoring, musicOffset);
  if (!queue.length) warmNextVoice(-1, r, p);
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
        delete r.selected;
        delete r.cursor;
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
  preparePage();
  voicedState = r;
  voicedIndex = reading.unlockedIndex;
  const entry = history.at(-1);
  rows.push(entry);
  layers.append(buildRow(entry));
  measure();
  position = initialPosition;
  animateTo(reading.unlockedIndex, 'unlock');
  if (queue.length) speak(0, 0, false, reading.unlockedIndex);
  recordEnding();
  autosave();
}
function busy() {
  return !r || modal.open || reading.isAnimating || gesture || wheelMode;
}
function choose(index) {
  if (busy() || reading.isReviewing || p !== r.page.blocks.length - 1 || !r.page.choices.some(choice => choice.index === index)) return;
  const isChoice = r.page.choices.length > 1 || r.page.choices[0]?.text !== '继续';
  if (isChoice) {
    choiceLockUntil = performance.now() + 450;
    playSfxById('ui_choice', 0.52);
  }
  unlock(index);
}
function forward(fromKeyboard = false) {
  if (!fromKeyboard && (pointerStartedOnChoice || performance.now() < choiceLockUntil)) return;
  if (viewing >= 0) {
    if (reading.isAnimating) interruptTurn(true);
    if (busy()) return;
    if (reading.focusedIndex < reading.unlockedIndex) {
      storeScroll();
      manualUntil = Date.now() + 3000;
      animateTo(reading.focusedIndex + 1);
    } else {
      arrowNode(1, 'start');
    }
    return;
  }
  if (reading.isAnimating) interruptTurn(true);
  if (busy()) return;
  if (reading.isReviewing) {
    storeScroll();
    manualUntil = Date.now() + 3000;
    animateTo(reading.focusedIndex + 1);
    return;
  }
  if (options.children.length) return;
  if (p + 1 < r.page.blocks.length) unlock();
  else if (r.page.end) {
    if (centers.length > reading.focusedIndex && reading.focusedIndex >= 0) {
      position = centers[reading.focusedIndex];
      paint();
    }
    stopVoice();
    if (endingOwner === r) openEarnedCard(r, { playUnlock: false });
    else recordEnding();
  } else {
    choose(r.page.choices[0].index);
  }
}
function revealHomeMenu() {
  if (home.hidden || home.dataset.phase === 'menu') return;
  home.dataset.phase = 'menu';
  if (homeEnterHint) homeEnterHint.innerHTML = '点击「开始游戏」或按 <kbd>Enter</kbd> 开始';
  playSfxById('ui_modal', 0.24, { rate: 1.06 });
  warmAfterCover();
  const primary = home.querySelector('.home-actions .primary');
  if (primary) {
    requestAnimationFrame(() => primary.focus({ preventScroll: true }));
  }
}
home.addEventListener('click', (e) => {
  if (home.dataset.phase === 'cover') {
    e.preventDefault();
    revealHomeMenu();
  }
});

// ---------- Literary Prologue (Pure Torn Parchment Spread + pt-PT Synced Ink + Quill Scratch SFX) ----------
const prologueVoice = new Audio();
prologueVoice.preload = 'auto';
const prologuePreloadPool = new Map();
function warmPrologueAudio(indices) {
  const paras = PROLOGUE_AUDIO?.paragraphs || [];
  for (const idx of indices) {
    if (idx < 0 || idx >= paras.length || prologuePreloadPool.has(idx)) continue;
    try {
      const a = new Audio();
      a.preload = 'auto';
      a.src = paras[idx].file;
      a.load();
      prologuePreloadPool.set(idx, a);
    } catch {}
  }
}
let coverWarmDone = false;
let coverWarmTimer = 0;
function warmAfterCover() {
  if (coverWarmDone) return;
  coverWarmDone = true;
  clearTimeout(coverWarmTimer);
  try {
    document.fonts.load('36px "Letter"', 'No fundo da China fábula história').catch(() => {});
    document.fonts.load('24px "Manuscript"', '一个抄写员的星期天凡夫俗子').catch(() => {});
  } catch {}
  artImage('assets/images/paper-folio.webp');
  artImage('assets/images/paper-portrait.webp');
  artImage('assets/images/places/place_00.webp');
  warmPrologueAudio([0, 1]);
}
const prologueMeter = document.createElement('canvas').getContext('2d');
const prologueState = {
  active: false,
  finished: false,
  para: 0,
  paraMs: 0,
  waitStartedAt: 0,
  audioPara: -1,
  audioFailed: false,
  lines: [],
  paraTotalMs: [],
  frame: 0,
  lastTick: 0,
  manualUntil: 0,
  singleCol: false,
  resizeTimer: 0,
  scratchGain: null,
  scratchNodeReady: false,
  fontsReady: false,
  token: 0
};

function arePrologueFontsLoaded() {
  try {
    return document.fonts.check('36px "Letter"', 'No fundo da China fábula história')
      && document.fonts.check('36px "Quill"', 'tocarás tu a campainha?');
  } catch {
    return true;
  }
}

function isMobilePrologue() {
  return window.innerWidth <= 850 || window.innerWidth <= window.innerHeight;
}
function ensurePrologueScratch() {
  if (prologueState.scratchNodeReady) return prologueState.scratchGain;
  const c = getSoundContext();
  if (!c) return null;
  try {
    const noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    src.buffer = noise;
    src.loop = true;
    filter.type = 'bandpass';
    filter.frequency.value = 3150;
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(c.destination);
    src.start();
    prologueState.scratchGain = gain;
    prologueState.scratchNodeReady = true;
    return gain;
  } catch {
    return null;
  }
}
function setPrologueScratch(level) {
  const g = prologueState.scratchGain;
  const c = soundContext;
  if (!g || !c) return;
  const fxScale = (opt.mute || !opt.fx || !prologueState.active) ? 0 : (opt.fx / 100) * 0.055;
  try {
    g.gain.setTargetAtTime(clamp(level * fxScale, 0, 0.12), c.currentTime, 0.018);
  } catch {}
}
function measurePrologue(str, size, font = 'Letter') {
  prologueMeter.font = size + 'px "' + font + '", serif';
  return prologueMeter.measureText(str).width;
}
function preparePrologueLine(str, size, font, paraIdx, group, paraWords, stateCursor) {
  const div = document.createElement('div');
  const c = document.createElement('canvas');
  const ctx2 = c.getContext('2d', { willReadFrequently: true });
  const w = measurePrologue(str, size, font);
  const pad = size * 0.36;
  const ratio = Math.min(2, window.devicePixelRatio || 2);
  div.className = 'prologue-row';
  div.setAttribute('aria-label', str);
  div.style.width = Math.ceil(w) + 'px';
  group.append(div);
  div.append(c);
  c.width = Math.ceil((w + 2 * pad) * ratio);
  c.height = Math.ceil(size * 2 * ratio);
  c.style.width = (c.width / ratio) + 'px';
  c.style.height = (c.height / ratio) + 'px';
  ctx2.scale(ratio, ratio);
  ctx2.font = size + 'px "' + font + '", serif';
  ctx2.fillStyle = paraIdx === 6 ? '#241309' : '#41271a';
  ctx2.fillText(str, pad, size * 1.27);

  const W = c.width;
  const H = c.height;
  const ink = ctx2.getImageData(0, 0, W, H);
  const out = ctx2.createImageData(W, H);
  const a = ink.data;
  const b = out.data;
  const times = new Float32Array(W * H).fill(Infinity);
  const buckets = Array.from({ length: W + 1 }, () => []);
  // Wet ink propagates through connected strokes before drying into warm sepia
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) {
      const k = y * W + x;
      if (!a[k * 4 + 3]) continue;
      const baseline = x + (y - H * 0.51) * 0.29;
      times[k] = Math.min(
        baseline + size * 0.2,
        Math.min(times[k - 1] ?? Infinity, times[k - W] ?? Infinity, times[k - W - 1] ?? Infinity, times[k + W - 1] ?? Infinity) + 0.82
      );
      times[k] = Math.max(baseline - size * 0.21, times[k]);
    }
  }
  for (let x = 0; x < W; x++) {
    for (let y = H - 1; y >= 0; y--) {
      const k = y * W + x;
      if (!a[k * 4 + 3]) continue;
      times[k] = Math.min(times[k], (times[k + W] ?? Infinity) + 0.9);
      buckets[Math.min(W, Math.max(0, Math.round(times[k])))].push(k * 4);
    }
  }
  ctx2.clearRect(0, 0, W, H);

  let prev = -1;
  let dry = -1;
  function draw(t) {
    const end = t >= 1 ? W : Math.floor(clamp(t, 0, 1) * W);
    const settleAt = t >= 1 ? W : end - Math.round(size * 1.3);
    if (end === prev && settleAt === dry) return;
    for (let x = prev + 1; x <= end; x++) {
      for (const k of buckets[x]) {
        b[k] = 28; b[k + 1] = 13; b[k + 2] = 6; b[k + 3] = a[k + 3];
      }
    }
    for (let x = Math.max(0, dry + 1); x <= settleAt; x++) {
      for (const k of buckets[x]) {
        b[k] = a[k]; b[k + 1] = a[k + 1]; b[k + 2] = a[k + 2];
      }
    }
    ctx2.putImageData(out, 0, 0);
    prev = end;
    dry = settleAt;
  }

  // Bind every word token 1:1 to exact pt-PT WordBoundary timestamps (in paragraph-local ms)
  const parts = Array.from(str.matchAll(/[^\s,.:?]+|[,.?:]|\s+/g));
  const stops = [];
  let from = 0;
  for (let pi = 0; pi < parts.length; pi++) {
    const partMatch = parts[pi];
    const v = partMatch[0];
    let to = (pad + measurePrologue(str.slice(0, partMatch.index + v.length), size, font)) / (w + 2 * pad);
    if (partMatch.index + v.length === str.length) to = 1;
    if (/^\s+$/.test(v)) {
      const nextWord = paraWords[stateCursor.wordIdx];
      const nextStart = nextWord ? nextWord[1] : stateCursor.time + 60;
      const start = stateCursor.time;
      const duration = Math.max(20, nextStart - start);
      stops.push({ from, to, start, duration, pen: false });
      stateCursor.time = Math.max(stateCursor.time, start + duration);
      from = to;
    } else if (/^[,.?:]$/.test(v)) {
      const start = stateCursor.time;
      const nextWord = paraWords[stateCursor.wordIdx];
      const avail = nextWord ? Math.max(40, nextWord[1] - start) : 220;
      const duration = v === '?' ? Math.min(260, avail) : Math.min(110, avail * 0.7);
      stops.push({ from, to, start, duration: Math.max(35, duration), pen: true });
      stateCursor.time = start + Math.max(35, duration);
      from = to;
    } else {
      const tw = paraWords[stateCursor.wordIdx++];
      const start = tw ? tw[1] : stateCursor.time;
      const duration = tw ? Math.max(48, tw[2]) : Math.max(120, v.length * 60);
      stops.push({ from, to, start, duration, pen: true });
      stateCursor.time = Math.max(stateCursor.time, start + duration);
      from = to;
    }
  }
  const startMs = stops.length ? stops[0].start : 0;
  const endMs = stops.length ? stops.at(-1).start + stops.at(-1).duration : 0;
  return { paraIndex: paraIdx, div, draw, stops, startMs, endMs, seen: false, done: false };
}

function layoutPrologue() {
  const paras = PROLOGUE_AUDIO.paragraphs;
  const leftCopy = el('prologueLeafLeft').querySelector('.prologue-copy');
  const rightCopy = el('prologueLeafRight').querySelector('.prologue-copy');
  leftCopy.replaceChildren();
  rightCopy.replaceChildren();
  prologueState.lines = [];
  prologueState.paraTotalMs = [];
  prologueState.singleCol = isMobilePrologue();
  prologueState.fontsReady = arePrologueFontsLoaded();

  const width = Math.max(220, leftCopy.clientWidth || (window.innerWidth * 0.4));
  const longest = Math.max(...paras.flatMap(pr => pr.text.split('\n')).map(t => measurePrologue(t, 1, 'Letter')));
  let size;
  if (prologueState.singleCol) {
    size = clamp(width / 14.5, 22, 31);
  } else {
    size = Math.min(40, Math.max(21, Math.min((width - 14) / longest, (window.innerHeight - 110) / 19.2)));
  }

  paras.forEach((pdata, i) => {
    const box = document.createElement('div');
    const font = i === 6 ? 'Quill' : 'Letter';
    const s = i === 6
      ? Math.min(size * 1.48, (width - 12) / measurePrologue(pdata.text, 1, font))
      : size;
    box.className = 'prologue-group' + (i === 6 ? ' is-final' : '');
    box.style.fontSize = s + 'px';
    const targetCopy = prologueState.singleCol ? leftCopy : (i < 3 ? leftCopy : rightCopy);
    targetCopy.append(box);

    const stateCursor = { wordIdx: 0, time: 0 };
    const put = str => {
      const line = preparePrologueLine(str, s, font, i, box, pdata.words, stateCursor);
      prologueState.lines.push(line);
    };
    for (const sentence of pdata.text.split('\n')) {
      let row = '';
      for (const word of sentence.split(' ')) {
        const trial = (row ? row + ' ' : '') + word;
        if (row && measurePrologue(trial, s, font) > width - 12) {
          put(row);
          row = word;
        } else {
          row = trial;
        }
      }
      if (row) put(row);
    }
    const paraLines = prologueState.lines.filter(l => l.paraIndex === i);
    const maxLineEnd = paraLines.length ? Math.max(...paraLines.map(l => l.endMs)) : 0;
    const spokenEnd = Math.max(pdata.endMs || 0, maxLineEnd);
    prologueState.paraTotalMs[i] = spokenEnd + (pdata.pauseAfter || 500);
  });
}

function scrollPrologueToLine(line, instant = false) {
  if (!line || (!instant && performance.now() < prologueState.manualUntil)) return;
  if (prologue.scrollHeight <= prologue.clientHeight + 8) return;
  const rect = line.div.getBoundingClientRect();
  const topBound = prologueState.singleCol ? window.innerHeight * 0.18 : 16;
  const botBound = prologueState.singleCol ? window.innerHeight * 0.72 : window.innerHeight * 0.88;
  if (instant || rect.bottom > botBound || rect.top < topBound) {
    const target = clamp(
      prologue.scrollTop + rect.top - window.innerHeight * (prologueState.singleCol ? 0.42 : 0.46),
      0,
      Math.max(0, prologue.scrollHeight - prologue.clientHeight)
    );
    prologue.scrollTo({ top: target, behavior: (instant || isStill()) ? 'instant' : 'smooth' });
  }
}

function startProloguePara(idx) {
  const paras = PROLOGUE_AUDIO.paragraphs;
  if (idx >= paras.length) {
    onPrologueComplete();
    return;
  }
  prologueState.para = idx;
  prologueState.paraMs = 0;
  prologueState.waitStartedAt = performance.now();
  prologueState.audioPara = idx;
  prologueState.audioFailed = false;
  warmPrologueAudio([idx + 1, idx + 2]);
  for (const l of prologueState.lines) {
    if (l.paraIndex < idx && !l.done) {
      l.draw(1);
      l.done = true;
    }
  }
  const firstLine = prologueState.lines.find(l => l.paraIndex === idx);
  if (firstLine && prologueState.singleCol) {
    firstLine.seen = true;
    scrollPrologueToLine(firstLine, idx === 0);
  }
  const myToken = prologueState.token;
  const pdata = paras[idx];
  const reuseSrc = prologueVoice.src && prologueVoice.src.endsWith(pdata.file);
  prologueVoice.onended = null;
  prologueVoice.onerror = null;
  prologueVoice.pause();
  if (!reuseSrc) prologueVoice.src = pdata.file;
  try { prologueVoice.currentTime = 0; } catch {}
  prologueVoice.volume = (opt.mute || opt.voiceMute) ? 0 : clamp(opt.voice / 100, 0, 1);
  prologueVoice.defaultPlaybackRate = prologueVoice.playbackRate = opt.voiceRate || 1.0;
  prologueVoice.preservesPitch = true;
  prologueVoice.onended = () => {
    if (myToken !== prologueState.token) return;
    bgmSyncVolumes();
    if (isStill() && prologueState.active && idx + 1 < paras.length) {
      startProloguePara(idx + 1);
    }
  };
  prologueVoice.onerror = () => {
    if (myToken !== prologueState.token) return;
    prologueState.audioFailed = true;
    bgmSyncVolumes();
  };
  const playPromise = prologueVoice.play();
  if (playPromise && typeof playPromise.then === 'function') {
    playPromise.then(() => {
      if (myToken !== prologueState.token) { prologueVoice.pause(); return; }
      bgmSyncVolumes();
    }).catch(() => {
      if (myToken === prologueState.token) {
        prologueState.audioFailed = true;
        bgmSyncVolumes();
      }
    });
  }
}

function onPrologueComplete() {
  prologueState.finished = true;
  prologueState.para = PROLOGUE_AUDIO.paragraphs.length;
  setPrologueScratch(0);
  for (const l of prologueState.lines) {
    if (!l.done) { l.draw(1); l.done = true; }
  }
  el('prologueSkip').hidden = true;
  const pf = el('prologueFooter');
  if (pf) pf.classList.add('is-ready');
  const ph = el('prologueEnterHint');
  if (ph) ph.innerHTML = '点击屏幕或按 <kbd>Enter</kbd> 进入正式剧情';
  const goBtn = el('prologueGo');
  if (goBtn) {
    goBtn.disabled = false;
    goBtn.removeAttribute('tabindex');
  }
  if (prologueState.singleCol && prologue.scrollHeight > prologue.clientHeight + 8) {
    prologue.scrollTo({ top: prologue.scrollHeight - prologue.clientHeight, behavior: isStill() ? 'instant' : 'smooth' });
  }
  bgmSyncVolumes();
}

function advancePrologueParagraph() {
  if (!prologueState.active || prologueState.finished) return;
  prologueState.manualUntil = 0;
  const nextIdx = prologueState.para + 1;
  if (nextIdx >= PROLOGUE_AUDIO.paragraphs.length) finishPrologue();
  else startProloguePara(nextIdx);
}

function finishPrologue() {
  if (!prologueState.active) return;
  prologueVoice.onended = null;
  prologueVoice.pause();
  onPrologueComplete();
}

function enterStoryFromPrologue() {
  if (!prologueState.active) return;
  closePrologue();
  start([]);
}

function prologueTick(now) {
  prologueState.frame = 0;
  if (!prologueState.active || prologue.hidden) {
    setPrologueScratch(0);
    return;
  }
  const dt = Math.min(80, Math.max(0, now - prologueState.lastTick));
  prologueState.lastTick = now;
  if (!prologueState.finished && !document.hidden && !modal.open) {
    const i = prologueState.para;
    const rate = opt.voiceRate || 1.0;
    const audioMutedOrOff = opt.mute || opt.voiceMute || prologueState.audioFailed;
    const audioEnded = prologueVoice.ended;
    const audioDriving = !audioMutedOrOff
      && prologueState.audioPara === i
      && !prologueVoice.paused
      && !audioEnded
      && prologueVoice.readyState >= 2;
    const audioBuffering = !audioMutedOrOff
      && prologueState.audioPara === i
      && !audioEnded
      && prologueVoice.readyState < 2
      && (now - prologueState.waitStartedAt) < 4500;
    if (audioDriving) {
      prologueState.paraMs = Math.max(prologueState.paraMs, prologueVoice.currentTime * 1000);
    } else if (audioBuffering) {
      // Hold ink pen while audio buffers over slow network — prevents voice/ink desync
      setPrologueScratch(0);
      if (!prologueState.finished) prologueState.frame = requestAnimationFrame(prologueTick);
      return;
    } else {
      prologueState.paraMs += dt * rate;
    }
    const paraMs = prologueState.paraMs;
    const paraLines = prologueState.lines.filter(l => l.paraIndex === i);
    let penActive = false;
    for (const l of paraLines) {
      if (l.done) continue;
      if (paraMs >= l.endMs) {
        l.draw(1);
        l.done = true;
        continue;
      }
      if (paraMs < l.startMs) break;
      if (!l.seen) {
        l.seen = true;
        scrollPrologueToLine(l);
      }
      let activeStop = null;
      let lastEndedTo = 0;
      for (const s of l.stops) {
        if (paraMs >= s.start + s.duration) {
          lastEndedTo = s.to;
        } else if (paraMs >= s.start) {
          activeStop = s;
          break;
        } else {
          break;
        }
      }
      if (activeStop) {
        const u = clamp((paraMs - activeStop.start) / Math.max(1, activeStop.duration), 0, 1);
        l.draw(activeStop.from + (activeStop.to - activeStop.from) * (u + 0.02 * Math.sin(6.283 * u)));
        if (activeStop.pen && u > 0 && u < 1) penActive = true;
      } else if (lastEndedTo > 0) {
        l.draw(lastEndedTo);
      }
      break;
    }
    setPrologueScratch(penActive ? (0.35 + 0.65 * Math.sin(paraMs * 0.045) ** 2) : 0);

    const audioDone = prologueState.audioFailed || prologueVoice.ended || prologueVoice.paused || opt.mute || opt.voiceMute;
    if (paraMs >= (prologueState.paraTotalMs[i] || 0) && audioDone) {
      startProloguePara(i + 1);
    }
  } else {
    setPrologueScratch(0);
  }
  if (!prologueState.finished) {
    prologueState.frame = requestAnimationFrame(prologueTick);
  }
}

function rerenderProloguePreservingProgress() {
  if (!prologueState.active || prologue.hidden) return;
  const curPara = prologueState.para;
  const curMs = prologueState.paraMs;
  const wasDone = prologueState.finished;
  layoutPrologue();
  if (wasDone) {
    for (const l of prologueState.lines) { l.draw(1); l.done = true; }
  } else {
    for (const l of prologueState.lines) {
      if (l.paraIndex < curPara) { l.draw(1); l.done = true; }
      else if (l.paraIndex === curPara && l.endMs <= curMs) { l.draw(1); l.done = true; }
    }
    const activeLine = prologueState.lines.find(l => l.paraIndex === curPara && !l.done) || prologueState.lines.at(-1);
    scrollPrologueToLine(activeLine, true);
  }
}
function maybeUpgradePrologueFonts() {
  if (prologueState.active && !prologue.hidden && !prologueState.fontsReady && arePrologueFontsLoaded()) {
    rerenderProloguePreservingProgress();
  }
}
document.fonts.addEventListener?.('loadingdone', maybeUpgradePrologueFonts);

async function openPrologue() {
  getSoundContext();
  closePrologue();
  const myToken = ++prologueState.token;
  prologueState.active = true;
  prologueState.finished = false;
  prologueState.para = 0;
  prologueState.paraMs = 0;
  prologueState.manualUntil = 0;
  modalReturnFocus = null;
  home.hidden = true;
  game.hidden = true;
  if (modal.open) {
    wasPlayingBeforeModal = false;
    returnToEarnedAfterModal = false;
    dialogSection = '';
    suppressModalClose = true;
    modal.close();
  }
  prologue.hidden = false;
  prologue.scrollTop = 0;
  document.activeElement?.blur();
  const pf = el('prologueFooter');
  if (pf) pf.classList.remove('is-ready');
  const ph = el('prologueEnterHint');
  if (ph) ph.innerHTML = '点击屏幕或按 <kbd>Enter</kbd> 快进';
  const goBtn = el('prologueGo');
  if (goBtn) {
    goBtn.disabled = true;
    goBtn.setAttribute('tabindex', '-1');
  }
  el('prologueSkip').hidden = false;
  syncDustLoop();
  // Keep v4.7 BGM (bgm_01_prologue) smoothly flowing into Act 0 instead of reference's bell BGM
  if (AUDIO_CONFIG.bgm['0']) bgmSetTrack(AUDIO_CONFIG.bgm['0'], 0);
  ensurePrologueScratch();
  // Ensure calligraphy fonts are loaded before canvas glyph measurement
  if (!arePrologueFontsLoaded()) {
    // Unlock prologueVoice synchronously within the user gesture stack (Safari / iOS WKWebView)
    const firstFile = PROLOGUE_AUDIO?.paragraphs?.[0]?.file;
    if (firstFile && !opt.mute && !opt.voiceMute) {
      try {
        prologueVoice.onended = null;
        prologueVoice.onerror = null;
        prologueVoice.src = firstFile;
        prologueVoice.volume = 0;
        const unlockPromise = prologueVoice.play();
        if (unlockPromise && typeof unlockPromise.then === 'function') {
          unlockPromise.then(() => {
            if (myToken === prologueState.token && prologueState.audioPara === -1) {
              prologueVoice.pause();
              try { prologueVoice.currentTime = 0; } catch {}
            }
          }).catch(() => {});
        }
      } catch {}
    }
    try {
      await Promise.race([
        Promise.all([
          document.fonts.load('36px "Letter"', 'No fundo da China fábula história'),
          document.fonts.load('36px "Quill"', 'tocarás tu a campainha?')
        ]),
        new Promise(res => setTimeout(res, 8000))
      ]);
    } catch {}
  }
  if (myToken !== prologueState.token || !prologueState.active) return;
  layoutPrologue();
  if (isStill()) {
    onPrologueComplete();
    startProloguePara(0);
    return;
  }
  startProloguePara(0);
  prologueState.lastTick = performance.now();
  prologueState.frame = requestAnimationFrame(prologueTick);
}

function closePrologue() {
  prologueState.token++;
  prologueState.active = false;
  prologueState.finished = false;
  prologueState.audioPara = -1;
  cancelAnimationFrame(prologueState.frame);
  prologueState.frame = 0;
  clearTimeout(prologueState.resizeTimer);
  setPrologueScratch(0);
  prologueVoice.onended = null;
  prologueVoice.onerror = null;
  prologueVoice.pause();
  for (const a of prologuePreloadPool.values()) {
    try { a.pause(); a.removeAttribute('src'); a.load(); } catch {}
  }
  prologuePreloadPool.clear();
  prologue.hidden = true;
  bgmSyncVolumes();
  syncDustLoop();
}

el('prologueSkip').addEventListener('click', (e) => {
  e.stopPropagation();
  finishPrologue();
});
el('prologueGo').addEventListener('click', (e) => {
  e.stopPropagation();
  enterStoryFromPrologue();
});
prologue.addEventListener('click', (e) => {
  if (e.target.closest('button') || getSelection().toString()) return;
  if (!prologueState.finished) advancePrologueParagraph();
  else enterStoryFromPrologue();
});
for (const ev of ['wheel', 'touchmove']) {
  prologue.addEventListener(ev, () => {
    prologueState.manualUntil = performance.now() + 2500;
  }, { passive: true });
}

function menu({ cover = false } = {}) {
  closePrologue();
  clearStage();
  cancelEnding();
  autosave();
  viewing = -1;
  bookmark = null;
  resetGestures();
  stopVoice();
  stopAmbience();
  stopSting();
  prevBgmBeforeArchive = null;
  returnToEarnedAfterModal = false;
  bgmStop(0.5);
  r = null;
  reading.readingHistory = [];
  reading.focusedIndex = reading.unlockedIndex = -1;
  home.hidden = false;
  home.dataset.phase = cover ? 'cover' : 'menu';
  if (homeEnterHint) {
    homeEnterHint.innerHTML = cover ? '点击屏幕或按 <kbd>Enter</kbd> 展开选项' : '点击「开始游戏」或按 <kbd>Enter</kbd> 开始';
  }
  game.hidden = true;
  const autoSaveData = normalizeSave(read('auto'));
  let autoValid = false;
  try {
    autoValid = !!(autoSaveData && autoSaveData.version === 1 && Array.isArray(autoSaveData.path) && autoSaveData.path.every(Number.isInteger) && Number.isInteger(autoSaveData.p) && autoSaveData.p >= 0 && readPage(autoSaveData.path).page.blocks[autoSaveData.p]);
  } catch {}
  resume.disabled = !autoValid;
  resume.title = resume.disabled ? '暂无自动存档' : '从上次自动保存处继续';
  syncDustLoop();
  if (AUDIO_CONFIG.home) bgmSetTrack(AUDIO_CONFIG.home, 0);
  clearTimeout(coverWarmTimer);
  coverWarmTimer = setTimeout(() => { warmAfterCover(); }, 900);
  warmUpcomingBgm('');
}

onkeydown = keyboard;
addEventListener('pagehide', autosave);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    autosave();
    if (prologueState.active) {
      setPrologueScratch(0);
      if (!prologueVoice.paused) prologueVoice.pause();
    }
  } else {
    recordEnding();
    ensureStageTick();
    if (prologueState.active && !prologueState.finished) {
      prologueState.lastTick = performance.now();
      if (prologueState.audioPara === prologueState.para && !prologueVoice.ended && !prologueState.audioFailed) {
        prologueVoice.play().catch(() => {});
      }
    }
  }
  syncDustLoop();
});

function show(title, html) {
  stopAlbumAudio();
  dialogSection = title;
  const wasOpen = modal.open;
  if (!wasOpen) {
    modalReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    wasPlayingBeforeModal = !voice.paused;
    voice.pause();
    modal.showModal();
    playSfxById('ui_modal', 0.40);
  }
  panel.innerHTML = '<h2 id="modalHeading">' + title + '</h2>' + html;
  const scroller = el('modalScroll');
  if (scroller) {
    scroller.scrollTop = 0;
    scroller.focus({ preventScroll: true });
    requestAnimationFrame(() => { scroller.scrollTop = 0; });
  }
}
modal.onclose = () => {
  if (suppressModalClose) {
    suppressModalClose = false;
    stopAlbumAudio();
    dialogSection = '';
    return;
  }
  stopAlbumAudio();
  dialogSection = '';
  playSfxById('ui_modal', 0.30, { rate: 0.92 });
  if (returnToEarnedAfterModal && r && endingOwner === r && !game.hidden) {
    returnToEarnedAfterModal = false;
    prevBgmBeforeArchive = null;
    wasPlayingBeforeModal = false;
    modalReturnFocus = null;
    openEarnedCard(r, { playUnlock: false });
    return;
  }
  returnToEarnedAfterModal = false;
  if (prevBgmBeforeArchive !== null) {
    const prev = prevBgmBeforeArchive;
    prevBgmBeforeArchive = null;
    const backUrl = typeof prev === 'string' ? prev : prev.url;
    const backOffset = typeof prev === 'string' ? 0 : (prev.offset || 0);
    if (!backUrl) bgmStop(0.5);
    else if (backUrl !== track) bgmSetTrack(backUrl, backOffset);
  }
  if (wasPlayingBeforeModal && part >= 0) voice.play().catch(() => {});
  wasPlayingBeforeModal = false;
  const target = modalReturnFocus;
  modalReturnFocus = null;
  if (target) restoreFocusSafe(target);
  else document.activeElement?.blur();
  ensureStageTick();
  recordEnding();
};
onresize = () => {
  if (r) { size(); fitScene(); }
  if (prologueState.active && !prologue.hidden) {
    clearTimeout(prologueState.resizeTimer);
    prologueState.resizeTimer = setTimeout(() => {
      rerenderProloguePreservingProgress();
    }, 180);
  }
};
document.querySelector('article').addEventListener('click', event => {
  if (event.target.matches('article,#readingBody')) forward();
});

// ---------- Scene & Music ----------
let sceneSwapToken = 0;
function sceneUrlForIndex(j) {
  return j === 12
    ? 'assets/images/cover.webp'
    : ('assets/images/places/place_' + String(j).padStart(2, '0') + '.webp');
}
function applySceneBackground(sceneUrl, sceneIndex = place) {
  const myTok = ++sceneSwapToken;
  const commit = () => {
    if (myTok !== sceneSwapToken) return;
    scene.style.backgroundImage = 'url(' + sceneUrl + ')';
    scene.style.backgroundSize = 'cover';
    scene.style.backgroundPosition = 'center';
    scene.classList.toggle('flip-x', FLIP_SCENES.has(sceneIndex));
    scene.getAnimations().forEach(a => a.cancel());
    if (!isStill()) scene.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 530 });
  };
  if (isArtSettled(sceneUrl)) {
    commit();
    return;
  }
  const img = artImage(sceneUrl);
  img.addEventListener('load', commit, { once: true });
}
function warmUpcomingScenes(state, blockIdx) {
  const targets = new Set();
  for (const delta of [1, 2]) {
    const ref = rawBlockRef(state, blockIdx + delta);
    if (ref.pos >= 0) {
      const key = ref.originalId + '#' + ref.pos;
      if (Object.hasOwn(BLOCK_SCENE_OVERRIDES, key)) targets.add(BLOCK_SCENE_OVERRIDES[key]);
    }
  }
  const node = nodes[state.id];
  const routeScene = { 序: 0, A: 3, BC: 0, B: 5, C: 6, D: 9, E: 11 };
  for (const ch of (node?.choices || [])) {
    const targetNode = nodes[ch.to];
    if (!targetNode) continue;
    if (Object.hasOwn(SCENE_OVERRIDES, targetNode.id)) targets.add(SCENE_OVERRIDES[targetNode.id]);
    else if (Object.hasOwn(routeScene, targetNode.route)) targets.add(targetNode.id === 'B-02' ? 5 : routeScene[targetNode.route]);
  }
  for (const j of targets) {
    if (j !== place) artImage(sceneUrlForIndex(j));
  }
}
function renderFrame(i, live, musicOffset = 0) {
  const route = nodes[r.id].route;
  const t = r.page.blocks[i].text;
  const pLocal = i + (r.id === bookId ? questions + 1 : (r.id === guestId ? visitor + 1 : 0));
  const frames = r.frames ||= [];
  const existing = frames[i];
  const rawRef = rawBlockRef(r, i);
  const blockKey = rawRef.pos >= 0 ? rawRef.originalId + '#' + rawRef.pos : '';
  const hasBlockOverride = Object.hasOwn(BLOCK_SCENE_OVERRIDES, blockKey);
  const hasNodeOverride = Object.hasOwn(SCENE_OVERRIDES, r.id);
  const chapterText = r.page.title + ' ' + t;
  let j = ({ 序: 0, A: 3, BC: r.id === 'B-02' ? 5 : 0, B: 5, C: 6, D: 9, E: 11 })[route];
  if (hasBlockOverride) {
    j = BLOCK_SCENE_OVERRIDES[blockKey];
  } else if (hasNodeOverride) {
    j = SCENE_OVERRIDES[r.id];
  } else if (existing) {
    j = existing.scene;
  } else if (route === '序') {
    j = pLocal >= 29 ? 12 : 0;
  } else {
    for (const [re, k] of [[/孔塞桑巷|阁楼/, 0], [/港口|船舶|流放|码头/, 8], [/教堂|弥撒|祈祷/, 7], [/剧院|后台|舞台|剧场/, 4], [/财政局|办公室|警察局/, 2], [/街道|广场|街头/, 1], [/纸鸢|竹篾|书房/, 10], [/病床|卧室|汤碗/, 5], [/画像|画室/, 11]]) {
      if (re.test(chapterText)) { j = k; break; }
    }
    if (route === 'D' && /烫手|等粥|马尔克斯/.test(chapterText)) j = 0;
  }
  const m = existing ? existing.music : Math.max(0, ' ABCDE'.indexOf(route));
  if (existing && !hasBlockOverride && !hasNodeOverride) {
    // Keep existing persisted scene for non-overridden frames
  } else {
    frames[i] = { ...(existing || {}), scene: j, music: m };
  }
  if (place !== j) {
    place = j;
    fitScene();
    applySceneBackground(sceneUrlForIndex(j), j);
  }
  performParagraph(r, i, live);
  const bgmUrl = AUDIO_CONFIG.byNode?.[r.id] || AUDIO_CONFIG.bgm[String(m)] || '';
  if (bgmUrl && bgmUrl !== track) bgmSetTrack(bgmUrl, musicOffset);
  warmUpcomingBgm(r.id);
  warmUpcomingScenes(r, i);
  if (live) {
    const cues = rawRef.pos >= 0 ? AUDIO_CONFIG.blockSfx?.[rawRef.originalId + '#' + rawRef.pos] : null;
    if (cues?.length) {
      for (const cue of cues) {
        if (cue.delayMs) {
          const tid = setTimeout(() => {
            sfxTimers.delete(tid);
            playSfxById(cue.id, cue.gain ?? 1);
          }, cue.delayMs);
          sfxTimers.add(tid);
        } else {
          playSfxById(cue.id, cue.gain ?? 1);
        }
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
    ['fx', '音效（钟声/翻页/环境）', 0, 100, 1],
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
  show('关于与字体许可', '<p><strong>《凡夫俗子》V4.8</strong> · 五线合编 Seed-Audio 1.5 全量配音互动文学游戏</p><p>正文字体采用「霞鹜文楷 / LXGW WenKai」，封面与文学序幕采用「马善政毛笔楷书 / Ma Shan Zheng」「Allura」「Pinyon Script」（均基于 SIL Open Font License 1.1 开源许可）。</p><pre id="licenseText" class="license-pre">正在加载许可文本…</pre><div class="panel-actions"><button type="button" onclick="settings()">返回设置</button></div>');
  try {
    const res = await fetch('assets/fonts/OFL-LICENSE.txt');
    el('licenseText').textContent = res.ok ? await res.text() : '请查阅项目目录 assets/fonts/OFL-LICENSE.txt';
  } catch {
    el('licenseText').textContent = '请查阅项目目录 assets/fonts/OFL-LICENSE.txt';
  }
}

// ---------- Fault-Tolerant Save Slots ----------
function restore(s, { fromImport = false } = {}) {
  try {
    s = normalizeSave(s);
    if (!s || !readPage(s.path).page.blocks[s.p]) throw Error();
    if (s.album) mergeImportedAlbum(s.album);
    start(s.path, Number(s.p), s);
    if (fromImport) {
      announce('已导入存档：' + safeTitle(r) + ' · 第' + (reading.focusedIndex + 1) + '段');
    }
    return true;
  } catch {
    askAlert('读取失败', '无法读取此存档，文件可能已损坏或版本不兼容。');
    return false;
  }
}
function slots() {
  const autoRaw = read('auto');
  const rawList = read('slots');
  const list = Array.isArray(rawList) ? rawList : [];
  show('存读档', (r ? '<button type="button" id="newSave">新建存档</button>' : '') + '<button type="button" id="importBtn">导入 JSON</button><input type="file" id="importer" class="sr-only" accept=".json,application/json,text/plain">');
  el('importBtn').onclick = () => {
    const inp = el('importer');
    inp.value = '';
    inp.click();
  };
  el('importer').onchange = async e => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    let parsed;
    try {
      const text = (await f.text()).replace(/^\uFEFF/, '').trim();
      parsed = JSON.parse(text);
    } catch {
      askAlert('无效文件', '无法解析该文件，请选择有效的 JSON 存档文件。');
      return;
    }
    restore(parsed, { fromImport: true });
  };
  function update() { save('slots', list); slots(); }
  function write(i) { list[i] = { ...snapshot(), date: new Date().toLocaleString() }; update(); }
  if (r) el('newSave').onclick = () => write(list.length);
  const allSlots = [autoRaw, ...list];
  if (!autoRaw && !list.length) {
    const empty = document.createElement('p');
    empty.className = 'save-empty';
    empty.textContent = '暂无存档记录。开始阅读后会自动保存，也可点击上方「导入 JSON」载入已有存档。';
    panel.append(empty);
    return;
  }
  allSlots.forEach((raw, j) => {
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
      if (!s) throw Error();
      const savedState = readPage(s.path);
      if (!savedState.page.blocks[s.p]) throw Error();
      const unlockedTitle = !!(s.visits?.at(-1)?.completed || album[savedState.id]);
      const title = (endingRoute[savedState.id] || savedState.id === 'B-04B') && !unlockedTitle ? '终章' : cleanEndingTitle(savedState.page.title);
      const reviewTag = Number.isInteger(s.historyNode) && s.historyNode >= 0 ? ' · 回看中' : '';
      div.append((j ? j + '　' : '自动　') + title + ' · 第' + (s.p + 1) + '段' + reviewTag, document.createElement('br'), s.date || '', document.createElement('br'));
      add('读取', () => restore(s));
      add('导出', () => {
        const payload = Object.keys(album).length ? { ...s, album: { ...album } } : s;
        const safeName = title.replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 18) || '存档';
        const a = document.createElement('a');
        a.style.display = 'none';
        a.download = '凡夫俗子-' + (j ? '存档' + j : '自动') + '-' + safeName + '.json';
        const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }));
        a.href = url;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 15000);
        announce('已导出存档 JSON');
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
    ['埃萨·德·克罗兹《满大人》· 第一章', 'Para que tu herdes os seus cabedaes infindaveis, basta que toques essa campainha, posta a teu lado, sobre um livro.', '要继承他无尽的财富，你只须敲响身旁放在书上的那只小钟。', '一只钟把遥远陌生人的性命和眼前的财富连在一起。', 'https://www.gutenberg.org/cache/epub/16384/pg16384-images.html'],
    ['马查多·德·阿西斯《男看护》· 第176页', 'Naquele mês de agosto de 1859, recebeu ele uma carta de um vigário de certa vila do interior...', '1859 年八月，他收到内地某个镇上一位神父的信。', '一份看护工作让普通人走进一间封闭的病房。', 'https://pt.wikisource.org/wiki/Página:Várias_histórias.djvu/176'],
    ['陀思妥耶夫斯基《罪与罚》· 第六部（英译本）', 'Aren’t you half expiating your crime by facing the suffering?', '你肯面对苦难，难道不已赎了一半的罪吗？', '坦白与承担后果之间，还隔着怎样的一步？', 'https://www.gutenberg.org/cache/epub/2554/pg2554-images.html'],
    ['蒲松龄《聊斋志异》· 卷四《续黄粱》', '福建曾孝廉，捷南宮時，與二三同年，遨遊郭外。', '', '借梦中的另一重身份，重新看待清醒时的欲望。', 'https://zh.wikisource.org/wiki/%E8%81%8A%E9%BD%8B%E8%AA%8C%E7%95%B0/%E7%AC%AC04%E5%8D%B7/%E7%BA%8C%E9%BB%83%E6%A2%81'],
    ['奥斯卡·王尔德《道林·格雷的画像》· 第二章', 'I shall grow old, and horrible, and dreadful. But this picture will remain always young.', '我会老去，变得丑陋、可怕。这幅画却会永远年轻。', '人的容貌和画布上的时间，哪一个能留下行为的痕迹？', 'https://www.gutenberg.org/cache/epub/174/pg174-images.html']
  ];
  const route = all ? '' : (selectedRoute || nodes[r.id].route);
  if (AUDIO_CONFIG.archive && track !== AUDIO_CONFIG.archive) {
    if (!returnToEarnedAfterModal && prevBgmBeforeArchive === null) {
      prevBgmBeforeArchive = { url: track || (!r ? AUDIO_CONFIG.home : ''), offset: track ? bgmCurrentTime() : 0 };
    }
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
  const shouldRun = (!game.hidden || !prologue.hidden) && !document.hidden && !isStill();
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
  if ((game.hidden && prologue.hidden) || document.hidden || isStill()) {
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

// Unlock Web Audio & start BGM on very first interaction anywhere on page
function unlockAudioFromGesture() {
  if (soundContext?.state === 'suspended') {
    soundContext.resume().then(() => {
      bgmMixer.pendingResume = false;
      bgmSyncVolumes();
    }).catch(() => {});
  }
  const fb = bgmMixer.pair[bgmMixer.activeIdx];
  if (bgmMixer.usingFallback && bgmMixer.url && fb.paused && !modal.open) {
    const p = fb.play();
    if (p && typeof p.then === 'function') {
      p.then(() => { bgmMixer.pendingResume = false; bgmSyncVolumes(); }).catch(() => {});
    }
  } else if (!r && !home.hidden && AUDIO_CONFIG.home && !bgmMixer.source && fb.paused && !modal.open && !el('earned').open && !bgmPending.has(AUDIO_CONFIG.home) && bgmMixer.url !== AUDIO_CONFIG.home) {
    bgmSetTrack(AUDIO_CONFIG.home, 0);
  }
}
for (const evt of ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend', 'keydown']) {
  document.addEventListener(evt, unlockAudioFromGesture, { capture: true, passive: true });
}
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });

// Initialize app & dismiss boot loader after cover fonts are ready (bounded timeout)
document.fonts.ready.then(() => {
  if (r) size();
  maybeUpgradePrologueFonts();
});
size();
Promise.race([
  Promise.all([
    document.fonts.load('36px "Brush"', '凡夫俗子'),
    document.fonts.load('36px "Quill"', 'Tocarás Tu a Campainha?')
  ]),
  new Promise(res => setTimeout(res, 1200))
]).catch(() => {}).finally(() => {
  window.__appBooted = true;
  menu({ cover: true });
  const loader = el('bootLoader');
  if (loader) {
    loader.classList.add('done');
    setTimeout(() => loader.remove(), 350);
  }
});
