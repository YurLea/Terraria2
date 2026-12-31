'use strict';
/* =============================== GAME FLOW =============================== */
const Game = {
  autosave: 0, saving: false,
  async boot() {
    buildSprites();
    await Save.init();
    if (!Save.persistent) Menu.note = 'Storage is unavailable here: progress will not be kept.';
    await this.refreshLists();
    requestAnimationFrame(loop);
  },
  async refreshLists() {
    Menu.chars = (await Save.all('chars')).sort((a, b) => a.created - b.created);
    Menu.worlds = (await Save.all('worlds')).sort((a, b) => b.saved - a.saved);
  },
  async createChar(name, look) { await Save.put('chars', newCharacter(name, look)); await this.refreshLists(); },
  async deleteChar(c) { await Save.del('chars', c.id); await this.refreshLists(); },
  async deleteWorld(w) { await Save.del('worlds', w.id); await this.refreshLists(); },
  async createWorld(ch, opts) {
    Menu.back = []; Menu.screen = 'gen'; Menu.gen = { label: 'Preparing...', frac: 0 };
    await generateWorld(opts, (label, frac) => { Menu.gen.label = label; Menu.gen.frac = frac; });
    rebuildMap(); this.begin(ch, null);
    this.save(false);
  },
  enter(ch, rec) {
    Menu.back = []; Menu.screen = 'gen'; Menu.gen = { label: 'Loading ' + rec.name + '...', frac: 0.4 };
    setTimeout(() => { unpackWorld(rec); Menu.gen.frac = 0.7; setTimeout(() => { lightAll(); rebuildMap(); this.begin(ch, rec); }, 30); }, 30);
  },
  begin(ch, rec) {
    G.enemies = []; G.npcs = []; G.drops = []; G.projs = []; G.parts = []; G.texts = []; G.dlights = []; G.boss = null; G.bossT = 0; G.tick = 0;
    const p = G.player = new Player(ch);
    const b = World.bed;
    if (b && tileAt(b.x, b.y) === T.BED) p.setPos(b.x + 1, b.y + 2); else p.setPos(World.spawnX, World.spawnY);
    if (rec) for (const q of rec.npcs || []) { const n = new NPC(q.type, q.x, q.y, q.name); n.home = q.home; n.homeKey = q.homeKey; n.hp = q.hp || n.maxHp; G.npcs.push(n); }
    else G.npcs.push(new NPC('guide', p.x + 40, p.y));
    Town.timer = 0; Town.cool = {};
    Object.assign(UI, { invOpen: false, chest: null, dialog: null, shop: null, guide: false, held: null, msgs: [], pickups: [], mapMode: 1, craftCache: null });
    G.cam.x = p.cx - View.gw / 2; G.cam.y = p.cy - View.gh / 2; G.cam.lx = 0; G.cam.shake = 0;
    G.wasNight = isNight(); G.paused = false; G.state = 'game'; this.autosave = 0; acc = 0;
    UI.msg(rec ? 'Welcome back to ' + World.name + '.' : 'Welcome to ' + World.name + '! Press E for your inventory. Talk to the Guide (right-click) for advice.', '#ffe890');
  },
  async save(notify, stash) {
    if (this.saving || G.state !== 'game') return; this.saving = true;
    if (stash) UI.stashHeld(); // autosaves leave the item on the cursor alone
    const a = await Save.put('chars', G.player.sync()), b = await Save.put('worlds', packWorld());
    this.saving = false;
    if (notify) { Menu.note = a && b ? 'Game saved.' : 'Saved for this session only.'; UI.msg(Menu.note, '#80e080'); }
  },
  async quit() {
    await this.save(false, true);
    G.state = 'title'; G.paused = false; Menu.screen = 'main'; Menu.back = []; Menu.note = ''; G.boss = null;
    await this.refreshLists();
  }
};

/* =============================== UPDATE (fixed 60 Hz) =============================== */
function update() {
  G.tick++; G.dlights.length = 0;
  const p = G.player;
  if (++World.time >= CFG.DAY_TICKS) { World.time = 0; World.day++; UI.msg('A new day dawns.', '#ffe890'); }
  const night = isNight();
  if (night !== G.wasNight) {
    G.wasNight = night;
    if (night) {
      UI.msg('Night falls. The dead begin to stir...', '#b0a0ff');
      if (!World.flags.bossDefeated && p.maxHp >= 140 && Math.random() < 0.45) { G.bossT = 900; UI.msg('You feel something enormous watching you...', '#ff6080'); Snd.play('event'); }
    }
  }
  if (G.bossT > 0 && --G.bossT === 0 && isNight() && !p.dead) spawnBoss();
  p.update();
  for (const e of G.enemies) e.update();
  for (const e of G.npcs) e.update();
  for (const e of G.drops) e.update();
  for (const e of G.projs) e.update();
  if (G.tick % 30 === 0) { G.enemies = G.enemies.filter(e => !e.dead); G.npcs = G.npcs.filter(e => !e.dead); G.drops = G.drops.filter(e => !e.dead); G.projs = G.projs.filter(e => !e.dead); }
  updateParts();
  if (G.tick % 20 === 0) trySpawnEnemy();
  Town.update();
  if (G.tick % 3 === 0) updateLiquids();
  processLight(4);
  if (G.tick & 1) worldTick();
  UI.tick();
  // camera: smooth follow with look-ahead, clamped to the world
  const c = G.cam;
  c.lx = lerp(c.lx || 0, p.dir * 26 + p.vx * 9, 0.04);
  const tx = p.cx + c.lx - View.gw / 2, ty = p.cy - 10 - View.gh / 2;
  c.x += (tx - c.x) * 0.14; c.y += (ty - c.y) * 0.16;
  c.x = clamp(c.x, 0, Math.max(0, World.w * TS - View.gw)); c.y = clamp(c.y, 0, Math.max(0, World.h * TS - View.gh));
  if (c.shake > 0) c.shake *= 0.86;
  if (++Game.autosave >= CFG.AUTOSAVE_TICKS) { Game.autosave = 0; Game.save(false).then(() => UI.msg('Autosaved.', '#7a9a7a')); }
}

/* =============================== RENDER =============================== */
function render() {
  const s = View.scale, p = G.player, c = G.cam;
  let camx = c.x, camy = c.y;
  if (c.shake > 0.3) { camx += rnd(-1, 1) * c.shake; camy += rnd(-1, 1) * c.shake; }
  camx = Math.round(camx * s) / s; camy = Math.round(camy * s) / s;
  Sky.draw(camx, camy, World.base * TS - camy, World.biomeWeights((camx + View.gw / 2) / TS), dayFrac(), (World.base + 34) * TS - camy);
  ctx.setTransform(s, 0, 0, s, -Math.round(camx * s), -Math.round(camy * s));
  const x0 = Math.floor(camx / TS), y0 = Math.floor(camy / TS), x1 = Math.floor((camx + View.gw) / TS), y1 = Math.floor((camy + View.gh) / TS);
  drawChunks(x0, y0, x1, y1);
  drawTileOverlays(x0, y0, x1, y1);
  for (const e of G.npcs) if (!e.dead && onScreen(e.cx, e.cy, 60)) e.draw();
  for (const e of G.enemies) if (!e.dead && onScreen(e.cx, e.cy, 80)) e.draw();
  p.draw();
  for (const e of G.drops) if (!e.dead && onScreen(e.cx, e.cy, 20)) e.draw();
  drawLiquids(x0, y0, x1, y1);
  drawParts();
  drawLight(x0 - 1, y0 - 1, x1 + 1, y1 + 1);
  // projectiles ride on top of the darkness overlay: an arrow in flight must
  // stay visible in a pitch-black cave instead of being swallowed by it
  for (const e of G.projs) if (!e.dead) e.draw();
  UI.drawWorldOverlay();
  drawTexts();
  UI.draw();
  if (G.paused) Menu.drawPause();
  ctx.setTransform(View.ui, 0, 0, View.ui, 0, 0);
  ctx.drawImage(SPR.cursor, Math.round(Input.mx / View.ui), Math.round(Input.my / View.ui));
  if (Settings.showFps && !UI.debug) text(ctx, G.fps + ' FPS', View.uw / 2, 3, '#c8ffc8', 0.5);
}

/* =============================== MAIN LOOP =============================== */
let last = performance.now(), acc = 0, fpsT = 0, fpsN = 0;
G.fps = 60; G.frameMs = 16;
const STEP = 1000 / 60;
function frameKeys() { // UI-level keys, handled once per rendered frame
  const k = Input.up, p = G.player;
  if (k.Escape) {
    if (G.paused) { if (Menu.screen === 'pause') G.paused = false; }
    else if (UI.anyOpen()) { UI.closeAll(); Snd.play('close'); }
    else { G.paused = true; Menu.screen = 'pause'; Menu.back = []; Menu.note = ''; Snd.play('open'); }
  }
  if (G.paused) return;
  if ((k.KeyE || k.Tab) && !p.dead) UI.toggleInv();
  if (k.KeyM) { UI.mapMode = (UI.mapMode + 1) % 3; Snd.play('click'); }
  if (k.F3) UI.debug = !UI.debug;
  if (k.KeyN) { Settings.mute = !Settings.mute; Snd.volumes(); Settings.save(); UI.msg(Settings.mute ? 'Sound muted.' : 'Sound on.', '#c0c0c0'); }
}
function loop(now) {
  requestAnimationFrame(loop);
  let dt = now - last; last = now; if (dt > 250) dt = 250;
  G.frame++; G.frameMs = dt; fpsT += dt; fpsN++;
  if (fpsT >= 500) { G.fps = Math.round(fpsN * 1000 / fpsT); fpsT = 0; fpsN = 0; G.dbg.chunkRenders = 0; G.dbg.lightUpdates = 0; }
  if (G.state === 'game') {
    frameKeys();
    if (!G.paused) {
      acc += dt; let n = 0;
      while (acc >= STEP && n < 5) { update(); Input.endTick(); acc -= STEP; n++; }
      if (n === 5) acc = 0;
    } else { acc = 0; Input.endTick(); }
    render();
    const p = G.player, depth = p.cy / TS - World.surf0[clamp(Math.floor(p.cx / TS), 0, World.w - 1)];
    Music.mood = G.boss ? 'boss' : depth > 30 ? 'cave' : isNight() ? 'night' : 'day';
  } else { Menu.draw(); Input.endTick(); Music.mood = 'day'; }
  Music.tick();
  Input.endFrame();
}
// pause when the window loses focus or the tab is hidden
function autoPause() {
  Input.clear();
  if (G.state === 'game' && !G.paused) { G.paused = true; Menu.screen = 'pause'; Menu.back = []; Menu.note = ''; }
}
addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => { if (document.hidden) { autoPause(); Game.save(false, true); } });
Game.boot();
