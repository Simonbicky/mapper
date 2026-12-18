/* ---------- render loop ---------- */
let last = performance.now(), frames = 0, fpsT = 0, thumbT = 0;
function frame(ms) {
  const t = ms / 1000;
  state.surfaces.forEach((s, i) => {
    if (!s.visible) return;
    const r = rt[s.id]; if (!r) return;
    const { bctx: b, ctx } = r, w = s.w, h = s.h, p = 0.2;
    const va = s.voice == null ? 0 : choirStep(r, s.voice, t);
    if (testMode) drawTest(b, w, h, s, i);
    else if (s.source === 'scene') renderScene(b, s, w, h, t * s.speed + s.offset, p);
    else if (s.source === 'color') { b.fillStyle = s.color; b.fillRect(0, 0, w, h); }
    else {
      b.fillStyle = '#000'; b.fillRect(0, 0, w, h);
      const m = s.source === 'camera' ? cam.video : r.media;
      const ok = m && drawMedia(b, m, w, h, s.fit);
      if (!ok) drawPlaceholder(b, w, h, s.source === 'camera' ? 'Camera off — enable in inspector' : 'Drop an image or video');
    }
    ctx.clearRect(0, 0, w, h);
    const bri = s.brightness;
    let f = '';
    if (!testMode) {
      if (s.voice != null) f += `brightness(${(choir.dim + (1.2 - choir.dim) * va).toFixed(2)}) `;
      if (bri !== 1 || s.contrast !== 1 || s.saturation !== 1 || s.hue || s.blur)
        f = `brightness(${bri}) contrast(${s.contrast}) saturate(${s.saturation}) hue-rotate(${s.hue}deg) blur(${s.blur}px)`;
      // black cut: exact black point via brightness(1/(1+b)) then contrast((1+b)/(1-b)) around mid-grey
      if (s.blackCut > 0) f += ` brightness(${1 / (1 + s.blackCut)}) contrast(${(1 + s.blackCut) / (1 - s.blackCut)})`;
    }
    if (r.fstr !== f) { r.cv.style.filter = f || 'none'; r.cv.style.webkitFilter = f || 'none'; r.fstr = f; }
    const fx = s.flipX, fy = s.flipY;
    ctx.save();
    if (va > 0.01 && !testMode) {   // choir: the ghost "breathes" while its voice is held
      const k = 1 + 0.035 * va * (0.5 + 0.5 * Math.sin(t * 7 + s.voice));
      ctx.translate(w / 2, h / 2); ctx.scale(k, k); ctx.translate(-w / 2, -h / 2);
    }
    if (fx || fy) { ctx.translate(fx ? w : 0, fy ? h : 0); ctx.scale(fx ? -1 : 1, fy ? -1 : 1); }
    ctx.drawImage(r.buf, 0, 0);
    ctx.restore();
    if (va > 0.01 && !testMode) {   // coloured aura in the voice colour
      const g = ctx.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, Math.max(w, h) * 0.62);
      g.addColorStop(0, `rgba(${hexRgb(VOICES[s.voice].color)},${(0.34 * va).toFixed(3)})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over';
    }
    if ((s.feather > 0 || s.vignette > 0) && !testMode) {
      ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(getMask(s, r), 0, 0); ctx.globalCompositeOperation = 'source-over';
    }
  });
  frames++;
  fxFrame(ms);
  if (ms - fpsT > 500) { $('#fps').textContent = Math.round(frames * 1000 / (ms - fpsT)); frames = 0; fpsT = ms; }
  if (ms - thumbT > 200 && !document.body.classList.contains('perform')) { drawThumbs(); thumbT = ms; }
  requestAnimationFrame(frame);
}

