/* Digi Cam app (standalone): runs gf.os' own Digi Cam (apps/photobooth.js) in a see-through window with only the camera in it.
   - every photo is also saved as a file in Pictures/Digi Cam
   - print/share lists "Show in folder" + "Delete"
   - power button closes the app
   - drag any empty part of the camera body to move the window; clicks on the see-through bits round it go to whatever is behind */
(() => {
const q = new URLSearchParams(location.search);
let Z = Math.max(.2, Math.min(4, +q.get('z') || 1));
const PAD = +q.get('pad') || 14;
const IW = 906, IH = 470, IMG = 'assets/digicam-back.png';
const LCD = { x:69, y:124, w:486, h:293 };      // the camera's screen (see-through in the picture, always "solid" here)
const host = window.dcHost || null;               // null in a plain browser (for looking at it)

// print/share rows (photobooth.js' format). doShare reads o.done after go() finishes, so Delete can say "kept it" when she says no.
const SHARE = [
  { n:'Show in folder', go: r => host ? host.openFolder(r.name).then(() => true) : false, done:'opened your Digi Cam folder' },
  { n:'Delete photo', done:'deleted', go: async function (r) {
      if (!host) return false;
      if (!(await host.del(r.name))) { this.done = 'kept it'; return true; }
      this.done = 'deleted'; await PhotoBooth.PDB.del(r.id); return true; } },
];

function start(){
  const desk = document.getElementById('desktop'), cam = document.getElementById('cam');
  // photobooth.js: s = min(1, (desk width - 40) / IW, (desk height - taskbar - 30) / IH): size the stand-in desktop so s comes out as Z
  desk.style.width = IW * Z + 40 + 'px'; desk.style.height = IH * Z + 31 + 'px';
  cam.style.left = cam.style.top = PAD + 'px';
  window.__os = { closeWin: () => host ? host.close() : window.close() };   // the power button
  // save every new photo / video as a real file too
  const PDB = PhotoBooth.PDB, add = PDB.add;
  PDB.add = async r => {
    if (host && r && r.blob) {
      try {
        const savedPath = await host.save(r.name, await r.blob.arrayBuffer());
        if (savedPath) r.name = savedPath.split(/[\\/]/).pop() || r.name;
      } catch (e) { console.error('[digicam] save', e); }
    }
    return add(r);
  };
  if (host && host.onFlushRec) {
    host.onFlushRec(async () => {
      try {
        if (window.PhotoBooth && PhotoBooth._stopRec) await PhotoBooth._stopRec();
      } catch (e) { console.error('[digicam] flush', e); }
      host.flushDone();
    });
  }
  PhotoBooth.open(cam, { isActive: () => document.hasFocus() });
  if (host) { clickThrough(cam); dragWindow(); }
}

function applyZoom(z){
  Z = Math.max(.2, Math.min(4, +z || 1));
  const desk = document.getElementById('desktop'), dc = document.querySelector('.pb.dc');
  if (desk) { desk.style.width = IW * Z + 40 + 'px'; desk.style.height = IH * Z + 31 + 'px'; }
  if (dc) dc.style.zoom = String(Z);
  if (host) host.ignore(false);
}

// ---------- clicks through the see-through parts ----------
function clickThrough(cam){
  const img = new Image(); let alpha = null;
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = IW; c.height = IH;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, IW, IH); alpha = x.getImageData(0, 0, IW, IH).data;
  };
  img.src = IMG;
  let ignoring = false;
  const set = on => { if (on !== ignoring) { ignoring = on; host.ignore(on); } };
  addEventListener('mousemove', e => {
    if (dragging || e.buttons) return;                   // never switch in the middle of a drag / press
    const root = cam.querySelector('.dc'); if (!root || !alpha) return;
    if (e.target && e.target.closest && e.target.closest('.dc-topctl')) return set(false);
    if (root.classList.contains('posing')) return set(false);   // Animal Friends pose mode covers the whole camera
    const r = root.getBoundingClientRect(), s = r.width / IW;
    const x = Math.floor((e.clientX - r.left) / s), y = Math.floor((e.clientY - r.top) / s);
    const onLcd = x >= LCD.x && y >= LCD.y && x < LCD.x + LCD.w && y < LCD.y + LCD.h;
    const solid = x >= 0 && y >= 0 && x < IW && y < IH && (onLcd || alpha[(y * IW + x) * 4 + 3] > 24);
    set(!solid);
  });
  addEventListener('mouseleave', () => { if (!dragging) set(false); });
}

// ---------- move the window by dragging the camera body ----------
let dragging = false;
function dragWindow(){
  addEventListener('mousedown', e => {
    const t = e.target;
    if (e.button !== 0 || !t.classList || !t.classList.contains('dc-keys') || t.hasAttribute('data-nodrag') || (t.closest && t.closest('[data-nodrag]'))) return;   // a button / the screen: not a drag
    dragging = true; host.dragStart(e.screenX, e.screenY);
  }, true);
  addEventListener('mousemove', e => {
    if (!dragging) return;
    if (!(e.buttons & 1)) { dragging = false; host.dragEnd(); return; }
    host.dragMove(e.screenX, e.screenY);
  });
  addEventListener('mouseup', () => { if (dragging) { dragging = false; host.dragEnd(); } });
  addEventListener('blur', () => { if (dragging) { dragging = false; host.dragEnd(); } });
}

window.DigiCamApp = { start, applyZoom, shareRows: () => SHARE };
})();
