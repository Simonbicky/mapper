/* =============================================================
   Generational Trade — Projection Mapper v10 (v9 + live pads, audio reactivity, more FX, two-device remote)
   ============================================================= */
const W = 400, H = 500;                       // design space for the silhouette scenes
const STORE = 'gtMapperV4';
const PALETTE = ['#5ff0d2','#ff7a59','#a78bfa','#facc15','#60a5fa','#f472b6','#4ade80','#fb923c'];
const RES = {
  '400x500':'4:5 · 400×500', '800x1000':'4:5 · 800×1000', '600x600':'1:1 · 600×600',
  '768x1024':'3:4 · 768×1024', '1024x768':'4:3 · 1024×768 (XGA)', '1280x720':'16:9 · 1280×720', '720x1280':'9:16 · 720×1280', '1000x400':'5:2 · 1000×400'
};
const BLENDS = ['normal','screen','plus-lighter','lighten','overlay','multiply','difference'];
const LOOK_KEYS = ['source','scene','color','fit','speed','offset','opacity','brightness','contrast','saturation','hue','blur','feather','blackCut','vignette','flipX','flipY','blend','visible'];
const GHOST_NAME = "Pepper's Ghost (home)";

const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return `${n>>16&255},${n>>8&255},${n&255}`; };
const clone = o => JSON.parse(JSON.stringify(o));
const stable = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => (a[x] = v[x], a), {}) : v);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- icons ---------- */
const ICONS = {
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:'<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5.4-1.6"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>',
  play:'<path d="M7 4l13 8-13 8z"/>', pause:'<path d="M8 5v14M16 5v14"/>',
  restart:'<path d="M4 12a8 8 0 1 0 2.3-5.7L4 8.6"/><path d="M4 4v4.6h4.6"/>',
  grid:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  full:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  download:'<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', upload:'<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>',
  perform:'<path d="M3 5h18v11H3z"/><path d="M8 20h8M12 16v4"/>',
  cue:'<path d="M5 4v16M5 5h11l-2 4 2 4H5"/>',
  mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  flipH:'<path d="M12 3v18M8 7l-4 5 4 5zM16 7l4 5-4 5z"/>', flipV:'<path d="M3 12h18M7 8l5-4 5 4zM7 16l5 4 5-4z"/>',
  rect:'<rect x="5" y="5" width="14" height="14" rx="1"/>',
  move:'<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  sparkle:'<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>', camera:'<rect x="3" y="7" width="13" height="11" rx="2"/><path d="M16 11l5-3v9l-5-3"/>',
  drop:'<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>', volume:'<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9a4 4 0 0 1 0 6"/>',
  layers:'<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  sliders:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  save:'<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  ghost:'<path d="M5 21V10a7 7 0 0 1 14 0v11l-2.5-2-2.3 2-2.2-2-2.2 2-2.3-2z"/><circle cx="9.5" cy="10.5" r=".6"/><circle cx="14.5" cy="10.5" r=".6"/>',
  ruler:'<rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>',
  rotate:'<path d="M20 12a8 8 0 1 1-2.3-5.7L20 8.6"/><path d="M20 4v4.6h-4.6"/>',
  mute:'<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l4 6M21 9l-4 6"/>', loop:'<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>'
};
const ic = (n, sz = 16) => `<svg class="i" viewBox="0 0 24 24" style="width:${sz}px;height:${sz}px">${ICONS[n] || ''}</svg>`;
document.querySelectorAll('[data-ic]').forEach(el => el.outerHTML = ic(el.dataset.ic));

/* ---------- state ---------- */
function makeSurface(i, x, y, w = 400, h = 500, dw = 300) {
  const dh = dw * h / w;
  return {
    id: uid(), name: `Frame ${i + 1}`, w, h,
    pts: [[x, y], [x + dw, y], [x + dw, y + dh], [x, y + dh]],
    visible: true, locked: false,
    source: 'scene', scene: ['fiddler-night','piano','fiddler-warm'][i % 3], color: PALETTE[i % PALETTE.length],
    fit: 'cover', speed: 1, offset: i * 1.4,
    opacity: 1, brightness: 1, contrast: 1, saturation: 1, hue: 0, blur: 0, feather: 0, blackCut: 0, vignette: 0,
    flipX: false, flipY: false, blend: 'normal', voice: null
  };
}
function normSurface(s) {
  if (s.blackCut == null) s.blackCut = 0;
  if (s.vignette == null) s.vignette = 0;
  if (s.voice === undefined) s.voice = null;
  return s;
}
/* built-in preset: the original three frames */
function threeFramesData() {
  const vw = innerWidth, vh = innerHeight;
  const dw = clamp((vw - 640) / 3.4, 120, 260), dh = dw * 1.25;
  const total = dw * 3 + 40 * 2, x0 = (vw - total) / 2, y0 = Math.max(90, (vh - dh) / 2);
  const surfaces = [0, 1, 2].map(i => makeSurface(i, x0 + i * (dw + 40), y0, 400, 500, dw));
  return { surfaces, cues: [], master: 1 };
}
/* built-in preset: one centred ghost surface, haze cut to black, soft edge, with 3 cues */
function ghostData() {
  const dh = Math.min(innerHeight * 0.6, 600), dw = dh * 0.8;
  const s = makeSurface(0, (innerWidth - dw) / 2, (innerHeight - dh) / 2, 400, 500, dw);
  Object.assign(s, { name: 'Ghost', ghost: true, scene: 'fiddler-night', offset: 0, brightness: 1.2, contrast: 1.2, blackCut: 0.12, vignette: 0.3 });
  const look = sc => { const l = {}; LOOK_KEYS.forEach(k => l[k] = s[k]); l.scene = sc; return { [s.id]: l }; };
  const cues = [['Fiddler — Night', 'fiddler-night'], ['Aerial Piano', 'piano'], ['Fiddler — Ember', 'fiddler-warm']]
    .map(([n, sc]) => ({ id: uid(), name: n, looks: look(sc) }));
  return { surfaces: [s], cues, master: 1 };
}
const makePreset = (name, data, builtin) => ({ id: uid(), name, builtin: builtin || null, data: clone(data) });

let state;
try { state = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}
if (!state || !Array.isArray(state.surfaces)) {
  // first run of v4: keep the calibrated three frames from v3 as a preset
  let old = null;
  try { old = JSON.parse(localStorage.getItem('gtMapperV3')); } catch (e) {}
  let three;
  if (old && Array.isArray(old.surfaces) && old.surfaces.length) three = { surfaces: old.surfaces, cues: old.cues || [], master: old.master ?? 1 };
  else {
    three = threeFramesData();
    try {
      const v2 = JSON.parse(localStorage.getItem('mapper3FramesV2'));
      if (Array.isArray(v2) && v2.length === 3) three.surfaces.forEach((s, i) => s.pts = v2[i]);
    } catch (e) {}
  }
  three.surfaces.forEach(normSurface);
  const pThree = makePreset('Three Frames', three, 'three');
  const pGhost = makePreset(GHOST_NAME, ghostData(), 'ghost');
  state = { ...clone(three), selected: null, snap: old?.snap ?? true, presets: [pThree, pGhost], activePreset: pThree.id };
}

let saveT = 0;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} renderPresets(); }, 150); }
const sel = () => state.surfaces.find(s => s.id === state.selected);
const idxOf = s => state.surfaces.indexOf(s);
const colOf = s => PALETTE[idxOf(s) % PALETTE.length];
function normState() {
  state.cues = state.cues || [];
  state.presets = state.presets || [];
  state.master = state.master ?? 1; state.snap = state.snap ?? true;
  state.surfaces.forEach(normSurface);
  state.presets.forEach(p => { p.data.surfaces.forEach(normSurface); p.data.cues = p.data.cues || []; });
  if (state.ghost || state.cal) {  // v5 glass rig → v6 home ghost: rebuild the built-in ghost preset
    delete state.ghost; delete state.cal;
    state.presets.forEach(p => { delete p.data.ghost; if (p.builtin === 'ghost') { p.name = GHOST_NAME; p.data = clone(ghostData()); } });
    const p = state.presets.find(p => p.id === state.activePreset);
    if (p?.builtin === 'ghost') Object.assign(state, clone(p.data));
  }
  if (!sel()) state.selected = state.surfaces[0]?.id;
}
normState();

let testMode = false, selCorner = -1, activeCue = -1, nudgeStep = 1;
const undoStack = [], redoStack = [];
function pushUndo() { undoStack.push(JSON.stringify(state.surfaces)); if (undoStack.length > 80) undoStack.shift(); redoStack.length = 0; }
function restore(from, to, label) {
  if (!from.length) return toast(`Nothing to ${label}`);
  to.push(JSON.stringify(state.surfaces));
  state.surfaces = JSON.parse(from.pop());
  if (!sel()) state.selected = state.surfaces[0]?.id;
  renderAll();
}

