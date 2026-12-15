// Digi Cam on its own (Simon, Dec 2026): the gf.os Digi Cam as a separate app for friends, Windows + Mac.
// The window IS the camera picture: frameless, see-through, no title bar. Clicks on the see-through bits around the
// camera fall through to whatever is behind (the page tells us where the camera is, see standalone.js).
const { app, BrowserWindow, ipcMain, protocol, net, session, nativeImage, shell, screen, dialog, systemPreferences, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');

const IW = 906, IH = 470;      // the camera picture (assets/digicam-back.png)
const PAD = 14;                 // room round it for the drop shadow

if (process.platform === 'win32') app.setAppUserModelId('com.bertstudio.digicam');
if (!app.requestSingleInstanceLock()) { app.quit(); }

// tests only: a fake webcam (DIGICAM_FAKE_CAM=1) and a screenshot then quit (DIGICAM_SHOT=file.png)
if (process.env.DIGICAM_FAKE_CAM) {
  app.commandLine.appendSwitch('use-fake-device-for-media-stream');
  app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

// where the photos go: custom folder if chosen in Settings, else Pictures/Digi Cam (Windows + Mac)
const defaultPhotosDir = () => path.join(app.getPath('pictures'), 'Digi Cam');
const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
function readSettings() {
  try {
    if (fs.existsSync(settingsPath())) return JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) || {};
  } catch (_e) {}
  return {};
}
function writeSettings(next) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(settingsPath(), JSON.stringify(next, null, 2));
}
const photosDir = () => process.env.DIGICAM_PHOTOS_DIR || readSettings().saveDir || defaultPhotosDir();
const safeName = n => String(n || 'photo.jpg').replace(/[\\/:*?"<>|]/g, '_');

let win = null;
let flushing = false;
let flushDoneCb = null;
let normalPos = null;

function calcLayout(maxSize, refWin) {
  const disp = refWin && !refWin.isDestroyed()
    ? screen.getDisplayMatching(refWin.getBounds())
    : screen.getPrimaryDisplay();
  const wa = disp.workArea;
  const z = maxSize
    ? Math.min((wa.width - PAD * 2) / IW, (wa.height - PAD * 2) / IH)
    : Math.min(1, (wa.width * 0.85) / IW, (wa.height * 0.85) / IH);
  const w = Math.round(IW * z + PAD * 2), h = Math.round(IH * z + PAD * 2);
  const x = wa.x + Math.round((wa.width - w) / 2);
  const y = wa.y + Math.round((wa.height - h) / 2);
  return { z, w, h, x, y };
}

function create() {
  const s = readSettings();
  const { z, w, h, x, y } = calcLayout(!!s.maxSize, null);
  win = new BrowserWindow({
    x, y, width: w, height: h, useContentSize: true,
    frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, fullscreenable: false,
    backgroundColor: '#00000000', title: 'Digi Cam', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.loadURL(`app://digicam/index.html?z=${z}&pad=${PAD}`);
  win.once('ready-to-show', () => {
    win.show();
    shot();
  });
  win.on('close', (e) => {
    if (flushing) return;
    e.preventDefault();
    flushing = true;
    const finish = () => {
      flushDoneCb = null;
      if (win && !win.isDestroyed()) win.destroy();
    };
    const timer = setTimeout(finish, 2500);
    flushDoneCb = () => { clearTimeout(timer); finish(); };
    try {
      win.webContents.send('dc:flush-rec');
    } catch (_err) {
      clearTimeout(timer);
      finish();
    }
  });
  win.on('closed', () => { win = null; flushing = false; });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

function shot() {   // tests only
  const out = process.env.DIGICAM_SHOT; if (!out) return;
  setTimeout(async () => {
    try { fs.writeFileSync(out, (await win.webContents.capturePage()).toPNG()); } catch (e) { console.error(e); }
    app.quit();
  }, +(process.env.DIGICAM_SHOT_WAIT || 6000));
}

// ---------- what the page can ask for (preload.js) ----------
ipcMain.on('dc:close', () => win && win.close());
ipcMain.on('dc:minimize', () => win && win.minimize());
ipcMain.on('dc:flush-done', () => { if (flushDoneCb) flushDoneCb(); });
// click-through on the see-through parts round the camera
ipcMain.on('dc:ignore', (_e, on) => { if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!!on, { forward: true }); });
// moving the window: the page sends the mouse's screen position while she drags an empty part of the camera
let dragFrom = null;
ipcMain.on('dc:drag-start', (_e, x, y) => { if (win) { const [wx, wy] = win.getPosition(); dragFrom = { x, y, wx, wy }; } });
ipcMain.on('dc:drag-move', (_e, x, y) => {
  if (win && dragFrom) win.setPosition(Math.round(dragFrom.wx + x - dragFrom.x), Math.round(dragFrom.wy + y - dragFrom.y), false);
});
ipcMain.on('dc:drag-end', () => { dragFrom = null; });

ipcMain.handle('dc:request-media', async (_e, kind) => {
  if (process.platform !== 'darwin' || process.env.DIGICAM_FAKE_CAM) return true;
  if (kind !== 'camera' && kind !== 'microphone') return false;
  try {
    const status = systemPreferences.getMediaAccessStatus(kind);
    if (status === 'granted') return true;
    if (status === 'not-determined') return await systemPreferences.askForMediaAccess(kind);
    return false;
  } catch (_err) {
    return false;
  }
});

ipcMain.on('dc:open-privacy', () => {
  if (process.platform === 'darwin') {
    shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Camera').catch(() => {});
  }
});

ipcMain.handle('dc:get-settings', () => {
  const s = readSettings();
  return { saveDir: photosDir(), defaultDir: defaultPhotosDir(), isCustom: !!s.saveDir, maxSize: !!s.maxSize };
});
ipcMain.handle('dc:set-max-size', (_e, on) => {
  const s = readSettings();
  const next = on == null ? !s.maxSize : !!on;
  if (win && !win.isDestroyed()) {
    if (next && !s.maxSize) {
      const [wx, wy] = win.getPosition();
      normalPos = { x: wx, y: wy };
    }
    const { z, w, h, x, y } = calcLayout(next, win);
    const targetX = !next && normalPos ? normalPos.x : x;
    const targetY = !next && normalPos ? normalPos.y : y;
    win.setResizable(true);
    win.setBounds({ x: targetX, y: targetY, width: w, height: h });
    win.setResizable(false);
    if (!next) normalPos = null;
    s.maxSize = next;
    writeSettings(s);
    return { maxSize: next, z };
  }
  s.maxSize = next;
  writeSettings(s);
  return { maxSize: next, z: 1 };
});
ipcMain.handle('dc:choose-save-dir', async () => {
  const cur = photosDir();
  fs.mkdirSync(cur, { recursive: true });
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Choose Save Folder',
    defaultPath: cur,
    properties: ['openDirectory', 'createDirectory'],
  });
  if (canceled || !filePaths || !filePaths[0]) {
    const s = readSettings();
    return { ok: false, saveDir: photosDir(), defaultDir: defaultPhotosDir(), isCustom: !!s.saveDir };
  }
  const s = readSettings();
  s.saveDir = filePaths[0];
  writeSettings(s);
  return { ok: true, saveDir: s.saveDir, defaultDir: defaultPhotosDir(), isCustom: true };
});
ipcMain.handle('dc:reset-save-dir', () => {
  const s = readSettings();
  delete s.saveDir;
  writeSettings(s);
  return { ok: true, saveDir: defaultPhotosDir(), defaultDir: defaultPhotosDir(), isCustom: false };
});

// every new photo is also saved as a real file in Pictures/Digi Cam
ipcMain.handle('dc:save', (_e, name, buf) => {
  fs.mkdirSync(photosDir(), { recursive: true });
  let file = path.join(photosDir(), safeName(name));
  for (let i = 2; fs.existsSync(file); i++) file = path.join(photosDir(), safeName(name).replace(/(\.[^.]*)?$/, ` (${i})$1`));
  fs.writeFileSync(file, Buffer.from(buf));
  return file;
});
ipcMain.handle('dc:delete', async (_e, name) => {
  const { response } = await dialog.showMessageBox(win, {
    type: 'question', buttons: ['Delete', 'Keep'], defaultId: 1, cancelId: 1,
    message: 'Delete this photo?', detail: "It's gone from the camera and from your Digi Cam folder.",
  });
  if (response !== 0) return false;
  const file = path.join(photosDir(), safeName(name));
  try { if (fs.existsSync(file)) await shell.trashItem(file); } catch (_e) {}
  return true;
});
ipcMain.handle('dc:open-folder', async (_e, name) => {
  fs.mkdirSync(photosDir(), { recursive: true });
  const file = name && path.join(photosDir(), safeName(name));
  if (file && fs.existsSync(file)) shell.showItemInFolder(file); else await shell.openPath(photosDir());
  return true;
});

// playback: drag the photo on the screen out onto the desktop (a temp copy, same as in gf.os)
const tmpDir = path.join(os.tmpdir(), 'digicam-photos');
ipcMain.handle('cache-file', (_e, name, buf) => {
  fs.mkdirSync(tmpDir, { recursive: true });
  const file = path.join(tmpDir, safeName(name)), data = Buffer.from(buf);
  try { if (!fs.existsSync(file) || !fs.readFileSync(file).equals(data)) fs.writeFileSync(file, data); } catch (err) { if (!fs.existsSync(file)) throw err; }
  return file;
});
ipcMain.on('start-drag', (e, file, posterDataUrl) => {
  if (!file || !file.startsWith(tmpDir) || !fs.existsSync(file)) return;
  let icon = nativeImage.createFromPath(file);
  if (icon.isEmpty() && typeof posterDataUrl === 'string' && posterDataUrl.startsWith('data:image/')) {
    icon = nativeImage.createFromDataURL(posterDataUrl);
  }
  if (icon.isEmpty()) {
    const camImg = path.join(__dirname, 'assets', 'digicam-back.png');
    if (fs.existsSync(camImg)) icon = nativeImage.createFromPath(camImg);
  }
  icon = icon.isEmpty()
    ? nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
    : icon.resize({ width: 96 });
  e.sender.startDrag({ file, icon });
});

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('activate', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  } else {
    create();
  }
});

app.whenReady().then(() => {
  // Mac: standard app + edit + window menu (so Cmd+Q / Cmd+W / Cmd+M / Cmd+C work); Windows: none
  Menu.setApplicationMenu(process.platform === 'darwin'
    ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
    : null);
  protocol.handle('app', (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname);
    const file = path.normalize(path.join(__dirname, rel));
    if (!file.startsWith(__dirname)) return new Response('forbidden', { status: 403 });
    if (!fs.existsSync(file)) return new Response('not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'media'));
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => perm === 'media');
  create();
});

app.on('window-all-closed', () => app.quit());
