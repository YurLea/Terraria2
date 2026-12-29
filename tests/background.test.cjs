const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Recording canvas: drawImage calls are captured instead of rasterised, so the
// test can assert how far below their sprites the parallax layers are extended.
function game() {
  const draws = [];
  const mkCtx = cv => ({
    canvas: cv, fillStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
    fillRect() { }, clearRect() { }, setTransform() { },
    createLinearGradient: () => ({ addColorStop() { } }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData(img) { cv._img = img; },
    drawImage(im, ...a) { draws.push({ im, a }); }
  });
  const mkCanvas = (w, h) => { const cv = { width: w, height: h }; cv._ctx = mkCtx(cv); return [cv, cv._ctx]; };
  // Faithful copies of the pure helpers from core.js (hash/noise driving the sprites).
  const hash2 = (x, y, s) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 0x85EBCA77); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const vnoise = (x, y, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
  };
  const fbm = (x, y, s, o = 3) => { let v = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { v += vnoise(x, y, s + i * 101) * a; t += a; a *= 0.5; x *= 2; y *= 2; } return v / t; };
  const context = vm.createContext({
    CFG: { DAY_TICKS: 86400, DAY_FRAC: 0.55, LIGHT_MAX: 32, SKY_DEPTH: 40 }, TS: 16,
    mkCanvas, mulberry32: () => () => 0.5, hashStr: () => 1,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), lerp, smooth, hash2, vnoise, fbm,
    hex2rgb: h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }, mixHex: a => a,
    View: { gw: 800, gh: 450, scale: 2, ui: 2 },
    ctx: mkCtx({ width: 4000, height: 4000 }),
    G: { frame: 1, tick: 1 }, rnd: (a, b) => a, rndi: (a, b) => a
  });
  for (const file of ['data.js', 'sprites.js', 'world.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/js', file), 'utf8'), context);
  }
  const api = vm.runInContext('({ Sky, SPR, View, buildMountains })', context);
  const img = (width, height) => ({ width, height });
  api.SPR.sun = img(32, 32); api.SPR.moon = img(24, 24);
  api.SPR.cloud = Array.from({ length: 6 }, () => img(88, 32));
  api.SPR.mtn = [0, 1, 2].map(() => [img(512, 180), img(512, 180), img(512, 180)]);
  api.SPR.forest = [img(512, 220), img(512, 220)];
  return { ...api, draws };
}

// Extension calls are the 9-argument drawImage forms whose source rect starts
// below the sprite top (sy > 0): [im, sx, sy, sw, sh, dx, dy, dw, dh].
function extensions(draws, images) {
  return draws.filter(({ im, a }) => images.has(im) && a.length === 8 && a[1] > 0);
}
const bottomOf = ({ a }) => Math.max(a[5], a[5] + a[7]);

test('mountain layers stretch their bottom strip to the screen edge instead of one row', () => {
  const g = game();
  g.Sky.draw(1000, 0, 120, [1, 0, 0], 0.25, null);
  const mtn = new Set(g.SPR.mtn[0]);
  const ext = extensions(g.draws, mtn);
  assert.ok(ext.length > 0, 'mountain extension calls exist');
  for (const { a } of ext) assert.ok(a[3] >= 32, 'extension source is a whole strip, not a stretched row');
  for (const im of mtn) {
    const mine = ext.filter(d => d.im === im);
    assert.ok(mine.length > 0, 'layer extended');
    assert.ok(Math.max(...mine.map(bottomOf)) >= 450, 'extension reaches the bottom of the screen');
  }
});

test('lower background is textured even without forest layers (desert/snow)', () => {
  const g = game();
  g.Sky.draw(1000, 0, 150, [0, 1, 0], 0.25, null);
  const mtn = new Set(g.SPR.mtn[1]);
  const ext = extensions(g.draws, mtn);
  assert.ok(ext.length > 0, 'mountain extension calls exist');
  for (const { a } of ext) assert.ok(a[3] >= 32, 'extension source is a whole strip, not a stretched row');
  assert.ok(Math.max(...ext.map(bottomOf)) >= 450, 'extension reaches the bottom of the screen');
});

test('mountain faces keep slope shading to the bottom, with no flat deep zone', () => {
  const g = game();
  g.buildMountains();
  for (const biome of g.SPR.mtn) for (const c of biome) {
    const d = c._img.data, counts = new Map();
    let tot = 0;
    for (let y = 150; y < 180; y++) for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4; if (!d[i + 3]) continue;
      const k = d[i] + ',' + d[i + 1] + ',' + d[i + 2];
      counts.set(k, (counts.get(k) || 0) + 1); tot++;
    }
    const modal = Math.max(...counts.values()) / tot;
    assert.ok(counts.size >= 2, 'bottom strip keeps facet shading (no single flat colour)');
    assert.ok(modal < 0.9, `no flat colour dominates the lower face (modal share ${(modal * 100) | 0}%)`);
  }
});

test('far mountain layers are drawn lower than the nearer ones', () => {
  const g = game();
  g.Sky.draw(1000, 0, 120, [1, 0, 0], 0.25, null);
  // Whole-sprite draws are the 3-argument forms (im, dx, dy); dy is the layer top.
  const tops = g.SPR.mtn[0].map(im => {
    const call = g.draws.find(d => d.im === im && d.a.length === 2);
    assert.ok(call, 'layer drawn');
    return call.a[1];
  });
  assert.ok(tops[0] > tops[1] && tops[1] > tops[2],
    `far layers sit lower on screen (tops ${tops.join(', ')}) so their flat faces hide behind nearer ridges`);
});

test('forest layers tile their ground strip to the screen edge', () => {
  const g = game();
  g.Sky.draw(1000, 0, 120, [1, 0, 0], 0.25, null);
  const forest = new Set(g.SPR.forest);
  const ext = extensions(g.draws, forest);
  assert.ok(ext.length > 0, 'forest extension calls exist');
  for (const im of forest) {
    const mine = ext.filter(d => d.im === im);
    assert.ok(mine.length > 0, 'forest layer extended');
    assert.ok(Math.max(...mine.map(bottomOf)) >= 450, 'extension reaches the bottom of the screen');
  }
});
