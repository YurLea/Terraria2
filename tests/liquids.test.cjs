const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function game() {
  const context = vm.createContext({
    CFG: { DAY_TICKS: 86400 }, TS: 16,
    mkCanvas: () => [{}, { fillRect() {} }],
    mulberry32: () => () => 0.5, hashStr: () => 123
  });
  for (const file of ['data.js', 'world.js', 'save.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/js', file), 'utf8'), context);
  }
  return vm.runInContext(`({ World, T, G, setTile, wakeLiquid, updateLiquids, initLiquids, packWorld, unpackWorld })`, context);
}
function basin(w = 12, h = 10) {
  const g = game(), { World: world, T } = g;
  world.init(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!x || x === w - 1 || y === h - 1) world.tiles[y * w + x] = T.STONE;
  }
  return g;
}
function put(g, x, y, value) {
  g.World.liq[y * g.World.w + x] = value;
  g.wakeLiquid(x, y);
}
function volume(g) { return g.World.liq.reduce((n, v) => n + (v & 15), 0); }
function run(g, count = 400) {
  for (let i = 0; i < count; i++) {
    g.G.tick++; g.updateLiquids();
    assert.ok(g.World.liq.every(v => (v & 15) <= 8 && v !== 16));
  }
}

test('water and lava conserve volume and settle in a closed basin', () => {
  for (const type of [0, 16]) {
    const g = basin();
    for (let y = 1; y < 7; y++) put(g, 5, y, 8 | type);
    run(g);
    assert.equal(volume(g), 48);
    assert.equal(g.World.liqActive.length, 0);
    const bottom = Array.from(g.World.liq.slice(97, 107), v => v & 15);
    assert.ok(Math.max(...bottom) - Math.min(...bottom) <= 1);
  }
});

test('one-unit film remains stable rather than evaporating', () => {
  const g = basin(); put(g, 5, 8, 1); run(g);
  assert.equal(volume(g), 1);
  assert.equal(g.World.liqActive.length, 0);
});

test('removing a basin floor wakes sleeping water and drains it', () => {
  const g = basin();
  for (let x = 1; x < 11; x++) g.setTile(x, 5, g.T.STONE);
  for (let x = 1; x < 11; x++) put(g, x, 4, 8);
  run(g); assert.equal(g.World.liqActive.length, 0);
  g.setTile(5, 5, g.T.AIR); run(g, 800);
  assert.equal(volume(g), 80);
  assert.ok(g.World.liq.slice(72).some(v => v > 0));
});

test('solid tiles contain liquid until reopened; it cannot leak through solids', () => {
  const g = basin(); put(g, 5, 4, 8); g.setTile(5, 4, g.T.STONE);
  run(g); assert.equal(g.World.liq[53], 8); assert.equal(volume(g), 8);
  g.setTile(5, 4, g.T.AIR); run(g);
  assert.equal(g.World.liq[53], 0); assert.equal(volume(g), 8);
});

test('water/lava contact creates obsidian at lava regardless of queue order', () => {
  for (const reverse of [false, true]) {
    const g = basin();
    put(g, 5, 8, 8); put(g, 6, 8, 24);
    if (reverse) g.World.liqActive.reverse();
    run(g, 1);
    assert.equal(g.World.tiles[102], g.T.OBSIDIAN);
    assert.equal(g.World.tiles[101], g.T.AIR);
    assert.equal(g.World.liq[102], 0);
  }
});

test('destination changes refresh lighting across chunk boundaries', () => {
  const g = basin(35, 20); put(g, 16, 15, 24);
  g.World.lightDirty.clear(); run(g, 1);
  assert.ok(g.World.lightDirty.has((1 << 12) | 1));
});

test('queue budget retains pending cells without losing fluid', () => {
  const g = basin(80, 80);
  for (let y = 1; y < 51; y++) for (let x = 1; x < 79; x++) put(g, x, y, 8);
  const before = volume(g); run(g, 30);
  assert.equal(volume(g), before);
  assert.equal(new Set(g.World.liqActive).size, g.World.liqActive.length);
  assert.equal(g.World.liqFlag.reduce((a, b) => a + b, 0), g.World.liqActive.length);
});

test('bulk-generated water above empty tiles starts falling after initialization', () => {
  const g = basin();
  g.World.liq[2 * 12 + 5] = 8;
  assert.equal(g.World.liqActive.length, 0);
  g.initLiquids(); g.initLiquids();
  assert.equal(g.World.liqActive.length, 1);
  run(g);
  assert.equal(g.World.liq[2 * 12 + 5], 0);
  assert.equal(volume(g), 8);
  assert.ok(g.World.liq.slice(8 * 12, 9 * 12).some(v => v > 0));
});

test('water re-wakes when the floor several tiles below it is mined out', () => {
  const g = basin(12, 12);
  for (let x = 1; x < 11; x++) g.setTile(x, 5, g.T.STONE);
  for (let x = 1; x < 11; x++) put(g, x, 4, 8);
  run(g); assert.equal(g.World.liqActive.length, 0);
  // A shaft is opened under one column while the pool above stays settled
  // (direct writes, as worldgen carving does), then the shaft floor is mined:
  // the mined tile is three rows below the water, outside the old ±1 wake.
  g.setTile(5, 7, g.T.STONE);
  g.World.tiles[5 * 12 + 5] = 0; g.World.tiles[6 * 12 + 5] = 0;
  run(g, 50);
  assert.equal(g.World.liq[4 * 12 + 5], 8);
  g.setTile(5, 7, g.T.AIR);
  run(g, 800);
  assert.equal(volume(g), 80);
  assert.equal(g.World.liqActive.length, 0);
  assert.ok(g.World.liq.slice(8 * 12).some(v => v > 0), 'water drained down the shaft');
});

test('water re-wakes when a neighbouring shaft floor is mined below a ledge', () => {
  const g = basin(12, 12);
  for (let x = 1; x < 11; x++) g.setTile(x, 5, g.T.STONE);
  for (let x = 1; x < 11; x++) put(g, x, 4, 8);
  run(g); assert.equal(g.World.liqActive.length, 0);
  g.setTile(6, 7, g.T.STONE);
  for (const [x, y] of [[5, 5], [5, 6], [6, 5], [6, 6]]) g.World.tiles[y * 12 + x] = 0;
  g.setTile(6, 7, g.T.AIR);
  run(g, 800);
  assert.equal(volume(g), 80);
  assert.equal(g.World.liqActive.length, 0);
  assert.ok(g.World.liq.slice(8 * 12).some(v => v > 0), 'water drained down the shaft');
});

test('loading a save reactivates suspended water without mining a nearby block', () => {
  const g = basin();
  g.World.liq[2 * 12 + 5] = 8;
  const saved = g.packWorld();
  g.unpackWorld(saved);
  assert.ok(g.World.liqActive.length > 0);
  run(g);
  assert.equal(g.World.liq[2 * 12 + 5], 0);
  assert.equal(volume(g), 8);
  assert.equal(g.World.liqActive.length, 0);
});
