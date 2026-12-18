/* =============================================================
   FX SHAPES (v9): mouldable shapes + FX library + timeline
   + reference picture / camera with click-to-snap and auto-find
   ============================================================= */
const rem = { pc: null, dc: null, role: '', st: {}, timer: 0 };
const FXK = 'gtFxV1';
const FXCOL = ['#5ff0d2', '#ff7a59', '#a78bfa', '#facc15', '#60a5fa', '#f472b6', '#4ade80', '#fb923c'];
const fxs = (() => {
  let d = null; try { d = JSON.parse(localStorage.getItem(FXK)); } catch (e) {}
  d = d && Array.isArray(d.shapes) ? d : { shapes: [] };
  d.tl = Object.assign({ len: 30, loop: true, zoom: 40 }, d.tl || {});
  d.shapes.forEach(sh => { for (const k in (sh.live || {})) { sh.live[k].on = false; sh.live[k].a = 0; } });
  d.liveMode = false;
  d.sel = d.shapes.some(s => s.id === d.sel) ? d.sel : (d.shapes[0] && d.shapes[0].id) || null; d.selClip = null;
  return d;
})();
const fxSave = () => { try { localStorage.setItem(FXK, JSON.stringify({ shapes: fxs.shapes, tl: fxs.tl, sel: fxs.sel })); } catch (e) {} };
const tl = { t: 0, playing: false };
const fxSh = () => fxs.shapes.find(s => s.id === fxs.sel);
let fxTool = null, fxDraft = [], fxFree = null, fxVert = -1, fxMouse = [0, 0];
const fxCache = new WeakMap();
const fxTouch = sh => fxCache.delete(sh);
const fxBody = () => document.body.classList;

/* ---------- undo (shapes only) ---------- */
const fxUndoS = [], fxRedoS = [];
function fxPush() { fxUndoS.push(JSON.stringify(fxs.shapes)); if (fxUndoS.length > 60) fxUndoS.shift(); fxRedoS.length = 0; }
function fxUndoDo(redo) {
  const from = redo ? fxRedoS : fxUndoS, to = redo ? fxUndoS : fxRedoS;
  if (!from.length) return toast('Nothing to ' + (redo ? 'redo' : 'undo'));
  to.push(JSON.stringify(fxs.shapes)); fxs.shapes = JSON.parse(from.pop());
  if (!fxSh()) fxs.sel = fxs.shapes[0] ? fxs.shapes[0].id : null;
  fxs.selClip = null; fxVert = -1; fxRenderAll();
}

/* ---------- geometry ---------- */
function fxOutline(sh) {
  let o = fxCache.get(sh); if (o) return o;
  let pts = sh.pts;
  if (sh.smooth && pts.length >= 3) {          // Catmull-Rom curve through the points
    const n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      for (let k = 0; k < 10; k++) {
        const t = k / 10, t2 = t * t, t3 = t2 * t, f = j => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
        out.push([f(0), f(1)]);
      }
    }
    pts = out;
  }
  const cum = [0]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    if (a[0] < x0) x0 = a[0]; if (a[0] > x1) x1 = a[0]; if (a[1] < y0) y0 = a[1]; if (a[1] > y1) y1 = a[1];
  }
  o = { pts, cum, len: cum[cum.length - 1] || 1, bb: { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 } };
  fxCache.set(sh, o); return o;
}
function fxAt(o, d) {
  d = ((d % o.len) + o.len) % o.len; let lo = 0, hi = o.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (o.cum[m] <= d) lo = m; else hi = m; }
  const a = o.pts[lo], b = o.pts[(lo + 1) % o.pts.length], seg = (o.cum[lo + 1] - o.cum[lo]) || 1, f = (d - o.cum[lo]) / seg;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}
function fxPath(c, o) { c.beginPath(); o.pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); }
const fxRgba = (hex, a) => `rgba(${hexRgb(hex)},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const fxRnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function dpSimplify(pts, eps, closed) {
  if (pts.length < 4) return pts;
  const dist = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    if (!l) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  };
  const rec = (arr, lo, hi, keep) => {
    let md = 0, mi = -1;
    for (let i = lo + 1; i < hi; i++) { const d = dist(arr[i], arr[lo], arr[hi]); if (d > md) { md = d; mi = i; } }
    if (md > eps && mi > 0) { keep[mi] = 1; rec(arr, lo, mi, keep); rec(arr, mi, hi, keep); }
  };
  if (!closed) { const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; rec(pts, 0, pts.length - 1, keep); return pts.filter((_, i) => keep[i]); }
  let fi = 0, fd = 0; pts.forEach((p, i) => { const d = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]); if (d > fd) { fd = d; fi = i; } });
  const a = [...pts.slice(fi), ...pts.slice(0, fi)]; a.push(a[0]);
  const keep = new Uint8Array(a.length); keep[0] = keep[a.length - 1] = 1; rec(a, 0, a.length - 1, keep);
  const out = a.filter((_, i) => keep[i]); out.pop(); return out;
}

/* ---------- FX library ---------- */
const FXP = ['color', 'speed', 'size', 'intensity'];
const FX = {
  neon: { label: 'Neon outline', params: FXP, def: { color: '#5ff0d2', speed: 1, size: 10, intensity: 1 },
    draw(c, o, t, p, a) {
      const pulse = 0.8 + 0.2 * Math.sin(t * p.speed * 5); c.lineJoin = 'round'; fxPath(c, o);
      c.lineWidth = 2 + p.size * 0.25; c.strokeStyle = fxRgba(p.color, a * p.intensity * pulse); c.shadowColor = p.color; c.shadowBlur = p.size * 2.5 * a; c.stroke();
      c.shadowBlur = 0; c.lineWidth = 1.5; c.strokeStyle = fxRgba('#ffffff', a * p.intensity * 0.7 * pulse); c.stroke();
    } },
  glow: { label: 'Breathing fill', params: FXP, def: { color: '#a78bfa', speed: 1, size: 20, intensity: 0.8 },
    draw(c, o, t, p, a) {
      const b = 0.5 + 0.5 * Math.sin(t * p.speed * 3); fxPath(c, o);
      c.shadowColor = p.color; c.shadowBlur = p.size * a; c.fillStyle = fxRgba(p.color, a * p.intensity * (0.25 + 0.6 * b)); c.fill();
    } },
  scan: { label: 'Scan sweep', params: [...FXP, 'angle'], def: { color: '#60a5fa', speed: 1, size: 40, intensity: 1, angle: 0 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); const ang = p.angle * Math.PI / 180, dx = Math.cos(ang), dy = Math.sin(ang), R = Math.hypot(o.bb.w, o.bb.h) / 2 + p.size;
      const pos = ((t * p.speed * 0.35) % 1) * 2 - 1, cx = o.bb.cx + dx * pos * R, cy = o.bb.cy + dy * pos * R;
      const g = c.createLinearGradient(cx - dx * p.size, cy - dy * p.size, cx + dx * p.size, cy + dy * p.size);
      g.addColorStop(0, fxRgba(p.color, 0)); g.addColorStop(0.5, fxRgba(p.color, a * p.intensity)); g.addColorStop(1, fxRgba(p.color, 0));
      c.fillStyle = g; c.fillRect(o.bb.x0 - 4, o.bb.y0 - 4, o.bb.w + 8, o.bb.h + 8);
    } },
  chase: { label: 'Chase lights', params: FXP, def: { color: '#facc15', speed: 1, size: 8, intensity: 1 },
    draw(c, o, t, p, a) {
      const gap = p.size * 3 + 14, n = Math.max(1, Math.floor(o.len / gap)), off = t * p.speed * 90;
      c.globalCompositeOperation = 'lighter'; c.shadowColor = p.color; c.shadowBlur = p.size * 1.5;
      for (let i = 0; i < n; i++) { const [x, y] = fxAt(o, i * gap + off); c.fillStyle = fxRgba(p.color, a * p.intensity); c.beginPath(); c.arc(x, y, p.size * 0.3 + 1.5, 0, 6.283); c.fill(); }
    } },
  sparks: { label: 'Sparks / embers', params: FXP, def: { color: '#fb923c', speed: 1, size: 10, intensity: 0.9 },
    draw(c, o, t, p, a) {
      const N = Math.floor(14 + 50 * p.intensity); c.globalCompositeOperation = 'lighter'; c.shadowColor = p.color; c.shadowBlur = 8;
      for (let i = 0; i < N; i++) {
        const ph = (t * p.speed * 0.45 + fxRnd(i * 3)) % 1, [x, y] = fxAt(o, fxRnd(i) * o.len);
        const px = x + Math.sin(ph * 7 + i) * p.size * 1.5, py = y - ph * p.size * (5 + 8 * fxRnd(i + 9));
        c.fillStyle = fxRgba(p.color, (1 - ph) * a * p.intensity); c.beginPath(); c.arc(px, py, p.size * 0.12 + 1 + fxRnd(i + 4) * 1.5, 0, 6.283); c.fill();
      }
    } },
  rainbow: { label: 'Rainbow wash', params: ['speed', 'intensity', 'angle'], def: { color: '#ffffff', speed: 1, size: 10, intensity: 0.8, angle: 0 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); const ang = p.angle * Math.PI / 180, dx = Math.cos(ang), dy = Math.sin(ang), R = Math.hypot(o.bb.w, o.bb.h) / 2;
      const g = c.createLinearGradient(o.bb.cx - dx * R, o.bb.cy - dy * R, o.bb.cx + dx * R, o.bb.cy + dy * R);
      for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsla(${(t * p.speed * 70 + i * 60) % 360},100%,60%,${(a * p.intensity).toFixed(3)})`);
      c.fillStyle = g; c.fillRect(o.bb.x0, o.bb.y0, o.bb.w, o.bb.h);
    } },
  strobe: { label: 'Strobe flash', params: FXP, def: { color: '#ffffff', speed: 1, size: 10, intensity: 1 },
    draw(c, o, t, p, a) { if (Math.floor(t * p.speed * 6) % 2) return; fxPath(c, o); c.fillStyle = fxRgba(p.color, a * p.intensity); c.fill(); } },
  ripples: { label: 'Ripple rings', params: FXP, def: { color: '#5ff0d2', speed: 1, size: 14, intensity: 1 },
    draw(c, o, t, p, a) {
      for (let k = 0; k < 4; k++) {
        const f = (t * p.speed * 0.35 + k / 4) % 1, s = 1 + f * p.size * 0.06;
        c.save(); c.translate(o.bb.cx, o.bb.cy); c.scale(s, s); c.translate(-o.bb.cx, -o.bb.cy); fxPath(c, o);
        c.lineWidth = 2 / s; c.strokeStyle = fxRgba(p.color, (1 - f) * a * p.intensity); c.stroke(); c.restore();
      }
    } },
  grid: { label: 'Wire grid', params: FXP, def: { color: '#4ade80', speed: 1, size: 12, intensity: 0.8 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); const sp = p.size * 2 + 8, off = (t * p.speed * 20) % sp;
      c.strokeStyle = fxRgba(p.color, a * p.intensity); c.lineWidth = 1.2; c.beginPath();
      for (let x = o.bb.x0 - sp + off; x < o.bb.x1 + sp; x += sp) { c.moveTo(x, o.bb.y0 - 2); c.lineTo(x, o.bb.y1 + 2); }
      for (let y = o.bb.y0 - sp + off; y < o.bb.y1 + sp; y += sp) { c.moveTo(o.bb.x0 - 2, y); c.lineTo(o.bb.x1 + 2, y); }
      c.stroke();
    } },
  static: { label: 'Static noise', params: ['color', 'size', 'intensity'], def: { color: '#ffffff', speed: 1, size: 2, intensity: 0.7 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); const n = Math.min(900, Math.floor(o.bb.w * o.bb.h / 140 * p.intensity)), s = Math.max(1, p.size);
      c.fillStyle = fxRgba(p.color, a * 0.85);
      for (let i = 0; i < n; i++) c.fillRect(o.bb.x0 + Math.random() * o.bb.w, o.bb.y0 + Math.random() * o.bb.h, s, s);
    } },
  rain: { label: 'Falling streaks', params: FXP, def: { color: '#4ade80', speed: 1, size: 14, intensity: 0.9 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); const sp = p.size * 0.5 + 7, H = o.bb.h + p.size * 6; c.lineWidth = 2;
      for (let x = o.bb.x0, i = 0; x < o.bb.x1; x += sp, i++) {
        const ph = (t * p.speed * (0.3 + fxRnd(i) * 0.5) + fxRnd(i + 50)) % 1, y = o.bb.y0 - p.size * 3 + ph * H, len = p.size * (2 + fxRnd(i + 7) * 4);
        const g = c.createLinearGradient(x, y - len, x, y); g.addColorStop(0, fxRgba(p.color, 0)); g.addColorStop(1, fxRgba(p.color, a * p.intensity));
        c.strokeStyle = g; c.beginPath(); c.moveTo(x, y - len); c.lineTo(x, y); c.stroke();
      }
    } },
  fire: { label: 'Fire', params: FXP, def: { color: '#ff7a1a', speed: 1, size: 24, intensity: 1 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); c.globalCompositeOperation = 'lighter'; const N = 46;
      for (let i = 0; i < N; i++) {
        const ph = (t * p.speed * (0.5 + fxRnd(i) * 0.7) + fxRnd(i + 20)) % 1, x = o.bb.x0 + (i + fxRnd(i + 3)) / N * o.bb.w + Math.sin(t * 3 + i) * p.size * 0.3;
        const y = o.bb.y1 - ph * o.bb.h * (0.5 + 0.6 * fxRnd(i + 8)), r = Math.max(2, p.size * (1.2 - ph) * (0.7 + fxRnd(i + 5)));
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, fxRgba('#ffffff', a * p.intensity * 0.55 * (1 - ph))); g.addColorStop(0.35, fxRgba(p.color, a * p.intensity * 0.6 * (1 - ph))); g.addColorStop(1, fxRgba('#ff2200', 0));
        c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
    } },
  lightning: { label: 'Lightning', params: FXP, def: { color: '#cfe3ff', speed: 1, size: 6, intensity: 1 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); const per = 1 / (p.speed * 0.8), seg = Math.floor(t / per), lt = (t % per) / per; if (lt > 0.35) return;
      const fl = 1 - lt / 0.35; let x = o.bb.x0 + fxRnd(seg) * o.bb.w; const pts = [[x, o.bb.y0 - 4]];
      for (let i = 1; i <= 14; i++) { x += (fxRnd(seg * 31 + i) - 0.5) * o.bb.w * 0.25; pts.push([x, o.bb.y0 + o.bb.h * i / 14]); }
      c.globalCompositeOperation = 'lighter'; c.fillStyle = fxRgba(p.color, a * p.intensity * 0.18 * fl * (Math.random() < 0.5 ? 1 : 0.4)); c.fillRect(o.bb.x0, o.bb.y0, o.bb.w, o.bb.h);
      c.lineJoin = 'round'; c.shadowColor = p.color; c.shadowBlur = 14 + p.size * 2; c.strokeStyle = fxRgba('#ffffff', a * p.intensity * fl); c.lineWidth = 1 + p.size * 0.3;
      c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke();
    } },
  water: { label: 'Water ripples', params: FXP, def: { color: '#4aa8ff', speed: 1, size: 14, intensity: 0.9 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); c.lineWidth = 1.5;
      for (let j = 0; j < 9; j++) {
        const y0 = o.bb.y0 + (j + 0.5) / 9 * o.bb.h; c.strokeStyle = fxRgba(p.color, a * p.intensity * (0.25 + 0.5 * fxRnd(j))); c.beginPath();
        for (let x = o.bb.x0; x <= o.bb.x1 + 6; x += 6) { const y = y0 + Math.sin(x * 0.03 + t * p.speed * 2 + j) * p.size * 0.6 + Math.sin(x * 0.011 - t * p.speed + j * 2) * p.size * 0.5; x === o.bb.x0 ? c.moveTo(x, y) : c.lineTo(x, y); }
        c.stroke();
      }
      for (let k = 0; k < 3; k++) {
        const cyc = t * p.speed * 0.3 + k / 3, f = cyc % 1, cx = o.bb.x0 + fxRnd(k + Math.floor(cyc) * 7) * o.bb.w;
        c.strokeStyle = fxRgba(p.color, (1 - f) * a * p.intensity); c.beginPath(); c.ellipse(cx, o.bb.cy, f * p.size * 4 + 2, f * p.size * 1.6 + 1, 0, 0, 6.283); c.stroke();
      }
    } },
  text: { label: 'Text', params: ['text', 'color', 'speed', 'size', 'intensity'], def: { color: '#ffffff', speed: 1, size: 30, intensity: 1, text: 'HELLO' },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); const s = String(p.text || ''); if (!s) return; const fs = Math.max(8, p.size * 2.2);
      c.font = `700 ${fs}px -apple-system,Helvetica,Arial,sans-serif`; c.textBaseline = 'middle'; c.shadowColor = p.color; c.shadowBlur = fs * 0.4; c.fillStyle = fxRgba(p.color, a * p.intensity);
      const w = c.measureText(s).width;
      if (p.speed > 1.01 || w > o.bb.w) { const x = o.bb.x1 - ((t * Math.max(1, p.speed) * 60) % (w + o.bb.w)); c.textAlign = 'left'; c.fillText(s, x, o.bb.cy); }
      else { c.textAlign = 'center'; c.fillText(s, o.bb.cx, o.bb.cy); }
    } },
  aurora: { label: 'Aurora', params: ['speed', 'size', 'intensity'], def: { color: '#4ade80', speed: 1, size: 30, intensity: 0.9 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 5; k++) {
        const hue = 120 + k * 40 + Math.sin(t * 0.3 + k) * 30, w = o.bb.w / 5 + p.size, x = o.bb.x0 + (k + 0.5) / 5 * o.bb.w + Math.sin(t * p.speed * 0.6 + k * 1.7) * o.bb.w * 0.12;
        const g = c.createLinearGradient(0, o.bb.y0, 0, o.bb.y1);
        g.addColorStop(0, `hsla(${hue},90%,60%,0)`); g.addColorStop(0.35, `hsla(${hue},90%,60%,${(a * p.intensity * 0.5).toFixed(3)})`); g.addColorStop(1, `hsla(${hue + 40},90%,55%,0)`);
        c.fillStyle = g; c.beginPath(); c.moveTo(x - w / 2, o.bb.y1);
        for (let y = o.bb.y1; y >= o.bb.y0; y -= 8) c.lineTo(x - w / 2 + Math.sin(y * 0.02 + t * p.speed + k) * w * 0.35, y);
        for (let y = o.bb.y0; y <= o.bb.y1; y += 8) c.lineTo(x + w / 2 + Math.sin(y * 0.02 + t * p.speed + k + 1) * w * 0.35, y);
        c.closePath(); c.fill();
      }
    } },
  stars: { label: 'Twinkling stars', params: FXP, def: { color: '#ffffff', speed: 1, size: 3, intensity: 1 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); const N = Math.min(300, Math.floor(o.bb.w * o.bb.h / 2200)) + 20; c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < N; i++) {
        const tw = 0.5 + 0.5 * Math.sin(t * p.speed * (1 + fxRnd(i) * 2) + i * 7); c.fillStyle = fxRgba(p.color, a * p.intensity * tw);
        c.beginPath(); c.arc(o.bb.x0 + fxRnd(i + 1) * o.bb.w, o.bb.y0 + fxRnd(i + 2) * o.bb.h, p.size * (0.3 + 0.5 * fxRnd(i + 3)) * (0.6 + tw * 0.6), 0, 6.283); c.fill();
      }
    } },
  bubbles: { label: 'Rising bubbles', params: FXP, def: { color: '#8fd3ff', speed: 1, size: 14, intensity: 0.9 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); c.lineWidth = 1.5;
      for (let i = 0; i < 26; i++) {
        const ph = (t * p.speed * (0.08 + 0.2 * fxRnd(i)) + fxRnd(i + 9)) % 1, x = o.bb.x0 + fxRnd(i) * o.bb.w + Math.sin(t * p.speed + i) * p.size * 0.5, y = o.bb.y1 - ph * (o.bb.h + p.size * 2) + p.size, r = Math.max(2, p.size * (0.4 + fxRnd(i + 4) * 0.8));
        const al = a * p.intensity * (0.3 + 0.5 * fxRnd(i + 5)); c.strokeStyle = fxRgba(p.color, al); c.fillStyle = fxRgba(p.color, al * 0.15);
        c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill(); c.stroke();
      }
    } },
  spectrum: { label: 'Audio spectrum', params: ['color', 'size', 'intensity'], def: { color: '#f472b6', speed: 1, size: 6, intensity: 1 },
    draw(c, o, t, p, a) {
      fxPath(c, o); c.clip(); const n = Math.max(8, Math.floor(o.bb.w / (p.size * 1.6 + 4))), gw = o.bb.w / n; c.fillStyle = fxRgba(p.color, a * 0.9);
      for (let i = 0; i < n; i++) {
        const v = aud.on && aud.spec ? aud.spec[Math.min(31, Math.floor(i / n * 32))] : 0.25 + 0.2 * Math.sin(t * 3 + i * 0.7), h = Math.max(2, v * o.bb.h * p.intensity);
        c.fillRect(o.bb.x0 + i * gw + 1, o.bb.y1 - h, Math.max(1, gw - 2), h);
      }
    } }
};
const PLABEL = { text: 'Text', react: 'React', color: 'Colour', speed: 'Speed', size: 'Size', intensity: 'Intensity', angle: 'Angle' };
const PRANGE = { react: [0, 1, 0.01], speed: [0.1, 4, 0.05], size: [1, 60, 1], intensity: [0, 1, 0.01], angle: [0, 360, 1] };

/* ---------- audio input (mic or line-in) for live reactivity ---------- */
const aud = { on: false, ctx: null, an: null, bins: null, level: { bass: 0, mid: 0, high: 0, all: 0 }, spec: null, gain: 1, stream: null };
async function audList() {
  try {
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'), sel = $('#audSel'), cur = sel.value;
    sel.innerHTML = devs.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Input ' + (i + 1))}</option>`).join('') || '<option value="">Default input</option>';
    if (devs.some(d => d.deviceId === cur)) sel.value = cur;
  } catch (e) {}
}
function audStop() {
  if (aud.stream) aud.stream.getTracks().forEach(t => t.stop());
  if (aud.ctx) aud.ctx.close().catch(() => {});
  aud.on = false; aud.ctx = null; aud.an = null; aud.stream = null; aud.spec = null; aud.level = { bass: 0, mid: 0, high: 0, all: 0 };
}
async function audToggle() {
  if (aud.on) { audStop(); } else {
    try {
      const id = $('#audSel').value;
      const st = await navigator.mediaDevices.getUserMedia({ audio: Object.assign({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }, id ? { deviceId: { exact: id } } : {}) });
      const AC = window.AudioContext || window.webkitAudioContext; aud.ctx = new AC(); const src = aud.ctx.createMediaStreamSource(st);
      aud.an = aud.ctx.createAnalyser(); aud.an.fftSize = 1024; aud.an.smoothingTimeConstant = 0.7; src.connect(aud.an);
      aud.bins = new Uint8Array(aud.an.frequencyBinCount); aud.stream = st; aud.on = true; audList();
    } catch (e) { toast('Audio input unavailable or blocked. Allow the microphone in Chrome.'); }
  }
  const b = $('#audBtn'); if (b) { b.classList.toggle('on', aud.on); b.textContent = aud.on ? 'Audio on' : 'Audio off'; }
}
function audUpdate() {
  if (!aud.on || !aud.an) return;
  aud.an.getByteFrequencyData(aud.bins); const nb = aud.bins.length, hz = aud.ctx.sampleRate / 2 / nb;
  const avg = (f0, f1) => { let s = 0, n = 0; for (let i = Math.max(1, Math.floor(f0 / hz)); i <= Math.min(nb - 1, Math.floor(f1 / hz)); i++) { s += aud.bins[i]; n++; } return n ? s / n / 255 : 0; };
  const g = aud.gain * 1.8, L = aud.level, tgt = { bass: avg(30, 250), mid: avg(250, 2000), high: avg(2000, 8000) }; tgt.all = (tgt.bass + tgt.mid + tgt.high) / 3;
  for (const k in tgt) { const v = Math.min(1, tgt[k] * g); L[k] += (v - L[k]) * (v > L[k] ? 0.6 : 0.12); }
  const spec = aud.spec || (aud.spec = new Array(32).fill(0));
  for (let i = 0; i < 32; i++) { const f0 = 40 * Math.pow(200, i / 32), f1 = 40 * Math.pow(200, (i + 1) / 32), v = Math.min(1, avg(f0, Math.max(f1, f0 + hz)) * g); spec[i] += (v - spec[i]) * (v > spec[i] ? 0.6 : 0.15); }
  const m = $('#audMeter'); if (m) m.style.width = Math.round(L.all * 100) + '%';
}
const fxReact = p => p.react ? (1 - p.react + p.react * Math.min(1, aud.level[p.band || 'bass'] || 0)) : 1;

/* ---------- timeline playback + drawing (called every frame from the mapper loop) ---------- */
const fxcv = $('#fxcv'), fxc = fxcv.getContext('2d');
let fxLastMs = 0, fxLiveMs = 0;
function fxFrame(ms) {
  const dt = Math.min(0.1, Math.max(0, (ms - fxLastMs) / 1000)); fxLastMs = ms;
  if (tl.playing) {
    tl.t += dt;
    if (tl.t >= fxs.tl.len) { if (fxs.tl.loop) tl.t %= fxs.tl.len; else { tl.t = fxs.tl.len; tl.playing = false; fxSyncTransport(); } }
  }
  audUpdate(); fxc.clearRect(0, 0, fxcv.width, fxcv.height);
  for (const sh of fxs.shapes) {
    if (!sh.visible || sh.pts.length < 3) continue;
    const o = fxOutline(sh);
    for (const cl of sh.clips) {
      const lt = tl.t - cl.t0; if (lt < 0 || lt >= cl.dur) continue;
      const fi = cl.fadeIn > 0 ? Math.min(1, lt / cl.fadeIn) : 1, fo = cl.fadeOut > 0 ? Math.min(1, (cl.dur - lt) / cl.fadeOut) : 1, fx = FX[cl.fx];
      if (!fx) continue;
      fxc.save(); try { fx.draw(fxc, o, lt, cl.p, fi * fo * fxReact(cl.p)); } catch (e) {} fxc.restore();
    }
    for (const k in (sh.live || {})) {
      const L = sh.live[k]; L.a += ((L.on ? 1 : 0) - L.a) * Math.min(1, dt * 4); if (L.a < 0.01 || !FX[L.fx]) continue;
      fxc.save(); try { FX[L.fx].draw(fxc, o, ms / 1000, L.p, L.a * fxReact(L.p)); } catch (e) {} fxc.restore();
    }
  }
  if (ref.video && ms - fxLiveMs > 120) { fxLiveMs = ms; refCopyVideo(); }
  fxUpdateHead();
}
function fxUpdateHead() {
  const h = $('#tlHead'); if (h) h.style.left = (96 + tl.t * fxs.tl.zoom) + 'px';
  const tt = $('#fxTime'); if (tt && $('#fx').classList.contains('open')) { const m = Math.floor(tl.t / 60); tt.textContent = `${m}:${(tl.t - m * 60).toFixed(1).padStart(4, '0')} / ${fxs.tl.len}s`; }
}
function fxSyncTransport() { const b = $('#fx [data-fx=play]'); if (b) b.textContent = tl.playing ? '❚❚ Pause' : '▶ Play'; const l = $('#fx [data-fx=loop]'); if (l) l.classList.toggle('on', fxs.tl.loop); }

/* ---------- shapes ---------- */
function fxAddShape(pts, name, smooth) {
  fxPush();
  const i = fxs.shapes.length, sh = { id: uid(), name: name || 'Shape ' + (i + 1), pts: pts.map(p => [Math.round(p[0]), Math.round(p[1])]), smooth: !!smooth, visible: true, color: FXCOL[i % FXCOL.length], clips: [] };
  fxs.shapes.push(sh); fxs.sel = sh.id; fxs.selClip = null; fxVert = -1; fxRenderAll(); return sh;
}
function fxPrim(kind) {
  const cx = innerWidth / 2, cy = (innerHeight * 0.72) / 2, r = Math.min(innerWidth, innerHeight * 0.72) * 0.22; let pts = [];
  if (kind === 'rect') pts = [[cx - r * 1.2, cy - r], [cx + r * 1.2, cy - r], [cx + r * 1.2, cy + r], [cx - r * 1.2, cy + r]];
  else if (kind === 'ellipse') for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832; pts.push([cx + Math.cos(a) * r * 1.2, cy + Math.sin(a) * r]); }
  else if (kind === 'tri') pts = [[cx, cy - r], [cx + r * 1.1, cy + r * 0.8], [cx - r * 1.1, cy + r * 0.8]];
  else if (kind === 'hex') for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  else if (kind === 'star') for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832 - 1.5708, rr = i % 2 ? r * 0.45 : r; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  fxAddShape(pts, { rect: 'Rectangle', ellipse: 'Oval', tri: 'Triangle', hex: 'Hexagon', star: 'Star' }[kind], kind === 'ellipse');
}
function fxDelShape() {
  const sh = fxSh(); if (!sh) return; fxPush();
  const i = fxs.shapes.indexOf(sh); fxs.shapes.splice(i, 1);
  fxs.sel = (fxs.shapes[Math.min(i, fxs.shapes.length - 1)] || {}).id || null; fxs.selClip = null; fxVert = -1; fxRenderAll();
}
function fxCloseDraft() {
  if (fxDraft.length >= 3) fxAddShape(fxDraft, null, false);
  fxDraft = []; fxRenderOverlay();
}
function fxSetTool(t) {
  fxTool = fxTool === t ? null : t; fxDraft = []; fxFree = null; fxVert = -1;
  document.querySelectorAll('#fx [data-fxtool]').forEach(b => b.classList.toggle('on', b.dataset.fxtool === fxTool));
  if (fxTool === 'wand' && !ref.has) toast('Import a picture or start the camera first, then click an object');
  if (fxTool === 'poly') toast('Click to place points. Click the first point or press Enter to close.');
  fxRenderOverlay();
}

/* ---------- on-stage overlay: draw, edit vertices, drag shapes ---------- */
const fxover = $('#fxover');
function fxRenderOverlay() {
  if (!fxBody().contains('fxmode')) { fxover.innerHTML = ''; return; }
  const cap = fxTool === 'poly' || fxTool === 'free' || fxTool === 'wand';
  fxover.classList.toggle('cap', cap);
  let h = '';
  fxs.shapes.forEach(sh => {
    if (!sh.visible || sh.pts.length < 3) return;
    const o = fxOutline(sh), d = 'M' + o.pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
    h += `<path d="${d}" class="fxp ${sh.id === fxs.sel ? 'sel' : ''}" data-sid="${sh.id}" stroke="${sh.color}"/>`;
  });
  const sh = fxSh();
  if (sh && sh.visible && !cap) {
    const n = sh.pts.length;
    sh.pts.forEach((p, i) => {
      if (!sh.smooth) { const q = sh.pts[(i + 1) % n]; h += `<circle class="fxm" data-m="${i}" cx="${((p[0] + q[0]) / 2).toFixed(1)}" cy="${((p[1] + q[1]) / 2).toFixed(1)}" r="4.5"/>`; }
    });
    sh.pts.forEach((p, i) => { h += `<circle class="fxv ${i === fxVert ? 'on' : ''}" data-v="${i}" cx="${p[0]}" cy="${p[1]}" r="7" stroke="${sh.color}"/>`; });
  }
  if (fxDraft.length) {
    const pl = fxDraft.concat([fxMouse]).map(p => p[0] + ',' + p[1]).join(' ');
    h += `<polyline class="fxdraft" points="${pl}"/>` + fxDraft.map((p, i) => `<circle class="fxdot" cx="${p[0]}" cy="${p[1]}" r="${i === 0 ? 8 : 4}"/>`).join('');
  }
  if (fxFree && fxFree.length > 1) h += `<polyline class="fxdraft" points="${fxFree.map(p => p.join(',')).join(' ')}"/>`;
  if (cap) h += `<rect id="fxcap" x="0" y="0" width="100%" height="100%" fill="transparent"/>`;
  fxover.innerHTML = h;
}
function fxDragWindow(move, up) {
  const m = e => move(e), u = e => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); up && up(e); };
  addEventListener('pointermove', m); addEventListener('pointerup', u);
}
fxover.addEventListener('pointerdown', e => {
  const t = e.target, sx = e.clientX, sy = e.clientY;
  if (t.id === 'fxcap') {
    if (fxTool === 'poly') {
      if (fxDraft.length >= 3 && Math.hypot(sx - fxDraft[0][0], sy - fxDraft[0][1]) < 12) return fxCloseDraft();
      fxDraft.push([sx, sy]); fxMouse = [sx, sy]; fxRenderOverlay();
    } else if (fxTool === 'free') {
      fxFree = [[sx, sy]];
      fxDragWindow(ev => { const l = fxFree[fxFree.length - 1]; if (Math.hypot(ev.clientX - l[0], ev.clientY - l[1]) > 4) { fxFree.push([ev.clientX, ev.clientY]); fxRenderOverlay(); } },
        () => { const pts = dpSimplify(fxFree, 3, true); fxFree = null; if (pts.length >= 3) fxAddShape(pts, 'Drawn ' + (fxs.shapes.length + 1)); else fxRenderOverlay(); });
    } else if (fxTool === 'wand') fxWandAt(sx, sy);
    return;
  }
  const v = t.dataset && t.dataset.v, m = t.dataset && t.dataset.m, sid = t.dataset && t.dataset.sid;
  const sh = fxSh();
  if (v !== undefined && sh) {
    const i = +v; fxPush(); fxVert = i; let moved = false;
    fxDragWindow(ev => { moved = true; sh.pts[i] = [Math.round(ev.clientX), Math.round(ev.clientY)]; fxTouch(sh); fxRenderOverlay(); }, () => { fxSave(); fxRenderOverlay(); });
  } else if (m !== undefined && sh) {
    const i = +m, q = sh.pts[(i + 1) % sh.pts.length], p = sh.pts[i]; fxPush();
    sh.pts.splice(i + 1, 0, [Math.round((p[0] + q[0]) / 2), Math.round((p[1] + q[1]) / 2)]); fxVert = i + 1; fxTouch(sh);
    fxRenderOverlay();
    fxDragWindow(ev => { sh.pts[i + 1] = [Math.round(ev.clientX), Math.round(ev.clientY)]; fxTouch(sh); fxRenderOverlay(); }, () => fxSave());
  } else if (sid) {
    if (fxs.sel !== sid) { fxs.sel = sid; fxs.selClip = null; fxVert = -1; fxRenderAll(); }
    const s2 = fxSh(), orig = s2.pts.map(p => p.slice()); fxPush(); let moved = false;
    fxDragWindow(ev => { moved = true; const dx = ev.clientX - sx, dy = ev.clientY - sy; s2.pts = orig.map(p => [Math.round(p[0] + dx), Math.round(p[1] + dy)]); fxTouch(s2); fxRenderOverlay(); }, () => { if (!moved) fxUndoS.pop(); fxSave(); });
  }
});
fxover.addEventListener('pointermove', e => { if (fxTool === 'poly' && fxDraft.length) { fxMouse = [e.clientX, e.clientY]; fxRenderOverlay(); } });
fxover.addEventListener('dblclick', e => {
  const t = e.target;
  if (t.id === 'fxcap' && fxTool === 'poly') { if (fxDraft.length > 3) fxDraft.pop(); fxCloseDraft(); return; }
  if (t.dataset && t.dataset.v !== undefined) {
    const sh = fxSh(); if (!sh || sh.pts.length <= 3) return toast('A shape needs at least 3 points');
    fxPush(); sh.pts.splice(+t.dataset.v, 1); fxVert = -1; fxTouch(sh); fxRenderAll();
  }
});

/* ---------- reference picture / camera ---------- */
const ref = { cv: document.createElement('canvas'), has: false, fit: 'contain', op: 0.6, video: null, ver: 0, map: { x: 0, y: 0, w: 1, h: 1 }, _an: null };
function refSet(src, w, h) {
  const k = Math.min(1, 960 / Math.max(w, h)); ref.cv.width = Math.max(1, Math.round(w * k)); ref.cv.height = Math.max(1, Math.round(h * k));
  ref.cv.getContext('2d').drawImage(src, 0, 0, ref.cv.width, ref.cv.height); ref.has = true; ref.ver++; drawRef();
}
function drawRef() {
  const c = $('#ref'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); if (!ref.has) return;
  const W = ref.cv.width, H = ref.cv.height; let m;
  if (ref.fit === 'stretch') m = { x: 0, y: 0, w: c.width, h: c.height };
  else { const k = Math.min(c.width / W, c.height / H); m = { w: W * k, h: H * k, x: (c.width - W * k) / 2, y: (c.height - H * k) / 2 }; }
  ref.map = m; x.drawImage(ref.cv, m.x, m.y, m.w, m.h); c.style.opacity = ref.op;
}
async function refPick() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try { const bm = await createImageBitmap(f); refStopCam(); refSet(bm, bm.width, bm.height); toast('Reference loaded. Use Click to snap or Auto-find'); }
    catch (e) { toast(`Can't open ${f.name}. iPhone HEIC photos need exporting as JPEG or PNG first.`, 6000); }
  };
  inp.click();
}
function refStopCam() { if (ref.video) { try { ref.video.srcObject.getTracks().forEach(t => t.stop()); } catch (e) {} ref.video = null; } }
async function refListCams() {
  try {
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), sel = $('#fxCamSel'), cur = sel.value;
    sel.innerHTML = devs.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Camera ' + (i + 1))}</option>`).join('') || '<option value="">No camera found</option>';
    if (devs.some(d => d.deviceId === cur)) sel.value = cur;
  } catch (e) {}
}
async function refCamStart() {
  try {
    refStopCam(); const id = $('#fxCamSel').value;
    const st = await navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id }, width: { ideal: 1920 }, height: { ideal: 1080 } } : { width: { ideal: 1920 }, height: { ideal: 1080 } } });
    const v = document.createElement('video'); v.srcObject = st; v.muted = true; v.playsInline = true; await v.play();
    ref.video = v; refCopyVideo(); refListCams(); toast('Camera live. Press Snapshot to freeze it, then click objects to snap');
  } catch (e) { toast('Camera unavailable or blocked. Allow camera access in Chrome.'); }
}
function refCopyVideo() { const v = ref.video; if (v && v.videoWidth) refSet(v, v.videoWidth, v.videoHeight); }
function refShot() { if (!ref.video) return toast('Start the camera first'); refCopyVideo(); refStopCam(); toast('Snapshot taken. Click an object to snap a shape to it'); }
function refClear() { refStopCam(); ref.has = false; ref._an = null; drawRef(); }

/* ---------- picture analysis: click-to-snap (magic wand), auto-find, edge refine ---------- */
function makeAnalysis(src, ver) {
  const W0 = src.width, H0 = src.height, k = Math.min(1, 480 / Math.max(W0, H0)), W = Math.max(1, Math.round(W0 * k)), H = Math.max(1, Math.round(H0 * k));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true });
  try { x.filter = 'blur(1px)'; } catch (e) {}
  x.drawImage(src, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data;
  const gray = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) gray[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
  return { ver, W, H, d, gray };
}
function refAnalysis() {
  if (!ref.has) return null;
  if (ref._an && ref._an.ver === ref.ver) return ref._an;
  return ref._an = makeAnalysis(ref.cv, ref.ver);
}
const refToImg = (an, sx, sy) => [(sx - ref.map.x) / ref.map.w * an.W, (sy - ref.map.y) / ref.map.h * an.H];
const imgToScr = (an, ix, iy) => [ref.map.x + (ix + 0.5) / an.W * ref.map.w, ref.map.y + (iy + 0.5) / an.H * ref.map.h];
function fxFlood(an, x0, y0, tol) {
  const { W, H, d } = an; let r = 0, g = 0, b = 0, n = 0;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = x0 + dx, y = y0 + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const j = (y * W + x) * 4; r += d[j]; g += d[j + 1]; b += d[j + 2]; n++; }
  r /= n; g /= n; b /= n;
  const mask = new Uint8Array(W * H), st = [y0 * W + x0], t2 = tol * tol; mask[st[0]] = 1;
  while (st.length) {
    const i = st.pop(), x = i % W, y = (i / W) | 0;
    for (let k = 0; k < 4; k++) {
      const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx; if (mask[ni]) continue;
      const j = ni * 4, dr = d[j] - r, dg = d[j + 1] - g, db = d[j + 2] - b;
      if (dr * dr + dg * dg + db * db <= t2) { mask[ni] = 1; st.push(ni); }
    }
  }
  return mask;
}
function traceContour(mask, W, H) {      // Moore-neighbour boundary tracing of the first blob found
  let sx = -1, sy = -1;
  outer: for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { sx = x; sy = y; break outer; }
  if (sx < 0) return [];
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x];
  const pts = [[sx, sy]]; let cx = sx, cy = sy, dir = 4, guard = W * H * 4;
  while (guard-- > 0) {
    let found = false;
    for (let k = 1; k <= 8; k++) {
      const nd = (dir + k) % 8, nx = cx + dirs[nd][0], ny = cy + dirs[nd][1];
      if (at(nx, ny)) {
        const pb = dirs[(nd + 7) % 8], bx = cx + pb[0] - nx, by = cy + pb[1] - ny;
        dir = dirs.findIndex(q => q[0] === bx && q[1] === by); if (dir < 0) dir = 4;
        cx = nx; cy = ny; found = true; break;
      }
    }
    if (!found) break;
    if (cx === sx && cy === sy) break;
    pts.push([cx, cy]);
  }
  return pts;
}
function fxMaskToPoly(an, mask, toXY) {
  const c = traceContour(mask, an.W, an.H); if (c.length < 8) return null;
  const s = dpSimplify(c, Math.max(1.2, Math.hypot(an.W, an.H) * 0.006), true); if (s.length < 3) return null;
  return s.map(p => toXY ? toXY(p[0], p[1]) : imgToScr(an, p[0], p[1]));
}
function fxWandAt(sx, sy) {
  const an = refAnalysis(); if (!an) return toast('Import a picture or start the camera first');
  const [fx, fy] = refToImg(an, sx, sy), x0 = Math.floor(fx), y0 = Math.floor(fy);
  if (x0 < 0 || y0 < 0 || x0 >= an.W || y0 >= an.H) return toast('Click on the reference picture');
  const poly = fxMaskToPoly(an, fxFlood(an, x0, y0, +$('#fxTol').value));
  if (!poly) return toast('Nothing found there. Try a higher tolerance.');
  fxAddShape(poly, 'Snap ' + (fxs.shapes.length + 1)); toast('Snapped. Drag points to fine-tune, or press Curved to smooth it');
}
function fxAutoPolys(an, bright, toXY) {
  const { W, H, gray } = an, hist = new Array(256).fill(0); gray.forEach(v => hist[v]++);
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, th = 128; const tot = W * H;
  for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; th = i; } }
  const mask = new Uint8Array(tot); for (let i = 0; i < tot; i++) mask[i] = (bright ? gray[i] > th : gray[i] <= th) ? 1 : 0;
  const lab = new Uint8Array(tot), comps = [];
  for (let i = 0; i < tot; i++) {
    if (!mask[i] || lab[i]) continue;
    const idx = [i]; lab[i] = 1; const st = [i];
    while (st.length) {
      const p = st.pop(), x = p % W, y = (p / W) | 0;
      for (let k = 0; k < 4; k++) { const nx = x + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = y + (k === 2 ? 1 : k === 3 ? -1 : 0); if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const q = ny * W + nx; if (mask[q] && !lab[q]) { lab[q] = 1; st.push(q); idx.push(q); } }
    }
    if (idx.length > tot * 0.004 && idx.length < tot * 0.7) comps.push(idx);
  }
  comps.sort((a, b) => b.length - a.length);
  const polys = []; comps.slice(0, 10).forEach(idx => { const m = new Uint8Array(tot); idx.forEach(i => { m[i] = 1; }); const p = fxMaskToPoly(an, m, toXY); if (p) polys.push(p); });
  return polys;
}
function fxAutoFind() {
  const an = refAnalysis(); if (!an) return toast('Import a picture or start the camera first');
  const polys = fxAutoPolys(an, $('#fxPol').value === 'bright');
  if (!polys.length) return toast('No shapes found. Try the other bright/dark setting, or click objects with Click to snap.');
  polys.forEach((p, i) => fxAddShape(p, 'Found ' + (i + 1))); toast(`Found ${polys.length} shape${polys.length > 1 ? 's' : ''}`);
}
function fxRefine() {
  const sh = fxSh(); if (!sh) return toast('Select a shape first');
  const an = refAnalysis(); if (!an) return toast('Import a picture or start the camera first');
  const { W, H, gray } = an, g = (x, y) => gray[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
  const mag = (x, y) => { const gx = -g(x - 1, y - 1) - 2 * g(x - 1, y) - g(x - 1, y + 1) + g(x + 1, y - 1) + 2 * g(x + 1, y) + g(x + 1, y + 1), gy = -g(x - 1, y - 1) - 2 * g(x, y - 1) - g(x + 1, y - 1) + g(x - 1, y + 1) + 2 * g(x, y + 1) + g(x + 1, y + 1); return Math.hypot(gx, gy); };
  const R = Math.max(3, Math.round(24 * an.W / ref.map.w)); fxPush();
  sh.pts = sh.pts.map(p => {
    const [ix, iy] = refToImg(an, p[0], p[1]), cx = Math.round(ix), cy = Math.round(iy); let best = -1, bx = cx, by = cy;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const d = Math.hypot(dx, dy); if (d > R) continue; const s = mag(cx + dx, cy + dy) * (1 - 0.5 * d / R); if (s > best) { best = s; bx = cx + dx; by = cy + dy; } }
    const q = imgToScr(an, bx, by); return [Math.round(q[0]), Math.round(q[1])];
  });
  fxTouch(sh); fxRenderAll(); toast('Points snapped to the nearest strong edges');
}

/* ---------- timeline clips ---------- */
function fxAddClip(sh, fx, t0, dur) {
  fxPush(); dur = dur || 4; t0 = Math.max(0, Math.min(fxs.tl.len - Math.min(dur, fxs.tl.len), t0));
  const cl = { id: uid(), fx, t0: +t0.toFixed(2), dur: Math.min(dur, fxs.tl.len), fadeIn: 0.3, fadeOut: 0.3, p: Object.assign({}, FX[fx].def, { react: 0, band: 'bass' }) };
  sh.clips.push(cl); fxs.selClip = cl.id; fxRenderAll(); return cl;
}
function fxSelClip() { const sh = fxSh(); return sh && (sh.clips.find(c => c.id === fxs.selClip) || Object.values(sh.live || {}).find(c => c.id === fxs.selClip)); }
function fxToggleLive(sh, fx) {
  sh.live = sh.live || {}; let L = sh.live[fx];
  if (!L) L = sh.live[fx] = { id: uid(), fx, live: true, on: false, a: 0, p: Object.assign({}, FX[fx].def, { react: 0, band: 'bass' }) };
  L.on = !L.on; fxs.selClip = L.id; fxRenderAll();
}
function fxFindClip(id) { for (const sh of fxs.shapes) { const c = sh.clips.find(c => c.id === id) || Object.values(sh.live || {}).find(c => c.id === id); if (c) return [sh, c]; } return [null, null]; }

/* ---------- dock UI ---------- */
function fxRenderShapes() {
  const el = $('#fxShapes');
  el.innerHTML = fxs.shapes.length ? fxs.shapes.map(sh => `<div class="layer ${sh.id === fxs.sel ? 'sel' : ''} ${sh.visible ? '' : 'hidden'}" data-sid="${sh.id}" style="--c:${sh.color}"><i class="fxdotc"></i>
    <div class="meta"><input data-fxname="${sh.id}" value="${esc(sh.name)}" spellcheck="false" style="width:100%;background:transparent;border:0;outline:none;font-weight:600"><small>${sh.pts.length} points${sh.smooth ? ' · curved' : ''} · ${sh.clips.length} clip${sh.clips.length === 1 ? '' : 's'}</small></div>
    <button class="btn icon sm" data-fxeye="${sh.id}" title="Show / hide">${ic(sh.visible ? 'eye' : 'eyeOff', 14)}</button>
    <button class="btn icon sm danger" data-fxdel="${sh.id}" title="Delete shape">${ic('trash', 14)}</button></div>`).join('')
    : '<div class="empty">No shapes yet. Draw one, add a basic shape, or snap one from a picture.</div>';
  const c = $('#fx [data-fx=curve]'); const sh = fxSh(); if (c) c.classList.toggle('on', !!(sh && sh.smooth));
}
function fxRenderLib() {
  const sh = fxSh(), lv = fxs.liveMode;
  $('#fxLib').innerHTML = Object.entries(FX).map(([k, v]) => `<button class="btn sm solid ${lv && sh && sh.live && sh.live[k] && sh.live[k].on ? 'on' : ''}" data-fxadd="${k}" title="${lv ? 'Switch this effect on or off live for the selected shape' : 'Add to the selected shape at the playhead'}">${v.label}</button>`).join('');
  document.querySelectorAll('#fxMode button').forEach(b => b.classList.toggle('on', (b.dataset.fxmode === 'live') === !!lv));
}
function fxRenderClip() {
  const el = $('#fxClip'), cl = fxSelClip();
  if (!cl) { el.innerHTML = '<p class="hint">' + (fxs.liveMode ? 'Live pads: tap an effect to switch it on or off for the selected shape. It fades in and out.' : 'Click an effect to add it to the selected shape at the playhead. Select a clip in the timeline to edit it.') + '</p>'; return; }
  const fx = FX[cl.fx], rows = fx.params.map(k => {
    if (k === 'color') return `<label class="row"><span>Colour</span><input type="color" data-cp="color" value="${cl.p.color}"><output></output></label>`;
    if (k === 'text') return `<label class="row wide"><span>Text</span><input class="field" type="text" data-cp="text" value="${esc(cl.p.text || '')}" maxlength="60"></label>`;
    const [mn, mx, st] = PRANGE[k]; return `<label class="row"><span>${PLABEL[k]}</span><input type="range" data-cp="${k}" min="${mn}" max="${mx}" step="${st}" value="${cl.p[k]}"><output>${cl.p[k]}</output></label>`;
  }).join('');
  const num = (k, l) => `<label class="row"><span>${l}</span><input class="field" type="number" data-cn="${k}" step="0.1" min="0" value="${cl[k]}"><output>s</output></label>`;
  const react = `<label class="row"><span>React</span><input type="range" data-cp="react" min="0" max="1" step="0.01" value="${cl.p.react || 0}"><output>${cl.p.react || 0}</output></label>
    <label class="row wide"><span>To sound</span><select data-cp="band">${[['bass', 'Bass'], ['mid', 'Mid'], ['high', 'High'], ['all', 'Everything']].map(([v, l]) => `<option value="${v}" ${(cl.p.band || 'bass') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
  el.innerHTML = `<label class="row wide"><span>Effect</span><select data-cfx>${Object.entries(FX).map(([k, v]) => `<option value="${k}" ${k === cl.fx ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
    ${cl.live ? '<p class="hint" style="margin-top:4px">Live pad. Tap its button again to switch it off.</p>' : num('t0', 'Start') + num('dur', 'Length') + num('fadeIn', 'Fade in') + num('fadeOut', 'Fade out')}${rows}${react}
    ${cl.live ? '' : '<div class="grid2"><button class="btn sm solid" data-fx="dupclip">Duplicate</button><button class="btn sm solid danger" data-fx="delclip">Delete clip</button></div>'}`;
  el.querySelectorAll('input[type=range]').forEach(sliderPct);
}
function fxRenderTl() {
  const el = $('#fxTl'), pps = fxs.tl.zoom, len = fxs.tl.len, W = Math.max(300, len * pps) + 40, step = pps >= 30 ? 1 : pps >= 15 ? 2 : 5;
  let h = `<div class="tl-in" style="width:${W + 96}px"><div class="tl-ruler" style="margin-left:96px;width:${W}px">`;
  for (let s = 0; s <= len; s += step) h += `<i style="left:${s * pps}px"><b>${s}</b></i>`;
  h += '</div>';
  fxs.shapes.forEach(sh => {
    h += `<div class="tl-lane ${sh.id === fxs.sel ? 'sel' : ''}" data-sid="${sh.id}"><span class="tl-name" style="color:${sh.color}" data-lane="${sh.id}">${esc(sh.name)}</span><div class="tl-track" style="width:${W}px" data-track="${sh.id}">`;
    sh.clips.forEach(cl => { h += `<div class="tl-clip ${cl.id === fxs.selClip ? 'on' : ''}" data-cid="${cl.id}" style="left:${cl.t0 * pps}px;width:${Math.max(8, cl.dur * pps)}px;--c:${cl.p.color}"><span>${(FX[cl.fx] || {}).label || cl.fx}</span><u data-rz></u></div>`; });
    h += '</div></div>';
  });
  if (!fxs.shapes.length) h += '<div class="empty" style="padding:14px 104px">Shapes you add appear here as lanes. Add effects to a lane and press Play.</div>';
  el.innerHTML = h + `<div id="tlHead" style="left:${96 + tl.t * pps}px"></div></div>`;
}
function fxRenderAll() {
  fxRenderShapes(); fxRenderLib(); fxRenderClip(); fxRenderTl(); fxRenderOverlay(); fxSyncTransport(); if (typeof remSendState === 'function') remSendState();
  $('#fxLen').value = fxs.tl.len; $('#fxZoom').value = fxs.tl.zoom; sliderPct($('#fxZoom')); fxSave();
}
const tlX = (e) => { const r = $('#fxTl .tl-in').getBoundingClientRect(); return e.clientX - r.left - 96; };
$('#fxTl').addEventListener('pointerdown', e => {
  const pps = fxs.tl.zoom;
  const clip = e.target.closest('.tl-clip');
  if (clip) {
    const [sh, cl] = fxFindClip(clip.dataset.cid); if (!cl) return;
    fxs.sel = sh.id; fxs.selClip = cl.id; fxPush();
    const rz = e.target.hasAttribute('data-rz'), x0 = e.clientX, t0 = cl.t0, d0 = cl.dur; let moved = false;
    fxRenderShapes(); fxRenderClip(); fxRenderOverlay();
    document.querySelectorAll('#fxTl .tl-clip').forEach(c => c.classList.toggle('on', c.dataset.cid === cl.id));
    fxDragWindow(ev => {
      moved = true; const dt = Math.round((ev.clientX - x0) / pps * 10) / 10;
      if (rz) cl.dur = Math.max(0.2, Math.min(fxs.tl.len - cl.t0, d0 + dt)); else cl.t0 = Math.max(0, Math.min(fxs.tl.len - cl.dur, t0 + dt));
      clip.style.left = cl.t0 * pps + 'px'; clip.style.width = Math.max(8, cl.dur * pps) + 'px';
    }, () => { if (!moved) fxUndoS.pop(); fxRenderClip(); fxSave(); });
    e.preventDefault(); return;
  }
  if (e.target.closest('.tl-ruler')) {
    const set = ev => { tl.t = Math.max(0, Math.min(fxs.tl.len, tlX(ev) / pps)); fxUpdateHead(); };
    set(e); fxDragWindow(set); e.preventDefault(); return;
  }
  const lane = e.target.closest('[data-sid]');
  if (lane) { fxs.sel = lane.dataset.sid; fxs.selClip = null; fxVert = -1; fxRenderShapes(); fxRenderClip(); fxRenderOverlay(); document.querySelectorAll('#fxTl .tl-lane').forEach(l => l.classList.toggle('sel', l.dataset.sid === fxs.sel)); document.querySelectorAll('#fxTl .tl-clip.on').forEach(c => c.classList.remove('on')); }
});
$('#fxTl').addEventListener('dblclick', e => {
  const tr = e.target.closest('[data-track]'); if (!tr || e.target.closest('.tl-clip')) return;
  const sh = fxs.shapes.find(s => s.id === tr.dataset.track); if (!sh) return;
  const r = tr.getBoundingClientRect(); fxs.sel = sh.id; fxAddClip(sh, fxCur, Math.round((e.clientX - r.left) / fxs.tl.zoom * 10) / 10);
});
let fxCur = 'neon';
$('#fx').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.fxmode) { fxs.liveMode = d.fxmode === 'live'; fxRenderLib(); return; }
  if (d.fxadd) { fxCur = d.fxadd; const sh = fxSh(); if (!sh) return toast('Draw or add a shape first'); if (fxs.liveMode) fxToggleLive(sh, d.fxadd); else fxAddClip(sh, d.fxadd, tl.t); return; }
  if (d.audtoggle !== undefined) return audToggle();
  if (d.fxtool) return fxSetTool(d.fxtool);
  if (d.fxprim) return fxPrim(d.fxprim);
  if (d.fxeye) { const sh = fxs.shapes.find(s => s.id === d.fxeye); sh.visible = !sh.visible; fxRenderAll(); return; }
  if (d.fxdel) { fxs.sel = d.fxdel; fxDelShape(); return; }
  if (d.fxref) { ({ pic: refPick, cam: refCamStart, shot: refShot, clear: refClear })[d.fxref](); return; }
  switch (d.fx) {
    case 'close': toggleFx(); break;
    case 'curve': { const sh = fxSh(); if (!sh) return; fxPush(); sh.smooth = !sh.smooth; fxTouch(sh); fxRenderAll(); break; }
    case 'autofind': fxAutoFind(); break;
    case 'refine': fxRefine(); break;
    case 'play': if (!tl.playing && tl.t >= fxs.tl.len - 0.05) tl.t = 0; tl.playing = !tl.playing; fxSyncTransport(); break;
    case 'stop': tl.playing = false; tl.t = 0; fxSyncTransport(); fxUpdateHead(); break;
    case 'loop': fxs.tl.loop = !fxs.tl.loop; fxSyncTransport(); fxSave(); break;
    case 'delclip': { const [sh, cl] = fxFindClip(fxs.selClip); if (!cl) return; fxPush(); sh.clips.splice(sh.clips.indexOf(cl), 1); fxs.selClip = null; fxRenderAll(); break; }
    case 'dupclip': { const [sh, cl] = fxFindClip(fxs.selClip); if (!cl) return; fxPush(); const n = JSON.parse(JSON.stringify(cl)); n.id = uid(); n.t0 = Math.min(Math.max(0, fxs.tl.len - n.dur), +(cl.t0 + cl.dur).toFixed(2)); sh.clips.push(n); fxs.selClip = n.id; fxRenderAll(); break; }
  }
  const lane = e.target.closest('.layer[data-sid]');
});
$('#fxShapes').addEventListener('click', e => {
  const row = e.target.closest('.layer[data-sid]'); if (!row || e.target.closest('button') || e.target.tagName === 'INPUT') return;
  fxs.sel = row.dataset.sid; fxs.selClip = null; fxVert = -1; fxRenderAll();
});
$('#fx').addEventListener('input', e => {
  const t = e.target, cl = fxSelClip();
  if (t.dataset.fxname) { const sh = fxs.shapes.find(s => s.id === t.dataset.fxname); if (sh) { sh.name = t.value; fxSave(); document.querySelectorAll(`#fxTl [data-lane="${sh.id}"]`).forEach(n => { n.textContent = sh.name; }); } return; }
  if (t.id === 'fxZoom') { fxs.tl.zoom = +t.value; sliderPct(t); fxRenderTl(); fxSave(); return; }
  if (t.id === 'fxRefOp') { ref.op = +t.value; sliderPct(t); $('#ref').style.opacity = ref.op; return; }
  if (t.id === 'audGain') { aud.gain = +t.value; sliderPct(t); return; }
  if (t.id === 'fxTol') { sliderPct(t); $('#fxTolO').textContent = t.value; return; }
  if (!cl) return;
  if (t.dataset.cp) {
    cl.p[t.dataset.cp] = t.type === 'range' ? +t.value : t.value;
    if (t.type === 'range') { sliderPct(t); t.parentNode.querySelector('output').textContent = t.value; } else fxRenderTl();
    fxSave();
  }
});
$('#fx').addEventListener('change', e => {
  const t = e.target, cl = fxSelClip();
  if (t.id === 'fxLen') { fxs.tl.len = Math.max(2, Math.min(600, +t.value || 30)); fxRenderAll(); return; }
  if (t.id === 'fxRefFit') { ref.fit = t.value; drawRef(); return; }
  if (t.id === 'fxCamSel') return;
  if (!cl) return;
  if (t.dataset.cfx) { fxPush(); const col = cl.p.color; cl.fx = t.value; cl.p = Object.assign({}, FX[cl.fx].def, { color: col, react: cl.p.react || 0, band: cl.p.band || 'bass' }); fxRenderAll(); return; }
  if (t.dataset.cn) { fxPush(); cl[t.dataset.cn] = Math.max(0, +t.value || 0); cl.dur = Math.max(0.2, cl.dur); cl.t0 = Math.min(cl.t0, fxs.tl.len); fxRenderAll(); }
});
$('#fx').addEventListener('pointerdown', e => { if (e.target.matches('input[type=range],input[type=color],select')) fxPush(); }, true);

/* ---------- keys while the FX page is open ---------- */
function fxKey(e) {
  if (!fxBody().contains('fxmode')) return false;
  if (e.target.matches('input[type=text],input[type=number],input:not([type]),textarea,select') || e.target.isContentEditable) return false;
  if (e.key === 'Escape') { if (fxTool || fxDraft.length) { fxSetTool(fxTool); return true; } return false; }
  if (e.key === 'Enter' && fxDraft.length) { e.preventDefault(); fxCloseDraft(); return true; }
  if (e.key === ' ') { e.preventDefault(); $('#fx [data-fx=play]').click(); return true; }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault(); const sh = fxSh();
    if (fxVert >= 0 && sh && sh.pts.length > 3) { fxPush(); sh.pts.splice(fxVert, 1); fxVert = -1; fxTouch(sh); fxRenderAll(); }
    else if (fxs.selClip) fxClickDel();
    else if (sh) fxDelShape();
    return true;
  }
  return false;
}
function fxClickDel() { const [sh, cl] = fxFindClip(fxs.selClip); if (!cl) return; fxPush(); sh.clips.splice(sh.clips.indexOf(cl), 1); fxs.selClip = null; fxRenderAll(); }

/* ---------- dock pages ---------- */
function fxPage(name) {
  const b = fxBody(); b.remove('pg-fx', 'pg-choir', 'pg-remote'); if (name) b.add('pg-' + name);
  $('#choir').classList.toggle('open', name === 'choir'); $('#fx').classList.toggle('open', name === 'fx'); $('#remote').classList.toggle('open', name === 'remote');
  b.toggle('fxmode', name === 'fx');
  document.querySelector('[data-act=fx]').classList.toggle('on', name === 'fx');
  document.querySelector('[data-act=choir]').classList.toggle('on', name === 'choir');
  document.querySelector('[data-act=remote]').classList.toggle('on', name === 'remote');
  if (name !== 'fx') { fxTool = null; fxDraft = []; fxFree = null; document.querySelectorAll('#fx [data-fxtool]').forEach(x => x.classList.remove('on')); }
  fxRenderOverlay();
}
function toggleFx() { const open = !fxBody().contains('pg-fx'); fxPage(open ? 'fx' : ''); if (open) { fxRenderAll(); refListCams(); audList(); } }
function fxResize() { fxcv.width = innerWidth; fxcv.height = innerHeight; const r = $('#ref'); r.width = innerWidth; r.height = innerHeight; drawRef(); fxRenderOverlay(); }
addEventListener('resize', fxResize);
fxResize(); fxRenderLib(); fxRenderAll(); fxcv.style.opacity = state.master;

