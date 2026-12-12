/* ============================================================
   DIGI CAM (was Photo Booth, then Polaroid; code names stay photobooth / PhotoBooth / gfos-photos so the Diary,
   saved photos, icon positions and the seed keep working).
   The window IS Linny's camera: the back of her black IXUS 980 IS with her 3 stickers (shell/assets/digicam-back.png,
   made by tools/digicam/make_back.py), like Voicemail is her phone. The live camera shows through the see-through screen.
   Buttons (Simon's mapping):
     shutter (top edge) / space       take the photo (or leave the menu / playback / effects)
     power (yellow, left of shutter)  close Digi Cam (Simon)
     mode dial                        Single  <->  4-Strip
     wheel down (self-timer icon)     timer off -> 3 s -> 5 s -> 10 s
     wheel left / right, scroll       previous / next effect (in the effects grid: move; in playback: previous / next photo)
     FUNC./SET (middle) / Enter       open the effects grid; OK inside the grid / menu
     MENU                             on-screen menu: mode, self-timer, effect
     playback (play)                  photos on the screen; drag the one showing onto the Windows desktop
     DISP.                            show / hide the info on the screen
     print/share                      send the photo on screen to the Diary (as a sticker on today's page) or one of her desktop folders
   Effects, backdrops, Animal Friends (+ Ctrl+Shift+P pose mode), 4-Strip and diary snaps all work as before.
   ============================================================ */
(() => {
const SEL_DIR = 'vendor/selfie/';
const ORT_DIR = 'vendor/ort/', RVM_MODEL = 'vendor/rvm/rvm_mobilenetv3_fp32.onnx';
// cut-out engine: 'auto' = Robust Video Matting on the graphics card, else lighter RVM on the CPU, else MediaPipe (if RVM is too slow)
const MATTE = { engine: 'auto', maxMs: 90 };
const W = 960, H = 720;                      // preview / capture size (4:3)


// ---------- the camera picture ----------
const IMG = 'assets/digicam-back.png', IW = 906, IH = 470;         // image size (px)
const LCD = { x:69, y:124, w:486, h:293 };                          // the see-through screen
// Simon (Dec 2026): three modes, the mode button / MENU go round them in this order
const MODES = ['single', 'strip', 'video'], MODE_N = { single:'Single', strip:'4-Strip', video:'Video' };
// video: what the screen shows (effects, green screen, face stickers) + her mic, no length limit.
// mp4 first (plays in every Windows app), webm if this Chromium can't make mp4.
const VIDEO = { fps:30, bitrate:6e6, types:['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'] };
// buttons, in image px. c = circle [cx, cy, r], r = rect [x, y, w, h]
const KEYS = {
  shutter: { r:[565, 0, 110, 26] },
  power:   { r:[480, 0, 54, 26] },      // the yellow button left of the shutter: closes Digi Cam (Simon)
  dial:    { c:[747, 97, 58] },
  print:   { c:[682, 201, 28] },
  play:    { c:[787, 201, 28] },
  wheel:   { c:[735, 301, 74] },        // split into up / down / left / right / set by where she clicks
  disp:    { c:[677, 407, 25] },
  menu:    { c:[786, 407, 25] },
};
const SET_R = 24;                       // FUNC./SET = the middle of the wheel
// sounds: drop Simon's real recordings here; until then (file missing) the WebAudio placeholders play
const SOUNDS = { shutter:'assets/digicam/shutter.mp3', beep:'assets/digicam/beep.mp3', key:'assets/digicam/key.mp3', rec:'assets/digicam/rec.mp3' };   // shutter + rec = Simon's (Dec 2026); beep / key: PLACEHOLDER until a file is there
const TIMERS = [0, 3, 5, 10];
const DISP_KEY = 'gfos.dc.disp';
const PAGES = [
  ['sepia', 'bw', 'glow', 'comic', 'normal', 'pencil', 'thermal', 'xray', 'popart'],
  ['bulge', 'dent', 'twirl', 'squeeze', 'normal', 'mirror', 'tunnel', 'fisheye', 'stretch'],
  ['animals', 'bg1', 'bd1', 'bd2', 'normal', 'bd3', 'bd4', 'bd5', 'bd6'],
  ['bd7', 'bd8', 'bd9', 'bd10', 'normal', null, null, null, null],
  ['kitty', 'blush', 'bunny', 'puppy', 'normal', 'hearts', 'flowers', 'freckles', 'blushkitty'],
  ['soft', 'dreamy', 'film', 'y2k', 'normal', 'peach', 'flash', 'softbw', 'sparkle'],
  ['pink', 'pinkfade', 'pinkgirl', 'dreamfilm', 'normal', 'dispo', 'indie', 'camcorder', 'pola680'],
  ['instax', 'superia', 'xpro', 'fuji400h', 'normal', null, null, null, null],
];
const PAGE_NAMES = ['COLOURS', 'FUNHOUSE', 'GREEN SCREEN', 'GREEN SCREEN 2', 'FACES', 'PRETTY', 'RETRO', 'FILM'];   // PLACEHOLDER names, shown under the effects grid
const FX = {
  normal:{ n:'Normal', id:0 }, sepia:{ n:'Sepia', id:1 }, bw:{ n:'Black & White', id:2 }, glow:{ n:'Glow', id:3 },
  comic:{ n:'Comic Book', id:4 }, pencil:{ n:'Colored Pencil', id:5 }, thermal:{ n:'Thermal Camera', id:6 },
  xray:{ n:'X-Ray', id:7 }, popart:{ n:'Pop Art', id:8 },
  bulge:{ n:'Bulge', id:20 }, dent:{ n:'Dent', id:21 }, twirl:{ n:'Twirl', id:22 }, squeeze:{ n:'Squeeze', id:23 },
  mirror:{ n:'Mirror', id:24 }, tunnel:{ n:'Light Tunnel', id:25 }, fisheye:{ n:'Fish Eye', id:26 }, stretch:{ n:'Stretch', id:27 },
  // backdrops: she gets cut out of her background and put in front of these
  animals:{ n:'Animal Friends', id:40, bg:'animals' },
  bg1:{ n:'Bunnies', id:40, bg:'assets/wallpapers/lets-bounce-original.jpg' },
  // Simon's backdrops (Dec 2026), assets/backdrops/; display names PLACEHOLDER
  bd1:{ n:'Globe Meadow', id:40, bg:'assets/backdrops/globe-meadow.jpg' },
  bd2:{ n:'Cybercore', id:40, bg:'assets/backdrops/cybercore.jpg' },
  bd3:{ n:'Lace Flag', id:40, bg:'assets/backdrops/lace-flag.jpg' },
  bd4:{ n:'Leopard Y2K', id:40, bg:'assets/backdrops/leopard-y2k.jpg' },
  bd5:{ n:'Cow & Dolphin', id:40, bg:'assets/backdrops/cow-dolphin.jpg' },
  bd6:{ n:'Blue Sea', id:40, bg:'assets/backdrops/blue-sea.jpg' },
  bd7:{ n:'Digi Pastel', id:40, bg:'assets/backdrops/digi-pastel.jpg' },
  bd8:{ n:'Sky Trees', id:40, bg:'assets/backdrops/sky-trees.jpg' },
  bd9:{ n:'Pink Stars', id:40, bg:'assets/backdrops/pink-stars.jpg' },
  bd10:{ n:'Pink Butterfly', id:40, bg:'assets/backdrops/pink-butterfly.jpg' },
  // FACES (Simon: cat filters, blushing...): stickers that follow her face (MediaPipe FaceMesh, vendor/facemesh). Looks = Claude's PLACEHOLDER drawings (drawFace)
  kitty:{ n:'Kitty', id:0, face:['kitty'] }, blush:{ n:'Blushing', id:50, face:['blush'] }, bunny:{ n:'Bunny', id:0, face:['bunny'] },
  puppy:{ n:'Puppy', id:0, face:['puppy'] }, hearts:{ n:'Hearts', id:0, face:['hearts'] }, flowers:{ n:'Ear Flower', id:0, face:['flowers'] },
  freckles:{ n:'Star Freckles', id:0, face:['freckles', 'blushlight'] }, blushkitty:{ n:'Blushing Kitty', id:50, face:['kitty', 'blush'] },
  // PRETTY (Simon: "actually good looking filters"): colour looks. Exact grading = Claude's PLACEHOLDER
  soft:{ n:'Soft', id:50 }, dreamy:{ n:'Dreamy', id:51 }, film:{ n:'Film', id:52 }, y2k:{ n:'Y2K', id:53 },
  peach:{ n:'Peach', id:54 }, flash:{ n:'Flash', id:55 }, softbw:{ n:'Soft B&W', id:56 }, sparkle:{ n:'Sparkle', id:57 },
  // RETRO + FILM: real LUTs Simon picked from the free LUT vault, packed into assets/digicam/luts.png by tools/digicam/make_luts.py
  // (lut = strip in that picture, same order as LUTS there). Display names = Claude's PLACEHOLDER
  pink:{ n:'Pink', id:60, lut:0 }, pinkfade:{ n:'Pink Fade', id:60, lut:1 }, pinkgirl:{ n:'Pink Girl', id:60, lut:2 },
  dreamfilm:{ n:'Dream Film', id:60, lut:3 }, dispo:{ n:'Disposable', id:60, lut:4 }, indie:{ n:'Indie Disposable', id:60, lut:5 },
  camcorder:{ n:'Camcorder 90s', id:60, lut:6 }, instax:{ n:'Instax', id:60, lut:7 }, superia:{ n:'Superia 400', id:60, lut:8 },
  pola680:{ n:'Polaroid 680', id:60, lut:9 }, xpro:{ n:'X-Pro', id:60, lut:10 }, fuji400h:{ n:'Fuji 400H', id:60, lut:11 },
};
const LUT_IMG = 'assets/digicam/luts.png', LUT_N = 17, LUT_K = 12;
const FACE_DIR = 'vendor/facemesh/';

const VERT = `attribute vec2 p; varying vec2 vUv; void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uCam, uMask, uBg, uLuts;
uniform float uLut;
uniform vec2 uCropS, uCropO;      // view uv -> camera uv
uniform float uTime, uFx, uHasMask, uMaskSpace, uRefine;   // uMaskSpace: 0 = whole camera frame, 1 = the 4:3 crop
const float A = 4.0 / 3.0;
vec2 camUv(vec2 v){ v.x = 1.0 - v.x; return uCropO + clamp(v, 0.001, 0.999) * uCropS; }
vec3 cam(vec2 v){ return texture2D(uCam, camUv(v)).rgb; }
float lum(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 blur7(vec2 v, float r){ vec3 b = vec3(0.); for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) b += cam(v + vec2(float(i), float(j)) * r); return b / 49.0; }
float vign(vec2 v){ vec2 d = (v - .5) * vec2(1.25, 1.0); return 1.0 - dot(d, d); }
float edge(vec2 v){
  vec2 d = vec2(1.6 / 960.0, 1.6 / 720.0);
  float tl = lum(cam(v + d * vec2(-1, 1))), t = lum(cam(v + d * vec2(0, 1))), tr = lum(cam(v + d * vec2(1, 1)));
  float l = lum(cam(v + d * vec2(-1, 0))), r = lum(cam(v + d * vec2(1, 0)));
  float bl = lum(cam(v + d * vec2(-1, -1))), b = lum(cam(v + d * vec2(0, -1))), br = lum(cam(v + d * vec2(1, -1)));
  float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br, gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
  return length(vec2(gx, gy));
}
vec2 distort(vec2 v, float fx){
  vec2 p = (v - .5) * vec2(A, 1.0); float r = length(p), a = atan(p.y, p.x);
  if (fx == 20.0) { float R = .42; if (r < R) r = R * pow(r / R, 1.9); }                      // bulge
  else if (fx == 21.0) { float R = .42; if (r < R) r = R * pow(r / R, .55); }                 // dent
  else if (fx == 22.0) { float R = .5; if (r < R) a += 3.2 * pow(1.0 - r / R, 2.0); }         // twirl
  else if (fx == 23.0) { p.x *= 1.0 + .9 * exp(-p.x * p.x * 6.0); return p / vec2(A, 1.0) + .5; }   // squeeze
  else if (fx == 24.0) { if (v.x > .5) v.x = 1.0 - v.x; return v; }                          // mirror
  else if (fx == 25.0) { float R = .25; if (r > R) r = R * (1.0 + .04 * log(r / R)); }        // light tunnel
  else if (fx == 26.0) { r = .62 * tan(r * 1.35) / tan(.8 * 1.35) * (r > 0.0 ? 1.0 : 0.0); } // fish eye
  else if (fx == 27.0) { p.y *= .55 + .45 * smoothstep(0.0, .5, abs(p.y)); return p / vec2(A, 1.0) + .5; } // stretch
  else return v;
  p = vec2(cos(a), sin(a)) * r; return p / vec2(A, 1.0) + .5;
}
vec2 maskUv(vec2 v){ return uMaskSpace > .5 ? vec2(1.0 - v.x, v.y) : camUv(v); }
float rawMask(vec2 v){ return texture2D(uMask, maskUv(v)).r; }
// edge clean-up for the low-res fallback mask: blend the mask with its neighbours that have a similar camera colour
float refinedMask(vec2 v){
  vec3 c0 = cam(v); float ws = 0.0, ms = 0.0;
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
    vec2 o = v + vec2(float(i) * 3.0 / 960.0, float(j) * 3.0 / 720.0);
    vec3 d = cam(o) - c0; float w = exp(-dot(d, d) * 30.0);
    ws += w; ms += w * rawMask(o);
  }
  return smoothstep(.42, .72, ms / ws);
}
// one 17x17x17 LUT = a 289x17 strip (blue slices side by side); strip uLut of LUT_K
vec3 lutAt(vec3 c){
  const float N = ${LUT_N}.0, K = ${LUT_K}.0;
  c = clamp(c, 0.0, 1.0); float b = c.b * (N - 1.0), b0 = floor(b), b1 = min(b0 + 1.0, N - 1.0);
  float x = c.r * (N - 1.0) + .5, y = (uLut * N + c.g * (N - 1.0) + .5) / (N * K);
  vec3 s0 = texture2D(uLuts, vec2((b0 * N + x) / (N * N), y)).rgb, s1 = texture2D(uLuts, vec2((b1 * N + x) / (N * N), y)).rgb;
  return mix(s0, s1, b - b0);
}
vec3 heat(float t){
  vec3 c = mix(vec3(.05, .0, .35), vec3(.55, .0, .7), smoothstep(0., .25, t));
  c = mix(c, vec3(.95, .1, .25), smoothstep(.25, .5, t));
  c = mix(c, vec3(1., .75, .05), smoothstep(.5, .75, t));
  return mix(c, vec3(1., 1., .85), smoothstep(.75, 1., t));
}
void main(){
  vec2 v = vUv; float fx = uFx;
  if (fx >= 20.0 && fx < 40.0) v = distort(v, fx);
  vec3 c = cam(v);
  if (fx == 1.0) { float l = lum(c); c = vec3(l * 1.15, l * .95, l * .72) + vec3(.06, .03, 0.); }
  else if (fx == 2.0) { float l = lum(c); l = smoothstep(.05, .95, l); c = vec3(l); }
  else if (fx == 3.0) {
    vec3 b = vec3(0.); for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) b += cam(v + vec2(float(i), float(j)) * .006);
    b /= 49.0; c = 1.0 - (1.0 - c) * (1.0 - b * .85); c = mix(c, vec3(lum(c)) * vec3(1.05, 1., 1.1), .15);
  }
  else if (fx == 4.0) { vec3 q = floor(c * 4.0 + .5) / 4.0; float e = smoothstep(.35, .7, edge(v)); c = mix(q * vec3(1.05, 1.0, .9), vec3(0.), e); }
  else if (fx == 5.0) { float e = edge(v); vec3 tint = normalize(c + .05) * .9; c = mix(vec3(.98, .97, .94), tint * .75, smoothstep(.12, .6, e)); }
  else if (fx == 6.0) { c = heat(lum(c)); }
  else if (fx == 7.0) { float l = 1.0 - lum(c); c = vec3(l * .75, l * .9, l * 1.05); }
  else if (fx == 8.0) {
    vec2 q = fract(vUv * 2.0), id = floor(vUv * 2.0); float l = lum(cam(q)); float k = l < .33 ? 0. : (l < .66 ? 1. : 2.);
    vec3 a0, a1, a2;
    if (id.x < .5 && id.y > .5) { a0 = vec3(.15,.05,.45); a1 = vec3(1.,.2,.55); a2 = vec3(1.,.9,.2); }
    else if (id.y > .5)         { a0 = vec3(.0,.25,.45);  a1 = vec3(.15,.8,.85); a2 = vec3(1.,.6,.85); }
    else if (id.x < .5)         { a0 = vec3(.35,.0,.15);  a1 = vec3(1.,.45,.1);  a2 = vec3(.6,1.,.5); }
    else                        { a0 = vec3(.1,.1,.1);    a1 = vec3(.55,.35,1.); a2 = vec3(1.,1.,1.); }
    c = k < .5 ? a0 : (k < 1.5 ? a1 : a2);
  }
  // PRETTY looks (PLACEHOLDER grading)
  else if (fx == 50.0) { c = c * .9 + .07; c = mix(c, vec3(lum(c)), .12); c *= vec3(1.04, .99, 1.02); }                         // soft
  else if (fx == 51.0) { vec3 b = blur7(v, .007); c = 1.0 - (1.0 - c) * (1.0 - b * .55); c = mix(c, vec3(1., .86, .93), .14); c = mix(c * .95 + .05, c, vign(v)); }   // dreamy
  else if (fx == 52.0) { c = smoothstep(-.05, 1.08, c); c = c * vec3(1.06, 1.0, .88) * .9 + vec3(.07, .06, .05); c += (hash(vUv * 900.0 + fract(uTime) * 50.0) - .5) * .07; }   // film
  else if (fx == 53.0) { vec3 b = blur7(v, .006); c = smoothstep(.04, .96, c) * vec3(.9, 1.02, 1.14); c += max(b - .6, 0.) * vec3(.9, .9, 1.2); }   // y2k
  else if (fx == 54.0) { c = c * vec3(1.07, .97, .95) + vec3(.05, .025, .035); c = mix(c, smoothstep(0., 1., c), .4); }        // peach
  else if (fx == 55.0) { c = smoothstep(.02, .9, c * 1.12) * vec3(1.06, 1.0, .93); c *= .55 + .55 * vign(v); }                   // flash (disposable camera)
  else if (fx == 56.0) { float l = lum(c); l = l * .85 + .09; c = vec3(l) * vec3(1.03, 1.0, .97); }                              // soft b&w
  else if (fx == 57.0) { c = c * .92 + .06; vec2 g = floor(vUv * vec2(120., 90.)); float h = hash(g);
    float tw = .5 + .5 * sin(uTime * 4.0 + h * 40.0); vec2 f = fract(vUv * vec2(120., 90.)) - .5;
    float star = max(0., 1. - (abs(f.x) + abs(f.y)) * 3.2) + max(0., 1. - abs(f.x) * 9.) * max(0., 1. - abs(f.y) * 2.2) + max(0., 1. - abs(f.y) * 9.) * max(0., 1. - abs(f.x) * 2.2);
    if (h > .985 && lum(c) > .55) c += star * tw * vec3(1., .9, 1.); }                                                        // sparkle
  else if (fx == 60.0) { c = lutAt(c); }
  else if (fx == 40.0) {
    vec3 bg = texture2D(uBg, vUv).rgb;
    float m = uHasMask < .5 ? 1.0 : (uRefine > .5 ? refinedMask(v) : smoothstep(.05, .95, rawMask(v)));
    c = mix(bg, c, m);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

let st = null;   // state of the open Digi Cam (only one at a time)

function el(tag, cls, html){ const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

// ---------- storage ----------
const PDB = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open('gfos-photos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath:'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => {
    const t = db.transaction('photos', mode), out = fn(t.objectStore('photos'));
    t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); };
  // every change is announced (window event 'gfos:photos'): the Gallery / Documents / an open Digi Cam stay in step
  const said = r => { dispatchEvent(new CustomEvent('gfos:photos')); return r; };
  return { add: r => tx('readwrite', s => s.put(r)).then(said), del: id => tx('readwrite', s => s.delete(id)).then(said), all: () => tx('readonly', s => s.getAll()) };
})();

// ---------- placeholder sounds (WebAudio) — swap for Simon's own sounds ----------
let actx;
function beep(f = 880, d = .08, v = .15){
  try { actx = actx || new AudioContext(); const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(v, actx.currentTime); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + d);
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d); } catch (e) {}
}
const sfx = {};   // name -> AudioBuffer | false (missing)
async function loadSfx(name){
  if (name in sfx) return sfx[name];
  sfx[name] = false;
  try { actx = actx || new AudioContext(); const r = await fetch(SOUNDS[name]); if (!r.ok) throw 0;
    sfx[name] = await actx.decodeAudioData(await r.arrayBuffer()); } catch (e) { sfx[name] = false; }
  return sfx[name];
}
function playSfx(name, fallback){   // Simon's file if it's there, else the placeholder
  const b = sfx[name];
  if (b) { try { if (actx.state === 'suspended') actx.resume(); const s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(); } catch (e) {} }
  else fallback();
}
function keySound(){ playSfx('key', () => beep(2200, .03, .05)); }                    // PLACEHOLDER button click
function timerBeep(last){ playSfx('beep', () => beep(last ? 1320 : 880)); }          // PLACEHOLDER self-timer beep
function shutterSound(){ playSfx('shutter', synthShutter); }
function recSound(){ playSfx('rec', () => beep(1320)); }   // Simon's "beep beep" when filming starts
function synthShutter(){   // PLACEHOLDER shutter sound (used until shell/assets/digicam/shutter.mp3 exists)
  try { actx = actx || new AudioContext(); const n = actx.sampleRate * .12, b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3) * (i < n * .15 || i > n * .45 ? 1 : .3);
    const s = actx.createBufferSource(), g = actx.createGain(); g.gain.value = .5; s.buffer = b; s.connect(g).connect(actx.destination); s.start(); } catch (e) {}
}

// ---------- backdrop images ----------
function animalsBackdrop(){   // the live 3D animals (apps/animal-friends.js)
  if (!st.af) st.af = AnimalFriends.mount(st.root.querySelector('.pb-screen'));
  return st.af.canvas;
}
function loadImg(src){ return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
function cover(img){   // crop any image to a 4:3 canvas
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const s = Math.max(W / img.width, H / img.height), w = img.width * s, h = img.height * s;
  x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); return c;
}

// ---------- cut-out (matting), lazy-loaded the first time a backdrop is used ----------
// The mask is always drawn into a 2D canvas before upload: WebGL ignores FLIP_Y for ImageBitmaps,
// which is what made the first version's mask come out upside down.
function loadScript(src){ return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
function maskCanvas(w, h){ if (!st.mc || st.mc.width !== w || st.mc.height !== h) { st.mc = document.createElement('canvas'); st.mc.width = w; st.mc.height = h; } return st.mc; }

async function rvmEngine(){
  if (!window.ort) await loadScript(ORT_DIR + 'ort.all.min.js');
  ort.env.wasm.wasmPaths = new URL(ORT_DIR, location.href).href; ort.env.wasm.numThreads = 1;
  const tries = [];
  if (navigator.gpu) tries.push({ ep:'webgpu', w:640, h:480, ratio:.4 });
  tries.push({ ep:'wasm', w:320, h:240, ratio:.6 });
  for (const t of tries) {
    try {
      const sess = await ort.InferenceSession.create(RVM_MODEL, { executionProviders:[t.ep], graphOptimizationLevel:'all' });
      const eng = makeRvm(sess, t);
      // time a few frames; too slow → try the next option
      let ms = 0; for (let k = 0; k < 4; k++) { const t0 = performance.now(); await eng.run(st.video); if (k) ms += performance.now() - t0; }
      ms /= 3; eng.ms = Math.round(ms);
      console.log(`[photobooth] RVM on ${t.ep}: ${eng.ms} ms/frame`);
      if (ms <= MATTE.maxMs || MATTE.engine === 'rvm') return eng;
      sess.release && sess.release();
    } catch (e) { console.warn(`[photobooth] RVM ${t.ep} unavailable`, e); }
  }
  return null;
}
function makeRvm(sess, cfg){
  const { w, h } = cfg, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently:true }), input = new Float32Array(3 * w * h);
  const zero = () => new ort.Tensor('float32', new Float32Array(1), [1, 1, 1, 1]);
  let rec = [zero(), zero(), zero(), zero()];
  const ratio = new ort.Tensor('float32', new Float32Array([cfg.ratio]), [1]);
  const out = new ImageData(w, h);
  return {
    kind:'rvm', ep:cfg.ep, space:1,
    async run(v){
      // same 4:3 centre crop as the preview (not mirrored)
      const va = v.videoWidth / v.videoHeight, A = 4 / 3;
      const sw = va > A ? v.videoHeight * A : v.videoWidth, sh = va > A ? v.videoHeight : v.videoWidth / A;
      cx.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, w, h);
      const px = cx.getImageData(0, 0, w, h).data, n = w * h;
      for (let i = 0; i < n; i++) { input[i] = px[i * 4] / 255; input[i + n] = px[i * 4 + 1] / 255; input[i + 2 * n] = px[i * 4 + 2] / 255; }
      const r = await sess.run({ src:new ort.Tensor('float32', input, [1, 3, h, w]), r1i:rec[0], r2i:rec[1], r3i:rec[2], r4i:rec[3], downsample_ratio:ratio });
      rec = [r.r1o, r.r2o, r.r3o, r.r4o];
      const a = r.pha.data, d = out.data;
      for (let i = 0; i < n; i++) { const m = a[i] * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = m; d[i * 4 + 3] = 255; }
      maskCanvas(w, h).getContext('2d').putImageData(out, 0, 0);
      return true;
    },
  };
}
async function mediapipeEngine(){
  if (!window.SelfieSegmentation) await loadScript(SEL_DIR + 'selfie_segmentation.js');
  const seg = new SelfieSegmentation({ locateFile: f => SEL_DIR + f });
  seg.setOptions({ modelSelection: 1 });
  let resolve;
  seg.onResults(r => {
    const m = r.segmentationMask, c = maskCanvas(m.width, m.height), x = c.getContext('2d');
    // the mask may live in the alpha channel: flatten it onto black so its strength ends up in the colour
    const t = st.mtmp || (st.mtmp = document.createElement('canvas')); t.width = m.width; t.height = m.height;
    const tx = t.getContext('2d'); tx.fillStyle = '#000'; tx.fillRect(0, 0, t.width, t.height); tx.drawImage(m, 0, 0);
    x.globalAlpha = .6; x.drawImage(t, 0, 0); x.globalAlpha = 1;   // a little smoothing over time against flicker
    resolve && resolve(true);
  });
  console.log('[photobooth] using MediaPipe fallback');
  return { kind:'mediapipe', space:0, run: v => new Promise(r => { resolve = r; seg.send({ image: v }).catch(() => r(false)); }), close: () => seg.close() };
}
// ---------- FACES: face tracking (MediaPipe FaceMesh, Apache-2.0, model bundled in vendor/facemesh) ----------
const FACE_PTS = [10, 152, 33, 263, 1, 4, 50, 280, 61, 291, 13, 14, 168, 6, 197, 205, 425, 234, 454, 109, 338];
function startFace(){
  if (st.faceStarting) return; st.faceStarting = true;
  (async () => {
    try {
      if (!window.FaceMesh) await loadScript(FACE_DIR + 'face_mesh.js');
      const fm = new FaceMesh({ locateFile: f => FACE_DIR + f });
      fm.setOptions({ maxNumFaces: 2, refineLandmarks: false, minDetectionConfidence: .5, minTrackingConfidence: .5 });
      let done; fm.onResults(r => { if (st) smoothFaces(r.multiFaceLandmarks || []); done && done(); });
      await fm.initialize();
      if (st) st.fm = { send: v => new Promise(r => { done = r; fm.send({ image: v }).catch(() => r()); }), close: () => fm.close() };
    } catch (e) { console.error('face tracking unavailable', e); }
  })();
}
function stepFace(){
  if (!st.fm || st.faceBusy) return;
  st.faceBusy = true; st.fm.send(st.video).finally(() => { if (st) st.faceBusy = false; });
}
// keep only the points we use, smoothed a little against jitter; in VIEW pixels (4:3 crop, mirrored like the preview)
function smoothFaces(list){
  const v = st.video, va = v.videoWidth / v.videoHeight, A = 4 / 3, s = va > A ? [A / va, 1] : [1, va / A], o = [(1 - s[0]) / 2, (1 - s[1]) / 2];
  const prev = st.faces || [];
  st.faces = list.map((lm, k) => { const f = {};
    for (const i of FACE_PTS) { const x = (1 - (lm[i].x - o[0]) / s[0]) * W, y = (lm[i].y - o[1]) / s[1] * H, p = prev[k] && prev[k][i];
      f[i] = p ? [p[0] + (x - p[0]) * .55, p[1] + (y - p[1]) * .55] : [x, y]; }
    return f; });
  st.faceSeen = performance.now();
}
// one face sticker. Drawn in face space: origin = between the eyes, x along the eyes, 1 unit = eye-to-eye distance.  All looks PLACEHOLDER (Claude's).
const INK = '#4a3f78';
function drawFace(x, f, kind, t){
  const L = f[33], R = f[263]; let a = Math.atan2(R[1] - L[1], R[0] - L[0]); if (Math.abs(a) > Math.PI / 2) a += Math.PI;
  const d = Math.hypot(R[0] - L[0], R[1] - L[1]); if (d < 4) return;
  const cx = (L[0] + R[0]) / 2, cy = (L[1] + R[1]) / 2;
  const loc = p => { const dx = p[0] - cx, dy = p[1] - cy, c = Math.cos(-a), s = Math.sin(-a); return [(dx * c - dy * s) / d, (dx * s + dy * c) / d]; };
  const top = loc(f[10]), chin = loc(f[152]), nose = loc(f[4]), cl = loc(f[205]), cr = loc(f[425]), up = loc(f[13]), lo = loc(f[14]), sl = loc(f[234]), sr = loc(f[454]);
  const cheekY = nose[1] * .62;   // Simon: blush sits higher, on the cheek apples under the eyes (was the lower cheek, ~nose-tip level)
  const cheeks = [[cl[0], cheekY], [cr[0], cheekY]];
  const head = [top[0] + (top[0] - chin[0]) * .22, top[1] + (top[1] - chin[1]) * .22];
  x.save(); x.translate(cx, cy); x.rotate(a); x.scale(d, d); x.lineJoin = 'round'; x.lineCap = 'round'; x.lineWidth = .045;
  const fill = (path, col, stroke = true) => { x.beginPath(); path(); x.fillStyle = col; x.fill(); if (stroke) { x.strokeStyle = INK; x.stroke(); } };
  const ear = (sx, h, w, col, inner, tilt) => { x.save(); x.translate(head[0] + sx, head[1] + .15); x.rotate(tilt);
    fill(() => { x.moveTo(-w, 0); x.quadraticCurveTo(-w * .7, -h * .7, 0, -h); x.quadraticCurveTo(w * .7, -h * .7, w, 0); x.closePath(); }, col);
    fill(() => { x.moveTo(-w * .55, -.02); x.quadraticCurveTo(-w * .4, -h * .6, 0, -h * .78); x.quadraticCurveTo(w * .4, -h * .6, w * .55, -.02); x.closePath(); }, inner, false);
    x.restore(); };
  const whiskers = () => { x.strokeStyle = INK; x.lineWidth = .03;
    for (const sd of [-1, 1]) for (const k of [-1, 0, 1]) { x.beginPath(); x.moveTo(nose[0] + sd * .28, nose[1] + .05 + k * .07); x.lineTo(nose[0] + sd * .85, nose[1] + k * .16); x.stroke(); } };
  const heart = (hx, hy, r, col) => fill(() => { x.moveTo(hx, hy + r * .9); x.bezierCurveTo(hx - r * 1.6, hy - r * .2, hx - r * .7, hy - r * 1.4, hx, hy - r * .5);
    x.bezierCurveTo(hx + r * .7, hy - r * 1.4, hx + r * 1.6, hy - r * .2, hx, hy + r * .9); }, col);
  if (kind === 'kitty') {
    ear(-.62, .62, .3, '#3d3346', '#ff9fcd', -.25); ear(.62, .62, .3, '#3d3346', '#ff9fcd', .25);
    fill(() => { x.moveTo(nose[0] - .1, nose[1] - .04); x.lineTo(nose[0] + .1, nose[1] - .04); x.lineTo(nose[0], nose[1] + .07); x.closePath(); }, '#ff7fb6');
    whiskers();
  } else if (kind === 'bunny') {
    for (const sd of [-1, 1]) { x.save(); x.translate(head[0] + sd * .32, head[1] + .1); x.rotate(sd * .18);
      fill(() => x.ellipse(0, -.55, .2, .62, 0, 0, 7), '#ffffff'); fill(() => x.ellipse(0, -.55, .1, .46, 0, 0, 7), '#ffb3d6', false); x.restore(); }
    fill(() => x.ellipse(nose[0], nose[1] - .02, .09, .065, 0, 0, 7), '#ff8fc8');
  } else if (kind === 'puppy') {
    for (const sd of [-1, 1]) { x.save(); x.translate(head[0] + sd * .82, head[1] - .22); x.rotate(sd * .75);   // floppy ears on the top sides of her head (Simon: higher + wider apart)
      fill(() => x.ellipse(0, .32, .2, .42, 0, 0, 7), '#a8754e'); fill(() => x.ellipse(0, .36, .11, .28, 0, 0, 7), '#c99a70', false); x.restore(); }
    fill(() => x.ellipse(nose[0], nose[1] - .02, .16, .11, 0, 0, 7), '#2e2533'); fill(() => x.ellipse(nose[0] - .05, nose[1] - .05, .04, .025, 0, 0, 7), '#ffffff', false);
    if (lo[1] - up[1] > .12) fill(() => { x.ellipse((up[0] + lo[0]) / 2, lo[1] + .12, .13, .2, 0, 0, Math.PI); }, '#ff7fa8');   // tongue when her mouth is open
  } else if (kind === 'blush' || kind === 'blushlight') {
    const k = kind === 'blush' ? 1 : .55;
    for (const c of cheeks) { const g = x.createRadialGradient(c[0], c[1], 0, c[0], c[1], .32);
      g.addColorStop(0, `rgba(255,105,150,${.55 * k})`); g.addColorStop(1, 'rgba(255,105,150,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(c[0], c[1], .34, .24, 0, 0, 7); x.fill();
      if (kind === 'blush') { x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = .028;
        for (const j of [-1, 0, 1]) { x.beginPath(); x.moveTo(c[0] + j * .09 - .03, c[1] + .1); x.lineTo(c[0] + j * .09 + .03, c[1] - .02); x.stroke(); } } }
  } else if (kind === 'hearts') {
    for (let i = 0; i < 7; i++) { const ph = t * .8 + i / 7 * Math.PI * 2, hx = head[0] + Math.cos(ph) * 1.0, hy = head[1] - .05 + Math.sin(ph) * .22;
      heart(hx, hy, .1 + (Math.sin(ph) + 1) * .03, i % 2 ? '#ff8fc8' : '#ff5f9e'); }
  } else if (kind === 'flowers') {
    // Simon: no crown any more, one flower tucked behind an ear. Side, size, colours = PLACEHOLDER (pink petals, yellow middle, like the old crown's pink ones)
    const ex = sl[0] * 1.12, ey = sl[1] - .28, r = .17;   // Simon: a tiny bit higher (was -.2)
    x.save(); x.translate(ex, ey); x.rotate(-.3);
    for (let p = 0; p < 5; p++) { const pa = p / 5 * Math.PI * 2; fill(() => x.ellipse(Math.cos(pa) * r, Math.sin(pa) * r, r * .75, r * .75, 0, 0, 7), '#ffb3d6'); }
    fill(() => x.ellipse(0, 0, r * .55, r * .55, 0, 0, 7), '#ffcf5a');
    x.restore();
  } else if (kind === 'freckles') {
    const star = (sx, sy, r) => fill(() => { for (let k = 0; k < 8; k++) { const ra = k % 2 ? r * .38 : r, pa = k / 8 * Math.PI * 2 - Math.PI / 2; x[k ? 'lineTo' : 'moveTo'](sx + Math.cos(pa) * ra, sy + Math.sin(pa) * ra); } x.closePath(); }, '#fff3a6', false);
    // Simon: on the blush (which comes with this effect), a little lower than its middle; nothing under the nose any more (read as a mustache)
    const cluster = [[0, 0], [-.13, .05], [.13, .04], [-.06, .14], [.08, .15]], low = .07;
    cheeks.forEach((c, side) => cluster.forEach(([sx, sy], i) => star(c[0] + (side ? -sx : sx), c[1] + low + sy, .045 + (i % 3) * .012)));
  }
  x.restore();
}
function drawFaces(x, list, kinds, t){ for (const f of list) for (const k of kinds) drawFace(x, f, k, t); }

function startMatte(){
  if (st.matteStarting) return;
  st.matteStarting = true;
  (async () => {
    let eng = null;
    if (MATTE.engine !== 'mediapipe') eng = await rvmEngine().catch(e => (console.warn(e), null));
    if (!eng) eng = await mediapipeEngine().catch(e => (console.error('cut-out unavailable', e), null));
    if (st) st.matte = eng;
  })();
}
function stepMatte(){
  const m = st.matte;
  if (!m || st.matteBusy) return;
  st.matteBusy = true;
  m.run(st.video).then(ok => { if (st && ok) { st.mask = st.mc; st.maskDirty = true; } }).catch(() => {}).finally(() => { if (st) st.matteBusy = false; });
}

// ---------- GL ----------
function initGL(canvas){
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer:true, alpha:true, premultipliedAlpha:false });
  const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); return t; };
  const T = { cam:tex(0), mask:tex(1), bg:tex(2), luts:tex(3) };
  const U = n => gl.getUniformLocation(pr, n);
  gl.uniform1i(U('uCam'), 0); gl.uniform1i(U('uMask'), 1); gl.uniform1i(U('uBg'), 2); gl.uniform1i(U('uLuts'), 3);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  return { gl, T, u:{ cropS:U('uCropS'), cropO:U('uCropO'), time:U('uTime'), fx:U('uFx'), hasMask:U('uHasMask'), maskSpace:U('uMaskSpace'), refine:U('uRefine'), lut:U('uLut') } };
}
function upload(unit, t, src){ const { gl } = st.G; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); }
async function bgFor(key){
  st.bgCache = st.bgCache || {};
  if (!st.bgCache[key]) st.bgCache[key] = key === 'animals' ? animalsBackdrop() : cover(await loadImg(key));
  return st.bgCache[key];
}
// the LUT picture goes up once, the right way up (the camera textures are flipped, this one isn't)
function loadLuts(){
  if (st.lutState) return; st.lutState = 'loading';
  const G = st.G; loadImg(LUT_IMG).then(img => { if (!st || st.G !== G) return; const { gl } = G;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); upload(3, G.T.luts, img); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    st.lutState = 'ready'; }).catch(() => { if (st) st.lutState = null; });
}
function drawFx(name, x, y, w, h){
  const { gl, u } = st.G, f = FX[name];
  gl.viewport(x, y, w, h);
  gl.uniform1f(u.fx, f.lut != null && st.lutState !== 'ready' ? 0 : f.id);   // plain camera until the LUT picture is in
  gl.uniform1f(u.hasMask, st.mask ? 1 : 0);
  gl.uniform1f(u.maskSpace, st.matte && st.matte.space || 0);
  gl.uniform1f(u.refine, st.matte && st.matte.kind === 'mediapipe' ? 1 : 0);
  if (f.lut != null) { gl.uniform1f(u.lut, f.lut); loadLuts(); }
  if (f.bg) { const c = st.bgCache && st.bgCache[f.bg]; if (c) upload(2, st.G.T.bg, c); else bgFor(f.bg); }
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function frame(t){
  if (!st) return;
  st.raf = requestAnimationFrame(frame);
  const v = st.video, { gl, u } = st.G;
  if (!st.camOk || v.readyState < 2) return;
  // 4:3 centre crop of the camera
  const va = v.videoWidth / v.videoHeight, A = 4 / 3;
  const s = va > A ? [A / va, 1] : [1, va / A]; gl.uniform2f(u.cropS, s[0], s[1]); gl.uniform2f(u.cropO, (1 - s[0]) / 2, (1 - s[1]) / 2);
  gl.uniform1f(u.time, t / 1000);
  upload(0, st.G.T.cam, v);
  const needSeg = st.grid ? PAGES[st.page].some(n => n && FX[n].bg) : !!FX[st.fx].bg;
  if (st.grid ? PAGES[st.page].includes('animals') : st.fx === 'animals') { bgFor('animals'); st.af && st.af.compose(); }
  if (needSeg) {
    startMatte(); stepMatte();
    if (st.mask && st.maskDirty) { upload(1, st.G.T.mask, st.mask); st.maskDirty = false; }
  }
  const needFace = st.grid ? PAGES[st.page].some(n => n && FX[n].face) : !!FX[st.fx].face;
  if (needFace) { startFace(); stepFace(); }
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (st.grid) {
    const gap = 12, tw = (W - gap * 4) / 3, th = (H - gap * 4) / 3;
    PAGES[st.page].forEach((name, i) => { if (!name) return; const cx = i % 3, cy = 2 - Math.floor(i / 3);
      drawFx(name, Math.round(gap + cx * (tw + gap)), Math.round(gap + cy * (th + gap)), Math.round(tw), Math.round(th)); });
  } else drawFx(st.fx, 0, 0, W, H);
  // face stickers on the 2D layer over the preview (also copied into the photo by grab())
  const fx2 = st.fcx; fx2.clearRect(0, 0, W, H);
  const faces = st.faces && performance.now() - st.faceSeen < 600 ? st.faces : [];
  if (faces.length && needFace) {
    if (st.grid) {
      const gap = 12, tw = (W - gap * 4) / 3, th = (H - gap * 4) / 3;
      PAGES[st.page].forEach((name, i) => { if (!name || !FX[name].face) return;
        const tx = gap + (i % 3) * (tw + gap), ty = gap + Math.floor(i / 3) * (th + gap);
        fx2.save(); fx2.beginPath(); fx2.rect(tx, ty, tw, th); fx2.clip(); fx2.translate(tx, ty); fx2.scale(tw / W, th / H);
        drawFaces(fx2, faces, FX[name].face, t / 1000); fx2.restore(); });
    } else drawFaces(fx2, faces, FX[st.fx].face, t / 1000);
  }
  if (st.rec) { const m = st.rec.mx; m.drawImage(st.canvas, 0, 0); m.drawImage(st.fcv, 0, 0); }   // video: the frame as she sees it
}

// ---------- capture ----------
function grab(){   // copy the current (single-view) frame to a 2D canvas
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(st.canvas, 0, 0); x.drawImage(st.fcv, 0, 0); return c;
}
// the same frame with no effect (for the Gallery: a photo with a plain colour filter can have it swapped later). Redrawn over on the next frame.
function grabOrig(){
  if (!FX[st.fx] || FX[st.fx].bg) return null;
  drawFx('normal', 0, 0, W, H);
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(st.canvas, 0, 0); return c;
}
function flash(){ const f = st.root.querySelector('.pb-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); shutterSound(); }
function countdown(n){
  return new Promise(res => {
    const box = st.root.querySelector('.pb-count'); let k = n;
    const step = () => {
      if (!st) return res(false);
      if (k === 0) { box.textContent = ''; box.classList.remove('on'); return res(true); }
      box.textContent = k; box.classList.remove('on'); void box.offsetWidth; box.classList.add('on'); timerBeep(k === 1); k--; st.cdTimer = setTimeout(step, 1000);
    };
    step();
  });
}
const stamp = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}`; };
const toBlob = c => new Promise(r => c.toBlob(r, 'image/jpeg', .92));
async function save(canvas, kind, orig){
  if (st.target) {   // diary mode: the photo goes straight into the diary, not into the film strip
    const t = st.target; st.target = null; st.root.classList.remove('diary-mode');
    await t.onPhoto(await toBlob(canvas)); return null;
  }
  const rec = { id:'ph' + Date.now() + Math.random().toString(36).slice(2, 5), kind, name:`${kind === 'strip' ? 'Photo Strip' : 'Photo'} ${stamp()}.jpg`, blob:await toBlob(canvas), added:Date.now() };
  if (orig) { rec.orig = await toBlob(orig); rec.fx = st.fx; }   // Gallery: the photo without its effect + which effect it was
  await PDB.add(rec); await loadPhotos(); toast('saved'); return rec;
}
function makeStrip(shots){   // PLACEHOLDER strip design: white strip, pastel margins, date at the bottom
  const pw = 480, ph = 360, m = 22, foot = 70, c = document.createElement('canvas');
  c.width = pw + m * 2; c.height = shots.length * ph + (shots.length + 1) * m + foot; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#fff6fb'); g.addColorStop(.5, '#f6f1ff'); g.addColorStop(1, '#effcfd');
  x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  shots.forEach((s, i) => x.drawImage(s, m, m + i * (ph + m), pw, ph));
  x.fillStyle = '#c4457f'; x.font = '22px Audiowide, sans-serif'; x.textAlign = 'center';
  x.fillText(new Date().toLocaleDateString(), c.width / 2, c.height - foot / 2 + 4);
  return c;
}
async function shoot(){
  if (!st) return;
  if (st.rec) return stopRec();
  if (st.busy || !st.camOk) return;
  if (st.mode === 'video' && !st.target) return startVideo();   // a diary snap is always a photo
  const wasGrid = st.grid;
  closeAll();
  st.busy = true; st.root.classList.add('busy');
  if (wasGrid) await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));   // let the single view draw first
  try {
    const one = async () => { flash(); const c = grab(), o = grabOrig(); return save(c, 'photo', o); };
    if (st.mode !== 'strip') { if (!st.timer || await countdown(st.timer)) await one(); }
    else {
      const shots = [];
      for (let i = 0; i < 4; i++) {
        if (!(await countdown(i === 0 ? 3 : 2))) break;
        flash(); shots.push(grab()); setDots(i + 1);
        await new Promise(r => setTimeout(r, 450));
      }
      setDots(0);
      if (shots.length === 4) await save(makeStrip(shots), 'strip');
    }
  } finally { if (st) { st.busy = false; st.root.classList.remove('busy'); } }
}
function setDots(n){ st.root.querySelectorAll('.pb-dots i').forEach((d, i) => d.classList.toggle('on', i < n)); }

// ---------- video (Simon, Dec 2026) ----------
// The screen is recorded as she sees it (effects, green screen, face stickers: frame() copies each frame into R.mix) + her mic.
// No length limit. While filming: the camera's "● Rec" badge top right, a running seconds counter bottom right (4").
async function startVideo(){
  closeAll();
  st.busy = true; st.root.classList.add('busy');
  try { if (st.timer && !(await countdown(st.timer))) return; await startRec(); }
  finally { if (st) { st.busy = false; st.root.classList.remove('busy'); } }
}
async function startRec(){
  if (!st || st.rec) return;
  let mic = null;
  try {
    if (window.dcHost && dcHost.requestMedia) await dcHost.requestMedia('microphone');
    mic = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:true, noiseSuppression:true }, video:false });
  }
  catch (e) { console.warn('[digicam] no mic', e); }
  if (!st) { stopStream(mic); return; }
  const mix = document.createElement('canvas'); mix.width = W; mix.height = H;
  const mx = mix.getContext('2d'); mx.drawImage(st.canvas, 0, 0); mx.drawImage(st.fcv, 0, 0);
  const poster = grab(), vs = mix.captureStream(VIDEO.fps);
  const tracks = [...vs.getVideoTracks(), ...(mic ? mic.getAudioTracks() : [])];
  const type = VIDEO.types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  let mr;
  try { mr = new MediaRecorder(new MediaStream(tracks), { ...(type ? { mimeType:type } : {}), videoBitsPerSecond:VIDEO.bitrate }); }
  catch (e) { console.error('[digicam] recorder', e); stopStream(mic); vs.getTracks().forEach(t => t.stop()); toast("can't record video"); return; }
  const R = st.rec = { mr, mix, mx, mic, vs, poster, chunks:[], t0:performance.now(), type:mr.mimeType || type || 'video/webm' };
  mr.ondataavailable = e => { if (e.data && e.data.size) R.chunks.push(e.data); };
  mr.start(1000);
  recSound();
  st.root.classList.add('recording'); recTick(); R.tick = setInterval(recTick, 200);
  if (!mic) toast('no mic: filming without sound');
}
function recTick(){ if (!st || !st.rec) return; st.root.querySelector('.dc-secs').textContent = Math.floor((performance.now() - st.rec.t0) / 1000) + '\u2033'; }
// stop filming and save. Works without st too (closing the window mid-film still saves it).
function stopRec(){
  const R = st && st.rec; if (!R) return Promise.resolve(null);
  st.rec = null; clearInterval(R.tick); st.root.classList.remove('recording');   // stopping makes no sound (Simon only gave one for the start)
  const secs = Math.max(1, Math.round((performance.now() - R.t0) / 1000));
  return new Promise(res => {
    R.mr.onstop = async () => {
      stopStream(R.mic); R.vs.getTracks().forEach(t => t.stop());
      if (!R.chunks.length) return res(null);
      const type = R.type.split(';')[0], ext = /mp4/.test(type) ? 'mp4' : 'webm';
      const rec = { id:'vd' + Date.now() + Math.random().toString(36).slice(2, 5), kind:'video', name:`Video ${stamp()}.${ext}`,
                    blob:new Blob(R.chunks, { type }), poster:await toBlob(R.poster), secs, added:Date.now() };
      try { await PDB.add(rec); } catch (e) { console.error('[digicam] save video', e); return res(null); }
      if (st) { await loadPhotos(); toast('saved'); }
      res(rec);
    };
    try { R.mr.stop(); } catch (e) { R.mr.onstop(); }
  });
}

// ---------- photos: playback on the screen, drag to desktop ----------
async function loadPhotos(){
  if (!st) return;
  st.photos = (await PDB.all().catch(() => [])).sort((a, b) => a.added - b.added);
  if (st.pi >= st.photos.length) st.pi = st.photos.length - 1;   // photos deleted in the Gallery
  if (st.screen === 'share' && !st.photos[st.pi]) closeAll();
  osd();
  // in the desktop app, keep a real file ready for each photo/video so it can be dragged onto the desktop
  if (window.osHost && window.osHost.cacheFile) for (const r of st.photos) {
    if (!st.files[r.id]) r.blob.arrayBuffer().then(buf => window.osHost.cacheFile(r.name, buf)).then(p => { if (st) st.files[r.id] = p; }).catch(() => {});
    if (isVid(r) && r.poster && !st.posters[r.id]) {
      const fr = new FileReader(); fr.onload = () => { if (st) st.posters[r.id] = fr.result; }; fr.readAsDataURL(r.poster);
    }
  }
  if (st.screen === 'play') showPhoto();
}
const urlOf = r => st.urls[r.id] || (st.urls[r.id] = URL.createObjectURL(r.blob));
const posterOf = r => st.urls[r.id + ':p'] || (st.urls[r.id + ':p'] = URL.createObjectURL(r.poster || r.blob));
const isVid = r => !!r && r.kind === 'video';
function openPlay(){ closeAll(); st.screen = 'play'; st.root.classList.add('play'); st.pi = st.photos.length - 1; showPhoto(); }
function showPhoto(){
  const v = st.root.querySelector('.pb-view'), img = v.querySelector('img'), r = st.photos[st.pi];
  v.classList.add('on');
  if (!r) { img.removeAttribute('src'); v.classList.add('empty'); st.root.querySelector('.dc-pinfo').textContent = ''; return; }
  stopVid(); v.classList.remove('empty'); v.classList.toggle('isvid', isVid(r));
  img.src = isVid(r) ? posterOf(r) : urlOf(r); img.title = r.name + ' (drag me to your desktop)';
  st.root.querySelector('.dc-pinfo').textContent = `${st.pi + 1}/${st.photos.length}` + (isVid(r) && r.secs ? `  ${r.secs}\u2033` : '');
}
// a video in playback: Space or a click plays it (again = pause); it goes back to its first frame when it ends
function toggleVid(){
  const r = st.photos[st.pi]; if (!isVid(r)) return;
  const view = st.root.querySelector('.pb-view'), vid = view.querySelector('.dc-vid');
  if (view.classList.contains('playing') && !vid.paused) { vid.pause(); return; }
  if (vid.dataset.id !== r.id) { vid.src = urlOf(r); vid.dataset.id = r.id; }
  view.classList.add('playing'); vid.play().catch(() => view.classList.remove('playing'));
}
function stopVid(){
  if (!st) return; const view = st.root.querySelector('.pb-view'), vid = view.querySelector('.dc-vid');
  vid.pause(); vid.removeAttribute('src'); delete vid.dataset.id; vid.load(); view.classList.remove('playing');
}
function closePlay(){ stopVid(); st.root.querySelector('.pb-view').classList.remove('on', 'isvid'); st.root.classList.remove('play'); }

// ---------- effects grid (FUNC./SET) ----------
const ALL_FX = PAGES.flat().filter(Boolean);
function openGrid(){ closeAll(); st.screen = 'grid'; st.grid = true; st.root.classList.add('grid');
  // Normal is on every page: stay on the page she was on
  if (!(PAGES[st.page] || []).includes(st.fx)) st.page = PAGES.findIndex(p => p.includes(st.fx)); if (st.page < 0) st.page = 0; st.gc = PAGES[st.page].indexOf(st.fx); labelGrid(); }
function closeGrid(){ st.grid = false; st.root.classList.remove('grid'); }
function labelGrid(){
  const cells = st.root.querySelectorAll('.pb-cell');
  PAGES[st.page].forEach((name, i) => {
    cells[i].querySelector('span').textContent = name ? FX[name].n : '';
    cells[i].classList.toggle('empty', !name); cells[i].classList.toggle('sel', name === st.fx); cells[i].classList.toggle('cur', i === st.gc);
  });
  st.root.querySelectorAll('.dc-pages b').forEach((b, i) => b.classList.toggle('on', i === st.page));
  st.root.querySelector('.dc-pname').textContent = '\u25C0 ' + PAGE_NAMES[st.page] + ' \u25B6';
}
function gridMove(dx, dy){
  let c = st.gc < 0 ? 4 : st.gc, x = c % 3 + dx, y = Math.floor(c / 3) + dy;
  if (x < 0) { st.page = (st.page + PAGES.length - 1) % PAGES.length; x = 2; }
  if (x > 2) { st.page = (st.page + 1) % PAGES.length; x = 0; }
  y = (y + 3) % 3; st.gc = y * 3 + x;
  if (!PAGES[st.page][st.gc]) st.gc = PAGES[st.page].findIndex(Boolean);
  labelGrid();
}
function pickFx(name){ if (!name) return; st.fx = name; closeAll(); toast(FX[name].n); }

// ---------- print/share (Simon): send the photo on the screen somewhere ----------
// Diary + one row per desktop folder she has made (apps/folders.js). Row wording "> name" is PLACEHOLDER.
let SHARE = [];
const shareRows = async (r) => {
  if (window.DigiCamApp && DigiCamApp.shareRows) return DigiCamApp.shareRows(r);   // the standalone Digi Cam app (digicam-app/) has no Diary / Gallery / folders: its own rows
  const fs = window.GfosFiles ? await GfosFiles.folders().catch(() => []) : [];
  if (isVid(r)) return fs.length ? fs.map(f => ({ n:'Folder: ' + f.name.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c])), go:v => GfosFiles.add(f.id, { name:v.name, blob:v.blob, kind:'file', source:'digicam' }).then(Boolean), done:'put in ' + f.name }))
                                   : [{ n:'Folder', soon:true }];   // Simon: videos are just videos (no diary / gallery)
  return [
    { n:'Diary sticker', go:r => window.Diary && Diary.addSticker ? Diary.addSticker(r.blob) : false, done:'sent to your diary' },
    { n:'Edit in Gallery', go:r => window.Gallery ? (Gallery.edit({ src:'cam', id:r.id }), true) : false, done:'opening the gallery' },   // wording PLACEHOLDER
    ...(fs.length ? fs.map(f => ({ n:'Folder: ' + f.name.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c])), go:r => GfosFiles.add(f.id, { name:r.name, blob:r.blob, kind:'photo', source:'digicam' }).then(Boolean), done:'put in ' + f.name }))
                  : [{ n:'Folder', soon:true }]),   // no folders yet: right-click the desktop > New folder
  ];
};
async function openShare(){
  if (st.screen !== 'play') openPlay();
  if (!st.photos[st.pi]) { toast('no photos yet'); return; }
  SHARE = await shareRows(st.photos[st.pi]); if (!st) return;
  st.screen = 'share'; st.si = 0; st.root.classList.add('share'); drawShare();
}
function closeShare(){ st.root.classList.remove('share'); if (st.screen === 'share') st.screen = 'play'; }
function drawShare(){
  st.root.querySelector('.dc-share ul').innerHTML = SHARE.map((o, i) =>
    `<li class="${i === st.si ? 'cur' : ''}${o.soon ? ' soon' : ''}" data-i="${i}"><span>${o.n}</span><b>${o.soon ? 'soon' : '&#9654;'}</b></li>`).join('');
  const cur = st.root.querySelector('.dc-share li.cur'); if (cur) cur.scrollIntoView({ block:'nearest' });
}
async function doShare(){
  const o = SHARE[st.si], r = st.photos[st.pi];
  if (!o || !r || o.soon) { toast(o && o.soon ? 'no folders yet' : 'coming soon'); return; }
  closeShare(); const ok = await o.go(r); toast(ok ? o.done : "couldn't send it");
}

// ---------- on-screen menu (MENU) ----------
const MENU = [
  { k:'mode',  n:'Mode',       vals:() => MODES,               show:v => MODE_N[v] },
  { k:'timer', n:'Self-timer', vals:() => TIMERS,              show:v => v ? v + ' s' : 'Off' },
  { k:'fx',    n:'Effect',     vals:() => ALL_FX,              show:v => FX[v].n },
];
function openMenu(){ closeAll(); st.screen = 'menu'; st.mi = st.mi || 0; st.root.classList.add('menu'); drawMenu(); }
function closeMenu(){ st.root.classList.remove('menu'); }
function drawMenu(){
  st.root.querySelector('.dc-menu ul').innerHTML = MENU.map((m, i) =>
    `<li class="${i === st.mi ? 'cur' : ''}" data-i="${i}"><span>${m.n}</span><b>&#9664; ${m.show(st[m.k])} &#9654;</b></li>`).join('');
}
function menuChange(d){
  const m = MENU[st.mi], v = m.vals(), i = v.indexOf(st[m.k]);
  st[m.k] = v[(i + d + v.length) % v.length]; drawMenu(); osd();
}

// ---------- info on the screen (DISP.), toasts ----------
function osd(){
  if (!st) return;
  const $ = s => st.root.querySelector(s);
  $('.dc-mode').textContent = MODE_N[st.mode].toUpperCase();
  $('.dc-timer').textContent = st.timer && st.mode !== 'strip' ? '⏱ ' + st.timer + 'S' : '';
  $('.dc-fx').textContent = st.fx !== 'normal' ? FX[st.fx].n : '';
  $('.dc-count').textContent = (st.photos || []).length;
  st.root.classList.toggle('nodisp', !st.disp);
}
function toast(t){
  if (!st) return; const e = st.root.querySelector('.dc-toast');
  e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
}
function closeAll(){ if (!st) return; closeGrid(); closeMenu(); closeShare(); closePlay(); st.screen = 'live'; }

// ---------- buttons ----------
function keyAt(x, y){   // image px -> which button (wheel split by angle)
  for (const [k, d] of Object.entries(KEYS)) {
    if (d.r) { const [rx, ry, rw, rh] = d.r; if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) return k; }
    else { const [cx, cy, r] = d.c, dx = x - cx, dy = y - cy, dd = Math.hypot(dx, dy); if (dd <= r) {
      if (k !== 'wheel') return k;
      if (dd <= SET_R) return 'set';
      return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'); } }
  }
  return null;
}
function pressLook(k){   // dark press shading on the button
  const d = KEYS[k] || KEYS.wheel, e = st.root.querySelector('.dc-press');
  if (d.r) Object.assign(e.style, { left:d.r[0] + 'px', top:d.r[1] + 'px', width:d.r[2] + 'px', height:d.r[3] + 'px', borderRadius:'6px' });
  else { let [cx, cy, r] = d.c;
    if (KEYS[k] == null) { const o = { up:[0, -1], down:[0, 1], left:[-1, 0], right:[1, 0], set:[0, 0] }[k]; r = k === 'set' ? SET_R : 22; cx += o[0] * 48; cy += o[1] * 48; }
    Object.assign(e.style, { left:cx - r + 'px', top:cy - r + 'px', width:r * 2 + 'px', height:r * 2 + 'px', borderRadius:'50%' }); }
  e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(st.pressT); st.pressT = setTimeout(() => e.classList.remove('on'), 140);
}
function press(k){
  if (!st || !k) return;
  pressLook(k); if (k !== 'shutter') keySound();
  if (st.busy && k !== 'shutter') return;
  if (st.rec && !['shutter', 'left', 'right', 'disp', 'power'].includes(k)) return;   // filming: effects can change live, everything else waits
  const sc = st.screen;
  switch (k) {
    case 'shutter': if (sc === 'live' || st.rec) shoot(); else closeAll(); break;
    case 'power': setTimeout(() => window.__os && __os.closeWin('photobooth'), 120); break;
    case 'dial': st.mode = MODES[(MODES.indexOf(st.mode) + 1) % MODES.length]; osd(); if (sc === 'menu') drawMenu(); toast(MODE_N[st.mode]); break;
    case 'menu': sc === 'menu' ? closeAll() : sc === 'share' ? closeShare() : openMenu(); break;
    case 'play': sc === 'play' || sc === 'share' ? closeAll() : openPlay(); break;
    case 'disp': st.disp = !st.disp; try { localStorage.setItem(DISP_KEY, st.disp ? '1' : '0'); } catch (e) {} osd(); break;
    case 'print': sc === 'share' ? closeShare() : openShare(); break;   // send the photo on screen to the Diary / a folder
    case 'set':
      if (sc === 'share') doShare();
      else if (sc === 'grid') pickFx(PAGES[st.page][st.gc]);
      else if (sc === 'menu' || sc === 'play') closeAll();
      else openGrid();
      break;
    case 'left': case 'right': { const d = k === 'left' ? -1 : 1;
      if (sc === 'grid') gridMove(d, 0);
      else if (sc === 'menu') menuChange(d);
      else if (sc === 'share') { st.si = (st.si + d + SHARE.length) % SHARE.length; drawShare(); }
      else if (sc === 'play') { if (st.photos.length) { st.pi = (st.pi + d + st.photos.length) % st.photos.length; showPhoto(); } }
      else {   // Simon: left / right in live view loop through the page she picked from (Normal included), never leave it
        if (!(PAGES[st.page] || []).includes(st.fx)) st.page = Math.max(0, PAGES.findIndex(p => p.includes(st.fx)));
        const set = PAGES[st.page].filter(Boolean), i = set.indexOf(st.fx);
        st.fx = set[(i + d + set.length) % set.length]; osd(); toast(FX[st.fx].n); }
      break; }
    case 'up': case 'down': { const d = k === 'up' ? -1 : 1;
      if (sc === 'grid') gridMove(0, d);
      else if (sc === 'menu') { st.mi = (st.mi + d + MENU.length) % MENU.length; drawMenu(); }
      else if (sc === 'share') { st.si = (st.si + d + SHARE.length) % SHARE.length; drawShare(); }
      else if (sc === 'live' && k === 'down') { st.timer = TIMERS[(TIMERS.indexOf(st.timer) + 1) % TIMERS.length]; osd(); toast(st.timer ? 'Self-timer ' + st.timer + ' s' : 'Self-timer off'); }
      break; }
  }
}

// ---------- open / close ----------
async function open(body, api){
  close();
  const win = body.closest('.win'), desk = document.getElementById('desktop');
  const tb = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--tb-h')) || 40;
  const s = Math.min(1, (desk.clientWidth - 40) / IW, (desk.clientHeight - tb - 30) / IH);
  if (win) { win.style.width = IW * s + 'px'; win.style.height = IH * s + 'px';
    win.style.left = Math.max(0, Math.min(desk.clientWidth - IW * s, win.offsetLeft)) + 'px';
    win.style.top = Math.max(0, Math.min(desk.clientHeight - tb - IH * s, win.offsetTop)) + 'px'; }
  body.innerHTML = `
  <div class="pb dc" style="width:${IW}px;height:${IH}px;zoom:${s}">
    <div class="dc-lcd" data-nodrag style="left:${LCD.x}px;top:${LCD.y}px;width:${LCD.w}px;height:${LCD.h}px">
      <div class="pb-screen">
        <canvas class="pb-canvas" width="${W}" height="${H}"></canvas>
        <canvas class="pb-canvas dc-facecv" width="${W}" height="${H}"></canvas>
        <div class="pb-cells">${'<div class="pb-cell"><span></span></div>'.repeat(9)}</div>
        <div class="pb-count"></div>
        <div class="pb-flash"></div>
      </div>
      <div class="pb-view"><img alt="" draggable="true"><video class="dc-vid" playsinline></video><div class="dc-playbtn"></div><div class="dc-noph">no photos yet</div><div class="dc-pinfo"></div></div>
      <div class="dc-menu"><div class="dc-mt">MENU</div><ul></ul><div class="dc-mh">&#9650;&#9660; pick &nbsp; &#9664;&#9654; change &nbsp; SET done</div></div>
      <div class="dc-menu dc-share"><div class="dc-mt">SHARE</div><ul></ul><div class="dc-mh">&#9650;&#9660; pick &nbsp; SET send</div></div>
      <div class="dc-pages"><span class="dc-pname"></span>${'<b></b>'.repeat(PAGES.length)}</div>
      <div class="dc-osd"><span class="dc-mode"></span><span class="dc-timer"></span><span class="dc-fx"></span><span class="dc-count"></span>
        <span class="pb-dots"><i></i><i></i><i></i><i></i></span></div>
      <div class="dc-rec"><i></i>Rec</div><div class="dc-secs"></div>
      <div class="dc-toast"></div>
      <div class="pb-msg"></div>
      <div class="pb-target"><span>DIARY SNAP: this one goes in your diary</span><button class="pb-tcancel">cancel</button></div>
    </div>
    <img class="dc-body" src="${IMG}" alt="" draggable="false">
    <div class="dc-press"></div>
    <div class="dc-keys"></div>
  </div>`;
  const root = body.querySelector('.pb');
  let disp = true; try { disp = localStorage.getItem(DISP_KEY) !== '0'; } catch (e) {}
  st = { root, api, canvas:root.querySelector('.pb-canvas'), fx:'normal', page:0, gc:4, grid:false, screen:'live', mode:'single', timer:0, disp,
         mi:0, si:0, pi:0, photos:[], urls:{}, files:{}, posters:{} };
  try { st.G = initGL(st.canvas); } catch (e) { console.error(e); }
  st.fcv = root.querySelector('.dc-facecv'); st.fcx = st.fcv.getContext('2d');
  ['shutter', 'beep', 'key', 'rec'].forEach(loadSfx);
  // buttons: one invisible layer over the camera; clicks are matched to the button under the mouse
  const keys = root.querySelector('.dc-keys');
  const at = e => { const r = root.getBoundingClientRect(), z = r.width / IW; return keyAt((e.clientX - r.left) / z, (e.clientY - r.top) / z); };
  keys.addEventListener('mousedown', e => { keys.toggleAttribute('data-nodrag', !!at(e)); }, true);
  keys.addEventListener('mousedown', e => { const k = at(e); if (k) { e.preventDefault(); press(k); } });
  keys.addEventListener('mousemove', e => { keys.style.cursor = at(e) ? 'pointer' : ''; keys.toggleAttribute('data-nodrag', !!at(e)); });
  keys.addEventListener('wheel', e => { const k = at(e); if (k && ['up', 'down', 'left', 'right', 'set'].includes(k)) { e.preventDefault(); press(e.deltaY > 0 ? 'right' : 'left'); } }, { passive:false });
  // the screen itself: effects tiles and menu rows can be clicked too
  root.querySelectorAll('.pb-cell').forEach((c, i) => c.onclick = () => pickFx(PAGES[st.page][i]));
  root.querySelector('.dc-menu ul').addEventListener('click', e => { const li = e.target.closest('li'); if (li) { st.mi = +li.dataset.i; menuChange(1); } });
  root.querySelector('.dc-share ul').addEventListener('click', e => { const li = e.target.closest('li'); if (li) { st.si = +li.dataset.i; drawShare(); doShare(); } });
  root.querySelector('.pb-tcancel').onclick = cancelTarget;
  // playback: drag the photo on the screen onto her Windows desktop
  root.querySelector('.pb-view img').addEventListener('dragstart', e => {
    const r = st.photos[st.pi]; if (!r) return e.preventDefault();
    // gf.os targets (her folders, the Diary, Wallpapers) take the photo from here (apps/files.js conventions)
    if (!isVid(r)) window.__gfosDrag = { kind:'photo', blob:r.blob, name:r.name, title:r.name.replace(/\.jpe?g$/i, ''), source:'digicam', t:Date.now(), live:true };
    const host = window.osHost;
    if (host && host.startDrag && st.files[r.id]) { e.preventDefault(); host.startDrag(st.files[r.id], st.posters[r.id]); return; }
    try { e.dataTransfer.setData('DownloadURL', `${r.blob.type || 'image/jpeg'}:${r.name}:${urlOf(r)}`); } catch (err) {}
    try { e.dataTransfer.items.add(new File([r.blob], r.name, { type:r.blob.type || 'image/jpeg' })); } catch (err) {}
  });
  // a click on a video in playback plays / pauses it; it goes back to its first frame at the end
  root.querySelector('.pb-view').addEventListener('click', e => { if (st && st.screen === 'play' && !e.target.closest('.dc-pinfo')) toggleVid(); });
  root.querySelector('.dc-vid').addEventListener('ended', () => st && st.root.querySelector('.pb-view').classList.remove('playing'));
  root.querySelector('.pb-view img').addEventListener('dragend', () => { if (window.__gfosDrag) window.__gfosDrag.live = false; });
  // Animal Friends pose mode needs room: the screen grows over the whole camera while it's open
  new MutationObserver(() => root.classList.toggle('posing', !!root.querySelector('.af-pose'))).observe(root.querySelector('.pb-screen'), { childList:true });
  st.key = e => {
    if (!st || !st.api.isActive() || e.target.closest('input,textarea,select')) return;
    const map = { ' ':'shutter', ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right', Enter:'set' };
    if (root.classList.contains('posing')) { if (e.key === 'Escape') st.af.closePose(); return; }
    if (e.key === ' ' && st.screen === 'play' && isVid(st.photos[st.pi])) { e.preventDefault(); toggleVid(); return; }
    if (map[e.key]) { e.preventDefault(); press(map[e.key]); }
    if (e.key === 'Escape') closeAll();
    // hidden pose mode for Animal Friends (for Simon)
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyP') { e.preventDefault(); closeAll(); st.fx = 'animals'; osd(); bgFor('animals'); st.af.openPose(); }
  };
  addEventListener('keydown', st.key);
  st.onPhotos = () => loadPhotos(); addEventListener('gfos:photos', st.onPhotos);   // saved / deleted in the Gallery
  osd(); loadPhotos();
  // camera
  st.video = document.createElement('video'); st.video.muted = true; st.video.playsInline = true;
  async function connectCam(){
    if (!st) return;
    root.classList.remove('nocam');
    try {
      if (window.dcHost && dcHost.requestMedia) await dcHost.requestMedia('camera');
      st.stream = await navigator.mediaDevices.getUserMedia({ video:{ width:{ ideal:1280 }, height:{ ideal:720 } }, audio:false });
      if (!st) { stopStream(st && st.stream); return; }
      st.video.srcObject = st.stream; await st.video.play(); st.camOk = true;
    } catch (e) {
      if (!st) return;
      const msg = root.querySelector('.pb-msg');
      const isMac = window.dcHost && dcHost.platform === 'darwin';
      msg.innerHTML = isMac
        ? `<span>Can't reach the camera. Allow Digi Cam in System Settings &gt; Privacy &amp; Security &gt; Camera.</span>
           <span class="pb-msg-btns"><button class="pb-mset">Open Settings</button><button class="pb-mretry">Retry</button></span>`
        : `<span>Can't reach the camera: check it's plugged in and allowed in Windows settings.</span>
           <span class="pb-msg-btns"><button class="pb-mretry">Retry</button></span>`;
      const setBtn = msg.querySelector('.pb-mset');
      if (setBtn && window.dcHost && dcHost.openPrivacy) setBtn.onclick = () => dcHost.openPrivacy();
      const retryBtn = msg.querySelector('.pb-mretry');
      if (retryBtn) retryBtn.onclick = () => connectCam();
      root.classList.add('nocam');
    }
  }
  connectCam();
  st.raf = requestAnimationFrame(frame);
}
// diary mode (called by the Diary right after it opens Digi Cam): the next photo is handed to target.onPhoto(blob)
function snapFor(target){ if (!st) return false; st.target = target; st.root.classList.add('diary-mode'); return true; }
function cancelTarget(){ if (!st || !st.target) return; const t = st.target; st.target = null; st.root.classList.remove('diary-mode'); t.onCancel && t.onCancel(); }
function stopStream(s){ if (s) s.getTracks().forEach(t => t.stop()); }
function close(){
  if (!st) return;
  if (st.rec) stopRec();   // closing mid-film saves what she filmed
  cancelTarget(); clearTimeout(st.pressT);
  cancelAnimationFrame(st.raf); clearTimeout(st.cdTimer); stopStream(st.stream);
  removeEventListener('keydown', st.key); removeEventListener('gfos:photos', st.onPhotos);
  Object.values(st.urls).forEach(u => URL.revokeObjectURL(u));
  if (st.matte && st.matte.close) try { st.matte.close(); } catch (e) {}
  if (st.af) st.af.destroy();
  if (st.fm) try { st.fm.close(); } catch (e) {}
  st = null;
}
window.PhotoBooth = { open, close, snapFor, MATTE, MODES, _state: () => st, _shoot: shoot, _press: k => press(k), _stopRec: () => stopRec(),
  // for the Gallery's editor: the same effects + shader, run on a still picture
  LIB: { FX, PAGES, PAGE_NAMES, VERT, FRAG, LUT_IMG }, PDB };
})();
