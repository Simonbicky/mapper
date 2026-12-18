/* ---------- pepper's ghost (home, up to 2 m) ----------
   Screen lies flat, glass leans over it at 45°. The ghost stands upright over the glass's bottom edge,
   as tall as the picture is deep, so the glass must be √2 × that long. */
const ghostCalc = { h: 30, w: 20 };  // cm, the ghost size the user wants (session only)
function glassFor(h, w) { h = clamp(h, 1, 200); w = clamp(w, 1, 200); return { gw: Math.ceil(w + 4), gl: Math.ceil(h * Math.SQRT2 + 4), h, w }; }
console.assert(glassFor(30, 20).gl === 47 && glassFor(30, 20).gw === 24 && glassFor(500, 1).h === 200, 'glassFor');
function ghostReadout() {
  const g = glassFor(ghostCalc.h, ghostCalc.w);
  return `<div>Glass / clear acrylic: at least <b>${g.gw} × ${g.gl} cm</b>, leaned at 45°</div>
    <div>Picture under it: at least <b>${g.w} wide × ${g.h} deep cm</b></div>
    <div>Ghost stands over the glass's bottom edge, <b>${g.h} cm</b> tall</div>`;
}
function ghostSection(s) {
  if (!s?.ghost) return '';
  const gc = (k, l) => `<label class="row"><span>${l}</span><input type="range" data-gc="${k}" min="5" max="200" step="1" value="${ghostCalc[k]}"><output data-gco="${k}">${ghostCalc[k]} cm</output></label>`;
  return `<div class="sec ghost-sec">
    <div class="sec-h"><h3>Pepper's Ghost</h3><button class="btn sm" data-act="ghostoff" title="Hide this helper (G)">Hide</button></div>
    <ol class="steps">
      <li>Lay the screen (tablet, TV, monitor, or a white board you project onto) <b>flat, face up</b>.</li>
      <li>Lean clear glass or acrylic over it at <b>45°</b>, leaning away from the viewer.</li>
      <li>Drag this surface's corners to cover the part of the screen under the glass.</li>
      <li>Press <kbd>T</kbd> and look through the glass. Tap until the corner numbers read <b>1 2</b> on top, <b>4 3</b> below:</li>
    </ol>
    <div class="grid2">
      <button class="btn sm solid ${s.flipY ? 'on' : ''}" data-act="flipY">${ic('flipV', 13)}Flip ↕</button>
      <button class="btn sm solid ${s.flipX ? 'on' : ''}" data-act="flipX">${ic('flipH', 13)}Mirror ↔</button>
    </div>
    <p class="hint">Grey haze around the figure? Raise <b style="color:var(--text)">Black cut</b> in Look below until the background is pure black.</p>
    <div class="sec-h" style="margin-top:16px"><h3>What size glass?</h3></div>
    ${gc('h', 'Ghost tall')}${gc('w', 'Ghost wide')}
    <div class="readout" id="greadout">${ghostReadout()}</div>
    <details class="tips"><summary>Tips for a good ghost at home</summary><ol>
      <li><b>Dark room, black background.</b> Only bright parts reflect; black stays invisible.</li>
      <li><b>Videos:</b> a person or object filmed on pure black works best. Use <b>MP4 (H.264)</b>. iPhone .mov/HEVC may not play: export as MP4, or set Settings → Camera → Formats → Most Compatible.</li>
      <li><b>Glass:</b> a picture-frame glass or 2–3 mm clear acrylic. Thinner means less double image. Peel off the protective film.</li>
      <li><b>Viewers</b> look straight through the glass at the ghost's height, with something dark behind it.</li>
      <li>Screen brightness to max, auto-lock and notifications off. <kbd>H</kbd> hides the controls.</li>
    </ol></details>
  </div>`;
}
function toggleGhost() {
  const s = sel();
  if (!s) { const p = state.presets.find(p => p.builtin === 'ghost'); return p ? recallPreset(p.id) : toast('Select a surface first'); }
  s.ghost = !s.ghost; renderInspector(); save();
  toast(s.ghost ? `Pepper's Ghost helper on for ${s.name}` : 'Ghost helper hidden');
}
function syncGhostBtn() { document.querySelector('[data-act=ghost]').classList.toggle('on', !!sel()?.ghost); }
function rotate90(s) {
  const cx = s.pts.reduce((a, p) => a + p[0], 0) / 4, cy = s.pts.reduce((a, p) => a + p[1], 0) / 4;
  s.pts = s.pts.map(([x, y]) => [cx - (y - cy), cy + (x - cx)]);
  warp(s); renderOverlay(); updateCoords(); save();
}


/* ---------- inspector ---------- */
const FMT = {
  opacity: v => Math.round(v * 100) + '%', brightness: v => Math.round(v * 100) + '%', contrast: v => Math.round(v * 100) + '%',
  saturation: v => Math.round(v * 100) + '%', hue: v => Math.round(v) + '°', blur: v => (+v).toFixed(1), feather: v => Math.round(v),
  speed: v => (+v).toFixed(2) + '×', blackCut: v => Math.round(v * 100) + '%', vignette: v => Math.round(v * 100) + '%', offset: v => (+v).toFixed(1) + 's'
};
function sliderPct(inp) { inp.style.setProperty('--p', ((inp.value - inp.min) / (inp.max - inp.min) * 100) + '%'); }
function slider(s, k, label, min, max, step) {
  return `<label class="row"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${s[k]}"><output data-o="${k}">${FMT[k](s[k])}</output></label>`;
}
function renderInspector() {
  const el = $('#inspector'), s = sel(), gh = ghostSection(s);
  syncGhostBtn();
  if (!s) { el.innerHTML = gh + `<div class="none">${ic('rect', 28)}<p style="margin-top:10px">No surface selected.<br>Add one from the left panel.</p></div>`; el.querySelectorAll('input[type=range]').forEach(sliderPct); return; }
  const r = ensureRt(s), c = colOf(s);
  const isVid = r.media && r.media.tagName === 'VIDEO';
  const res = `${s.w}x${s.h}`;
  const srcBtn = (v, i, l) => `<button data-src="${v}" class="${s.source === v ? 'on' : ''}">${ic(i, 13)}${l}</button>`;
  let src = '';
  if (s.source === 'scene') src = `
    <label class="row wide"><span>Scene</span><select data-k="scene">${Object.entries(SCENES).map(([k, v]) => `<option value="${k}" ${k === s.scene ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
    ${SCENES[s.scene]?.tint ? `<label class="row wide"><span>Tint</span><input type="color" data-k="color" value="${s.color}"></label>` : ''}
    ${slider(s, 'speed', 'Speed', 0, 3, 0.05)}
    ${slider(s, 'offset', 'Time offset', 0, 10, 0.1)}`;
  else if (s.source === 'color') src = `<label class="row wide"><span>Colour</span><input type="color" data-k="color" value="${s.color}"></label>`;
  else if (s.source === 'media') src = `
    <div class="mediabox">${ic(isVid ? 'play' : 'file', 18)}<div class="meta"><b>${r.media ? esc(r.mediaName) : 'No file loaded'}</b><small>${r.media ? (isVid ? 'Video' : 'Image') + ' · not saved with project' : 'Image or video · or drop a file anywhere'}</small></div>
    <button class="btn sm solid" data-act="load">${r.media ? 'Replace' : 'Choose…'}</button></div>
    ${isVid ? `<div class="grid3">
      <button class="btn sm solid" data-act="vplay">${ic(r.media.paused ? 'play' : 'pause', 13)}${r.media.paused ? 'Play' : 'Pause'}</button>
      <button class="btn sm solid" data-act="vrestart">${ic('restart', 13)}Restart</button>
      <button class="btn sm solid ${r.media.muted ? '' : 'on'}" data-act="vmute">${ic(r.media.muted ? 'mute' : 'volume', 13)}${r.media.muted ? 'Muted' : 'Sound'}</button></div>` : ''}
    <label class="row wide"><span>Fit</span><select data-k="fit">${['cover','contain','stretch'].map(f => `<option ${f === s.fit ? 'selected' : ''}>${f}</option>`).join('')}</select></label>`;
  else src = `
    <div class="mediabox">${ic('camera', 18)}<div class="meta"><b>${cam.video ? 'Camera live' : 'Camera off'}</b><small>Uses the default video input</small></div>
    ${cam.video ? '' : '<button class="btn sm solid" data-act="cam">Enable</button>'}</div>
    <label class="row wide"><span>Fit</span><select data-k="fit">${['cover','contain','stretch'].map(f => `<option ${f === s.fit ? 'selected' : ''}>${f}</option>`).join('')}</select></label>`;

  el.innerHTML = gh + `
  <div class="sec" style="--c:${c}">
    <div class="ins-title"><span class="dot"></span><input data-k="name" value="${esc(s.name)}" spellcheck="false">
      <button class="btn icon sm" data-act="dup" title="Duplicate (D)">${ic('copy', 14)}</button>
      <button class="btn icon sm danger" data-act="del" title="Delete">${ic('trash', 14)}</button></div>
    <label class="row wide"><span>Resolution</span><select data-k="res">${Object.entries(RES).map(([k, v]) => `<option value="${k}" ${k === res ? 'selected' : ''}>${v}</option>`).join('')}${RES[res] ? '' : `<option selected value="${res}">${s.w}×${s.h}</option>`}</select></label>
  </div>
  <div class="sec">
    <div class="sec-h"><h3>Source</h3></div>
    <div class="seg">${srcBtn('scene', 'sparkle', 'Scene')}${srcBtn('media', 'file', 'Media')}${srcBtn('camera', 'camera', 'Camera')}${srcBtn('color', 'drop', 'Colour')}</div>
    ${src}
  </div>
  <div class="sec">
    <div class="sec-h"><h3>Choir voice</h3></div>
    <label class="row wide"><span>Plays when</span><select data-k="voice">${[['', 'None (normal frame)'], [0, 'Bass notes'], [1, 'Tenor notes'], [2, 'Alto notes'], [3, 'Soprano notes']].map(([v, l]) => `<option value="${v}" ${(s.voice == null ? '' : s.voice) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="hint">This frame brightens and glows while its voice is held on the MIDI keyboard. Map and edit it like any other frame.</p>
  </div>
  <div class="sec">
    <div class="sec-h"><h3>Look</h3><button class="btn sm" data-act="resetlook">Reset</button></div>
    ${slider(s, 'opacity', 'Opacity', 0, 1, 0.01)}
    ${slider(s, 'brightness', 'Brightness', 0, 2, 0.01)}
    ${slider(s, 'contrast', 'Contrast', 0, 2, 0.01)}
    ${slider(s, 'saturation', 'Saturation', 0, 2, 0.01)}
    ${slider(s, 'hue', 'Hue', -180, 180, 1)}
    ${slider(s, 'blur', 'Blur', 0, 12, 0.1)}
    ${slider(s, 'blackCut', 'Black cut', 0, 0.4, 0.005)}
    ${slider(s, 'feather', 'Edge feather', 0, Math.round(Math.min(s.w, s.h) / 3), 1)}
    ${slider(s, 'vignette', 'Oval vignette', 0, 1, 0.01)}
    <label class="row wide"><span>Blend</span><select data-k="blend">${BLENDS.map(b => `<option ${b === s.blend ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
    <div class="grid2">
      <button class="btn sm solid ${s.flipX ? 'on' : ''}" data-act="flipX">${ic('flipH', 13)}Flip H</button>
      <button class="btn sm solid ${s.flipY ? 'on' : ''}" data-act="flipY">${ic('flipV', 13)}Flip V</button>
    </div>
  </div>
  <div class="sec" style="--c:${c}">
    <div class="sec-h"><h3>Geometry</h3>
      <div style="display:flex;gap:4px">
        <button class="btn sm ${state.snap ? 'on' : ''}" data-act="snap" title="Snap corners to other surfaces">Snap</button>
        <button class="btn sm ${s.locked ? 'on' : ''}" data-act="lock">${ic(s.locked ? 'lock' : 'unlock', 13)}${s.locked ? 'Locked' : 'Lock'}</button>
      </div></div>
    <div class="coords" id="coords"></div>
    <div class="grid3"><button class="btn sm solid" data-act="rect">${ic('rect', 13)}Square</button><button class="btn sm solid" data-act="center">${ic('move', 13)}Center</button><button class="btn sm solid" data-act="rot" title="Rotate the surface 90° clockwise">${ic('rotate', 13)}90°</button></div>
    <div class="grid5">
      <button class="btn sm solid" data-nudge="-1,0" title="Nudge left">←</button><button class="btn sm solid" data-nudge="0,-1" title="Nudge up">↑</button>
      <button class="btn sm solid" data-nudge="0,1" title="Nudge down">↓</button><button class="btn sm solid" data-nudge="1,0" title="Nudge right">→</button>
      <button class="btn sm solid" data-act="nstep" title="Nudge step">${nudgeStep}px</button></div>
    <p class="hint">Tap a corner (or its box above) to select it. Tap it again to go back to the whole shape. The pad and the arrow keys nudge the selection (⇧ for 10px), and <kbd>Tab</kbd> cycles corners.</p>
  </div>`;
  el.querySelectorAll('input[type=range]').forEach(sliderPct);
  updateCoords();
}
function updateCoords() {
  const s = sel(), el = $('#coords'); if (!s || !el) return;
  const names = ['TL', 'TR', 'BR', 'BL'];
  el.innerHTML = s.pts.map((p, i) => `<div data-c="${i}" class="${i === selCorner ? 'on' : ''}"><em>${i + 1} ${names[i]}</em>${Math.round(p[0])}, ${Math.round(p[1])}</div>`).join('');
}
const inspector = $('#inspector');
inspector.addEventListener('pointerdown', e => { if (e.target.matches('input,select')) pushUndo(); });
inspector.addEventListener('input', e => {
  const gc = e.target.dataset.gc;
  if (gc) {
    ghostCalc[gc] = +e.target.value; sliderPct(e.target);
    inspector.querySelector(`[data-gco="${gc}"]`).textContent = ghostCalc[gc] + ' cm';
    $('#greadout').innerHTML = ghostReadout(); return;
  }
  const k = e.target.dataset.k, s = sel(); if (!k || !s) return;
  const t = e.target;
  if (k === 'res') {
    const [w, h] = t.value.split('x').map(Number); s.w = w; s.h = h; s.feather = Math.min(s.feather, Math.round(Math.min(w, h) / 3));
    styleSurface(s); renderInspector(); save(); return;
  }
  if (k === 'voice') { s.voice = t.value === '' ? null : +t.value; renderLayers(); save(); return; }
  s[k] = t.type === 'range' ? +t.value : t.value;
  if (t.type === 'range') { sliderPct(t); const o = inspector.querySelector(`[data-o="${k}"]`); if (o) o.textContent = FMT[k](s[k]); }
  if (k === 'opacity' || k === 'blend') styleSurface(s);
  if (k === 'name') { renderLayers(); renderOverlay(); }
  if (k === 'scene') { renderLayers(); renderInspector(); }
  save();
});
inspector.addEventListener('click', e => {
  const s = sel();
  if (!s) return;
  const srcB = e.target.closest('[data-src]');
  if (srcB) {
    pushUndo(); s.source = srcB.dataset.src;
    if (s.source === 'camera' && !cam.video) startCamera();
    if (s.source === 'media' && !rt[s.id].media) pickMedia(s);
    renderAll(); return;
  }
  const a = e.target.closest('[data-act]')?.dataset.act;
  const cd = e.target.closest('[data-c]');
  if (cd) { const c = +cd.dataset.c; selCorner = selCorner === c ? -1 : c; markCorner(); return; }
  const nb = e.target.closest('[data-nudge]');
  if (nb) {
    if (s.locked) return toast('Surface is locked');
    pushUndo();
    const [dx, dy] = nb.dataset.nudge.split(',').map(v => +v * nudgeStep);
    (selCorner === -1 ? s.pts : [s.pts[selCorner]]).forEach(p => { p[0] += dx; p[1] += dy; });
    warp(s); positionOverlay(); updateCoords(); save(); return;
  }
  if (e.target.closest('[data-act=nstep]')) { nudgeStep = nudgeStep === 1 ? 10 : nudgeStep === 10 ? 0.5 : 1; e.target.closest('[data-act]').textContent = nudgeStep + 'px'; return; }
  if (!a) return;
  const r = rt[s.id];
  switch (a) {
    case 'load': pickMedia(s); break;
    case 'cam': startCamera(); break;
    case 'vplay': r.media.paused ? r.media.play() : r.media.pause(); setTimeout(renderInspector, 50); break;
    case 'vrestart': r.media.currentTime = 0; r.media.play(); setTimeout(renderInspector, 50); break;
    case 'vmute': r.media.muted = !r.media.muted; renderInspector(); break;
    case 'flipX': case 'flipY': pushUndo(); s[a] = !s[a]; renderInspector(); save(); break;
    case 'ghostoff': toggleGhost(); break;
    case 'resetlook': pushUndo(); Object.assign(s, { opacity: 1, brightness: 1, contrast: 1, saturation: 1, hue: 0, blur: 0, feather: 0, blackCut: 0, vignette: 0, flipX: false, flipY: false, blend: 'normal' }); styleSurface(s); renderInspector(); save(); break;
    case 'lock': s.locked = !s.locked; renderAll(); break;
    case 'snap': state.snap = !state.snap; renderInspector(); save(); break;
    case 'rect': pushUndo(); squareUp(s, false); break;
    case 'center': pushUndo(); squareUp(s, true); break;
    case 'rot': pushUndo(); rotate90(s); break;
    case 'dup': duplicate(); break;
    case 'del': removeSel(); break;
  }
});
function squareUp(s, center) {
  const xs = s.pts.map(p => p[0]), ys = s.pts.map(p => p[1]);
  let cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  if (center) { cx = innerWidth / 2; cy = innerHeight / 2; }
  const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
  const k = Math.min(bw / s.w, bh / s.h) || 0.6, w = s.w * k, h = s.h * k;
  s.pts = [[cx - w/2, cy - h/2], [cx + w/2, cy - h/2], [cx + w/2, cy + h/2], [cx - w/2, cy + h/2]];
  warp(s); renderOverlay(); updateCoords(); save();
}

/* ---------- surface ops ---------- */
function select(id) { state.selected = id; selCorner = -1; renderLayers(); renderOverlay(); renderInspector(); save(); }
function addSurface() {
  pushUndo();
  const i = state.surfaces.length, dw = 240;
  const s = makeSurface(i, innerWidth / 2 - dw / 2 + (i % 4) * 24, innerHeight / 2 - dw * 0.625 + (i % 4) * 24, 400, 500, dw);
  s.name = `Frame ${i + 1}`; s.offset = 0;
  state.surfaces.push(s); state.selected = s.id; renderAll(); toast(`Added ${s.name}`);
}
function duplicate() {
  const s = sel(); if (!s) return; pushUndo();
  const d = JSON.parse(JSON.stringify(s)); d.id = uid(); d.name = s.name + ' copy'; d.locked = false;
  d.pts = d.pts.map(p => [p[0] + 30, p[1] + 30]);
  state.surfaces.splice(idxOf(s) + 1, 0, d);
  const r = ensureRt(d), sr = rt[s.id];
  if (sr.media) { r.media = sr.media; r.mediaName = sr.mediaName; }
  state.selected = d.id; renderAll();
}
function removeSel() {
  const s = sel(); if (!s) return;
  if (!confirm(`Delete "${s.name}"? You can undo with ⌘Z (media will need reloading).`)) return;
  pushUndo(); const i = idxOf(s);
  state.surfaces.splice(i, 1);
  state.selected = state.surfaces[Math.min(i, state.surfaces.length - 1)]?.id;
  renderAll();
}
function renderAll() { syncStage(); renderLayers(); renderOverlay(); renderInspector(); renderCues(); renderPresets(); save(); }

