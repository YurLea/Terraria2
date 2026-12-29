const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Recording-canvas harness: the title backdrop paints its irregular edge
// strips as 1x1 fillRect calls on the main context, in neighbour palette
// colours. Only the main canvas records fills; sprite building (Pix.blit
// into atlas pages) uses other canvases and stays invisible here.
function backdrop() {
  const fills = [];
  const mkCtx = cv => ({
    canvas: cv, fillStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
    fillRect(x, y, w, h) { if (cv._rec) fills.push({ x, y, w, h, style: this.fillStyle }); },
    clearRect() { }, setTransform() { }, save() { }, restore() { }, translate() { }, beginPath() { },
    moveTo() { }, lineTo() { }, closePath() { }, fill() { }, stroke() { },
    createLinearGradient: () => ({ addColorStop() { } }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData(img) { cv._img = img; }, getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() { }
  });
  const mkCanvas = (w, h) => { const cv = { width: w, height: h, _rec: false }; cv._ctx = mkCtx(cv); return [cv, cv._ctx]; };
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
  const mainCv = { width: 960, height: 1200, _rec: true };
  const mainCtx = mkCtx(mainCv);
  const context = vm.createContext({
    CFG: { DAY_TICKS: 86400, DAY_FRAC: 0.55, LIGHT_MAX: 32, SKY_DEPTH: 40 }, TS: 16,
    mkCanvas, mulberry32, hashStr: () => 1,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), lerp, smooth, hash2, vnoise, fbm,
    shade: (h, f) => { const n = parseInt(String(h).slice(1), 16); const r = Math.min(255, ((n >> 16 & 255) * f) | 0), g = Math.min(255, ((n >> 8 & 255) * f) | 0), b = Math.min(255, ((n & 255) * f) | 0); return `rgb(${r},${g},${b})`; },
    hex2rgb: h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }, mixHex: a => a,
    Font: { glyphs: new Proxy({}, { get: () => ({ w: 5, rows: ['', '', '', '', '', '', ''] }) }) },
    View: { gw: 480, gh: 600, scale: 2, ui: 2 },
    ctx: mainCtx,
    G: { frame: 3000, tick: 1, dbg: { chunkRenders: 0 } }, rnd: (a, b) => a, rndi: (a, b) => a, pick: a => a[0],
    Input: { mx: 0, my: 0, lmb: false, ul: false }, Settings: { save() { }, volumes() { } }, Snd: { play() { }, volumes() { } }
  });
  for (const file of ['data.js', 'sprites.js', 'world.js', 'ui.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/js', file), 'utf8'), context);
  }
  vm.runInContext('buildSprites()', context);
  const api = vm.runInContext('({ Menu, TD, T })', context);
  fills.length = 0; // sprite building may have painted on throwaway canvases; start clean
  api.Menu.drawBackdrop();
  return { ...api, fills };
}

const inPal = (fill, pal) => pal.includes(fill.style);

test('title backdrop terrain has irregular dirt/stone borders like the game world', () => {
  const g = backdrop();
  // terrain band with gh=600 starts around y≈480 (rows*0.8*16); stone appears
  // a few rows below the surface. Keep well inside the band.
  const stonePx = g.fills.filter(f => f.style && inPal(f, g.TD[g.T.STONE].pal) && f.y > 400);
  const dirtPx = g.fills.filter(f => f.style && inPal(f, g.TD[g.T.DIRT].pal) && f.y > 400);
  assert.ok(stonePx.length > 20, `stone colours bleed into dirt tiles on the menu (${stonePx.length} px)`);
  assert.ok(dirtPx.length > 20, `dirt colours bleed into stone tiles on the menu (${dirtPx.length} px)`);

  // strip depth varies along the border: group by (column, tile row)
  const byCol = new Map();
  for (const f of stonePx) {
    const key = f.x + ':' + (f.y >> 4);
    if (!byCol.has(key)) byCol.set(key, new Set());
    byCol.get(key).add(f.y);
  }
  const depths = new Set([...byCol.values()].map(ys => ys.size));
  assert.ok(depths.size >= 2 && Math.max(...depths) >= 2,
    `menu strip depth varies along the border (depths ${[...depths].sort().join(',')})`);
});
