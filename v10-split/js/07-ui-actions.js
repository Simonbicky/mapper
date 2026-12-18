/* ---------- top bar actions ---------- */
function toggleTest() { testMode = !testMode; document.querySelector('[data-act=test]').classList.toggle('on', testMode); toast(testMode ? 'Test pattern on' : 'Test pattern off'); }
function toggleBlackout() {
  const on = $('#stage').classList.toggle('dark');
  document.body.classList.toggle('blacked', on);
  document.querySelector('[data-act=blackout]').classList.toggle('on', on);
}
const TOUCH = matchMedia('(pointer:coarse)').matches;
function togglePerform() {
  const on = document.body.classList.toggle('perform');
  document.body.classList.remove('dl', 'dr');
  if (on) { keepAwake(); toast(TOUCH ? 'Perform mode: triple-tap to show controls · two-finger tap = next cue' : 'Perform mode — press H to show controls'); }
}
function nextCue() { if (state.cues.length) goCue((activeCue + 1) % state.cues.length); else toast('No cues stored'); }
function toggleFS() {
  const d = document, el = d.documentElement;
  if (d.fullscreenElement || d.webkitFullscreenElement) return (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  const rq = el.requestFullscreen || el.webkitRequestFullscreen;
  if (rq) { try { const p = rq.call(el); if (p && p.catch) p.catch(fsHelp); } catch (e) { fsHelp(); } }
  else fsHelp();
}
function fsHelp() {
  if (navigator.standalone) return toast('Already running full screen from the Home Screen');
  toast('iPhone: tap Share → Add to Home Screen, then open it from that icon for full screen');
}
function toggleDrawer(side) {
  const b = document.body, cls = side === 'left' ? 'dl' : 'dr', other = side === 'left' ? 'dr' : 'dl';
  b.classList.remove(other); b.classList.toggle(cls);
}
/* keep the phone screen on while performing */
let wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });
addEventListener('pointerdown', keepAwake, { once: true });
/* stop iOS pinch-zoom; tapping the stage closes the phone drawers */
document.addEventListener('gesturestart', e => e.preventDefault());
$('#stage').addEventListener('pointerdown', () => document.body.classList.remove('dl', 'dr'));
/* perform-mode gestures: triple-tap = controls, two-finger tap = next cue */
let taps = [], twoFinger = false, tapStart = 0;
addEventListener('touchstart', e => {
  if (!document.body.classList.contains('perform')) return;
  if (e.touches.length === 2) twoFinger = true;
  if (e.touches.length === 1) tapStart = performance.now();
}, { passive: true });
addEventListener('touchend', e => {
  if (!document.body.classList.contains('perform')) { twoFinger = false; return; }
  if (e.touches.length) return;
  if (twoFinger) { twoFinger = false; taps = []; nextCue(); return; }
  const now = performance.now(); if (now - tapStart > 350) return;
  taps = taps.filter(t => now - t < 700); taps.push(now);
  if (taps.length >= 3) { taps = []; togglePerform(); }
}, { passive: true });
function exportProject() {
  const blob = new Blob([JSON.stringify({ app: 'gt-mapper', version: 3, ...state, fx: { shapes: fxs.shapes, tl: fxs.tl } }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `mapper-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('Project saved (media files are not embedded)');
}
function importProject() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
  inp.onchange = async () => {
    try {
      const d = JSON.parse(await inp.files[0].text());
      if (!Array.isArray(d.surfaces)) throw 0;
      pushUndo();
      state = { surfaces: d.surfaces, cues: d.cues || [], selected: d.selected || d.surfaces[0]?.id, master: d.master ?? 1, snap: d.snap ?? true,
        presets: d.presets || state.presets, activePreset: d.presets ? d.activePreset : null };
      normState();
      $('#master').value = state.master; sliderPct($('#master'));
      if (d.fx && Array.isArray(d.fx.shapes)) { fxs.shapes = d.fx.shapes; fxs.tl = Object.assign(fxs.tl, d.fx.tl || {}); fxs.sel = fxs.shapes[0] ? fxs.shapes[0].id : null; fxRenderAll(); }
      activeCue = -1; renderAll(); toast(`Opened ${inp.files[0].name}`);
    } catch (e) { toast('That file is not a mapper project'); }
  };
  inp.click();
}
$('#top').addEventListener('click', e => {
  const a = e.target.closest('[data-act]')?.dataset.act;
  ({ test: toggleTest, blackout: toggleBlackout, playall: playAll, export: exportProject, import: importProject,
     help: () => $('#modal').classList.add('open'), fullscreen: toggleFS, perform: togglePerform, ghost: toggleGhost, choir: toggleChoir, fx: toggleFx, remote: toggleRemote, dockmin: () => document.body.classList.toggle('dockmin'),
     dleft: () => toggleDrawer('left'), dright: () => toggleDrawer('right'), nextcue: nextCue })[a]?.();
});
$('#left').addEventListener('click', e => {
  const a = e.target.closest('[data-act]')?.dataset.act;
  if (a === 'add') addSurface(); if (a === 'cue') storeCue(); if (a === 'psave') savePresetAs();
});
$('#master').oninput = e => { state.master = +e.target.value; mix.style.opacity = state.master; $('#fxcv').style.opacity = state.master; sliderPct(e.target); save(); };
$('#modal').onclick = e => { if (e.target.id === 'modal') e.currentTarget.classList.remove('open'); };

/* ---------- keyboard ---------- */
addEventListener('keydown', e => {
  if (choirKey(e, true)) return;
  if (fxKey(e)) return;
  if (e.key === 'Escape') { $('#modal').classList.remove('open'); if (document.body.classList.contains('perform') && choir.kb) togglePerform(); document.activeElement.blur?.(); return; }
  if (e.target.matches('input[type=text],input[type=number],input:not([type]),textarea,select') || e.target.isContentEditable) return;
  if (e.shiftKey && !e.metaKey && !e.ctrlKey && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); const p = state.presets[+e.code.slice(5) - 1]; if (p) recallPreset(p.id); return; }
  const k = e.key.toLowerCase(), mod = e.metaKey || e.ctrlKey;
  if (mod && k === 'z' && document.body.classList.contains('fxmode')) { e.preventDefault(); fxUndoDo(e.shiftKey); return; }
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? restore(redoStack, undoStack, 'redo') : restore(undoStack, redoStack, 'undo'); return; }
  if (mod && k === 'y') { e.preventDefault(); restore(redoStack, undoStack, 'redo'); return; }
  if (mod && k === 's') { e.preventDefault(); exportProject(); return; }
  if (mod) return;
  if (e.target.matches('input[type=range]') && e.key.startsWith('Arrow')) return;
  const s = sel();
  if (k === 'h') togglePerform();
  else if (k === 'b') toggleBlackout();
  else if (k === 'g') toggleGhost();
  else if (k === 'c') toggleChoir();
  else if (k === 'x') toggleFx();
  else if (k === 'f') toggleFS();
  else if (k === 't') toggleTest();
  else if (k === 'p') playAll();
  else if (k === 'd') duplicate();
  else if (k === '?') $('#modal').classList.toggle('open');
  else if (k === ' ') { e.preventDefault(); nextCue(); }
  else if (/^[1-9]$/.test(k)) { const t = state.surfaces[+k - 1]; if (t) select(t.id); }
  else if (k === 'backspace' || k === 'delete') removeSel();
  else if (k === 'tab' && s) { e.preventDefault(); selCorner = selCorner >= 3 ? -1 : selCorner + 1; markCorner(); }
  else if (e.key.startsWith('Arrow') && s && !s.locked) {
    e.preventDefault();
    if (!e.repeat) pushUndo();
    const st = e.shiftKey ? 10 : 1;
    const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
    (selCorner === -1 ? s.pts : [s.pts[selCorner]]).forEach(p => { p[0] += dx; p[1] += dy; });
    warp(s); positionOverlay(); updateCoords(); save();
  }
});

addEventListener('keyup', e => choirKey(e, false));
window.addEventListener('blur', () => choirAllOff());

/* ---------- drag & drop files ---------- */
let dragDepth = 0;
const isFileDrag = e => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', e => { if (isFileDrag(e)) { dragDepth++; $('#drop').classList.add('on'); } });
addEventListener('dragleave', e => { if (isFileDrag(e) && --dragDepth <= 0) { dragDepth = 0; $('#drop').classList.remove('on'); } });
addEventListener('dragover', e => { if (isFileDrag(e)) e.preventDefault(); });
addEventListener('drop', e => {
  if (!isFileDrag(e)) return;
  e.preventDefault(); dragDepth = 0; $('#drop').classList.remove('on');
  const f = e.dataTransfer.files[0]; if (!f) return;
  if (f.name.endsWith('.json')) return toast('Use the Open button to load a project file');
  const s = sel(); if (!s) return toast('Select a surface first');
  if (isMediaFile(f)) { pushUndo(); loadMedia(s, f); } else toast(`${f.name} isn't an image or video`);
});

/* ---------- misc ---------- */
function toast(msg, ms = 2200) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = 0; setTimeout(() => t.remove(), 300); }, ms);
}
let idleT = 0;
addEventListener('pointermove', () => {
  document.body.classList.remove('idle'); clearTimeout(idleT);
  idleT = setTimeout(() => document.body.classList.add('idle'), 2000);
});

