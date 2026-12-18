/* ---------- media ---------- */
// some systems give .mp4/.mov files an empty MIME type, so also go by extension
const isVideoFile = f => f.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|ogv)$/i.test(f.name);
const isMediaFile = f => isVideoFile(f) || f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(f.name);
console.assert(isVideoFile({ type: '', name: 'clip.MP4' }) && !isVideoFile({ type: 'image/png', name: 'a.png' }) && isMediaFile({ type: '', name: 'a.jpg' }), 'media detect');
function pickMedia(s) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*,.mp4,.m4v,.mov,.webm';
  inp.onchange = () => inp.files[0] && loadMedia(s, inp.files[0]);
  inp.click();
}
function loadMedia(s, f) {
  const r = ensureRt(s);
  if (r.media && r.media.tagName === 'VIDEO') r.media.pause();
  if (r.mediaUrl) URL.revokeObjectURL(r.mediaUrl);
  const u = URL.createObjectURL(f);
  let m;
  if (isVideoFile(f)) {
    m = document.createElement('video'); m.loop = true; m.muted = true; m.playsInline = true; m.preload = 'auto';
    m.onloadeddata = () => { m.play().catch(() => {}); renderInspector(); };
    m.onerror = () => toast(`Can't play ${f.name}. Re-export it as an H.264 MP4 (iPhone .mov/HEVC often won't play here).`, 7000);
    m.src = u;
  } else { m = new Image(); m.onload = () => renderInspector(); m.onerror = () => toast(`Can't open ${f.name}`, 5000); m.src = u; }
  r.media = m; r.mediaUrl = u; r.mediaName = f.name;
  s.source = 'media'; renderAll(); toast(`Loaded ${f.name} → ${s.name}`);
}
const cam = { video: null };
async function startCamera() {
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } });
    const v = document.createElement('video'); v.srcObject = st; v.muted = true; v.playsInline = true; await v.play();
    cam.video = v; renderInspector(); toast('Camera live');
  } catch (e) { toast('Camera unavailable or permission denied'); }
}
function playAll() {
  let n = 0;
  state.surfaces.forEach(s => { const m = rt[s.id]?.media; if (m && m.tagName === 'VIDEO') { m.currentTime = 0; m.play().catch(() => {}); n++; } });
  toast(n ? `Restarted ${n} video${n > 1 ? 's' : ''}` : 'No videos loaded');
  renderInspector();
}

/* ---------- scenes ---------- */
const puffs = Array.from({ length: 22 }, (_, i) => ({
  a: (i / 22) * 6.28, r: 40 + (i % 4) * 30, sz: 28 + (i % 3) * 16, sp: (i % 2 ? 1 : -1) * (0.25 + (i % 5) * 0.07), y: -110 + (i % 6) * 45
}));
function drawSmoke(ctx, t, pulse, rgb, alphaBase) {
  puffs.forEach(p => {
    const ang = p.a + t * p.sp;
    const x = W/2 + Math.cos(ang) * (p.r + pulse * 22);
    const y = H/2 + p.y + Math.sin(ang * 1.4) * 20;
    const g = ctx.createRadialGradient(x, y, 2, x, y, p.sz + pulse * 16);
    g.addColorStop(0, `rgba(${rgb}, ${alphaBase + pulse * 0.14})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, p.sz + pulse * 16, 0, 6.28); ctx.fill();
  });
}
function drawFiddler(ctx, t, pulse, darkMode) {
  const loop = (t % 5) / 5 * 6.283;
  const bowSlide = Math.sin(loop * 3) * 28;
  const sway = Math.sin(loop) * 0.04;
  const halo = ctx.createRadialGradient(W/2, H*0.45, 15, W/2, H*0.45, darkMode ? 150 : 190);
  halo.addColorStop(0, darkMode ? `rgba(170,175,185,${0.22 + pulse*0.2})` : `rgba(255,215,165,${0.32 + pulse*0.22})`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo; ctx.fillRect(-W, -H, W*3, H*3);
  drawSmoke(ctx, t, pulse, darkMode ? '190,195,205' : '255,220,180', darkMode ? 0.12 : 0.10);
  ctx.save();
  ctx.translate(W/2 - 15, H*0.88); ctx.rotate(sway);
  const bodyCol = darkMode ? '#050507' : '#1b1512';
  const rimCol = darkMode ? 'rgba(180,190,200,0.35)' : 'rgba(255,215,160,0.65)';
  ctx.fillStyle = bodyCol; ctx.strokeStyle = rimCol; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-48, 0); ctx.quadraticCurveTo(-32, -140, -22, -210);
  ctx.lineTo(22, -210); ctx.quadraticCurveTo(36, -140, 52, 0);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(6, -242, 24, 0, 6.28); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(-18, -246, 13, 0, 6.28); ctx.fill();
  ctx.save();
  ctx.translate(18, -212); ctx.rotate(-0.18);
  ctx.fillStyle = darkMode ? '#09090c' : '#3a2214';
  ctx.beginPath(); ctx.ellipse(26, 0, 26, 13, 0, 0, 6.28); ctx.fill(); ctx.stroke();
  ctx.fillRect(48, -3, 46, 6);
  ctx.restore();
  ctx.strokeStyle = bodyCol; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(16, -200); ctx.lineTo(52, -182); ctx.lineTo(86, -224); ctx.stroke();
  const handX = 46 + bowSlide * 0.4, handY = -175 + bowSlide * 0.6;
  ctx.beginPath(); ctx.moveTo(-12, -200); ctx.lineTo(14, -162); ctx.lineTo(handX, handY); ctx.stroke();
  ctx.strokeStyle = darkMode ? 'rgba(220,225,235,0.75)' : 'rgba(255,235,195,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(handX - 25, handY - 55); ctx.lineTo(handX + 35, handY + 75); ctx.stroke();
  ctx.restore();
}
function drawAerialPiano(ctx, t, pulse) {
  const loop = (t % 5) / 5 * 6.283;
  const g = ctx.createRadialGradient(W/2, H/2, 20, W/2, H/2, 210);
  g.addColorStop(0, `rgba(150,175,195,${0.25 + pulse*0.2})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(-W, -H, W*3, H*3);
  const keyCount = 14, kw = W / keyCount, ky = H*0.36, kh = 135;
  for (let i = 0; i < keyCount; i++) {
    const active = Math.sin(loop*4 + i*1.3) > 0.65;
    ctx.fillStyle = active ? `rgba(210,230,245,${0.35 + pulse*0.4})` : 'rgba(130,145,160,0.14)';
    ctx.strokeStyle = 'rgba(180,200,215,0.28)';
    ctx.fillRect(i*kw + 1, ky, kw - 2, kh); ctx.strokeRect(i*kw + 1, ky, kw - 2, kh);
    const mod = i % 7;
    if (mod !== 2 && mod !== 6 && i < keyCount - 1) { ctx.fillStyle = '#030406'; ctx.fillRect(i*kw + kw*0.68, ky, kw*0.64, kh*0.58); }
  }
  for (let idx = 0; idx < 2; idx++) {
    const side = idx === 0 ? -1 : 1;
    const hx = W/2 + side * (72 + Math.sin(loop*2 + idx)*24);
    const hy = ky + kh - 18 + Math.cos(loop*3 + idx)*10;
    ctx.fillStyle = '#040406'; ctx.strokeStyle = 'rgba(180,200,220,0.35)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hx - 24, H + 10); ctx.lineTo(hx - 16, hy + 22); ctx.lineTo(hx + 16, hy + 22); ctx.lineTo(hx + 24, H + 10);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    for (let f = -2; f <= 2; f++) {
      const press = Math.sin(loop*5 + f + idx*2) * 8;
      ctx.fillRect(hx + f*7 - 3, hy - 34 + press, 6, 38); ctx.strokeRect(hx + f*7 - 3, hy - 34 + press, 6, 38);
    }
  }
  drawSmoke(ctx, t, pulse, '175,195,210', 0.13);
}
const EMBERS = Array.from({ length: 70 }, (_, i) => ({ x: (i * 0.618034) % 1, sp: 0.04 + ((i * 37) % 10) / 120, sz: 1 + (i % 4), ph: i * 1.7 }));
function drawEmbers(c, w, h, t, p, s) {
  c.fillStyle = '#050302'; c.fillRect(0, 0, w, h);
  const rgb = hexRgb(s.color), k = Math.min(w, h) / 400;
  const glow = c.createLinearGradient(0, h, 0, h * 0.4);
  glow.addColorStop(0, `rgba(${rgb},${0.18 + p * 0.25})`); glow.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = glow; c.fillRect(0, 0, w, h);
  EMBERS.forEach(e => {
    const f = (t * e.sp + e.ph * 0.1) % 1;
    const y = h * 1.05 - f * h * 1.1, x = e.x * w + Math.sin(t * 0.8 + e.ph) * 14 * k;
    const r = e.sz * (1 + p * 1.5) * k * 1.4;
    const g = c.createRadialGradient(x, y, 0, x, y, r * 4);
    g.addColorStop(0, `rgba(${rgb},${0.9 * (1 - f * 0.7)})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  });
}
function drawBars(c, w, h, t, p, s) {
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  const rgb = hexRgb(s.color), n = 7;
  for (let i = 0; i < n; i++) {
    const ph = Math.sin(t * 1.1 + i * 0.9) * 0.5 + 0.5;
    const a = clamp(0.1 + ph * 0.45 + p * 0.45, 0, 1);
    const x = (i + 0.5) * w / n, bw = w / n * (0.2 + ph * 0.4);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.5, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(x - bw / 2, 0, bw, h);
  }
}
function drawRings(c, w, h, t, p, s) {
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  const rgb = hexRgb(s.color), R = Math.hypot(w, h) / 2, k = Math.min(w, h) / 400;
  for (let i = 0; i < 6; i++) {
    const f = (t * 0.22 + i / 6) % 1;
    c.lineWidth = (2 + p * 10) * k;
    c.strokeStyle = `rgba(${rgb},${(1 - f) * (0.4 + p * 0.6)})`;
    c.beginPath(); c.arc(w / 2, h / 2, f * R, 0, 6.283); c.stroke();
  }
}
function drawWash(c, w, h, t, p) {
  const hue = (t * 10) % 360;
  const g = c.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `hsl(${hue},70%,${16 + p * 30}%)`); g.addColorStop(1, `hsl(${(hue + 70) % 360},70%,${6 + p * 20}%)`);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
}
const SCENES = {
  'fiddler-night': { label: 'Fiddler — Night', bg: '#040406', design: (c, t, p) => drawFiddler(c, t, p, true) },
  'fiddler-warm':  { label: 'Fiddler — Ember', bg: '#0c0806', design: (c, t, p) => drawFiddler(c, t, p, false) },
  'piano':         { label: 'Aerial Piano',    bg: '#030407', design: (c, t, p) => drawAerialPiano(c, t, p) },
  'smoke':         { label: 'Smoke Drift',     bg: '#040405', tint: true, design: (c, t, p, s) => drawSmoke(c, t, p, hexRgb(s.color), 0.16) },
  'embers':        { label: 'Rising Embers',   tint: true, full: drawEmbers },
  'bars':          { label: 'Light Bars',      tint: true, full: drawBars },
  'rings':         { label: 'Pulse Rings',     tint: true, full: drawRings },
  'wash':          { label: 'Colour Wash',     full: drawWash },
};
function renderScene(c, s, w, h, t, p) {
  const sc = SCENES[s.scene] || SCENES['fiddler-night'];
  if (sc.full) return sc.full(c, w, h, t, p, s);
  c.fillStyle = sc.bg; c.fillRect(0, 0, w, h);
  const k = Math.min(w / W, h / H);
  c.save(); c.translate((w - W * k) / 2, (h - H * k) / 2); c.scale(k, k); sc.design(c, t, p, s); c.restore();
}
function drawTest(c, w, h, s, i) {
  const col = PALETTE[i % PALETTE.length];
  c.fillStyle = '#080808'; c.fillRect(0, 0, w, h);
  const step = Math.round(Math.min(w, h) / 10);
  c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1; c.beginPath();
  for (let x = 0; x <= w; x += step) { c.moveTo(x + .5, 0); c.lineTo(x + .5, h); }
  for (let y = 0; y <= h; y += step) { c.moveTo(0, y + .5); c.lineTo(w, y + .5); }
  c.stroke();
  c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, h); c.moveTo(w, 0); c.lineTo(0, h); c.stroke();
  c.beginPath(); c.arc(w / 2, h / 2, Math.min(w, h) * 0.38, 0, 6.283); c.stroke();
  c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6);
  const fs = Math.min(w, h) / 6;
  c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `700 ${fs}px -apple-system,sans-serif`; c.fillText(i + 1, w / 2, h / 2 - fs * 0.25);
  c.font = `600 ${fs * 0.24}px -apple-system,sans-serif`; c.fillStyle = '#fff'; c.fillText(s.name, w / 2, h / 2 + fs * 0.55);
  c.font = `700 ${fs * 0.22}px ui-monospace,monospace`; c.fillStyle = col;
  const m = fs * 0.35;
  c.textAlign = 'left'; c.fillText('1', m, m); c.fillText('4', m, h - m);
  c.textAlign = 'right'; c.fillText('2', w - m, m); c.fillText('3', w - m, h - m);
}
function drawMedia(c, m, w, h, fit) {
  const mw = m.videoWidth || m.naturalWidth, mh = m.videoHeight || m.naturalHeight;
  if (!mw || !mh) return false;
  if (fit === 'stretch') { c.drawImage(m, 0, 0, w, h); return true; }
  const k = fit === 'cover' ? Math.max(w / mw, h / mh) : Math.min(w / mw, h / mh);
  c.drawImage(m, (w - mw * k) / 2, (h - mh * k) / 2, mw * k, mh * k); return true;
}
function drawPlaceholder(c, w, h, text) {
  c.strokeStyle = 'rgba(255,255,255,.18)'; c.setLineDash([8, 8]); c.lineWidth = 2;
  c.strokeRect(10, 10, w - 20, h - 20); c.setLineDash([]);
  c.fillStyle = 'rgba(255,255,255,.4)'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `500 ${Math.min(w, h) / 18}px -apple-system,sans-serif`; c.fillText(text, w / 2, h / 2);
}
function getMask(s, r) {
  const key = `${s.w}x${s.h}:${s.feather}:${s.vignette}`;
  if (r.maskKey === key) return r.mask;
  const m = r.mask || document.createElement('canvas'); m.width = s.w; m.height = s.h;
  const c = m.getContext('2d'), f = s.feather, w = s.w, h = s.h;
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-out';
  const edge = (x0, y0, x1, y1, rx, ry, rw, rh) => {
    const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(rx, ry, rw, rh);
  };
  if (f > 0) { edge(0, 0, f, 0, 0, 0, f, h); edge(w, 0, w - f, 0, w - f, 0, f, h); edge(0, 0, 0, f, 0, 0, w, f); edge(0, h, 0, h - f, 0, h - f, w, f); }
  if (s.vignette > 0) {   // oval fade, inner radius shrinks as vignette grows
    c.globalCompositeOperation = 'destination-in';
    c.save(); c.translate(w / 2, h / 2); c.scale(w / 2, h / 2);
    const g = c.createRadialGradient(0, 0, Math.max(0, 1 - s.vignette), 0, 0, 1);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(-1.5, -1.5, 3, 3); c.restore();
  }
  r.mask = m; r.maskKey = key; return m;
}

