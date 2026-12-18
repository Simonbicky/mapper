/* ---------- left panel: layers + cues ---------- */
const SRC_LABEL = s => s.source === 'scene' ? (SCENES[s.scene]?.label || 'Scene')
  : s.source === 'media' ? (rt[s.id]?.mediaName || 'Media · empty')
  : s.source === 'camera' ? 'Live camera' : 'Solid colour';
let dragLayer = null;
function renderLayers() {
  const el = $('#layers');
  el.innerHTML = state.surfaces.map((s, i) => `
    <div class="layer ${s.id === state.selected ? 'sel' : ''} ${s.visible ? '' : 'hidden'}" data-id="${s.id}" draggable="true" style="--c:${colOf(s)}">
      <div class="sw"><canvas width="30" height="38"></canvas></div>
      <div class="meta"><b>${esc(s.name)}</b><small>${esc(SRC_LABEL(s))}</small></div>
      <span class="num">${i + 1}</span>
      <button class="btn icon sm" data-la="vis" title="${s.visible ? 'Hide' : 'Show'}">${ic(s.visible ? 'eye' : 'eyeOff', 14)}</button>
      <button class="btn icon sm" data-la="lock" title="${s.locked ? 'Unlock' : 'Lock'} geometry">${ic(s.locked ? 'lock' : 'unlock', 14)}</button>
    </div>`).join('') || '<div class="empty">No surfaces yet.</div>';
  el.querySelectorAll('.layer').forEach(row => {
    const s = state.surfaces.find(x => x.id === row.dataset.id);
    row.onclick = e => {
      const a = e.target.closest('[data-la]')?.dataset.la;
      if (a === 'vis') { pushUndo(); s.visible = !s.visible; renderAll(); }
      else if (a === 'lock') { s.locked = !s.locked; renderAll(); }
      else { select(s.id); if (innerWidth <= 900 || innerHeight <= 520) toggleDrawer('right'); }
    };
    row.ondragstart = e => { dragLayer = s.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-layer', s.id); };
    row.ondragover = e => { if (!dragLayer) return; e.preventDefault(); row.classList.add('drop'); };
    row.ondragleave = () => row.classList.remove('drop');
    row.ondrop = e => {
      e.preventDefault(); e.stopPropagation(); row.classList.remove('drop');
      if (!dragLayer || dragLayer === s.id) return;
      pushUndo();
      const from = state.surfaces.findIndex(x => x.id === dragLayer);
      const [m] = state.surfaces.splice(from, 1);
      state.surfaces.splice(state.surfaces.indexOf(s), 0, m);
      dragLayer = null; renderAll();
    };
    row.ondragend = () => dragLayer = null;
  });
}
function drawThumbs() {
  document.querySelectorAll('.layer').forEach(row => {
    const r = rt[row.dataset.id]; if (!r) return;
    const c = row.querySelector('canvas').getContext('2d');
    c.clearRect(0, 0, 30, 38); c.drawImage(r.cv, 0, 0, 30, 38);
  });
}
function renderCues() {
  const el = $('#cues');
  el.innerHTML = state.cues.map((c, i) => `
    <div class="cue ${i === activeCue ? 'on' : ''}" data-i="${i}">
      <span class="n">${i + 1}</span><input value="${esc(c.name)}" spellcheck="false">
      <button class="btn icon sm danger" data-ca="del" title="Delete cue">${ic('trash', 13)}</button>
    </div>`).join('') || '<div class="empty">Store a cue to save the current look of all surfaces, then recall it during the show. <kbd>Space</kbd> steps through cues.</div>';
  el.querySelectorAll('.cue').forEach(row => {
    const i = +row.dataset.i, inp = row.querySelector('input');
    row.onclick = e => {
      if (e.target.closest('[data-ca]')) { state.cues.splice(i, 1); if (activeCue >= state.cues.length) activeCue = -1; renderCues(); save(); return; }
      if (e.target === inp && document.activeElement === inp) return;
      goCue(i);
    };
    inp.ondblclick = () => { inp.focus(); inp.select(); };
    inp.onmousedown = e => { if (document.activeElement !== inp) e.preventDefault(); };
    inp.onchange = () => { state.cues[i].name = inp.value; save(); };
    inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
  });
}
function storeCue() {
  const looks = {};
  state.surfaces.forEach(s => { looks[s.id] = {}; LOOK_KEYS.forEach(k => looks[s.id][k] = s[k]); });
  state.cues.push({ id: uid(), name: `Cue ${state.cues.length + 1}`, looks });
  activeCue = state.cues.length - 1;
  renderCues(); save(); toast(`Stored ${state.cues[activeCue].name} · double-click to rename`);
}
let cueT = 0;
function goCue(i) {
  const cue = state.cues[i]; if (!cue) return;
  activeCue = i; renderCues();
  const stage = $('#stage'), wasDark = stage.classList.contains('dark');
  const apply = () => {
    state.surfaces.forEach(s => { const l = cue.looks[s.id]; if (l) Object.assign(s, l); });
    renderAll(); save();
    if (!wasDark) stage.classList.remove('dark');
  };
  clearTimeout(cueT);
  if (wasDark) apply(); else { stage.classList.add('dark'); cueT = setTimeout(apply, 460); }
}

/* ---------- presets ---------- */
const snapshot = () => ({ surfaces: state.surfaces, cues: state.cues, master: state.master });
const isDirty = p => stable(p.data) !== stable(snapshot());
let presetHtml = '', presetT = 0;
function renderPresets() {
  const el = $('#presets'); if (!el) return;
  const missing = !state.presets.some(p => p.builtin === 'three') || !state.presets.some(p => p.builtin === 'ghost');
  const html = state.presets.map((p, i) => {
    const on = p.id === state.activePreset, dirty = on && isDirty(p), d = p.data;
    const info = `${d.surfaces.length} surface${d.surfaces.length === 1 ? '' : 's'} · ${d.cues.length} cue${d.cues.length === 1 ? '' : 's'}`;
    return `<div class="preset ${on ? 'on' : ''}" data-id="${p.id}" title="Click to recall · double-click the name to rename">
      <span class="n">${i < 9 ? '⇧' + (i + 1) : ''}</span>
      <div class="meta"><b>${esc(p.name)}</b><small class="${dirty ? 'dirty' : ''}">${dirty ? '● unsaved changes' : info}</small></div>
      ${dirty ? `<button class="btn icon sm" data-pa="save" title="Save the current setup into this preset">${ic('save', 14)}</button>` : ''}
      <button class="btn icon sm danger" data-pa="del" title="Delete preset">${ic('trash', 13)}</button>
    </div>`;
  }).join('') + (missing ? '<button class="linkbtn" data-pa="restore">+ Restore built-in presets</button>' : '')
    || '<div class="empty">No presets. Use “Save as” to keep the current setup.</div>';
  if (html === presetHtml) return;
  presetHtml = html; el.innerHTML = html;
  el.querySelectorAll('.preset').forEach(row => {
    const p = state.presets.find(x => x.id === row.dataset.id);
    row.onclick = e => {
      const a = e.target.closest('[data-pa]')?.dataset.pa;
      if (a === 'save') { p.data = clone(snapshot()); save(); renderPresets(); toast(`Saved “${p.name}”`); return; }
      if (a === 'del') {
        if (!confirm(`Delete preset "${p.name}"?`)) return;
        state.presets = state.presets.filter(x => x !== p);
        if (state.activePreset === p.id) state.activePreset = null;
        renderPresets(); save(); return;
      }
      recallPreset(p.id);
    };
    row.querySelector('b').ondblclick = e => {
      e.stopPropagation();
      const n = prompt('Rename preset', p.name);
      if (n && n.trim()) { p.name = n.trim(); renderPresets(); save(); }
    };
  });
  const rb = el.querySelector('[data-pa=restore]'); if (rb) rb.onclick = restoreBuiltins;
}
function applyPreset(p) {
  const d = clone(p.data);
  state.surfaces = d.surfaces.map(normSurface); state.cues = d.cues || []; state.master = d.master ?? 1;
  state.activePreset = p.id;
  state.selected = state.surfaces[0]?.id; selCorner = -1; activeCue = -1;
  undoStack.length = 0; redoStack.length = 0;
  $('#master').value = state.master; sliderPct($('#master'));
  renderAll();
}
function recallPreset(id) {
  const p = state.presets.find(x => x.id === id); if (!p) return;
  const cur = state.presets.find(x => x.id === state.activePreset);
  const performing = document.body.classList.contains('perform');
  if (cur && isDirty(cur)) {
    if (!performing) {
      const msg = cur.id === id
        ? `Revert "${cur.name}" to its last saved version?`
        : `"${cur.name}" has unsaved changes that will be lost.\nSwitch to "${p.name}" anyway?\n\n(Cancel, then click the save icon on the preset to keep them.)`;
      if (!confirm(msg)) return;
    }
  } else if (cur && cur.id === id) return;
  const stage = $('#stage'), wasDark = stage.classList.contains('dark');
  clearTimeout(presetT);
  const go = () => { applyPreset(p); if (!wasDark) stage.classList.remove('dark'); toast(`Preset · ${p.name}`); };
  if (wasDark) go(); else { stage.classList.add('dark'); presetT = setTimeout(go, 460); }
}
function savePresetAs() {
  const n = prompt('Name for this preset', 'My setup');
  if (!n || !n.trim()) return;
  const p = makePreset(n.trim(), snapshot());
  state.presets.push(p); state.activePreset = p.id;
  renderPresets(); save();
  toast(`Saved preset “${p.name}”${state.presets.length <= 9 ? ` · ⇧${state.presets.length} to recall` : ''}`);
}
function restoreBuiltins() {
  if (!state.presets.some(p => p.builtin === 'three')) state.presets.unshift(makePreset('Three Frames', threeFramesData(), 'three'));
  if (!state.presets.some(p => p.builtin === 'ghost')) state.presets.push(makePreset(GHOST_NAME, ghostData(), 'ghost'));
  renderPresets(); save(); toast('Built-in presets restored');
}

