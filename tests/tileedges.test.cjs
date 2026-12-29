const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Recording-canvas harness: chunk rendering paints the irregular edge strips
// between two different solid blocks with 1x1 fillRect calls in the
// neighbour's palette, which the fake context records. Only 256x256 chunk
// canvases are recorded: sprite building also uses fillRect (Pix.blit into
// the 512x512 atlas pages) and must not pollute the assertions.
function game() {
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
  const mkCanvas = (w, h) => { const cv = { width: w, height: h, _rec: w === 256 && h === 256 }; cv._ctx = mkCtx(cv); return [cv, cv._ctx]; };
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
  const context = vm.createContext({
    CFG: { DAY_TICKS: 86400, DAY_FRAC: 0.55, LIGHT_MAX: 32, SKY_DEPTH: 40 }, TS: 16,
    mkCanvas, mulberry32, hashStr: () => 1,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), lerp, smooth, hash2, vnoise, fbm,
    shade: (h, f) => { const n = parseInt(String(h).slice(1), 16); const r = Math.min(255, ((n >> 16 & 255) * f) | 0), g = Math.min(255, ((n >> 8 & 255) * f) | 0), b = Math.min(255, ((n & 255) * f) | 0); return `rgb(${r},${g},${b})`; },
    hex2rgb: h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }, mixHex: a => a,
    View: { gw: 800, gh: 450, scale: 2, ui: 2 },
    ctx: mkCtx({ width: 4000, height: 4000 }),
    G: { frame: 1, tick: 1, dbg: { chunkRenders: 0 } }, rnd: (a, b) => a, rndi: (a, b) => a, pick: a => a[0]
  });
  for (const file of ['data.js', 'sprites.js', 'world.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/js', file), 'utf8'), context);
  }
  const api = vm.runInContext('({ World, T, TD, getChunk })', context);
  // layered test world: air / grass / dirt (with a sand pocket) / stone
  const { World, T } = api;
  World.init(48, 48);
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    let t = 0;
    if (y === 10) t = T.GRASS; else if (y > 10 && y < 18) t = T.DIRT; else if (y >= 18) t = T.STONE;
    World.tiles[y * 48 + x] = t;
  }
  for (let y = 12; y < 15; y++) for (let x = 22; x < 26; x++) World.tiles[y * 48 + x] = T.SAND;
  for (let cy = 0; cy < 3; cy++) for (let cx = 0; cx < 3; cx++) api.getChunk(cx, cy);
  return { ...api, fills };
}

const inPal = (fill, pal) => pal.includes(fill.style);

test('dirt/stone border gets an irregular strip of stone colours inside the dirt tiles', () => {
  const g = game();
  // Dirt rows are 11..17; the last dirt row (17) sits in chunk row 1 at local py=16,
  // so its bottom-edge strip is at chunk-local y in [29, 31].
  const strip = g.fills.filter(f => f.style && inPal(f, g.TD[g.T.STONE].pal) && f.y >= 29 && f.y <= 31 && f.x < 256);
  assert.ok(strip.length > 20, `stone colours bleed into the dirt edge (${strip.length} px)`);
  // the bleed depth must vary along the border: not a perfectly straight line
  const topByCol = new Map();
  for (const f of strip) topByCol.set(f.x, Math.min(topByCol.get(f.x) ?? 99, f.y));
  const depths = new Set([...topByCol.values()].map(y => 31 - y + 1));
  assert.ok(depths.size >= 2, `edge depth varies along the border (depths ${[...depths].sort().join(',')})`);
});

test('embedded sand pocket gets irregular edges instead of a hard rectangle', () => {
  const g = game();
  // pocket at tiles x22..25, y12..14 -> chunk (1,0), local px 96..159, py 192..239
  const sandPx = g.fills.filter(f => f.style && inPal(f, g.TD[g.T.SAND].pal) && f.x >= 80 && f.x <= 175 && f.y >= 176 && f.y <= 255);
  const dirtPx = g.fills.filter(f => f.style && inPal(f, g.TD[g.T.DIRT].pal) && f.x >= 96 && f.x <= 159 && f.y >= 192 && f.y <= 239);
  assert.ok(sandPx.length > 10, `sand colours bleed into surrounding dirt (${sandPx.length} px)`);
  assert.ok(dirtPx.length > 10, `dirt colours bleed into the sand (${dirtPx.length} px)`);
});

test('edge strips stay next to the foreign block, not deep inside uniform material', () => {
  const g = game();
  // The sand pocket occupies chunk-local y 192..239 in chunk (1,0); sand-coloured
  // bleed must not appear anywhere above it (all fills are chunk-local, and no
  // other chunk contains sand at all).
  const sandFar = g.fills.filter(f => f.style && inPal(f, g.TD[g.T.SAND].pal) && f.y < 176);
  assert.equal(sandFar.length, 0, 'no sand bleed far from the pocket');
  const sandNear = g.fills.filter(f => f.style && inPal(f, g.TD[g.T.SAND].pal) && f.y >= 176);
  assert.ok(sandNear.length > 0, 'sanity: sand bleed exists next to the pocket');
});
