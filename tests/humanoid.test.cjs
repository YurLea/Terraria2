const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Headless harness for the humanoid renderer. Every fillRect is recorded with
// the transform that was active, so the tests can measure the real silhouette
// in raster pixels (the same 80x80 buffer the game blits to the screen).
function boot() {
  const rec = [];
  const mkCanvas = (w, h) => {
    const cv = { width: w, height: h, _rec: rec };
    cv.getContext = () => mkCtx(cv);
    cv._ctx = mkCtx(cv);
    return [cv, cv._ctx];
  };
  function mkCtx(cv) {
    let m = [1, 0, 0, 1, 0, 0];
    const stack = [];
    const mul = (a, b) => [
      a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
      a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
      a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]
    ];
    const ctx = {
      canvas: cv, fillStyle: '', strokeStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
      imageSmoothingEnabled: false, font: '', textAlign: '', textBaseline: '', lineWidth: 1, lineCap: 'butt',
      save() { stack.push(m.slice()); }, restore() { if (stack.length) m = stack.pop(); },
      translate(x, y) { m = mul(m, [1, 0, 0, 1, x, y]); },
      rotate(a) { m = mul(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); },
      scale(x, y) { m = mul(m, [x, 0, 0, y, 0, 0]); },
      setTransform(a, b, c, d, e, f) { m = [a, b, c, d, e, f]; },
      fillRect(x, y, w, h) { rec.push({ kind: 'rect', x, y, w, h, color: ctx.fillStyle, m: m.slice() }); },
      clearRect() { }, beginPath() { }, closePath() { }, moveTo() { }, lineTo() { }, arc() { }, rect() { },
      fill() { }, stroke() { }, clip() { }, fillText() { }, strokeText() { },
      drawImage(img, ...a) { rec.push({ kind: 'image', img, args: a, m: m.slice() }); },
      createLinearGradient: () => ({ addColorStop() { } }),
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() { },
      getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      measureText: () => ({ width: 0 })
    };
    return ctx;
  }
  const shadeFn = (h, f) => {
    const n = parseInt(String(h).slice(1), 16);
    const r = Math.min(255, ((n >> 16 & 255) * f) | 0), g = Math.min(255, ((n >> 8 & 255) * f) | 0), b = Math.min(255, ((n & 255) * f) | 0);
    return `rgb(${r},${g},${b})`;
  };
  const hash2 = (x, y, s) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 0x85EBCA77); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const context = vm.createContext({
    CFG: { DAY_TICKS: 86400, DAY_FRAC: 0.55, LIGHT_MAX: 32, SKY_DEPTH: 40 }, TS: 16,
    mkCanvas, hash2,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    snap: v => Math.round(v * 2) / 2,   // core.js snaps to the screen pixel grid (View.scale 2 here)
    shade: shadeFn,
    hex2rgb: h => { const n = parseInt(String(h).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; },
    mixHex: (a, b, t) => shadeFn(a, 1),   // only used for the eye highlight
    Font: { glyphs: new Proxy({}, { get: () => ({ w: 5, rows: ['#####', '#...#', '#...#', '#####'] }) }) },
    View: { gw: 480, gh: 300, scale: 2, ui: 2, uw: 700, uh: 400, dpr: 1 },
    G: { frame: 0, tick: 0, dbg: { chunkRenders: 0 } },
    rnd: a => a, rndi: a => a, pick: a => a[0],
    Input: { mx: 0, my: 0, lmb: false, ul: false, text: [] },
    Settings: { save() { }, volumes() { } }, Snd: { play() { } }
  });
  for (const file of ['data.js', 'sprites.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/js', file), 'utf8'), context);
  }
  const run = s => vm.runInContext(s, context);
  context.__g = mkCtx({ width: 0, height: 0 });   // scratch target for paintHumanoid
  return { run, rec, size: run('({ R: HUMAN_RASTER, OX: HUMAN_OX, OY: HUMAN_OY })') };
}

// union of every painted pixel, in buffer coordinates (0..HUMAN_RASTER)
function bounds(rec) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const put = (x, y) => { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; };
  for (const op of rec) {
    let corners;
    if (op.kind === 'rect') corners = [[op.x, op.y], [op.x + op.w, op.y], [op.x, op.y + op.h], [op.x + op.w, op.y + op.h]];
    else {
      const a = op.args;
      if (a.length >= 8) corners = [[a[4], a[5]], [a[4] + a[6], a[5]], [a[4], a[5] + a[7]], [a[4] + a[6], a[5] + a[7]]];
      else corners = [[a[0], a[1]], [a[0] + (op.img.width || 0), a[1]], [a[0], a[1] + (op.img.height || 0)], [a[0] + (op.img.width || 0), a[1] + (op.img.height || 0)]];
    }
    for (const [cx, cy] of corners) {
      const m = op.m;
      put(m[0] * cx + m[2] * cy + m[4], m[1] * cx + m[3] * cy + m[5]);
    }
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

const look = (extra) => Object.assign({
  skin: '#e8b890', hair: '#5a3418', hairStyle: 0, body: '#3f7fd0', legs: '#3a4a6a', shoes: '#4a3020'
}, extra || {});

test('humanoid is painted in the native buffer without clipping the head or feet', () => {
  const h = boot();
  const { R } = h.size;
  const variants = [
    ['plain', look(), {}],
    ['long hair', look({ hairStyle: 1 }), {}],
    ['spiky hair', look({ hairStyle: 2 }), {}],
    ['ponytail', look({ hairStyle: 4, beard: '#7a4a20' }), {}],
    ['cap', look({ hat: '#5a2c7a', hatKind: 'cap' }), {}],
    ['hood', look({ hat: '#4a3a8a', hatKind: 'hood' }), {}],
    ['wizard hat', look({ hat: '#3a2a8a', hatKind: 'wizard' }), {}],
    ['nurse cap', look({ hat: '#f4f4f8', hatKind: 'nurse' }), {}],
    ['helmet', look({ helmet: '#8a929e' }), {}],
    ['skeleton', { skeleton: true, body: '#ece6d8', legs: '#ece6d8' }, {}],
    ['zombie', look({ zombie: true, skin: '#7fae5a' }), { air: true }],
    ['short walker', look({ zombie: true }), { short: true, walk: 0.3 }]
  ];
  for (const [name, L, P] of variants) {
    h.rec.length = 0;
    h.run(`paintHumanoid(__g, HUMAN_OX, HUMAN_OY, 1, ${JSON.stringify(L)}, ${JSON.stringify(Object.assign({ walk: -1 }, P))})`);
    const b = bounds(h.rec);
    assert.ok(b.x0 >= 0 && b.y0 >= 0, `${name} is clipped at the buffer edge: ${JSON.stringify(b)}`);
    assert.ok(b.x1 <= R && b.y1 <= R, `${name} runs past the buffer: ${JSON.stringify(b)}`);
    assert.ok(b.h > 20, `${name} is only ${b.h}px tall`);
  }
});

test('the character is about two tiles tall and stands on the anchor', () => {
  const h = boot();
  const { OY } = h.size;
  h.rec.length = 0;
  h.run(`paintHumanoid(__g, HUMAN_OX, HUMAN_OY, 1, ${JSON.stringify(look())}, { walk: -1 })`);
  const b = bounds(h.rec);
  const top = b.y0 - OY, bottom = b.y1 - OY;   // relative to the feet
  assert.ok(top < -29 && top > -36, `head top at ${top}px, expected about -32`);
  assert.ok(bottom >= 0 && bottom <= 6, `feet at ${bottom}px, expected 0..6`);
});

test('short walkers are drawn smaller than full-size characters', () => {
  const h = boot();
  const { OY } = h.size;
  const height = (P) => {
    h.rec.length = 0;
    h.run(`paintHumanoid(__g, HUMAN_OX, HUMAN_OY, 1, ${JSON.stringify(look())}, ${JSON.stringify(Object.assign({ walk: -1 }, P))})`);
    return -(bounds(h.rec).y0 - OY);
  };
  const full = height({}), small = height({ short: true });
  assert.ok(small <= full - 4, `short walker ${small}px vs full ${full}px`);
  assert.ok(small > full * 0.75, `short walker ${small}px is too small next to ${full}px`);
});

test('a hit flash paints the whole silhouette white', () => {
  const h = boot();
  h.rec.length = 0;
  h.run(`paintHumanoid(__g, HUMAN_OX, HUMAN_OY, 1, ${JSON.stringify(look())}, { walk: -1, flash: 1 })`);
  const colors = new Set(h.rec.filter(o => o.kind === 'rect').map(o => o.color));
  assert.deepEqual([...colors], ['#ffffff']);
});

test('walking, jumping and swimming keep the arms inside the raster', () => {
  const h = boot();
  const { R } = h.size;
  for (const P of [{ walk: 0 }, { walk: 0.4 }, { walk: 0.8 }, { air: true, vy: -3 }, { air: true, vy: 3 },
    { swim: true, time: 11 }, { climb: true, time: 4 }, { atk: -1.2 }]) {
    h.rec.length = 0;
    h.run(`paintHumanoid(__g, HUMAN_OX, HUMAN_OY, 1, ${JSON.stringify(look())}, ${JSON.stringify(P)})`);
    const b = bounds(h.rec);
    assert.ok(b.x0 >= 0 && b.x1 <= R, `pose ${JSON.stringify(P)} escapes sideways: ${JSON.stringify(b)}`);
  }
});

test('scaled previews blit the buffer once at the requested size', () => {
  const h = boot();
  h.rec.length = 0;
  h.run(`drawHumanoid(__g, 10, 20, 1, ${JSON.stringify(look())}, { walk: -1, k: 2 })`);
  const img = h.rec.filter(o => o.kind === 'image');
  assert.equal(img.length, 1);
  const a = img[0].args;
  assert.equal(a[6], 160);   // dw
  assert.equal(a[7], 160);   // dh
});
