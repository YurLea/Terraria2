const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Same recording-canvas harness as tileedges.test.cjs: only 256x256 chunk
// canvases record fillRect calls, so atlas sprite building (Pix.blit into
// 512x512 pages) does not pollute the assertions.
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
  const api = vm.runInContext('({ World, T, TD, WD, getChunk, buildWallSprite })', context);
  return { ...api, fills };
}

const inPal = (fill, pal) => pal.includes(fill.style);

test('natural wall sprite has an irregular silhouette against empty background', () => {
  const g = game();
  const stoneWall = 2; // WD[2] Stone Wall, natural
  assert.ok(g.WD[stoneWall].natural, 'test premise: stone wall is natural');
  const depths = new Set();
  let transparent = 0, contour = 0, contourTotal = 0;
  for (let v = 0; v < 3; v++) {
    const p = g.buildWallSprite(stoneWall, 14, v, 0); // only top exposed
    for (let x = 2; x <= 13; x++) {
      let y = 0; while (y < 16 && !p.get(x, y)) { y++; transparent++; }
      depths.add(y);
      if (y < 16) { contourTotal++; if (p.get(x, y) === g.WD[stoneWall].pal[3]) contour++; }
    }
  }
  assert.ok(transparent > 0, 'notches are carved out of the top edge');
  assert.ok(depths.has(0) && depths.has(2), `edge depth varies (depths ${[...depths].sort().join(',')}), not a straight line`);
  assert.ok(contourTotal > 0 && contour / contourTotal > 0.8, 'dark outline follows the wiggly contour');
});

test('fully surrounded natural wall and man-made walls stay solid rectangles', () => {
  const g = game();
  const inside = g.buildWallSprite(2, 15, 0, 0);
  let holes = 0;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (!inside.get(x, y)) holes++;
  assert.equal(holes, 0, 'no carving when every side is connected');
  const wood = g.buildWallSprite(5, 0, 0, 0); // Wood Wall: man-made
  assert.ok(!g.WD[5].natural, 'test premise: wood wall is man-made');
  let woodHoles = 0;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (!wood.get(x, y)) woodHoles++;
  assert.equal(woodHoles, 0, 'man-made wall keeps crisp full-rectangle edges even fully exposed');
});

test('border between two different natural walls gets an irregular colour strip', () => {
  const g = game();
  const { World, WD } = g;
  World.init(48, 48);
  // stone wall (WD2) on the left, dirt wall (WD1) on the right, border at x=24.
  // Border tiles x=23 (stone) and x=24 (dirt) are in chunk column 1 (lx 7 and 8,
  // px 112..143); the stone tile's right-edge strip is at px 125..127, the dirt
  // tile's left-edge strip at px 128..130.
  for (let y = 8; y < 48; y++) for (let x = 0; x < 48; x++) World.walls[y * 48 + x] = x < 24 ? 2 : 1;
  for (let cy = 0; cy < 3; cy++) for (let cx = 0; cx < 3; cx++) g.getChunk(cx, cy);

  const dirtInStone = g.fills.filter(f => f.style && inPal(f, WD[1].pal) && f.x >= 125 && f.x <= 127);
  const stoneInDirt = g.fills.filter(f => f.style && inPal(f, WD[2].pal) && f.x >= 128 && f.x <= 130);
  assert.ok(dirtInStone.length > 20, `dirt-wall colours bleed into the stone wall edge (${dirtInStone.length} px)`);
  assert.ok(stoneInDirt.length > 20, `stone-wall colours bleed into the dirt wall edge (${stoneInDirt.length} px)`);

  // depth varies along the border: not a perfectly straight line
  const leftByRow = new Map();
  for (const f of dirtInStone) leftByRow.set(f.y, Math.min(leftByRow.get(f.y) ?? 999, f.x));
  const depths = new Set([...leftByRow.values()].map(x => 127 - x + 1));
  assert.ok(depths.has(3) && depths.size >= 2, `strip depth varies along the border (depths ${[...depths].sort().join(',')})`);

  // and stays next to the border: nothing deep inside uniform stone wall
  const deep = g.fills.filter(f => f.style && inPal(f, WD[1].pal) && f.x < 125);
  assert.equal(deep.length, 0, 'no dirt-wall bleed far from the border');
});
