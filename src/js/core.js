'use strict';
/* =====================================================================================
   EXPLORRARIA - a single-file 2D sandbox survival game. All art and sound are procedural.
   Sections: CONFIG, UTIL, INPUT, FONT, AUDIO, DATA (tiles/walls/items/recipes), SPRITES,
             WORLD, LIGHTING, LIQUIDS, WORLDGEN, PHYSICS, ENTITIES, PLAYER, NPCS, UI,
             SAVE/LOAD, MAIN LOOP.
   ===================================================================================== */

/* =============================== CONFIG =============================== */
const CFG = {
  TILE: 16,            // tile size in game pixels
  WORLD_W: 1600,       // default world width in tiles
  WORLD_H: 450,        // default world height in tiles
  CHUNK: 16,           // chunk size in tiles (render + light dirty units)
  DAY_TICKS: 36000,    // one full day = 10 minutes at 60 ticks/s
  DAY_FRAC: 0.58,      // fraction of the cycle that is daytime
  GRAVITY: 0.4,
  MAX_FALL: 10,
  REACH: 5.5,          // tile reach of the player
  LIGHT_MAX: 32,       // light units (air costs 2 per tile, solids 6)
  SKY_DEPTH: 26,       // how far below the original surface open air still counts as sky
  MAX_ENEMIES: 12,
  MAX_DROPS: 300,
  MAX_PARTICLES: 500,
  AUTOSAVE_TICKS: 3600
};
const TS = CFG.TILE;

/* =============================== UTIL =============================== */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const sign = v => v < 0 ? -1 : v > 0 ? 1 : 0;
const snap = v => Math.round(v * View.scale) / View.scale; // snap a game-pixel coordinate to the screen pixel grid
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 0x85EBCA77);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// 2D value noise + fractal sum (our own implementation, deterministic per seed)
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}
function fbm(x, y, s, o = 3) {
  let v = 0, a = 0.5, t = 0;
  for (let i = 0; i < o; i++) { v += vnoise(x, y, s + i * 101) * a; t += a; a *= 0.5; x *= 2; y *= 2; }
  return v / t;
}
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgb2hex(r, g, b) { return '#' + ((1 << 24) | (clamp(r | 0, 0, 255) << 16) | (clamp(g | 0, 0, 255) << 8) | clamp(b | 0, 0, 255)).toString(16).slice(1); }
const _shadeCache = new Map();
function shade(h, f) { // f<1 darker, f>1 lighter
  const k = h + f; let v = _shadeCache.get(k); if (v) return v;
  const [r, g, b] = hex2rgb(h);
  v = f <= 1 ? rgb2hex(r * f, g * f, b * f) : rgb2hex(r + (255 - r) * (f - 1), g + (255 - g) * (f - 1), b + (255 - b) * (f - 1));
  _shadeCache.set(k, v); return v;
}
function mixHex(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); }
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; }
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

/* =============================== SETTINGS + VIEW =============================== */
const Settings = {
  master: 0.7, music: 0.5, sfx: 0.8, zoom: 0, showFps: false, mute: false,
  load() { try { Object.assign(this, JSON.parse(localStorage.getItem('dirtlands_settings') || '{}')); } catch (e) { } },
  save() { try { localStorage.setItem('dirtlands_settings', JSON.stringify({ master: this.master, music: this.music, sfx: this.sfx, zoom: this.zoom, showFps: this.showFps, mute: this.mute })); } catch (e) { } }
};
Settings.load();
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const View = { w: 0, h: 0, scale: 2, ui: 2, uw: 0, uh: 0, gw: 0, gh: 0, dpr: 1 };
function resize() {
  View.dpr = window.devicePixelRatio || 1;
  cv.width = Math.max(320, Math.floor(innerWidth * View.dpr));
  cv.height = Math.max(200, Math.floor(innerHeight * View.dpr));
  View.w = cv.width; View.h = cv.height;
  View.ui = Math.max(1, Math.floor(Math.min(View.w / 640, View.h / 360)));
  // Sprites are drawn small, close to the original game: one art pixel per
  // device pixel on a normal display (16 px per tile), and it only grows on
  // very tall screens so the amount of visible world stays about the same.
  const base = Math.max(1, View.dpr | 0);
  View.scale = Settings.zoom > 0 ? Settings.zoom : clamp(Math.round(View.h / 900), base, base * 2);
  View.uw = View.w / View.ui; View.uh = View.h / View.ui;
  View.gw = View.w / View.scale; View.gh = View.h / View.scale;
  ctx.imageSmoothingEnabled = false;
}
addEventListener('resize', resize);
resize();

/* =============================== INPUT =============================== */
const Input = {
  k: Object.create(null),      // keys currently held
  p: Object.create(null),      // pressed this game tick (cleared after each tick)
  up: Object.create(null),     // pressed this rendered frame (cleared after each frame, used by UI)
  mx: 0, my: 0, lmb: false, rmb: false,
  gl: false, gr: false,        // mouse edge flags for the game tick
  ul: false, ur: false, uUp: false, // mouse edge flags for the UI frame
  wheel: 0, uwheel: 0, text: [], shift: false,
  endTick() { this.p = Object.create(null); this.gl = this.gr = false; this.wheel = 0; },
  endFrame() { this.up = Object.create(null); this.ul = this.ur = this.uUp = false; this.uwheel = 0; this.text.length = 0; },
  clear() { this.k = Object.create(null); this.lmb = this.rmb = false; }
};
addEventListener('keydown', e => {
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3', 'Backspace', 'Quote', 'Slash', 'Escape'].includes(e.code)) e.preventDefault();
  Input.text.push(e.key);
  if (!e.repeat) { Input.k[e.code] = true; Input.p[e.code] = true; Input.up[e.code] = true; }
  Input.shift = e.shiftKey;
  Snd.init();
});
addEventListener('keyup', e => { Input.k[e.code] = false; Input.shift = e.shiftKey; });
cv.addEventListener('pointermove', e => { Input.mx = e.clientX * View.dpr; Input.my = e.clientY * View.dpr; });
cv.addEventListener('pointerdown', e => {
  Input.mx = e.clientX * View.dpr; Input.my = e.clientY * View.dpr; Snd.init();
  if (e.button === 2) { Input.rmb = true; Input.gr = true; Input.ur = true; }
  else { Input.lmb = true; Input.gl = true; Input.ul = true; }
  try { cv.setPointerCapture(e.pointerId); } catch (err) { }
});
addEventListener('pointerup', e => { if (e.button === 2) Input.rmb = false; else { Input.lmb = false; Input.uUp = true; } });
cv.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { const s = sign(e.deltaY); Input.wheel += s; Input.uwheel += s; }, { passive: true });

/* =============================== FONT (procedural 5x7 pixel font) =============================== */
const FONT_SRC = {
  ' ': '...', '!': '#|#|#|#|#|.|#', '"': '#.#|#.#', '#': '.#.#.|.#.#.|#####|.#.#.|#####|.#.#.|.#.#.',
  '$': '..#..|.####|#.#..|.###.|..#.#|####.|..#..', '%': '##..#|##..#|...#.|..#..|.#...|#..##|#..##',
  '&': '.##..|#..#.|#.#..|.#...|#.#.#|#..#.|.##.#', "'": '#|#', '(': '.#|#.|#.|#.|#.|#.|.#', ')': '#.|.#|.#|.#|.#|.#|#.',
  '*': '.....|#.#.#|.###.|#####|.###.|#.#.#', '+': '.....|..#..|..#..|#####|..#..|..#..', ',': '..|..|..|..|..|.#|.#|#.',
  '-': '....|....|....|####', '.': '.|.|.|.|.|.|#', '/': '....#|....#|...#.|..#..|.#...|#....|#....',
  '0': '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.', '1': '.#.|##.|.#.|.#.|.#.|.#.|###', '2': '.###.|#...#|....#|...#.|..#..|.#...|#####',
  '3': '.###.|#...#|....#|..##.|....#|#...#|.###.', '4': '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.', '5': '#####|#....|####.|....#|....#|#...#|.###.',
  '6': '..##.|.#...|#....|####.|#...#|#...#|.###.', '7': '#####|....#|...#.|..#..|.#...|.#...|.#...', '8': '.###.|#...#|#...#|.###.|#...#|#...#|.###.',
  '9': '.###.|#...#|#...#|.####|....#|...#.|.##..', ':': '.|.|#|.|.|#', ';': '..|..|.#|..|..|.#|.#|#.',
  '<': '...#|..#.|.#..|#...|.#..|..#.|...#', '=': '....|....|####|....|####', '>': '#...|.#..|..#.|...#|..#.|.#..|#...',
  '?': '.###.|#...#|....#|...#.|..#..|.....|..#..', '@': '.###.|#...#|#.###|#.#.#|#.###|#....|.###.',
  'A': '.###.|#...#|#...#|#####|#...#|#...#|#...#', 'B': '####.|#...#|#...#|####.|#...#|#...#|####.', 'C': '.###.|#...#|#....|#....|#....|#...#|.###.',
  'D': '####.|#...#|#...#|#...#|#...#|#...#|####.', 'E': '#####|#....|#....|####.|#....|#....|#####', 'F': '#####|#....|#....|####.|#....|#....|#....',
  'G': '.###.|#...#|#....|#.###|#...#|#...#|.####', 'H': '#...#|#...#|#...#|#####|#...#|#...#|#...#', 'I': '###|.#.|.#.|.#.|.#.|.#.|###',
  'J': '..###|...#.|...#.|...#.|...#.|#..#.|.##..', 'K': '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', 'L': '#....|#....|#....|#....|#....|#....|#####',
  'M': '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', 'N': '#...#|##..#|#.#.#|#..##|#...#|#...#|#...#', 'O': '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
  'P': '####.|#...#|#...#|####.|#....|#....|#....', 'Q': '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', 'R': '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
  'S': '.####|#....|#....|.###.|....#|....#|####.', 'T': '#####|..#..|..#..|..#..|..#..|..#..|..#..', 'U': '#...#|#...#|#...#|#...#|#...#|#...#|.###.',
  'V': '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..', 'W': '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#', 'X': '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
  'Y': '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', 'Z': '#####|....#|...#.|..#..|.#...|#....|#####',
  '[': '##|#.|#.|#.|#.|#.|##', '\\': '#....|#....|.#...|..#..|...#.|....#|....#', ']': '##|.#|.#|.#|.#|.#|##', '^': '..#..|.#.#.|#...#',
  '_': '.....|.....|.....|.....|.....|.....|#####', '`': '#.|.#',
  'a': '.....|.....|.###.|....#|.####|#...#|.####', 'b': '#....|#....|####.|#...#|#...#|#...#|####.', 'c': '....|....|.###|#...|#...|#...|.###',
  'd': '....#|....#|.####|#...#|#...#|#...#|.####', 'e': '.....|.....|.###.|#...#|#####|#....|.###.', 'f': '..##|.#..|###.|.#..|.#..|.#..|.#..',
  'g': '.....|.....|.####|#...#|#...#|#...#|.####|....#|.###.', 'h': '#....|#....|####.|#...#|#...#|#...#|#...#', 'i': '#|.|#|#|#|#|#',
  'j': '..#|...|..#|..#|..#|..#|..#|#.#|.#.', 'k': '#...|#...|#..#|#.#.|##..|#.#.|#..#', 'l': '#|#|#|#|#|#|#',
  'm': '.....|.....|##.#.|#.#.#|#.#.#|#.#.#|#.#.#', 'n': '.....|.....|####.|#...#|#...#|#...#|#...#', 'o': '.....|.....|.###.|#...#|#...#|#...#|.###.',
  'p': '.....|.....|####.|#...#|#...#|#...#|####.|#....|#....', 'q': '.....|.....|.####|#...#|#...#|#...#|.####|....#|....#', 'r': '....|....|#.##|##..|#...|#...|#...',
  's': '....|....|.###|#...|.##.|...#|###.', 't': '.#..|.#..|###.|.#..|.#..|.#..|..##', 'u': '.....|.....|#...#|#...#|#...#|#...#|.####',
  'v': '.....|.....|#...#|#...#|#...#|.#.#.|..#..', 'w': '.....|.....|#...#|#...#|#.#.#|#.#.#|.#.#.', 'x': '.....|.....|#...#|.#.#.|..#..|.#.#.|#...#',
  'y': '.....|.....|#...#|#...#|#...#|#...#|.####|....#|.###.', 'z': '.....|.....|#####|...#.|..#..|.#...|#####',
  '{': '..#|.#.|.#.|#..|.#.|.#.|..#', '|': '#|#|#|#|#|#|#', '}': '#..|.#.|.#.|..#|.#.|.#.|#..', '~': '.....|.....|.#...|#.#.#|...#.'
};
const Font = {
  glyphs: {}, atlases: new Map(), aw: 0,
  init() {
    let x = 1;
    for (const ch in FONT_SRC) {
      const rows = FONT_SRC[ch].split('|'); let w = 0;
      for (const r of rows) w = Math.max(w, r.length);
      this.glyphs[ch] = { rows, w, x }; x += w + 3;
    }
    this.aw = x;
    const [m, mg] = mkCanvas(x, 11), [o, og] = mkCanvas(x, 11);
    mg.fillStyle = '#fff'; og.fillStyle = '#0c0a12';
    for (const ch in this.glyphs) {
      const gl = this.glyphs[ch];
      gl.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') { mg.fillRect(gl.x + i, 1 + j, 1, 1); og.fillRect(gl.x + i - 1, j, 3, 3); } });
    }
    this.mask = m; this.outl = o;
  },
  atlas(color) {
    let a = this.atlases.get(color);
    if (!a) {
      const [c, g] = mkCanvas(this.aw, 11);
      g.drawImage(this.mask, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, this.aw, 11);
      g.globalCompositeOperation = 'destination-over'; g.drawImage(this.outl, 0, 0);
      a = c; this.atlases.set(color, a);
    }
    return a;
  },
  width(s) { let w = 0; for (const ch of s) { const g = this.glyphs[ch] || this.glyphs['?']; w += g.w + 1; } return Math.max(0, w - 1); },
  draw(g, s, x, y, color = '#ffffff', sc = 1) {
    const a = this.atlas(color);
    for (const ch of s) {
      const gl = this.glyphs[ch] || this.glyphs['?'];
      g.drawImage(a, gl.x - 1, 0, gl.w + 2, 11, x - sc, y - sc, (gl.w + 2) * sc, 11 * sc);
      x += (gl.w + 1) * sc;
    }
    return x;
  }
};
Font.init();
// text helper: align 0=left .5=center 1=right
function text(g, s, x, y, color, align = 0, sc = 1) {
  s = String(s);
  if (align) x -= Math.round(Font.width(s) * sc * align);
  return Font.draw(g, s, Math.round(x), Math.round(y), color, sc);
}
function wrapText(s, maxW) {
  const out = []; let line = '';
  for (const word of s.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (Font.width(t) > maxW && line) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

/* =============================== AUDIO (WebAudio synth, no files) =============================== */
const Snd = {
  ctx: null, master: null, sfxGain: null, musicGain: null, musicIn: null, nbuf: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { const AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC(); } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.connect(c.destination);
    this.sfxGain = c.createGain(); this.sfxGain.connect(this.master);
    this.musicGain = c.createGain(); this.musicGain.connect(this.master);
    this.musicIn = c.createGain(); this.musicIn.connect(this.musicGain);
    const dl = c.createDelay(1); dl.delayTime.value = 0.36; const fb = c.createGain(); fb.gain.value = 0.32;
    this.musicIn.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(this.musicGain);
    this.nbuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.volumes();
  },
  volumes() {
    if (!this.ctx) return;
    this.master.gain.value = Settings.mute ? 0 : Settings.master;
    this.sfxGain.gain.value = Settings.sfx; this.musicGain.gain.value = Settings.music * 0.6;
  },
  // o: {f, f2, d, type, v, at, a(attack), music}
  tone(o) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = (o.t || c.currentTime) + (o.at || 0), d = o.d || 0.1, osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + d);
    const a = o.a || 0.005, v = o.v || 0.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g); g.connect(o.music ? this.musicIn : this.sfxGain); osc.start(t); osc.stop(t + d + 0.02);
  },
  // o: {d, v, f, f2, q, type}
  noise(o) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = c.currentTime + (o.at || 0), d = o.d || 0.1, src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.nbuf; src.loop = true; fl.type = o.type || 'lowpass'; fl.Q.value = o.q || 1;
    fl.frequency.setValueAtTime(o.f || 1000, t); if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + d);
    g.gain.setValueAtTime(o.v || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(fl); fl.connect(g); g.connect(this.sfxGain); src.start(t, Math.random() * 0.5); src.stop(t + d + 0.02);
  },
  play(name) {
    const S = this, r = 0.92 + Math.random() * 0.16;
    switch (name) {
      case 'dig': S.noise({ d: 0.09, v: 0.3, f: 700 * r, f2: 200 }); S.tone({ f: 130 * r, f2: 60, d: 0.08, v: 0.2 }); break;
      case 'stone': S.noise({ d: 0.06, v: 0.22, f: 2600 * r, type: 'bandpass', q: 2 }); S.tone({ f: 820 * r, f2: 520, d: 0.06, type: 'triangle', v: 0.14 }); break;
      case 'wood': S.noise({ d: 0.07, v: 0.22, f: 1200 * r, type: 'bandpass', q: 3 }); S.tone({ f: 240 * r, f2: 150, d: 0.07, type: 'square', v: 0.06 }); break;
      case 'tink': S.tone({ f: 1500 * r, f2: 1200, d: 0.07, type: 'triangle', v: 0.15 }); S.tone({ f: 2300 * r, d: 0.04, type: 'sine', v: 0.08 }); break;
      case 'break': S.noise({ d: 0.16, v: 0.34, f: 1400 * r, f2: 200 }); S.tone({ f: 160 * r, f2: 50, d: 0.14, v: 0.22 }); break;
      case 'place': S.tone({ f: 210 * r, f2: 130, d: 0.07, v: 0.25 }); S.noise({ d: 0.04, v: 0.12, f: 900 }); break;
      case 'jump': S.tone({ f: 260, f2: 430, d: 0.11, type: 'triangle', v: 0.07 }); break;
      case 'land': S.noise({ d: 0.07, v: 0.14, f: 400, f2: 120 }); break;
      case 'swing': S.noise({ d: 0.13, v: 0.13, f: 500 * r, f2: 2400, type: 'bandpass', q: 1.5 }); break;
      case 'hit': S.noise({ d: 0.08, v: 0.26, f: 1800, f2: 400 }); S.tone({ f: 220 * r, f2: 90, d: 0.1, type: 'square', v: 0.1 }); break;
      case 'hurt': S.tone({ f: 330 * r, f2: 110, d: 0.22, type: 'sawtooth', v: 0.15 }); S.noise({ d: 0.1, v: 0.18, f: 900 }); break;
      case 'kill': S.noise({ d: 0.22, v: 0.26, f: 1600, f2: 150 }); S.tone({ f: 300 * r, f2: 50, d: 0.25, type: 'square', v: 0.1 }); break;
      case 'pickup': S.tone({ f: 880 * r, f2: 1320 * r, d: 0.07, type: 'sine', v: 0.13 }); break;
      case 'coin': S.tone({ f: 1570, d: 0.06, type: 'square', v: 0.05 }); S.tone({ f: 2090, d: 0.12, type: 'square', v: 0.05, at: 0.05 }); break;
      case 'click': S.tone({ f: 620, f2: 500, d: 0.04, type: 'triangle', v: 0.14 }); break;
      case 'open': S.tone({ f: 300, f2: 480, d: 0.08, type: 'triangle', v: 0.12 }); break;
      case 'close': S.tone({ f: 460, f2: 280, d: 0.08, type: 'triangle', v: 0.12 }); break;
      case 'door': S.noise({ d: 0.1, v: 0.2, f: 500, f2: 150 }); S.tone({ f: 150, f2: 90, d: 0.1, type: 'square', v: 0.07 }); break;
      case 'craft': S.tone({ f: 520, d: 0.07, type: 'triangle', v: 0.14 }); S.tone({ f: 780, d: 0.1, type: 'triangle', v: 0.14, at: 0.07 }); break;
      case 'bow': S.tone({ f: 520 * r, f2: 170, d: 0.14, type: 'triangle', v: 0.16 }); S.noise({ d: 0.07, v: 0.1, f: 3000, type: 'highpass' }); break;
      case 'magic': for (let i = 0; i < 4; i++) S.tone({ f: (500 + i * 180) * r, f2: 900 + i * 220, d: 0.09, type: 'sine', v: 0.09, at: i * 0.025 }); break;
      case 'heal': [523, 659, 784].forEach((f, i) => S.tone({ f, d: 0.16, type: 'sine', v: 0.12, at: i * 0.07 })); break;
      case 'splash': S.noise({ d: 0.25, v: 0.2, f: 2400, f2: 500, type: 'bandpass', q: 0.8 }); break;
      case 'roar': S.tone({ f: 90, f2: 45, d: 0.9, type: 'sawtooth', v: 0.22 }); S.tone({ f: 134, f2: 60, d: 0.9, type: 'square', v: 0.09 }); S.noise({ d: 0.8, v: 0.2, f: 500, f2: 120 }); break;
      case 'death': S.tone({ f: 400, f2: 60, d: 0.7, type: 'sawtooth', v: 0.18 }); S.noise({ d: 0.5, v: 0.22, f: 1200, f2: 100 }); break;
      case 'event': [392, 523, 659, 784].forEach((f, i) => S.tone({ f, d: 0.22, type: 'triangle', v: 0.1, at: i * 0.09 })); break;
      case 'deny': S.tone({ f: 180, f2: 140, d: 0.1, type: 'square', v: 0.07 }); break;
    }
  }
};
// Generative music: a tiny step sequencer whose scale/tempo depends on the mood (day, night, cave, boss)
const Music = {
  mood: 'day', step: 0, next: 0,
  MOODS: {
    day: { bpm: 96, chords: [[48, 64, 67, 72], [43, 62, 67, 71], [45, 64, 69, 72], [41, 60, 65, 69]], scale: [72, 74, 76, 79, 81, 84] },
    night: { bpm: 64, chords: [[45, 60, 64, 69], [41, 60, 65, 69], [38, 62, 65, 69], [40, 59, 64, 67]], scale: [69, 72, 74, 76, 79, 81] },
    cave: { bpm: 52, chords: [[33, 57, 60, 64], [32, 56, 59, 63], [33, 57, 60, 64], [29, 53, 57, 60]], scale: [69, 72, 75, 76, 80, 84] },
    boss: { bpm: 148, chords: [[33, 57, 60, 64], [33, 57, 60, 64], [29, 53, 57, 60], [31, 55, 58, 62]], scale: [69, 72, 74, 76, 77, 81] }
  },
  hz: m => 440 * Math.pow(2, (m - 69) / 12),
  tick() {
    const c = Snd.ctx; if (!c || c.state !== 'running') return;
    const M = this.MOODS[this.mood] || this.MOODS.day, sd = 60 / M.bpm / 4, now = c.currentTime;
    if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.25) { this.playStep(M, this.next, sd); this.next += sd; this.step++; }
  },
  playStep(M, t, sd) {
    const s = this.step, bar = (s >> 4) % 8, st = s & 15, ch = M.chords[bar % 4], h = (a) => hash2(st + a, bar, 77);
    const T = (m, d, v, type, a) => Snd.tone({ t, f: this.hz(m), d, v, type, a, music: true });
    if (this.mood === 'day') {
      if (st === 0 || st === 8) T(ch[0], sd * 7, 0.11, 'sine');
      if (st % 2 === 0) T(ch[1 + ((st >> 1) % 3)], sd * 3, 0.045, 'triangle');
      if (h(1) < 0.3) T(M.scale[(h(2) * M.scale.length) | 0], sd * 5, 0.06, 'sine');
    } else if (this.mood === 'night') {
      if (st === 0) { T(ch[0], sd * 15, 0.1, 'sine', 0.3); for (let i = 1; i < 4; i++) T(ch[i], sd * 15, 0.03, 'sine', 0.5); }
      if (st % 4 === 2 && h(1) < 0.45) T(M.scale[(h(2) * M.scale.length) | 0], sd * 8, 0.05, 'sine', 0.02);
    } else if (this.mood === 'cave') {
      if (st === 0) T(ch[0], sd * 16, 0.12, 'sine', 0.6);
      if (st === 8 && bar % 2 === 0) T(ch[1] - 12, sd * 10, 0.035, 'triangle', 0.5);
      if (h(3) < 0.11) T(M.scale[(h(4) * M.scale.length) | 0] + 12, sd * 2.5, 0.035, 'sine');
    } else {
      if (st % 2 === 0) T(ch[0] + (st % 4 === 2 ? 7 : 0), sd * 1.8, 0.07, 'square');
      T(ch[1 + (st % 3)] + (st % 8 > 3 ? 12 : 0), sd * 1.5, 0.04, 'triangle');
      if (st % 4 === 0) Snd.tone({ t, f: 110, f2: 40, d: 0.1, v: 0.12, music: true });
    }
  }
};
