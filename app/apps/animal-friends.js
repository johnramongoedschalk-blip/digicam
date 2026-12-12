/* ============================================================
   ANIMAL FRIENDS — Digi Cam backdrop: the 3D animals peeking over her shoulders, alive.
   Each animal runs in its own (invisible) page from shell/animals/ (made by tools/animals/import.py),
   and their renders are layered into one backdrop canvas every frame.
   POSE MODE (Ctrl+Shift+P while Animal Friends is on): drag to move, mouse wheel to resize,
   buttons to turn them / show props. Layout is saved; "Copy layout" gives JSON to bake in as the default.
   ============================================================ */
(() => {
const W = 960, H = 720, FW = 640, FH = 480;   // backdrop size / size each animal page renders at
const ANIMALS = { lab:'Lab', dachshund:'Dachshund', bunny:'Lovey Bunny' };
const ORDER = ['bunny', 'lab', 'dachshund'];   // drawn back to front: bunny furthest, dachshund closest to her
// default layout (centre x/y in the 960×720 photo, s = size, turn = degrees). Lab left; dachshund right, close; bunny further right.
const DEFAULT = {
  lab:       { x:190, y:330, s:1.35, turn:0,  props:false },
  dachshund: { x:745, y:360, s:1.30, turn:0,  props:false },
  bunny:     { x:885, y:300, s:1.05, turn:0,  props:false },
};
const KEY = 'gfos.pb.animalLayout';
const load = () => { try { return Object.assign(JSON.parse(JSON.stringify(DEFAULT)), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return JSON.parse(JSON.stringify(DEFAULT)); } };
const save = l => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {} };

// behind the animals: nested pink stars with white sparkles (Claude's own drawing, after Simon's reference picture)
let baseCache = null;
function starPath(x, cx, cy, r, rot){
  x.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = rot + k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? r * .56 : r;
    x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  x.closePath();
}
function sparkle(x, cx, cy, r){
  x.beginPath(); x.moveTo(cx, cy - r);
  x.quadraticCurveTo(cx, cy, cx + r, cy); x.quadraticCurveTo(cx, cy, cx, cy + r);
  x.quadraticCurveTo(cx, cy, cx - r, cy); x.quadraticCurveTo(cx, cy, cx, cy - r); x.fill();
}
function makeBase(){
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const cx = W * .47, cy = H * .46, rot = -.12;
  const cols = ['#fdeef4', '#fbe2ec', '#f9d6e5', '#f7cadf', '#f5bed8', '#f3b2d1', '#f1a7cb', '#ef9cc5', '#ed91bf'];
  x.fillStyle = cols[0]; x.fillRect(0, 0, W, H);
  cols.forEach((col, k) => { x.fillStyle = col; starPath(x, cx, cy, 1250 - k * 140, rot); x.fill(); });
  // sparkles + dots, fixed positions so every photo looks the same
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  x.fillStyle = '#fff';
  for (let k = 0; k < 16; k++) sparkle(x, rnd() * W, rnd() * H, 6 + rnd() * 12);
  for (let k = 0; k < 45; k++) { x.globalAlpha = .55 + rnd() * .45; x.beginPath(); x.arc(rnd() * W, rnd() * H, 1 + rnd() * 2.6, 0, 6.29); x.fill(); }
  x.globalAlpha = 1;
  return c;
}
function backdropBase(x){ x.drawImage(baseCache || (baseCache = makeBase()), 0, 0); }

function mount(screenEl){
  const layout = load();
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;   // keep the chunky pixels
  // invisible frames: must stay "visible" to the browser so their animation keeps running
  const holder = document.createElement('div');
  holder.style.cssText = `position:absolute;left:0;top:0;width:${FW}px;height:${FH}px;opacity:.001;pointer-events:none;overflow:hidden;z-index:-1`;
  screenEl.appendChild(holder);
  const frames = {};
  for (const id of Object.keys(ANIMALS)) {
    const f = document.createElement('iframe');
    f.src = `animals/${id}.html`; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = `position:absolute;left:0;top:0;width:${FW}px;height:${FH}px;border:0;background:transparent`;
    holder.appendChild(f); frames[id] = f;
  }
  const gfos = id => { try { return frames[id].contentWindow.__gfos; } catch (e) { return null; } };
  const applied = {};
  const applyPage = id => {   // camera turn + props inside the animal's own page
    const g = gfos(id); if (!g || !g.ready) return;
    const L = layout[id], key = L.turn + '|' + L.props;
    if (applied[id] === key) return;
    g.turn(L.turn); g.setProps(L.props); applied[id] = key;
  };
  function compose(){
    backdropBase(ctx);
    for (const id of ORDER) {
      applyPage(id);
      let c; try { c = frames[id].contentDocument.getElementById('c'); } catch (e) {}
      if (!c || !c.width) continue;
      const L = layout[id], w = FW * L.s, h = FH * L.s;
      ctx.drawImage(c, L.x - w / 2, L.y - h / 2, w, h);
    }
    if (pose) drawPoseBoxes();
  }

  // ---------- pose mode ----------
  let pose = null, sel = 'lab', lastBounds = 0;
  // boxes hug each animal: find the drawn (non-transparent) pixels in its frame, at low res, once a second
  const bounds = {}, probe = document.createElement('canvas'); probe.width = 160; probe.height = 120;
  const pctx = probe.getContext('2d', { willReadFrequently:true });
  function measure(){
    for (const id of ORDER) {
      let c; try { c = frames[id].contentDocument.getElementById('c'); } catch (e) {}
      if (!c || !c.width) continue;
      pctx.clearRect(0, 0, 160, 120); pctx.drawImage(c, 0, 0, 160, 120);
      const d = pctx.getImageData(0, 0, 160, 120).data; let x0 = 160, y0 = 120, x1 = -1, y1 = -1;
      for (let y = 0; y < 120; y++) for (let x = 0; x < 160; x++) if (d[(y * 160 + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 >= 0) bounds[id] = { x0:(x0 - 2) / 160, y0:(y0 - 2) / 120, x1:(x1 + 3) / 160, y1:(y1 + 3) / 120 };
    }
  }
  function drawPoseBoxes(){
    if (performance.now() - lastBounds > 1000) { measure(); lastBounds = performance.now(); }
    pose.querySelectorAll('.af-box').forEach(b => {
    const id = b.dataset.id, L = layout[id], w = FW * L.s, h = FH * L.s, bb = bounds[id] || { x0:0, y0:0, x1:1, y1:1 };
    const left = L.x - w / 2 + bb.x0 * w, top = L.y - h / 2 + bb.y0 * h;
    Object.assign(b.style, { left:left / W * 100 + '%', top:top / H * 100 + '%', width:(bb.x1 - bb.x0) * w / W * 100 + '%', height:(bb.y1 - bb.y0) * h / H * 100 + '%' });
    b.classList.toggle('sel', b.dataset.id === sel);
  }); pose.querySelector('.af-name').textContent = ANIMALS[sel]; pose.querySelector('.af-props').textContent = layout[sel].props ? 'Props: on' : 'Props: off'; }
  function changed(){ save(layout); }
  function openPose(){
    if (pose) return closePose();
    pose = document.createElement('div'); pose.className = 'af-pose';
    pose.innerHTML = ORDER.map(id => `<div class="af-box" data-id="${id}"><span>${ANIMALS[id]}</span></div>`).join('') + `
      <div class="af-bar">
        <b>Pose mode</b><span class="af-name"></span>
        <button data-a="turnL">&#8630; turn</button><button data-a="turnR">turn &#8631;</button>
        <button data-a="smaller">&#8722;</button><button data-a="bigger">+</button>
        <button data-a="props" class="af-props"></button>
        <button data-a="reset">Reset</button><button data-a="copy">Copy layout</button><button data-a="done">Done</button>
      </div>`;
    screenEl.appendChild(pose);
    pose.querySelectorAll('.af-box').forEach(b => {
      b.addEventListener('mousedown', e => {
        e.preventDefault(); e.stopPropagation(); sel = b.dataset.id; drawPoseBoxes();
        const r = screenEl.getBoundingClientRect(), k = W / r.width, L = layout[sel], sx = e.clientX, sy = e.clientY, ox = L.x, oy = L.y;
        const mv = ev => { L.x = Math.round(ox + (ev.clientX - sx) * k); L.y = Math.round(oy + (ev.clientY - sy) * k); };
        const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); changed(); };
        addEventListener('mousemove', mv); addEventListener('mouseup', up);
      });
      b.addEventListener('wheel', e => { e.preventDefault(); sel = b.dataset.id; const L = layout[sel];
        L.s = Math.max(.3, Math.min(4, +(L.s * (e.deltaY < 0 ? 1.06 : 1 / 1.06)).toFixed(3))); changed(); }, { passive:false });
    });
    pose.querySelector('.af-bar').addEventListener('click', e => {
      const a = e.target.dataset.a; if (!a) return; const L = layout[sel];
      if (a === 'turnL') L.turn -= 10; if (a === 'turnR') L.turn += 10;
      if (a === 'smaller') L.s = +(L.s / 1.08).toFixed(3); if (a === 'bigger') L.s = +(L.s * 1.08).toFixed(3);
      if (a === 'props') L.props = !L.props;
      if (a === 'reset') Object.assign(L, DEFAULT[sel]);
      if (a === 'copy') { const t = JSON.stringify(layout); navigator.clipboard && navigator.clipboard.writeText(t).catch(() => {}); e.target.textContent = 'Copied!'; setTimeout(() => e.target.textContent = 'Copy layout', 1200); console.log('[animal friends layout]', t); }
      if (a === 'done') return closePose();
      changed();
    });
  }
  function closePose(){ if (pose) { pose.remove(); pose = null; } }
  function destroy(){ closePose(); holder.remove(); }
  return { canvas, compose, openPose, closePose, destroy, layout, ready: () => Object.keys(ANIMALS).every(id => { const g = gfos(id); return g && g.ready; }) };
}
window.AnimalFriends = { mount, DEFAULT, _base: () => baseCache || (baseCache = makeBase()) };
})();
