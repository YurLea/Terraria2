const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Headless harness: the real game modules on a fake DOM whose canvases record
// nothing. Generation is deterministic, so gameplay rules can be asserted.
function mkCtx(cv) {
  return {
    canvas: cv, fillStyle: '', strokeStyle: '', font: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: false, lineWidth: 1, textAlign: '',
    fillRect() { }, strokeRect() { }, clearRect() { }, setTransform() { }, resetTransform() { },
    save() { }, restore() { }, translate() { }, rotate() { }, scale() { }, beginPath() { },
    moveTo() { }, lineTo() { }, arc() { }, closePath() { }, fill() { }, stroke() { }, clip() { },
    fillText() { }, measureText: () => ({ width: 8 }),
    createLinearGradient: () => ({ addColorStop() { } }), createPattern: () => null,
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() { }, getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() { }
  };
}
function mkCanvas(w, h) { const cv = { width: w, height: h }; cv._ctx = mkCtx(cv); return [cv, cv._ctx]; }

function boot(opts = {}) {
  const mainCv = { width: opts.w || 1280, height: opts.h || 720 };
  mainCv.addEventListener = () => { }; mainCv.style = {}; mainCv._ctx = mkCtx(mainCv);
  mainCv.getContext = () => mainCv._ctx;
  const context = vm.createContext({
    console, Math, Date, JSON, Promise, Object, Array, Error, Set, Map, Uint8Array, Uint8ClampedArray, Float32Array, Int32Array, isNaN, parseInt, parseFloat,
    setTimeout, clearTimeout,
    document: {
      getElementById: () => mainCv, addEventListener() { }, hidden: false, body: { style: {} },
      createElement: () => { const c = { width: 1, height: 1, style: {} }; c.addEventListener = () => { }; c.getContext = () => mkCtx(c); return c; }
    },
    localStorage: { getItem: () => null, setItem() { }, removeItem() { } },
    indexedDB: undefined, performance: { now: () => 0 },
    requestAnimationFrame: () => 0, addEventListener() { },
    innerWidth: opts.iw || 1280, innerHeight: opts.ih || 720, devicePixelRatio: opts.dpr || 1
  });
  context.window = context;
  for (const f of ['core.js', 'data.js', 'sprites.js', 'world.js', 'worldgen.js', 'entities.js', 'player.js', 'npc.js', 'ui.js', 'save.js', 'main.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/js', f), 'utf8'), context, { filename: f });
  }
  const run = s => vm.runInContext(s, context);
  return { run, mainCv, context };
}

// one generated world shared by the gameplay tests (generation is the slow part)
let GAME = null;
async function game() {
  if (GAME) return GAME;
  const h = boot();
  h.run('resize(); buildSprites();');
  await h.run(`generateWorld({ seed: 777, size: 'small' }, () => {})`);
  h.run(`Game.begin(newCharacter('Tester', randomLook()), null)`);
  for (let i = 0; i < 3; i++) h.run('update()');
  GAME = h;
  return h;
}

test('every item has an icon sprite, so drawing a shot arrow cannot break the frame', async () => {
  const { run } = await game();
  const missing = run(`JSON.stringify(Object.keys(ITEMS).filter(id => !SPR.icon[id]))`);
  assert.equal(missing, '[]', 'items without an icon would make drawImage throw and blank the frame');
});

test('trees fall only to an axe, blocks only to a pickaxe, walls only to a hammer', async () => {
  const { run } = await game();
  const res = JSON.parse(run(`(() => {
    const p = G.player;
    const mine = (def, x, y) => { p.mine = { x: -1, y: -1, wall: false, dmg: 0, hp: 1, t: 0 }; p.target = { x, y, mine: true, wall: false, place: false }; p.mineHit(def); return p.mine.dmg; };
    const ground = x => { for (let y = 2; y < World.h; y++) if (isBlock[tileAt(x, y)]) return y; return -1; };
    let tree = null;
    for (let x = 600; x < 1000 && !tree; x++) for (let y = 20; y < 140; y++) if (tileAt(x, y) === T.TREE) { tree = [x, y]; break; }
    const sx = 900, sy = ground(900);
    const out = {
      treePick: mine(ITEMS.wood_pickaxe, tree[0], tree[1]),
      treeAxe: mine(ITEMS.wood_axe, tree[0], tree[1]),
      stonePick: mine(ITEMS.wood_pickaxe, sx, sy),
      stoneAxe: mine(ITEMS.wood_axe, sx, sy),
      stoneHand: mine(null, sx, sy)
    };
    World.walls[(sy + 4) * World.w + sx] = 1;
    const wallMine = def => { p.mine = { x: -1, y: -1, wall: false, dmg: 0, hp: 1, t: 0 }; p.target = { x: sx, y: sy + 4, mine: true, wall: true, place: false }; p.mineHit(def); return p.mine.dmg; };
    out.wallPick = wallMine(ITEMS.wood_pickaxe);
    out.wallHammer = wallMine(ITEMS.wood_hammer);
    return JSON.stringify(out);
  })()`));
  assert.equal(res.treePick, 0, 'a pickaxe must not chop a tree');
  assert.ok(res.treeAxe > 0, 'an axe chops the tree');
  assert.ok(res.stonePick > 0, 'a pickaxe mines stone');
  assert.equal(res.stoneAxe, 0, 'an axe must not mine stone');
  assert.equal(res.stoneHand, 0, 'bare hands must not mine stone');
  assert.equal(res.wallPick, 0, 'a pickaxe must not remove a wall');
  assert.ok(res.wallHammer > 0, 'a hammer removes the wall');
});

test('a door needs only a floor under it and toggles between solid and passable', async () => {
  const { run } = await game();
  const res = JSON.parse(run(`(() => {
    const W = World.w, p = G.player;
    const ground = x => { for (let y = 2; y < World.h; y++) if (isBlock[tileAt(x, y)]) return y; return -1; };
    let gx = -1, gy = -1;
    for (let x = 620; x < 780; x++) {
      const g = ground(x);
      if (g > 4 && g === ground(x + 1)) { gx = x; gy = g; break; }
    }
    for (let k = 1; k <= 4; k++) World.tiles[(gy - k) * W + gx] = 0;   // open sky above: no ceiling
    const spot = findPlace(T.DOOR, gx, gy);
    if (!spot) return JSON.stringify({ spot: null });
    doPlace(T.DOOR, spot[0], spot[1]);
    const placed = [tileAt(spot[0], spot[1]), tileAt(spot[0], spot[1] + 1), tileAt(spot[0], spot[1] + 2)];
    const closedSolid = solidAt(spot[0], spot[1] + 1);
    toggleDoor(spot[0], spot[1] + 1);
    const opened = [tileAt(spot[0], spot[1]), solidAt(spot[0], spot[1] + 1)];
    toggleDoor(spot[0], spot[1] + 1);
    const reclosed = [tileAt(spot[0], spot[1] + 1), solidAt(spot[0], spot[1] + 1)];
    // removing the floor drops the door
    World.tiles[(spot[1] + 3) * W + spot[0]] = 0;
    checkSupport(spot[0], spot[1]);
    const fallen = tileAt(spot[0], spot[1]);
    return JSON.stringify({ spot, placed, closedSolid, opened, reclosed, fallen });
  })()`));
  assert.ok(res.spot, 'a door can be placed under open sky');
  assert.deepEqual(res.placed, [48, 48, 48], 'the door occupies three tiles');
  assert.equal(res.closedSolid, true, 'a closed door blocks movement');
  assert.deepEqual(res.opened, [49, false], 'an open door is passable');
  assert.deepEqual(res.reclosed, [48, true], 'it closes again');
  assert.equal(res.fallen, 0, 'without a floor the door breaks away');
});

test('shooting an arrow renders a full frame with the arrow in flight', async () => {
  const { run } = await game();
  run(`G.player.inv[0] = { id: 'wood_bow', n: 1 }; G.player.inv[1] = { id: 'flaming_arrow', n: 20 }; G.player.sel = 0; Input.lmb = true; Input.gl = true;`);
  for (let i = 0; i < 4; i++) run('update()');
  const projs = run('G.projs.length');
  assert.ok(projs > 0, 'the bow fires an arrow');
  const icon = run('(() => { const d = PROJ[G.projs[0].kind]; return d.icon ? (SPR.icon[d.icon] ? "ok" : "missing") : "no-icon"; })()');
  assert.equal(icon, 'ok', 'the flying projectile has a sprite to draw');
  assert.doesNotThrow(() => run('render()'), 'rendering an arrow in flight must not throw');
});

test('auto zoom keeps sprites small, close to the original game', async () => {
  const { run } = boot();
  const at = (iw, ih, dpr) => {
    run(`innerWidth = ${iw}; innerHeight = ${ih}; devicePixelRatio = ${dpr}; Settings.zoom = 0; resize(); View.scale`);
    return run('View.scale');
  };
  assert.equal(at(1280, 720, 1), 1, '720p: one art pixel per pixel');
  assert.equal(at(1920, 1080, 2), 2, 'retina 1080p: sprites stay the same physical size');
  assert.equal(at(1280, 1440, 1), 2, 'very tall window grows the scale so the view does not shrink');
  assert.equal(run('(innerWidth = 1280, innerHeight = 720, devicePixelRatio = 1, Settings.zoom = 3, resize(), View.scale)'), 3, 'manual zoom is respected');
});
