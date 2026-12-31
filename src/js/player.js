'use strict';
/* =============================== WORLD INTERACTION (break / place) =============================== */
function mouseWorld() { return { x: G.cam.x + Input.mx / View.scale, y: G.cam.y + Input.my / View.scale }; }
function torchSupported(x, y) { const b = tileAt(x, y + 1); return isBlock[tileAt(x - 1, y)] || isBlock[tileAt(x + 1, y)] || isSolidT[b] || b === T.PLATFORM || wallAt(x, y) > 0; }
// Break whatever depends on the cell x,y if it lost its support (plants, torches, furniture, trees, doors).
function checkSupport(x, y) {
  const t = tileAt(x, y); if (!t || !inb(x, y)) return;
  const d = TD[t];
  if (t === T.VINE) { const a = tileAt(x, y - 1); if (a !== T.VINE && !isBlock[a]) breakTile(x, y); }
  else if (d.plant || t === T.SAPLING) { if (!isBlock[tileAt(x, y + 1)]) breakTile(x, y); }
  else if (t === T.TREE || t === T.CACTUS) { const b = tileAt(x, y + 1); if (b !== t && !isBlock[b]) breakTile(x, y); }
  else if (t === T.TORCH) { if (!torchSupported(x, y)) breakTile(x, y); }
  else if (d.floor) { const [ox, oy] = furnOrigin(x, y); for (let dx = 0; dx < d.w; dx++) { const b = tileAt(ox + dx, oy + d.h); if (!(isSolidT[b] || b === T.PLATFORM)) { breakTile(x, y); return; } } }
  else if (d.door) { const [ox, oy] = furnOrigin(x, y); if (!doorFloor(ox, oy + 3)) breakTile(x, y); }
}
function breakTile(x, y, noDrop) {
  const t = tileAt(x, y); if (!t || !inb(x, y)) return;
  const d = TD[t], px = x * TS + 8, py = y * TS + 8;
  if (d.w > 1 || d.h > 1) { // multi-tile furniture: remove every part
    const [ox, oy] = furnOrigin(x, y);
    if (t === T.CHEST) {
      const key = ox + ',' + oy, c = World.chests.get(key);
      if (c) { for (const s of c) if (s) spawnDrop(s.id, s.n, (ox + 1) * TS, (oy + 1) * TS); World.chests.delete(key); }
      if (UI.chest === key) UI.chest = null;
    }
    if (t === T.BED && World.bed && World.bed.x === ox && World.bed.y === oy) World.bed = null;
    for (let dy = 0; dy < d.h; dy++) for (let dx = 0; dx < d.w; dx++) { tileDebris(ox + dx, oy + dy, t, 2); setTile(ox + dx, oy + dy, 0); }
    if (d.drop && !noDrop) spawnDrop(d.drop, 1, (ox + d.w / 2) * TS, (oy + d.h / 2) * TS);
    for (let dx = 0; dx < d.w; dx++) checkSupport(ox + dx, oy - 1);
    return;
  }
  if (t === T.TREE || t === T.CACTUS) { // fell everything above
    let yy = y, n = 0, top = false;
    while (tileAt(x, yy) === t) {
      const m = metaAt(x, yy); if (m & 16) top = true;
      tileDebris(x, yy, t, 3); if (t === T.TREE && (m & 28)) burst(x * TS + 8, yy * TS, '#3aa83c', m & 16 ? 26 : 8, 3);
      setTile(x, yy, 0); n++; yy--;
    }
    if (!noDrop) {
      if (t === T.TREE) { spawnDrop('wood', rndi(n, n * 2), px, py); if (top) spawnDrop('acorn', rndi(0, 2), px, py - 16); }
      else spawnDrop('fiber', n, px, py);
    }
    Snd.play('break'); return;
  }
  setTile(x, y, 0); tileDebris(x, y, t, 6);
  if (!noDrop) {
    if (t === T.TALLGRASS || t === T.VINE) { if (Math.random() < 0.25) spawnDrop('fiber', 1, px, py); }
    else if (d.drop) spawnDrop(d.drop, 1, px, py);
  }
  checkSupport(x, y - 1); checkSupport(x - 1, y); checkSupport(x + 1, y); checkSupport(x, y + 1);
}
function breakWall(x, y) {
  const w = wallAt(x, y); if (!w) return;
  setWall(x, y, 0); const d = WD[w];
  for (let i = 0; i < 5; i++) spawnPart(x * TS + rnd(2, 14), y * TS + rnd(2, 14), rnd(-1, 1), rnd(-1.5, 0.5), rndi(12, 24), d.pal[1], 2);
  if (d.drop) spawnDrop(d.drop, 1, x * TS + 8, y * TS + 8);
  checkSupport(x, y);
}
function doorFloor(x, y) { const t = tileAt(x, y); return t === T.PLATFORM || isSolidT[t] === 1; }
// Returns the origin [ox,oy] where `tile` would go if the cursor is on tx,ty, or null when the placement is invalid.
function findPlace(tile, tx, ty) {
  const d = TD[tile];
  const tryAt = (ox, oy) => {
    for (let dy = 0; dy < d.h; dy++) for (let dx = 0; dx < d.w; dx++) { if (!inb(ox + dx, oy + dy)) return false; const t = tileAt(ox + dx, oy + dy); if (t !== 0 && !TD[t].plant) return false; }
    if (d.solid) {
      const bx = { x: ox * TS, y: oy * TS, w: d.w * TS, h: d.h * TS }, hit = e => e.x < bx.x + bx.w && e.x + e.w > bx.x && e.y < bx.y + bx.h && e.y + e.h > bx.y;
      if (hit(G.player)) return false; for (const e of G.enemies) if (hit(e)) return false; for (const e of G.npcs) if (hit(e)) return false;
    }
    const any = (x, y) => { const t = tileAt(x, y); return t !== 0 && !TD[t].plant; };
    if (d.kind === 'block' || d.platform || d.climb) return any(ox - 1, oy) || any(ox + 1, oy) || any(ox, oy - 1) || any(ox, oy + 1) || wallAt(ox, oy) > 0;
    if (tile === T.TORCH) return torchSupported(ox, oy) && !liquidAt(ox, oy);
    if (d.door) return doorFloor(ox, oy + d.h);
    if (d.floor) { for (let dx = 0; dx < d.w; dx++) { const b = tileAt(ox + dx, oy + d.h); if (!(isSolidT[b] || b === T.PLATFORM)) return false; } return true; }
    return true;
  };
  // a door hangs in a doorway: it only needs solid ground under it, so it can
  // stand in rooms of any height (ceiling or not), like in the original game
  if (d.door) { for (let k = d.h; k >= 0; k--) if (tryAt(tx, ty - k)) return [tx, ty - k]; return null; }
  const ox = tx - ((d.w - 1) >> 1), oy = ty - (d.h - 1);
  return tryAt(ox, oy) ? [ox, oy] : null;
}
function doPlace(tile, ox, oy) {
  const d = TD[tile];
  for (let dy = 0; dy < d.h; dy++) for (let dx = 0; dx < d.w; dx++) setTile(ox + dx, oy + dy, tile, dx + dy * d.w);
  if (tile === T.CHEST) World.chests.set(ox + ',' + oy, new Array(40).fill(null));
}
function canPlaceWall(x, y) {
  if (!inb(x, y) || wallAt(x, y)) return false;
  return tileAt(x, y) !== 0 || wallAt(x - 1, y) || wallAt(x + 1, y) || wallAt(x, y - 1) || wallAt(x, y + 1) || isBlock[tileAt(x - 1, y)] || isBlock[tileAt(x + 1, y)] || isBlock[tileAt(x, y - 1)] || isBlock[tileAt(x, y + 1)];
}
function toggleDoor(x, y) {
  const t = tileAt(x, y), [ox, oy] = furnOrigin(x, y), to = t === T.DOOR ? T.DOOR_OPEN : T.DOOR;
  if (to === T.DOOR) {
    const bx = { x: ox * TS, y: oy * TS, w: TS, h: 3 * TS }, hit = e => e.x < bx.x + bx.w && e.x + e.w > bx.x && e.y < bx.y + bx.h && e.y + e.h > bx.y;
    if (hit(G.player) || G.enemies.some(hit) || G.npcs.some(hit)) { Snd.play('deny'); return; }
  }
  for (let k = 0; k < 3; k++) setTile(ox, oy + k, to, k);
  Snd.play('door');
}
// Slow ambient changes near the player: grass spreads, plants and vines grow, saplings become trees.
function worldTick() {
  const p = G.player, W = World.w;
  for (let n = 0; n < 30; n++) {
    const x = Math.floor(p.cx / TS) + rndi(-55, 55), y = Math.floor(p.cy / TS) + rndi(-38, 38);
    if (x < 2 || y < 2 || x >= W - 2 || y >= World.h - 2) continue;
    const i = y * W + x, t = World.tiles[i];
    if (t === T.DIRT) {
      const air = j => World.tiles[j] === 0 && !World.liq[j] && World.sky[j] > 12, gr = j => World.tiles[j] === T.GRASS;
      if ((air(i - W) || air(i + W) || air(i - 1) || air(i + 1)) && (gr(i - 1) || gr(i + 1) || gr(i - W) || gr(i + W) || gr(i - W - 1) || gr(i - W + 1) || gr(i + W - 1) || gr(i + W + 1))) setTile(x, y, T.GRASS);
    } else if (t === T.GRASS) {
      if (World.tiles[i - W] === 0 && !World.liq[i - W] && Math.random() < 0.03) setTile(x, y - 1, T.TALLGRASS, Math.random() < 0.8 ? rndi(0, 3) : rndi(4, 8));
      else if (World.tiles[i + W] === 0 && !World.liq[i + W] && Math.random() < 0.02) setTile(x, y + 1, T.VINE);
    } else if (t === T.SAPLING) {
      if (Math.random() < 0.05) { setTile(x, y, 0); if (!growTree(x, y + 1, Math.random, setTile)) setTile(x, y, T.SAPLING); else burst(x * TS + 8, y * TS, '#3aa83c', 12, 2); }
    } else if (t === T.VINE) {
      if (World.tiles[i + W] === 0 && !World.liq[i + W] && Math.random() < 0.04 && tileAt(x, y - 8) !== T.VINE) setTile(x, y + 1, T.VINE);
    }
  }
}

/* =============================== CHARACTER DATA =============================== */
const SWATCH = {
  skin: ['#f6d4b4', '#e8b890', '#d09868', '#a87048', '#7a4c30', '#55331f'],
  hair: ['#2a1c14', '#5a3a20', '#8a5a2c', '#c89a40', '#e8d070', '#b04020', '#d8d8e0', '#4060c0', '#c04890', '#38a060'],
  shirt: ['#c84848', '#e08838', '#e0c848', '#58a848', '#38a0a0', '#4868c8', '#8850c0', '#d070a8', '#e8e8e8', '#484858'],
  pants: ['#3a4a80', '#5a4030', '#404048', '#2c6048', '#804040', '#b0a080', '#6a5a8a', '#283040']
};
function randomLook() { return { skin: pick(SWATCH.skin), hair: pick(SWATCH.hair), hairStyle: rndi(0, 4), shirt: pick(SWATCH.shirt), pants: pick(SWATCH.pants), shoes: '#3a2a1a', eye: '#3a2a1a' }; }
function newCharacter(name, look) {
  const inv = new Array(50).fill(null);
  inv[0] = { id: 'wood_sword', n: 1 }; inv[1] = { id: 'wood_pickaxe', n: 1 }; inv[2] = { id: 'wood_axe', n: 1 }; inv[3] = { id: 'torch', n: 10 };
  return { id: 'c' + Date.now().toString(36) + ((Math.random() * 1e6) | 0).toString(36), name, look, inv, armor: [null, null, null], hp: 100, maxHp: 100, mana: 20, maxMana: 20, coins: 0, created: Date.now() };
}

/* =============================== PLAYER =============================== */
class Player extends Entity {
  constructor(ch) {
    super(0, 0, 14, 40);
    this.canStep = true; this.ch = ch; this.name = ch.name; this.look = ch.look; this.inv = ch.inv; this.armor = ch.armor;
    this.hp = ch.hp; this.maxHp = ch.maxHp; this.mana = ch.mana; this.maxMana = ch.maxMana; this.coins = ch.coins;
    this.sel = 0; this.useT = 0; this.useMax = 1; this.useDef = null; this.aim = null; this.melee = false; this.hitSet = new Set();
    this.mine = { x: -1, y: -1, wall: false, dmg: 0, hp: 1, t: 0 };
    this.coyote = 0; this.jumpBuf = 0; this.jumping = false; this.fallY = 0; this.regenT = 0; this.potionCd = 0; this.respawnT = 0;
    this.walk = -1; this.climb = false; this.stations = new Set(); this.placeCd = 0; this.target = null; this.warnT = -999; this.lookKey = '';
  }
  sync() { const c = this.ch; c.hp = Math.max(1, Math.round(this.hp)); c.maxHp = this.maxHp; c.mana = Math.round(this.mana); c.maxMana = this.maxMana; c.coins = this.coins; return c; }
  setPos(tx, ty) { this.x = tx * TS + 8 - this.w / 2; this.y = ty * TS - this.h; this.vx = this.vy = 0; this.fallY = this.y; }
  held() { return this.inv[this.sel]; }
  defense() { let d = 0; for (const a of this.armor) if (a) d += ITEMS[a.id].def; return d; }
  // ---- inventory ----
  count(id) { let n = 0; for (const s of this.inv) if (s && s.id === id) n += s.n; return n; }
  canFit(id) { const st = ITEMS[id].stack; for (const s of this.inv) if (!s || (s.id === id && s.n < st)) return true; return false; }
  give(id, n) { // returns what did not fit
    const st = ITEMS[id].stack;
    for (const s of this.inv) if (s && s.id === id && s.n < st) { const m = Math.min(n, st - s.n); s.n += m; n -= m; if (!n) return 0; }
    for (let i = 0; i < this.inv.length && n > 0; i++) if (!this.inv[i]) { const m = Math.min(n, st); this.inv[i] = { id, n: m }; n -= m; }
    return n;
  }
  take(id, n) { for (let i = this.inv.length - 1; i >= 0 && n > 0; i--) { const s = this.inv[i]; if (s && s.id === id) { const m = Math.min(n, s.n); s.n -= m; n -= m; if (!s.n) this.inv[i] = null; } } return n === 0; }
  // ---- damage / death ----
  hurt(dmg, srcX, cause, raw) {
    if (this.dead || (this.inv2 > 0 && !raw)) return;
    const d = Math.max(1, Math.round(raw ? dmg : dmg - this.defense() * 0.5));
    this.hp -= d; this.inv2 = 45; this.regenT = 0;
    if (cause !== 'fall') { this.vx = (sign(this.cx - srcX) || 1) * 3.2; this.vy = -3.6; }
    floatText(this.cx, this.y - 6, d, '#ff5050'); Snd.play('hurt'); shake(d >= 15 ? 6 : 3); burst(this.cx, this.cy, '#d03030', 8, 2);
    if (this.hp <= 0) this.die(cause);
  }
  die(cause) {
    this.dead = true; this.hp = 0; this.respawnT = 300; this.useT = 0; UI.closeAll();
    const lost = Math.floor(this.coins / 2); this.coins -= lost; if (lost) spawnCoins(lost, this.cx, this.cy);
    UI.msg(this.name + (cause === 'fall' ? ' fell to their doom.' : cause === 'lava' ? ' tried to swim in lava.' : ' was slain by ' + (/^[AEIOU]/.test(cause) ? 'an ' : /^The /.test(cause) ? '' : 'a ') + cause + '.'), '#ff6060');
    Snd.play('death'); burst(this.cx, this.cy, '#d03030', 30, 4); shake(8);
  }
  respawn() {
    const b = World.bed;
    if (b && tileAt(b.x, b.y) === T.BED) this.setPos(b.x + 1, b.y + 2); else this.setPos(World.spawnX, World.spawnY);
    this.hp = Math.max(50, Math.floor(this.maxHp / 2)); this.dead = false; this.inv2 = 150; this.mana = this.maxMana;
    G.cam.x = this.cx - View.gw / 2; G.cam.y = this.cy - View.gh / 2;
  }
  // ---- per-tick update ----
  update() {
    if (this.dead) { if (--this.respawnT <= 0) this.respawn(); return; }
    const k = Input.k, left = k.KeyA || k.ArrowLeft, right = k.KeyD || k.ArrowRight, up = k.KeyW || k.ArrowUp, down = k.KeyS || k.ArrowDown;
    const jumpHeld = k.Space || up, jumpPressed = Input.p.Space || Input.p.KeyW || Input.p.ArrowUp;
    for (let i = 0; i < 10; i++) if (Input.p['Digit' + ((i + 1) % 10)]) this.sel = i;
    if (Input.wheel && !UI.mouseOver && UI.mapMode !== 2) this.sel = (this.sel + sign(Input.wheel) + 10) % 10;
    // horizontal movement
    const maxSp = this.inLiq ? 1.5 : 2.7, acc = this.onGround ? 0.32 : 0.2;
    if (left && !right) { if (this.vx > -maxSp) this.vx = Math.max(this.vx - acc, -maxSp); if (!this.useT) this.dir = -1; }
    else if (right && !left) { if (this.vx < maxSp) this.vx = Math.min(this.vx + acc, maxSp); if (!this.useT) this.dir = 1; }
    else { this.vx *= this.onGround ? 0.72 : 0.93; if (Math.abs(this.vx) < 0.05) this.vx = 0; }
    if (Math.abs(this.vx) > maxSp) this.vx *= 0.94;
    // ropes and ladders
    const ct = TD[tileAt(Math.floor(this.cx / TS), Math.floor(this.cy / TS))], canClimb = ct && ct.climb;
    if (canClimb && (up || down) && !this.climb) this.climb = true;
    if (!canClimb) this.climb = false;
    if (this.climb) { this.vy = up ? -2.2 : down ? 2.2 : 0; this.vx *= 0.8; if (Input.p.Space) { this.climb = false; this.vy = -6.2; Snd.play('jump'); } }
    // jumping: coyote time + jump buffering + variable height
    if (this.onGround) this.coyote = 7; else if (this.coyote > 0) this.coyote--;
    if (jumpPressed) this.jumpBuf = 7; else if (this.jumpBuf > 0) this.jumpBuf--;
    if (this.inLiq) { if (jumpHeld) this.vy = Math.max(this.vy - 0.5, -2.8); }
    else if (!this.climb && this.jumpBuf > 0 && this.coyote > 0) { this.vy = -7.3; this.coyote = 0; this.jumpBuf = 0; this.jumping = true; Snd.play('jump'); }
    if (this.jumping && !jumpHeld && this.vy < -2.5) this.vy = -2.5;
    if (this.vy >= 0) this.jumping = false;
    this.dropThrough = down;
    const wasGround = this.onGround, fallFrom = this.fallY;
    this.grav = this.climb ? 0 : CFG.GRAVITY;
    this.physics();
    this.x = clamp(this.x, TS, (World.w - 1) * TS - this.w);
    if (!wasGround && this.onGround) {
      const dist = (this.y - fallFrom) / TS;
      if (dist > 22 && !this.inLiq) this.hurt(Math.round((dist - 22) * 7), this.cx, 'fall', true);
      if (this.landVy > 4) { Snd.play('land'); for (let i = 0; i < 5; i++) spawnPart(this.cx + rnd(-5, 5), this.y + this.h, rnd(-1, 1), rnd(-1, -0.2), 14, '#b8a890', 2, 0.1); }
    }
    if (this.onGround || this.inLiq || this.climb) this.fallY = this.y; else this.fallY = Math.min(this.fallY, this.y);
    this.walk = this.onGround && Math.abs(this.vx) > 0.3 ? ((this.walk < 0 ? 0 : this.walk) + Math.abs(this.vx) / 36) % 1 : -1;
    if (this.inLiq === 2 && G.tick % 20 === 0) this.hurt(25, this.cx, 'lava', true);
    if (this.y > World.h * TS + 100) this.die('fall');
    if (this.dead) return;
    // regeneration
    if (this.inv2 > 0) this.inv2--;
    if (this.potionCd > 0) this.potionCd--;
    this.regenT++;
    if (this.regenT > 360 && this.hp < this.maxHp && G.tick % (this.vx === 0 ? 18 : 36) === 0) this.hp++;
    if (this.mana < this.maxMana && G.tick % (this.useT ? 24 : 9) === 0) this.mana++;
    if (G.tick % 15 === 0) this.scanStations();
    this.handleUse();
    const it = this.held();
    if (it && it.id === 'torch') G.dlights.push({ x: (this.cx + this.dir * 6) / TS, y: (this.y + 8) / TS, r: 26 });
    if (G.tick - this.mine.t > 150) this.mine.dmg = 0;
  }
  scanStations() {
    this.stations.clear();
    const tx = Math.floor(this.cx / TS), ty = Math.floor(this.cy / TS);
    for (let y = ty - 4; y <= ty + 4; y++) for (let x = tx - 6; x <= tx + 6; x++) { const t = tileAt(x, y); if (t === WB || t === FU || t === AN) this.stations.add(t); }
  }
  // ---- item use ----
  startUse(def, melee, aim, quiet) {
    this.useT = this.useMax = (def && def.useTime) || 18; this.useDef = def; this.melee = melee; this.aim = aim; this.hitSet.clear();
    if (!quiet) Snd.play('swing');
  }
  computeTarget(def) {
    const m = mouseWorld(), cx = this.cx, cy = this.cy - 2, Rr = CFG.REACH * TS, dx = m.x - cx, dy = m.y - cy, d = Math.hypot(dx, dy) || 1;
    const tx = Math.floor(m.x / TS), ty = Math.floor(m.y / TS);
    this.target = null;
    if (d <= Rr + 6) {
      const t = tileAt(tx, ty), wallHit = !t && def && def.hammer && wallAt(tx, ty) > 0;
      this.target = { x: tx, y: ty, mine: t !== 0 || wallHit, wall: !!wallHit, place: true };
    } else { // out of reach: aim-assist picks the first tile along the line to the cursor
      for (let s = 10; s <= Rr; s += 3) {
        const px = Math.floor((cx + dx / d * s) / TS), py = Math.floor((cy + dy / d * s) / TS);
        if (tileAt(px, py) !== 0 && inb(px, py)) { this.target = { x: px, y: py, mine: true, wall: false, place: false }; break; }
      }
    }
  }
  handleUse() {
    const it = this.held(), def = it ? ITEMS[it.id] : null;
    if (this.useT > 0) { this.useT--; if (this.melee) this.meleeHits(); if (this.useT === 0) { this.useDef = null; this.aim = null; this.melee = false; } }
    if (this.placeCd > 0) this.placeCd--;
    this.computeTarget(def);
    if (UI.mouseOver || UI.held || UI.blocking()) return;
    const m = mouseWorld();
    if (Input.lmb && this.useT === 0) {
      this.dir = m.x >= this.cx ? 1 : -1;
      if (def && def.type === 'melee') this.startUse(def, true, null);
      else if (def && def.type === 'bow') this.shoot(def, m);
      else if (def && def.type === 'staff') this.cast(def, m);
      else if (def && def.type === 'use') { if (Input.gl) this.consume(it, def); }
      else { this.startUse(def && def.type === 'tool' ? def : null, !!(def && def.type === 'tool'), null); this.useDef = def && def.type === 'tool' ? def : null; this.mineHit(def); }
    }
    if (Input.gr && this.interact(m)) return;
    if (Input.rmb && this.placeCd === 0 && def && this.target && this.target.place && this.place(def)) this.placeCd = 6;
  }
  meleeHits() {
    const t = 1 - this.useT / this.useMax; if (t < 0.12 || t > 0.9) return;
    const def = this.useDef; if (!def || !def.dmg) return;
    const reach = def.reach || 22, bx = { x: this.dir > 0 ? this.cx - 4 : this.cx - reach - 6, y: this.y - reach * 0.55, w: reach + 10, h: this.h + reach * 0.8 };
    for (const e of G.enemies) {
      if (e.dead || this.hitSet.has(e) || !(e.x < bx.x + bx.w && e.x + e.w > bx.x && e.y < bx.y + bx.h && e.y + e.h > bx.y)) continue;
      const crit = Math.random() < 0.06; this.hitSet.add(e);
      e.hurt(Math.round(def.dmg * rnd(0.85, 1.15) * (crit ? 2 : 1)), this.dir * def.kb * 0.8, -def.kb * 0.45, crit);
      if (crit) shake(3);
    }
  }
  aimAngle(m, sy) { return Math.atan2((m.x - this.cx) * this.dir, m.y - sy); }
  shoot(def, m) {
    let slot = -1; for (let i = 0; i < this.inv.length; i++) { const s = this.inv[i]; if (s && ITEMS[s.id].type === 'ammo') { slot = i; break; } }
    if (slot < 0) { if (Input.gl) { Snd.play('deny'); UI.msg('You have no arrows.', '#c0c0c0'); } return; }
    const am = ITEMS[this.inv[slot].id], sx = this.cx, sy = this.y + 15, a = Math.atan2(m.y - sy, m.x - sx);
    G.projs.push(new Proj(am.proj, sx + Math.cos(a) * 8, sy + Math.sin(a) * 8, Math.cos(a) * def.speed, Math.sin(a) * def.speed, def.dmg + am.dmg, 2.5));
    if (--this.inv[slot].n <= 0) this.inv[slot] = null;
    this.startUse(def, false, this.aimAngle(m, sy), true); Snd.play('bow');
  }
  cast(def, m) {
    if (this.mana < def.mana) { if (Input.gl) { Snd.play('deny'); UI.msg('Not enough mana.', '#8fb4ff'); } return; }
    this.mana -= def.mana;
    const sx = this.cx, sy = this.y + 15, a = Math.atan2(m.y - sy, m.x - sx);
    G.projs.push(new Proj(def.proj, sx + Math.cos(a) * 12, sy + Math.sin(a) * 12, Math.cos(a) * def.speed, Math.sin(a) * def.speed, def.dmg, 3));
    this.startUse(def, false, this.aimAngle(m, sy), true); Snd.play('magic');
  }
  consume(it, def) {
    let ok = false;
    if (def.heal) {
      if (this.hp >= this.maxHp) return;
      if (def.potion && this.potionCd > 0) { Snd.play('deny'); UI.msg('Potion cooldown: ' + Math.ceil(this.potionCd / 60) + 's', '#c0c0c0'); return; }
      const h = Math.min(def.heal, this.maxHp - this.hp); this.hp += h; floatText(this.cx, this.y - 6, '+' + h, '#60e060'); if (def.potion) this.potionCd = 1200; Snd.play('heal'); ok = true;
    } else if (def.mana) { if (this.mana >= this.maxMana) return; this.mana = Math.min(this.maxMana, this.mana + def.mana); floatText(this.cx, this.y - 6, '+' + def.mana, '#6aa0ff'); Snd.play('heal'); ok = true; }
    else if (def.maxHp) { if (this.maxHp >= 200) { UI.msg('Your life is already at its peak.', '#c0c0c0'); return; } this.maxHp += def.maxHp; this.hp += def.maxHp; Snd.play('event'); burst(this.cx, this.cy, '#ff6080', 20, 3); ok = true; }
    else if (def.maxMana) { if (this.maxMana >= 200) { UI.msg('Your mana is already at its peak.', '#c0c0c0'); return; } this.maxMana += def.maxMana; this.mana += def.maxMana; Snd.play('event'); burst(this.cx, this.cy, '#6aa0ff', 20, 3); ok = true; }
    else if (def.summon) {
      if (!isNight()) { UI.msg('The lure only stirs at night.', '#c0c0c0'); Snd.play('deny'); return; }
      if (G.boss) return; ok = spawnBoss();
    }
    if (ok) { if (--it.n <= 0) this.inv[this.sel] = null; this.useT = this.useMax = 20; this.useDef = null; this.aim = 2.2; }
  }
  // Tools are class-locked like in the original game: wood only falls to an
  // axe, solid tiles only crack under a pickaxe, walls only under a hammer.
  needTool(kind) {
    if (G.tick - this.warnT <= 120) return false;
    this.warnT = G.tick;
    Snd.play('deny');
    UI.msg(kind === 'axe' ? 'Trees need an axe. Craft one from wood.' : kind === 'hammer' ? 'Walls come down with a hammer.' : 'Stone and soil need a pickaxe.', '#c0c0c0');
    return false;
  }
  mineHit(def) {
    const tg = this.target, mn = this.mine; if (!tg || !tg.mine) return;
    const x = tg.x, y = tg.y;
    if (mn.x !== x || mn.y !== y || mn.wall !== tg.wall) { mn.x = x; mn.y = y; mn.wall = tg.wall; mn.dmg = 0; }
    mn.t = G.tick;
    if (tg.wall) {
      if (!(def && def.hammer)) { mn.dmg = 0; this.needTool('hammer'); return; }
      mn.hp = 60; mn.dmg += def.hammer; Snd.play('wood');
      const wp = WD[wallAt(x, y)].pal[1]; for (let i = 0; i < 3; i++) spawnPart(x * TS + rnd(2, 14), y * TS + rnd(2, 14), rnd(-1, 1), rnd(-1.5, 0.5), 16, wp, 2);
      if (mn.dmg >= mn.hp) { breakWall(x, y); mn.dmg = 0; mn.x = -1; }
      return;
    }
    const t = tileAt(x, y), td = TD[t];
    // trees and cacti: axe only. every placed block: pickaxe only. plants,
    // torches and small props can still be pulled out by hand.
    const req = td.tool === 'axe' ? 'axe' : isBlock[t] ? 'pick' : null;
    const power = req === 'axe' ? ((def && def.axe) || 0) : req === 'pick' ? ((def && def.pick) || 0) : 1;
    mn.hp = td.hp;
    if (req && !power) { mn.dmg = 0; this.needTool(req); return; }
    if (td.tool === 'pick' && power < td.pick) {
      Snd.play('tink'); burst(x * TS + 8, y * TS + 8, '#fff0a0', 4, 1.5);
      if (G.tick - this.warnT > 200) { UI.msg(td.pick > 900 ? 'Bedrock cannot be broken.' : 'You need a stronger pickaxe to mine ' + td.name + '.', '#c0c0c0'); this.warnT = G.tick; }
      mn.dmg = 0; return;
    }
    mn.dmg += power; Snd.play(td.snd); tileDebris(x, y, t, 3);
    if (mn.dmg >= td.hp) { if (td.hp > 30) Snd.play('break'); breakTile(x, y); mn.dmg = 0; mn.x = -1; }
  }
  interact(m) {
    for (const n of G.npcs) if (m.x > n.x - 4 && m.x < n.x + n.w + 4 && m.y > n.y - 4 && m.y < n.y + n.h + 4 && Math.hypot(n.cx - this.cx, n.cy - this.cy) < 120) { UI.openDialog(n); return true; }
    const tg = this.target; if (!tg || !tg.place) return false;
    const t = tileAt(tg.x, tg.y);
    if (t === T.DOOR || t === T.DOOR_OPEN) { toggleDoor(tg.x, tg.y); return true; }
    if (t === T.CHEST) { const [ox, oy] = furnOrigin(tg.x, tg.y); UI.openChest(ox + ',' + oy); return true; }
    if (t === T.BED) { const [ox, oy] = furnOrigin(tg.x, tg.y); World.bed = { x: ox, y: oy }; UI.msg('Spawn point set!', '#a0e0ff'); Snd.play('event'); return true; }
    return false;
  }
  place(def) {
    const tg = this.target, it = this.held(); let done = false;
    if (def.type === 'block') { const o = findPlace(def.tile, tg.x, tg.y); if (o) { doPlace(def.tile, o[0], o[1]); done = true; } }
    else if (def.type === 'wall') { if (canPlaceWall(tg.x, tg.y)) { setWall(tg.x, tg.y, def.wall); done = true; } }
    else if (def.type === 'seed') { const t = tileAt(tg.x, tg.y), g = tileAt(tg.x, tg.y + 1); if ((t === 0 || TD[t].plant) && (g === T.GRASS || g === T.SNOW)) { setTile(tg.x, tg.y, T.SAPLING); done = true; } }
    if (done) { Snd.play('place'); if (--it.n <= 0) this.inv[this.sel] = null; if (!this.useT) { this.useT = this.useMax = 10; this.useDef = null; this.melee = false; this.aim = null; this.dir = tg.x * TS + 8 >= this.cx ? 1 : -1; } }
    return done;
  }
  // ---- drawing ----
  drawLook() {
    const a = this.armor, key = (a[0] ? a[0].id : '') + (a[1] ? a[1].id : '') + (a[2] ? a[2].id : '');
    if (key !== this.lookKey || !this.lookC) {
      this.lookKey = key;
      this.lookC = Object.assign({}, this.look, { helmet: a[0] ? MAT[ITEMS[a[0].id].mat][1] : null, body: a[1] ? MAT[ITEMS[a[1].id].mat][1] : null, legs: a[2] ? MAT[ITEMS[a[2].id].mat][1] : null });
    }
    return this.lookC;
  }
  draw() {
    if (this.dead || (this.inv2 > 0 && (G.tick >> 2) & 1)) return;
    const it = this.held(), def = it ? ITEMS[it.id] : null; let arm = null, icon = null;
    if (this.useT > 0) { arm = this.aim != null ? this.aim : lerp(3.5, 0.4, 1 - this.useT / this.useMax); if (this.useDef) icon = SPR.icon[this.useDef.id]; }
    else if (def && def.tile === T.TORCH) { arm = 1.15; icon = SPR.icon.torch; }
    drawHumanoid(ctx, this.cx, this.y + this.h + this.stepVis, this.dir, this.drawLook(), { world: true, walk: this.walk, air: !this.onGround && !this.climb, vy: this.vy, swim: this.inLiq, climb: this.climb, time: G.tick, arm, item: icon });
  }
}

/* =============================== CRAFTING =============================== */
function canCraft(r, p) {
  if (r.st && !p.stations.has(r.st)) return false;
  for (const [id, n] of r.in) if (p.count(id) < n) return false;
  return true;
}
function craftableList(p) { // craftable first, the rest greyed out
  const a = [], b = [];
  for (const r of RECIPES) (canCraft(r, p) ? a : b).push(r);
  return { list: a.concat(b), nCan: a.length };
}
