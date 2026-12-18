/* =============================================================
   REMOTE (v10): two devices, no server. One shows the projection
   (display), the other is a touch controller with a camera.
   Pairing = copy/paste codes (WebRTC data channel).
   ============================================================= */
const remSay = t => { const e = $('#remStatus'); if (e) e.textContent = t; const c = $('#ctlStat'); if (c && rem.role === 'controller') c.textContent = t; };
async function remPack(obj) {
  const s = JSON.stringify(obj);
  if ('CompressionStream' in window) {
    const cs = new CompressionStream('deflate-raw'), w = cs.writable.getWriter(); w.write(new TextEncoder().encode(s)); w.close();
    const bytes = new Uint8Array(await new Response(cs.readable).arrayBuffer()); let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); });
    return 'Z' + btoa(bin);
  }
  return 'P' + btoa(unescape(encodeURIComponent(s)));
}
async function remUnpack(code) {
  code = code.replace(/\s+/g, ''); const m = code[0], bin = atob(code.slice(1));
  if (m === 'Z') {
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0)), ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(bytes); w.close();
    return JSON.parse(await new Response(ds.readable).text());
  }
  return JSON.parse(decodeURIComponent(escape(bin)));
}
function remGather(pc) {
  return new Promise(res => {
    if (pc.iceGatheringState === 'complete') return res();
    const f = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', f); res(); } };
    pc.addEventListener('icegatheringstatechange', f); setTimeout(res, 4000);
  });
}
function remClose() { clearInterval(rem.timer); try { rem.dc && rem.dc.close(); } catch (e) {} try { rem.pc && rem.pc.close(); } catch (e) {} rem.pc = rem.dc = null; }
function remNew() {
  remClose(); const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }); rem.pc = pc;
  pc.onconnectionstatechange = () => { if (rem.pc !== pc) return; if (pc.connectionState === 'failed') remSay('Connection failed. Both devices need to be online. Start again.'); };
  return pc;
}
function remWire(dc) { rem.dc = dc; dc.onopen = remOpen; dc.onclose = remLost; dc.onmessage = e => { try { remOnMsg(JSON.parse(e.data)); } catch (x) {} }; }
const remSend = o => { if (rem.dc && rem.dc.readyState === 'open') { try { rem.dc.send(JSON.stringify(o)); } catch (e) {} } };
async function remHost() {
  const pc = remNew(); rem.role = 'display'; remWire(pc.createDataChannel('gt'));
  $('#remCode').value = ''; remSay('Making a code…');
  await pc.setLocalDescription(await pc.createOffer()); await remGather(pc);
  $('#remCode').value = await remPack(pc.localDescription);
  remSay('Step 1: copy the code and send it to the controller device. Step 3: paste its reply on the right and press Connect.');
}
function remGuest() { remClose(); rem.role = 'controller'; $('#remCode').value = ''; remSay('Step 2: paste the display\'s code on the right and press Connect. A reply code will appear here: send it back to the display.'); }
async function remConnect() {
  const code = $('#remIn').value.trim(); if (!code) return toast('Paste the other device\'s code first');
  if (!rem.role) return toast('Choose "This is the display" or "This is the controller" first');
  try {
    const desc = await remUnpack(code);
    if (rem.role === 'display') { if (!rem.pc) return toast('Press "This is the display" again to make a new code'); await rem.pc.setRemoteDescription(desc); remSay('Connecting…'); }
    else {
      const pc = remNew(); pc.ondatachannel = e => remWire(e.channel);
      await pc.setRemoteDescription(desc); await pc.setLocalDescription(await pc.createAnswer()); await remGather(pc);
      $('#remCode').value = await remPack(pc.localDescription); remSay('Reply code ready. Copy it and send it back to the display, then wait.');
    }
  } catch (e) { toast('That code did not work. Copy the whole code and try again.', 5000); }
}
function remOpen() {
  if (rem.role === 'display') { remSay('Connected. The controller can now drive this screen.'); remSendState(); rem.timer = setInterval(remSendState, 500); }
  else { document.body.classList.add('controller'); fxPage(''); remSay('Connected to the display'); ctlRender(true); }
}
function remLost() { clearInterval(rem.timer); if (rem.role === 'controller') remSay('Disconnected. Exit and pair again.'); else remSay('The controller disconnected.'); }
/* display -> controller */
function remSendState() {
  if (rem.role !== 'display' || !rem.dc || rem.dc.readyState !== 'open') return;
  remSend({ t: 'state', fx: Object.entries(FX).map(([k, v]) => [k, v.label]), playing: tl.playing, loop: fxs.tl.loop, dark: $('#stage').classList.contains('dark'), time: +tl.t.toFixed(1), len: fxs.tl.len,
    shapes: fxs.shapes.map(sh => ({ id: sh.id, name: sh.name, color: sh.color, live: Object.keys(sh.live || {}).filter(k => sh.live[k].on) })) });
}
function remOnMsg(m) {
  if (rem.role === 'controller') { if (m.t === 'state') { rem.st = m; ctlRender(); } return; }
  if (m.t === 'cmd') {
    ({ play: () => $('#fx [data-fx=play]').click(), stop: () => $('#fx [data-fx=stop]').click(), loop: () => $('#fx [data-fx=loop]').click(), blackout: toggleBlackout, nextcue: nextCue })[m.c]?.();
    remSendState();
  } else if (m.t === 'live') {
    const sh = fxs.shapes.find(s => s.id === m.shape); if (!sh || !FX[m.fx]) return;
    sh.live = sh.live || {}; if (!sh.live[m.fx]) fxToggleLive(sh, m.fx); sh.live[m.fx].on = !!m.on; fxRenderAll();
  } else if (m.t === 'shape' && Array.isArray(m.pts) && m.pts.length >= 3) {
    fxAddShape(m.pts.map(p => [p[0] * innerWidth, p[1] * innerHeight]), m.name); toast('Shape received from the controller');
  }
}
/* controller UI */
const ctlP = { cv: document.createElement('canvas'), an: null, polys: [], sig: '' };
function ctlRender(force) {
  const st = rem.st; if (!st.shapes) { return; }
  $('#ctlPlay').textContent = st.playing ? '❚❚ Pause' : '▶ Play'; $('#ctlLoop').classList.toggle('on', !!st.loop); $('#ctlDark').classList.toggle('on', !!st.dark);
  $('#ctlTime').textContent = `${st.time.toFixed(1)} / ${st.len}s`;
  const sig = JSON.stringify(st.shapes.map(s => [s.id, s.name, s.live]));
  if (sig === ctlP.sig && !force) return; ctlP.sig = sig;
  $('#ctlLive').innerHTML = st.shapes.map(sh => `<div class="ctl-shape"><b style="color:${sh.color}">${esc(sh.name)}</b><div class="ctl-chips">${st.fx.map(([k, l]) => `<button class="ctlchip ${sh.live.includes(k) ? 'on' : ''}" data-sid="${sh.id}" data-cfx="${k}">${esc(l)}</button>`).join('')}</div></div>`).join('') || '<p class="hint">No shapes on the display yet. Take a photo below and tap objects to make some.</p>';
}
function ctlDraw() {
  const c = $('#ctlPhoto'), x = c.getContext('2d'); c.width = ctlP.cv.width; c.height = ctlP.cv.height; x.drawImage(ctlP.cv, 0, 0);
  x.lineWidth = 3; x.strokeStyle = '#5ff0d2'; x.fillStyle = 'rgba(95,240,210,.18)';
  ctlP.polys.forEach(p => { x.beginPath(); p.forEach((q, i) => i ? x.lineTo(q[0] * c.width, q[1] * c.height) : x.moveTo(q[0] * c.width, q[1] * c.height)); x.closePath(); x.fill(); x.stroke(); });
}
function ctlSend(poly, name) { ctlP.polys.push(poly); remSend({ t: 'shape', name, pts: poly }); ctlDraw(); }
$('#ctlFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const bm = await createImageBitmap(f), k = Math.min(1, 960 / Math.max(bm.width, bm.height));
    ctlP.cv.width = Math.round(bm.width * k); ctlP.cv.height = Math.round(bm.height * k); ctlP.cv.getContext('2d').drawImage(bm, 0, 0, ctlP.cv.width, ctlP.cv.height);
    ctlP.an = makeAnalysis(ctlP.cv, 1); ctlP.polys = []; ctlDraw(); e.target.value = '';
  } catch (x) { toast('Can\'t open that photo. Try a JPEG or PNG.', 5000); }
};
$('#ctlPhoto').addEventListener('pointerup', e => {
  if (!ctlP.an) return; const r = e.target.getBoundingClientRect(), an = ctlP.an;
  const ix = Math.floor((e.clientX - r.left) / r.width * an.W), iy = Math.floor((e.clientY - r.top) / r.height * an.H);
  if (ix < 0 || iy < 0 || ix >= an.W || iy >= an.H) return;
  const poly = fxMaskToPoly(an, fxFlood(an, ix, iy, +$('#ctlTol').value), (x, y) => [(x + 0.5) / an.W, (y + 0.5) / an.H]);
  if (!poly) return toast('Nothing found there. Try a higher tolerance.');
  ctlSend(poly, 'Snap'); toast('Sent to the projector');
});
$('#ctl').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.ctl === 'photo') return $('#ctlFile').click();
  if (d.ctl === 'auto') {
    if (!ctlP.an) return toast('Take a photo first');
    const polys = fxAutoPolys(ctlP.an, $('#ctlPol').value === 'bright', (x, y) => [(x + 0.5) / ctlP.an.W, (y + 0.5) / ctlP.an.H]);
    if (!polys.length) return toast('No shapes found. Try the other bright/dark setting, or tap objects.');
    polys.forEach((p, i) => ctlSend(p, 'Found ' + (i + 1))); toast(`Sent ${polys.length} shapes`); return;
  }
  if (d.ctl === 'exit') { document.body.classList.remove('controller'); remClose(); rem.role = ''; remSay('Not connected.'); return; }
  if (d.ctl) return remSend({ t: 'cmd', c: d.ctl });
  if (d.cfx) { const on = !b.classList.contains('on'); b.classList.toggle('on', on); remSend({ t: 'live', shape: d.sid, fx: d.cfx, on }); }
});
$('#ctlTol').addEventListener('input', e => { sliderPct(e.target); $('#ctlTolO').textContent = e.target.value; });
/* pairing page */
$('#remote').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  ({ host: remHost, guest: remGuest, connect: remConnect, close: () => fxPage(''),
     copy: async () => { const v = $('#remCode').value; if (!v) return toast('No code yet'); try { await navigator.clipboard.writeText(v); toast('Code copied'); } catch (x) { $('#remCode').select(); toast('Press Copy on the keyboard (Cmd or Ctrl + C)'); } } })[b.dataset.rem]?.();
});
function toggleRemote() { fxPage(document.body.classList.contains('pg-remote') ? '' : 'remote'); }
