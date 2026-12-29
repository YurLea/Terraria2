const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Headless harness: image data is faked, only sizes matter here (logo metrics
// and the title-screen layout maths).
function boot() {
  const mkCtx = cv => ({
    canvas: cv, fillStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
    fillRect() { }, clearRect() { }, setTransform() { }, save() { }, restore() { }, translate() { }, beginPath() { },
    moveTo() { }, lineTo() { }, closePath() { }, fill() { }, stroke() { },
    createLinearGradient: () => ({ addColorStop() { } }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() { }, getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() { }
  });
  const mkCanvas = (w, h) => { const cv = { width: w, height: h }; cv._ctx = mkCtx(cv); return [cv, cv._ctx]; };
  const hash2 = (x, y, s) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 0x85EBCA77); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const vnoise = (x, y, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
  };
  const fbm = (x, y, s, o = 3) => { let v = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { v += vnoise(x, y, s + i * 101) * a; t += a; a *= 0.5; x *= 2; y *= 2; } return v / t; };
  const mulberry32 = a => function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // a stand-in font: every glyph 5x7 cells, wide enough for the logo metrics
  const glyph = { w: 5, rows: ['#####', '#...#', '#...#', '#####', '#....', '#....', '#....'] };
  const context = vm.createContext({
    CFG: { DAY_TICKS: 86400, DAY_FRAC: 0.55, LIGHT_MAX: 32, SKY_DEPTH: 40 }, TS: 16,
    mkCanvas, mulberry32, hashStr: () => 1,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), lerp, smooth, hash2, vnoise, fbm,
    shade: (h, f) => { const n = parseInt(String(h).slice(1), 16); const r = Math.min(255, ((n >> 16 & 255) * f) | 0), g = Math.min(255, ((n >> 8 & 255) * f) | 0), b = Math.min(255, ((n & 255) * f) | 0); return `rgb(${r},${g},${b})`; },
    hex2rgb: h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }, mixHex: a => a,
    Font: { glyphs: new Proxy({}, { get: () => glyph }) },
    View: { gw: 480, gh: 300, scale: 2, ui: 2, uw: 700, uh: 400 },
    ctx: null,
    G: { frame: 0, tick: 0, dbg: { chunkRenders: 0 } }, rnd: (a) => a, rndi: (a) => a, pick: a => a[0],
    Input: { mx: 0, my: 0, lmb: false, ul: false, text: [] }, Settings: { save() { }, volumes() { } }, Snd: { play() { }, volumes() { } }
  });
  for (const file of ['data.js', 'sprites.js', 'world.js', 'ui.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/js', file), 'utf8'), context);
  }
  vm.runInContext('buildSprites()', context);
  return vm.runInContext('({ SPR, Menu })', context);
}

test('title logo spells the new game name', () => {
  const { SPR } = boot();
  assert.equal(SPR.logoWord, 'EXPLORRARIA');
});

test('title logo is scaled down to fit narrow screens instead of overflowing', () => {
  const { SPR, Menu } = boot();
  const w = SPR.logo.width;
  for (const uw of [320, 400, 480, 560, 700, 900, 1280, 1920]) {
    const k = Menu.logoScale(uw);
    assert.ok(Number.isInteger(k) && k >= 1 && k <= 2, `scale ${k} for width ${uw}`);
    if (uw - 8 >= w) assert.ok(w * k <= uw - 8, `logo ${w * k}px overflows ${uw}px screen`);
    if (uw - 8 >= w * 2) assert.equal(k, 2, `wide screen ${uw} should use the full 2x logo`);
  }
});
