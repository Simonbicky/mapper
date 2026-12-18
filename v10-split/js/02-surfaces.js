/* ---------- runtime (DOM + media per surface) ---------- */
const mix = $('#mix'), overlay = $('#overlay'), handlesEl = $('#handles');
const rt = {};
function ensureRt(s) {
  let r = rt[s.id];
  if (!r) {
    const quad = document.createElement('div'); quad.className = 'quad';
    const cv = document.createElement('canvas'); quad.appendChild(cv);
    const buf = document.createElement('canvas');
    r = rt[s.id] = { quad, cv, ctx: cv.getContext('2d'), buf, bctx: buf.getContext('2d'), mask: null, maskKey: '', media: null, mediaName: '', mediaUrl: null };
  }
  return r;
}
function dropRt(id) {
  const r = rt[id]; if (!r) return;
  if (r.media && r.media.tagName === 'VIDEO') r.media.pause();
  if (r.mediaUrl) URL.revokeObjectURL(r.mediaUrl);
  r.quad.remove(); delete rt[id];
}

function homography(w, h, d) {
  const s = [[0,0],[w,0],[w,h],[0,h]], A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = s[i], [u, v] = d[i];
    A.push([x, y, 1, 0, 0, 0, -u*x, -u*y, u], [0, 0, 0, x, y, 1, -v*x, -v*y, v]);
  }
  for (let i = 0; i < 8; i++) {
    let m = i;
    for (let k = i + 1; k < 8; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k;
    [A[i], A[m]] = [A[m], A[i]];
    for (let k = i + 1; k < 8; k++) {
      const f = A[k][i] / A[i][i];
      for (let j = i; j <= 8; j++) A[k][j] -= f * A[i][j];
    }
  }
  const hm = Array(9).fill(1);
  for (let i = 7; i >= 0; i--) {
    let sum = A[i][8];
    for (let j = i + 1; j < 8; j++) sum -= A[i][j] * hm[j];
    hm[i] = sum / A[i][i];
  }
  return hm;
}
const m3d = hm => `matrix3d(${hm[0]},${hm[3]},0,${hm[6]},${hm[1]},${hm[4]},0,${hm[7]},0,0,1,0,${hm[2]},${hm[5]},0,1)`;
function warp(s) {
  const hm = homography(s.w, s.h, s.pts);
  if (hm.some(v => !isFinite(v))) return;
  rt[s.id].quad.style.transform = m3d(hm);
}

function styleSurface(s) {
  const r = ensureRt(s);
  if (r.cv.width !== s.w || r.cv.height !== s.h) { r.cv.width = r.buf.width = s.w; r.cv.height = r.buf.height = s.h; r.maskKey = ''; }
  r.quad.style.width = s.w + 'px'; r.quad.style.height = s.h + 'px';
  r.quad.style.display = s.visible ? '' : 'none';
  r.quad.style.opacity = s.opacity;
  r.quad.style.mixBlendMode = s.blend;
  warp(s);
}
function syncStage() {
  const ids = new Set(state.surfaces.map(s => s.id));
  // surfaces that left the stage (e.g. another preset was recalled) keep their media, just detached
  Object.keys(rt).forEach(id => {
    if (ids.has(id)) return;
    const r = rt[id]; r.quad.remove();
    if (r.media && r.media.tagName === 'VIDEO' && !r.media.paused) { r.media.pause(); r.resume = true; }
  });
  state.surfaces.forEach(s => {
    const r = ensureRt(s); mix.appendChild(r.quad); styleSurface(s);
    if (s.clip === 'default' && !r.media) loadDefaultClip(s);
    if (r.resume) { r.resume = false; r.media.play().catch(() => {}); }
  });
  mix.style.opacity = state.master;
}

/* ---------- overlay: outlines + handles ---------- */
let handles = [];
function renderOverlay() {
  const hint = $('#statusHint');
  if (hint) hint.innerHTML = 'Drag corners to map · <kbd>Tab</kbd> cycle corner · arrows nudge';
  overlay.innerHTML = state.surfaces.filter(s => s.visible).map(s => {
    const c = colOf(s), on = s.id === state.selected;
    return `<polygon data-id="${s.id}" class="${on ? 'sel' : ''} ${s.locked ? 'locked' : ''}" stroke="${c}" points="${s.pts.map(p => p.join(',')).join(' ')}"/>
      <text data-l="${s.id}" x="${s.pts[0][0] + 6}" y="${s.pts[0][1] - 9}" fill="${c}">${idxOf(s) + 1} · ${esc(s.name)}${s.locked ? ' 🔒' : ''}</text>`;
  }).join('');
  overlay.querySelectorAll('polygon').forEach(p => p.addEventListener('pointerdown', e => {
    const s = state.surfaces.find(x => x.id === p.dataset.id);
    if (s.id !== state.selected) select(s.id);
    if (!s.locked) startDrag(e, s, 'move');
  }));
  handlesEl.innerHTML = ''; handles = [];
  const s = sel();
  if (!s || !s.visible || s.locked) return;
  const c = colOf(s);
  s.pts.forEach((_, ci) => {
    const d = document.createElement('div'); d.className = 'h corner' + (selCorner === ci ? ' on' : '');
    d.dataset.n = ci + 1; d.style.setProperty('--c', c);
    d.addEventListener('pointerdown', e => { selCorner = ci; markCorner(); startDrag(e, s, 'corner', ci); });
    handlesEl.appendChild(d); handles.push(d);
  });
  const m = document.createElement('div'); m.className = 'h move' + (selCorner === -1 ? ' on' : ''); m.style.setProperty('--c', c);
  m.innerHTML = ic('move', 14);
  m.addEventListener('pointerdown', e => { selCorner = -1; markCorner(); startDrag(e, s, 'move'); });
  handlesEl.appendChild(m); handles.push(m);
  positionOverlay();
}
function positionOverlay() {
  const s = sel(); if (!s) return;
  const poly = overlay.querySelector(`polygon[data-id="${s.id}"]`);
  if (poly) poly.setAttribute('points', s.pts.map(p => p.join(',')).join(' '));
  const lbl = overlay.querySelector(`text[data-l="${s.id}"]`);
  if (lbl) { lbl.setAttribute('x', s.pts[0][0] + 6); lbl.setAttribute('y', s.pts[0][1] - 9); }
  if (handles.length === 5) {
    s.pts.forEach((p, i) => { handles[i].style.left = p[0] + 'px'; handles[i].style.top = p[1] + 'px'; });
    const cx = s.pts.reduce((a, p) => a + p[0], 0) / 4, cy = s.pts.reduce((a, p) => a + p[1], 0) / 4;
    handles[4].style.left = cx + 'px'; handles[4].style.top = cy + 'px';
  }
}
function markCorner() {
  handles.forEach((h, i) => h.classList.toggle('on', i === 4 ? selCorner === -1 : i === selCorner));
  document.querySelectorAll('.coords div').forEach((d, i) => d.classList.toggle('on', i === selCorner));
}
function snapPt(p, s) {
  let best = null, bd = 12;
  for (const o of state.surfaces) {
    if (o === s || !o.visible) continue;
    for (const q of o.pts) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = q; } }
  }
  return best ? best.slice() : p;
}
function startDrag(e, s, kind, ci) {
  e.preventDefault(); e.stopPropagation();
  pushUndo();
  const sx = e.clientX, sy = e.clientY, orig = s.pts.map(p => p.slice());
  const move = ev => {
    let dx = ev.clientX - sx, dy = ev.clientY - sy;
    if (ev.shiftKey) { dx *= 0.2; dy *= 0.2; }
    if (kind === 'corner') {
      let p = [Math.round((orig[ci][0] + dx) * 10) / 10, Math.round((orig[ci][1] + dy) * 10) / 10];
      if (state.snap && !ev.altKey) p = snapPt(p, s);
      s.pts[ci] = p;
    } else s.pts = orig.map(p => [p[0] + dx, p[1] + dy]);
    warp(s); positionOverlay(); updateCoords();
  };
  const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); renderOverlay(); save(); };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
}

