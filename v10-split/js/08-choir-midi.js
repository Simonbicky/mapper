/* =============================================================
   CHOIR (v8): 4 ghost frames played from a MIDI keyboard
   bass / tenor / alto / soprano  ->  frames whose "Choir voice" matches
   ============================================================= */
const VOICES = [
  { name: 'Bass',    color: '#60a5fa', formants: [[600, 1], [1040, .45], [2250, .2]] },
  { name: 'Tenor',   color: '#4ade80', formants: [[650, 1], [1080, .45], [2650, .2]] },
  { name: 'Alto',    color: '#facc15', formants: [[800, 1], [1150, .40], [2800, .2]] },
  { name: 'Soprano', color: '#f472b6', formants: [[850, 1], [1200, .35], [2900, .15]] }
];
const CH_KEY = 'gtChoirV1';
const choir = Object.assign({ splits: [48, 60, 72], inId: 'all', outId: '', perCh: true, synth: true, vol: 0.5, dim: 0.35, kb: false },
  (() => { try { return JSON.parse(localStorage.getItem(CH_KEY)) || {}; } catch (e) { return {}; } })());
if (!Array.isArray(choir.splits) || choir.splits.length !== 3 || !(choir.splits[0] < choir.splits[1] && choir.splits[1] < choir.splits[2])) choir.splits = [48, 60, 72];
const choirSave = () => { try { localStorage.setItem(CH_KEY, JSON.stringify(choir)); } catch (e) {} };
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = n => NOTE_NAMES[n % 12] + (Math.floor(n / 12) - 1);       // 60 = C4
const voiceOf = n => n < choir.splits[0] ? 0 : n < choir.splits[1] ? 1 : n < choir.splits[2] ? 2 : 3;

/* ----- which notes are held, per voice ----- */
const chHeld = [new Map(), new Map(), new Map(), new Map()];   // voice -> (key -> velocity)
const chKeyVoice = new Map();                                    // key -> { note, voice }
function chOn(key, note, vel, voice) {
  if (chKeyVoice.has(key)) chOff(key);
  chKeyVoice.set(key, { note, voice }); chHeld[voice].set(key, vel);
  synthOn(key, note, vel, voice);
  midiOut(0x90, note, vel, voice);
}
function chOff(key) {
  const e = chKeyVoice.get(key); if (!e) return;
  chKeyVoice.delete(key); chHeld[e.voice].delete(key);
  synthOff(key); midiOut(0x80, e.note, 0, e.voice);
}
function choirAllOff() { [...chKeyVoice.keys()].forEach(chOff); }
const choirLevel = v => { let m = 0; chHeld[v].forEach(x => { if (x > m) m = x; }); return m / 127; };
/* smoothed "how lit is this ghost" 0..1, called once per frame per voice-frame */
function choirStep(r, v, t) {
  const lv = choirLevel(v), target = lv > 0 ? 0.55 + 0.45 * lv : 0;
  r.act = r.act || 0;
  r.act += (target - r.act) * (target > r.act ? 0.28 : 0.08);
  if (r.act < 0.004 && target === 0) r.act = 0;
  return r.act;
}

/* ----- MIDI in / out ----- */
let chAccess = null;
const chStatus = () => $('#chMidiStatus');
async function chStartMidi() {
  if (!navigator.requestMIDIAccess) { chStatus().textContent = 'This browser has no Web MIDI. Use Chrome or Edge. The computer keys still work.'; return; }
  try { chAccess = await navigator.requestMIDIAccess({ sysex: false }); }
  catch (e) { chStatus().innerHTML = 'MIDI was blocked. In Chrome click the lock icon in the address bar, allow MIDI, then reload.'; return; }
  chAccess.onstatechange = chRefreshPorts; chRefreshPorts();
}
function chRefreshPorts() {
  if (!chAccess) return;
  const ins = [...chAccess.inputs.values()], outs = [...chAccess.outputs.values()];
  const fill = (el, list, first, cur) => {
    el.innerHTML = first + list.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    el.value = list.some(p => p.id === cur) || cur === 'all' || cur === '' ? cur : (first.includes('value="all"') ? 'all' : '');
  };
  fill($('#chIn'), ins, '<option value="all">All keyboards</option>', choir.inId);
  fill($('#chOut'), outs, '<option value="">None (no forwarding)</option>', choir.outId);
  ins.forEach(p => { p.onmidimessage = e => chMidiMsg(e, p); });
  const st = chStatus();
  st.innerHTML = ins.length ? `<span class="ok">MIDI ready.</span> ${ins.length} input${ins.length > 1 ? 's' : ''}: ${ins.map(p => esc(p.name)).join(', ')}` : 'MIDI ready, but no keyboard found. Plug it in and it will appear here.';
}
const chOutPort = () => chAccess && choir.outId ? chAccess.outputs.get(choir.outId) : null;
function midiOut(status, d1, d2, voice) {
  const o = chOutPort(); if (!o) return;
  try { o.send([status | (choir.perCh ? voice : 0), d1, d2]); } catch (e) {}
}
function chMidiMsg(e, port) {
  if (choir.inId !== 'all' && choir.inId !== port.id) return;
  const o = chOutPort(); if (o && o.name === port.name) return;            // never listen to the port we send to (feedback loop)
  const [st, d1, d2] = e.data, cmd = st & 0xF0;
  if (cmd === 0x90 && d2 > 0) { chOnMidi(d1, d2); }
  else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) { chOff('m' + d1); }
  else if (cmd === 0xB0 && (d1 === 123 || d1 === 120)) { choirAllOff(); }
  else if (o && (cmd === 0xB0 || cmd === 0xE0 || cmd === 0xD0)) {          // sustain pedal, pitch bend, pressure -> pass to all voices
    const chs = choir.perCh ? [0, 1, 2, 3] : [0];
    chs.forEach(c => { try { o.send(e.data.length === 3 ? [cmd | c, d1, d2] : [cmd | c, d1]); } catch (x) {} });
  }
}
function chOnMidi(note, vel) { chOn('m' + note, note, vel, voiceOf(note)); }

/* ----- computer keyboard fallback (4 rows = 4 voices) ----- */
const CH_ROWS = [
  { v: 3, codes: ['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0'], notes: [72,74,76,77,79,81,83,84,86,88] },
  { v: 2, codes: ['KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP'],                    notes: [60,62,64,65,67,69,71,72,74,76] },
  { v: 1, codes: ['KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Semicolon'],                notes: [48,50,52,53,55,57,59,60,62,64] },
  { v: 0, codes: ['KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','Comma','Period','Slash'],                notes: [36,38,40,41,43,45,47,48,50,52] }
];
const chCodeMap = {};
CH_ROWS.forEach(row => row.codes.forEach((c, i) => { chCodeMap[c] = { v: row.v, note: row.notes[i] }; }));
function choirKey(e, down) {
  if (!choir.kb) return false;
  const m = chCodeMap[e.code];
  if (down === false) { if (chKeyVoice.has('k' + e.code)) { chOff('k' + e.code); return true; } return false; }
  if (!m || e.metaKey || e.ctrlKey || e.altKey) return false;
  if (e.target.matches('input[type=text],input[type=number],input:not([type]),textarea,select') || e.target.isContentEditable) return false;
  e.preventDefault();
  if (!e.repeat) chOn('k' + e.code, m.note, 100, m.v);
  return true;
}

/* ----- built-in choir sound (Web Audio: two saws + vibrato through vowel formants) ----- */
let actx = null, chMaster = null;
function chAudio() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext; actx = new AC();
    chMaster = actx.createGain(); chMaster.gain.value = choir.vol * 0.6;
    const comp = actx.createDynamicsCompressor(); chMaster.connect(comp); comp.connect(actx.destination);
  }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}
const chVoices = new Map();
function synthOn(key, note, vel, v) {
  if (!choir.synth) return;
  const a = chAudio(), now = a.currentTime, f = 440 * Math.pow(2, (note - 69) / 12);
  const out = a.createGain(); out.gain.setValueAtTime(0, now);
  out.gain.linearRampToValueAtTime(0.05 + 0.2 * vel / 127, now + 0.09); out.connect(chMaster);
  const pre = a.createGain(); pre.gain.value = 0.5;
  const lfo = a.createOscillator(), lg = a.createGain(); lfo.frequency.value = 5 + Math.random() * 0.8; lg.gain.value = f * 0.006; lfo.connect(lg);
  const oscs = [-7, 7].map(d => { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; lg.connect(o.frequency); o.connect(pre); o.start(now); return o; });
  lfo.start(now);
  VOICES[v].formants.forEach(([fr, amp]) => {
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = 7;
    const g = a.createGain(); g.gain.value = amp; pre.connect(bp); bp.connect(g); g.connect(out);
  });
  chVoices.set(key, { out, oscs: [...oscs, lfo] });
}
function synthOff(key) {
  const n = chVoices.get(key); if (!n) return; chVoices.delete(key);
  const now = actx.currentTime;
  n.out.gain.cancelScheduledValues(now); n.out.gain.setValueAtTime(n.out.gain.value, now); n.out.gain.setTargetAtTime(0, now, 0.12);
  n.oscs.forEach(o => { try { o.stop(now + 0.9); } catch (e) {} });
  setTimeout(() => { try { n.out.disconnect(); } catch (e) {} }, 1200);
}
addEventListener('pointerdown', () => { if (actx && actx.state === 'suspended') actx.resume(); }, { passive: true });

/* ----- default ghost clip + building the 4 ghosts ----- */
let chWarnedClip = false;
function loadDefaultClip(s) {
  const r = ensureRt(s), m = document.createElement('video');
  m.loop = true; m.muted = true; m.playsInline = true; m.preload = 'auto'; m.src = 'clips/idle.mp4';
  m.onloadeddata = () => { try { if (m.duration) m.currentTime = ((s.voice || 0) * 0.9) % m.duration; } catch (e) {} m.play().catch(() => {}); renderInspector(); };
  m.onerror = () => { if (!chWarnedClip) { chWarnedClip = true; toast('Could not find clips/idle.mp4 next to this page. Open Choir and press Load video into all 4, or drop a video file onto the page.', 8000); } };
  r.media = m; r.mediaName = 'idle.mp4 (default)';
}
function buildChoir() {
  pushUndo();
  const n = 4, vw = innerWidth, vh = innerHeight, gap = 24;
  const dw = clamp((vw - gap * (n + 1)) / n, 120, 300), dh = dw * 1.25;
  const x0 = (vw - (dw * n + gap * (n - 1))) / 2, y0 = Math.max(90, (vh - dh) / 2);
  const surfaces = VOICES.map((v, i) => {
    const s = makeSurface(i, x0 + i * (dw + gap), y0, 400, 500, dw);
    return Object.assign(s, { name: v.name, voice: i, source: 'media', clip: 'default', fit: 'cover', offset: 0, color: v.color,
      brightness: 1.15, contrast: 1.2, blackCut: 0.12, vignette: 0.3 });
  });
  state.surfaces = surfaces; state.selected = surfaces[0].id; state.cues = []; activeCue = -1;
  const data = { surfaces, cues: [], master: state.master }, name = 'Choir · 4 ghosts';
  const old = state.presets.find(p => p.name === name);
  if (old) { old.data = clone(data); state.activePreset = old.id; }
  else { const p = makePreset(name, data); state.presets.push(p); state.activePreset = p.id; }
  renderAll(); toast('4 ghost frames ready: drag each into its place on the glass');
}

function choirLoadAll(f) {
  const vs = state.surfaces.filter(s => s.voice != null);
  if (!vs.length) return toast('No ghost frames yet. Press Build 4 ghosts first.');
  if (!isMediaFile(f)) return toast(`${f.name} isn't an image or video`);
  pushUndo(); vs.forEach(s => loadMedia(s, f)); toast(`Loaded ${f.name} into ${vs.length} ghost frames`);
}
function choirPickAll() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*,.mp4,.m4v,.mov,.webm';
  inp.onchange = () => inp.files[0] && choirLoadAll(inp.files[0]);
  inp.click();
}
/* ----- panel ----- */
function toggleChoir() { const open = !document.body.classList.contains('pg-choir'); fxPage(open ? 'choir' : ''); if (open) { choirSync(); if (!chAccess) chStartMidi(); } }
function choirSync() {
  $('#chPerCh').checked = choir.perCh; $('#chSynth').checked = choir.synth; $('#chKb').checked = choir.kb;
  $('#chVol').value = choir.vol; $('#chDim').value = choir.dim;
  [0, 1, 2].forEach(i => { $('#chS' + i).value = choir.splits[i]; $('#chN' + i).textContent = ' = ' + noteName(choir.splits[i]) + ' and above'; });
}
$('#chMeters').innerHTML = VOICES.map((v, i) => `<div class="meter" style="--c:${v.color}"><b><span>${v.name}</span><small id="chR${i}"></small></b><i><u id="chB${i}"></u></i><small id="chH${i}"></small></div>`).join('');
const chRange = i => i === 0 ? `< ${noteName(choir.splits[0])}` : i === 3 ? `${noteName(choir.splits[2])}+` : `${noteName(choir.splits[i - 1])}–${noteName(choir.splits[i] - 1)}`;
setInterval(() => {
  if (!$('#choir').classList.contains('open')) return;
  VOICES.forEach((v, i) => {
    $('#chB' + i).style.width = Math.round(choirLevel(i) * 100) + '%';
    $('#chR' + i).textContent = chRange(i);
    $('#chH' + i).textContent = [...chKeyVoice.values()].filter(e => e.voice === i).map(e => noteName(e.note)).join(' ');
  });
}, 80);
$('#choir').addEventListener('click', e => {
  const a = e.target.closest('[data-ch]')?.dataset.ch;
  if (a === 'build') buildChoir(); if (a === 'close') toggleChoir(); if (a === 'loadall') choirPickAll();
});
$('#choir').addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'chIn') choir.inId = t.value;
  else if (t.id === 'chOut') { choirAllOff(); choir.outId = t.value; }
  else if (t.id === 'chPerCh') choir.perCh = t.checked;
  else if (t.id === 'chSynth') { if (!t.checked) choirAllOff(); choir.synth = t.checked; }
  else if (t.id === 'chKb') { choirAllOff(); choir.kb = t.checked; }
  else if (/^chS[012]$/.test(t.id)) {
    const i = +t.id.slice(3), s = choir.splits.slice(); s[i] = clamp(Math.round(+t.value) || s[i], 1, 127);
    if (s[0] < s[1] && s[1] < s[2]) choir.splits = s; else toast('Split points must go up: bass < tenor < alto < soprano');
    choirSync();
  }
  choirSave(); if (t.tagName === 'SELECT' || t.type === 'checkbox') t.blur();
});
$('#choir').addEventListener('input', e => {
  if (e.target.id === 'chVol') { choir.vol = +e.target.value; if (chMaster) chMaster.gain.value = choir.vol * 0.6; choirSave(); }
  if (e.target.id === 'chDim') { choir.dim = +e.target.value; choirSave(); }
});
choirSync(); chStartMidi();

