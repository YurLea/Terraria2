'use strict';
/* =============================== TOWN NPCS =============================== */
// cond(player) decides when an NPC is willing to move in; shop lists item ids (price = item value).
const NPCS = {
  guide: {
    title: 'Guide', names: ['Alder', 'Bram', 'Corin', 'Tobin', 'Wesley'], fights: true, weapon: 'wood_sword',
    look: { skin: '#e8b890', hair: '#6a4428', hairStyle: 0, shirt: '#b8a070', pants: '#4a5a7a', shoes: '#3a2a1a' },
    cond: () => true,
    lines: ['Chop trees, build a workbench, and the rest follows.', 'Caves are pitch black. Never go down without torches.', 'A proper house needs walls behind it, a door, a light, a table and a chair. Build one and people will move in.',
      'Smelt ore in a furnace, then hammer the bars into gear on an anvil.', 'Heart crystals hide deep underground. Break one and use it to grow tougher.', 'They say something enormous opens its eye at night once you are strong enough...',
      'Shift-click moves items quickly. Right-click splits a stack.', 'Plant an acorn on grass and a tree will grow in time.']
  },
  merchant: {
    title: 'Merchant', names: ['Odo', 'Pim', 'Garrick', 'Hale'], look: { skin: '#e8b890', hair: '#d0d0d8', beard: '#d0d0d8', hat: '#7a4a9a', hatKind: 'cap', shirt: '#8a3a3a', pants: '#3a3a4a', shoes: '#2a2a2a' },
    cond: p => p.coins >= 1500,
    shop: ['torch', 'arrow', 'rope', 'bottle', 'healing_potion', 'acorn', 'wood_bow', 'door', 'chest', 'glass', 'platform', 'copper_pickaxe', 'copper_axe'],
    lines: ['Coin for goods, goods for coin. Simple as that.', 'I walked a long way to get here. Buy something.', 'Shift-click an item in your pack and I will take it off your hands.', 'Arrows? Potions? I have just the thing.']
  },
  nurse: {
    title: 'Nurse', names: ['Ilsa', 'Mara', 'Wren', 'Tansy'], look: { skin: '#f6d4b4', hair: '#e8d070', hat: '#ffffff', hatKind: 'nurse', shirt: '#f0b8cc', pants: '#f0f0f4', shoes: '#d0d0d8' },
    cond: p => p.maxHp > 100,
    lines: ['Hold still. This will only sting a lot.', 'You look terrible. Professionally speaking.', 'Lava is not a bath. I keep having to say that.', 'Bandages are not free, you know.']
  },
  smith: {
    title: 'Smith', names: ['Dorn', 'Hilda', 'Brak', 'Una'], fights: true, weapon: 'iron_hammer',
    look: { skin: '#d09868', hair: '#2a1c14', hairStyle: 3, beard: '#2a1c14', shirt: '#5a4a3a', pants: '#3a3430', shoes: '#2a2a2a' },
    cond: () => !!World.flags.smelted,
    shop: ['copper_bar', 'iron_bar', 'coal', 'iron_arrow', 'anvil', 'stone_brick', 'iron_pickaxe', 'iron_sword', 'copper_helmet', 'copper_chestplate', 'copper_greaves'],
    lines: ['Good steel starts with a hot furnace.', 'Gold is soft, but it bites deep when shaped right.', 'Bring me bars, not excuses.', 'An anvil rings truer than any bell.']
  },
  mystic: {
    title: 'Mystic', names: ['Selene', 'Orin', 'Vesper', 'Lysa'], look: { skin: '#e8b890', hair: '#d8d8e0', hat: '#5a3a8a', hatKind: 'hood', shirt: '#6a4aa0', pants: '#3a2a5a', shoes: '#2a1c3a' },
    cond: () => !!World.flags.bossDefeated,
    shop: ['mana_potion', 'mana_crystal', 'spark_wand', 'lumite', 'gazer_lure', 'flaming_arrow', 'heart_crystal'],
    lines: ['The eye is closed, for now. Others are always opening.', 'Lumite sings if you listen closely.', 'Mana flows back to those who wait.', 'I saw you coming. Well, something did.']
  }
};
const NPC_ORDER = ['guide', 'merchant', 'nurse', 'smith', 'mystic'];
class NPC extends Entity {
  constructor(type, x, y, name) {
    super(x, y, 14, 40);
    this.type = type; this.d = NPCS[type]; this.name = name || pick(this.d.names);
    this.hp = this.maxHp = 250; this.def = 8; this.canStep = true; this.passDoors = true;
    this.home = null; this.homeKey = -1; this.timer = rndi(60, 200); this.want = 0; this.walk = -1; this.atkT = 0; this.swing = 0; this.say = ''; this.sayT = 0; this.away = 0; this.greetT = rndi(300, 900);
  }
  goHome() { if (!this.home) return; this.x = this.home.x * TS + 8 - this.w / 2; this.y = (this.home.y + 1) * TS - this.h; this.vx = this.vy = 0; this.away = 0; }
  update() {
    const p = G.player, d = this.d;
    if (this.flash > 0) this.flash--; if (this.inv > 0) this.inv--; if (this.atkT > 0) this.atkT--; if (this.swing > 0) this.swing--; if (this.sayT > 0) this.sayT--;
    if (G.tick % 60 === 0 && this.hp < this.maxHp) this.hp++;
    let foe = null, fd = 150;
    for (const e of G.enemies) { if (e.dead) continue; const dd = Math.hypot(e.cx - this.cx, e.cy - this.cy); if (dd < fd) { fd = dd; foe = e; } }
    let want = 0, run = false;
    const near = !p.dead && Math.abs(p.cx - this.cx) < 60 && Math.abs(p.cy - this.cy) < 40;
    if (UI.dialog === this) this.dir = sign(p.cx - this.cx) || this.dir;
    else if (foe) {
      if (d.fights) {
        this.dir = sign(foe.cx - this.cx) || this.dir; want = fd > 24 ? this.dir : 0;
        if (fd < 36 && this.atkT === 0) { this.atkT = 42; this.swing = 14; foe.hurt(rndi(10, 16), this.dir * 4, -2); Snd.play('swing'); }
      } else { want = -sign(foe.cx - this.cx) || 1; run = true; }
    } else {
      const hx = this.home ? this.home.x * TS + 8 : 0;
      if (isNight() && this.home) { // head home and stay in
        const dx = hx - this.cx; want = Math.abs(dx) > 10 ? sign(dx) : 0;
        if (Math.abs(dx) > 3 * TS || Math.abs((this.home.y + 1) * TS - this.y - this.h) > 3 * TS) this.away++; else this.away = 0;
        if (this.away > 900 && !onScreen(this.cx, this.cy, 30)) this.goHome();
      } else {
        if (--this.timer <= 0) {
          this.timer = rndi(90, 320); const r = Math.random(); this.want = r < 0.45 ? 0 : r < 0.72 ? -1 : 1;
          if (this.home && Math.abs(hx - this.cx) > 12 * TS) this.want = sign(hx - this.cx);
        }
        want = near ? 0 : this.want;
        if (near) this.dir = sign(p.cx - this.cx) || this.dir;
      }
      if (near && --this.greetT <= 0) { this.greetT = rndi(1200, 2400); this.speak(pick(['Hello there!', 'Nice day for digging.', 'Hey, ' + p.name + '!', 'Watch your step.', 'Need anything?'])); }
    }
    if (want && !(foe && d.fights)) this.dir = want;
    if (want && !foe && this.onGround) { // do not wander off ledges
      const ax = Math.floor((this.cx + want * 10) / TS), fy = Math.floor((this.y + this.h + 1) / TS);
      if (!solidAt(ax, fy) && !solidAt(ax, fy + 1) && !solidAt(ax, fy + 2) && tileAt(ax, fy) !== T.PLATFORM) { want = 0; this.want = -this.want; }
      if (liquidAt(ax, fy - 1)) { want = 0; this.want = -this.want; }
    }
    const sp = run ? 1.6 : 0.8; this.vx = clamp(this.vx + want * 0.15, -sp, sp); if (!want) this.vx *= 0.7;
    this.physics();
    if (this.onGround && this.hitWall && want) this.vy = -6.3;
    if (this.inLiq) this.vy -= 0.5;
    if (this.inLiq === 2 && G.tick % 30 === 0) this.hurt(30, 0, -2);
    this.walk = this.onGround && Math.abs(this.vx) > 0.2 ? ((this.walk < 0 ? 0 : this.walk) + Math.abs(this.vx) / 36) % 1 : -1;
    if (this.y > World.h * TS) this.hurt(9999, 0, 0);
  }
  speak(s) { this.say = s; this.sayT = 200; }
  hurt(dmg, kx, ky) {
    if (this.dead || this.inv > 0) return;
    const d = Math.max(1, Math.round(dmg - this.def * 0.5)); this.hp -= d; this.inv = 40; this.flash = 6; this.vx += kx; if (ky) this.vy = ky;
    floatText(this.cx, this.y - 4, d, '#ff9090'); burst(this.cx, this.cy, '#d03030', 6, 2);
    if (onScreen(this.cx, this.cy)) Snd.play('hurt');
    if (this.hp <= 0) {
      this.dead = true; UI.msg(this.name + ' the ' + this.d.title + ' was slain...', '#ff6060'); burst(this.cx, this.cy, '#d03030', 24, 3);
      Town.cool[this.type] = G.tick + 3600; if (UI.dialog === this) UI.closeDialog();
    }
  }
  draw() {
    const sw = this.swing > 0;
    drawHumanoid(ctx, this.cx, this.y + this.h + this.stepVis, this.dir, this.d.look, { world: true, walk: this.walk, air: !this.onGround, vy: this.vy, swim: this.inLiq, time: G.tick, arm: sw ? lerp(3.3, 0.5, 1 - this.swing / 14) : null, item: sw && this.d.weapon ? SPR.icon[this.d.weapon] : null, flash: this.flash > 0 });
    const m = mouseWorld(), hov = m.x > this.x - 4 && m.x < this.x + this.w + 4 && m.y > this.y - 4 && m.y < this.y + this.h + 4;
    if (this.sayT > 0) { // speech bubble
      const w = Font.width(this.say) + 8, bx = Math.round(this.cx - w / 2), by = Math.round(this.y - 22);
      ctx.globalAlpha = Math.min(1, this.sayT / 20);
      ctx.fillStyle = '#1a1420'; ctx.fillRect(bx - 1, by, w + 2, 13); ctx.fillRect(bx, by - 1, w, 15); ctx.fillStyle = '#f4f0e4'; ctx.fillRect(bx, by, w, 13);
      ctx.fillStyle = '#1a1420'; ctx.fillRect(Math.round(this.cx) - 2, by + 13, 5, 2); ctx.fillStyle = '#f4f0e4'; ctx.fillRect(Math.round(this.cx) - 1, by + 12, 3, 2);
      Font.draw(ctx, this.say, bx + 4, by + 2, '#3a3040'); ctx.globalAlpha = 1;
    } else if (hov) text(ctx, this.name + ' the ' + this.d.title, this.cx, this.y - 13, '#ffe890', 0.5);
  }
}

/* =============================== HOUSING =============================== */
// Flood-fills the room containing sx,sy. Valid when enclosed, 30..600 tiles, backed by player-made walls,
// and containing an entrance (door or platform), a light source, a table (or workbench) and a chair (or bed).
function validateHouse(sx, sy) {
  const W = World.w, res = { ok: false, why: '', key: -1, spot: null, count: 0 };
  if (!inb(sx, sy) || isSolidT[tileAt(sx, sy)]) { res.why = 'That spot is inside a wall.'; return res; }
  const seen = new Set([sy * W + sx]), q = [sy * W + sx], cells = [];
  let door = false, light = false, table = false, chair = false, missing = 0, key = 1e12;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i - x) / W, t = World.tiles[i];
    if (Math.abs(x - sx) > 44 || Math.abs(y - sy) > 30 || cells.length > 600) { res.why = 'This room is not enclosed (or is too big).'; return res; }
    cells.push(i); if (i < key) key = i;
    const w = World.walls[i]; if (!w || WD[w].natural) missing++;
    if (t === T.TORCH || t === T.FURNACE) light = true; else if (t === T.TABLE || t === T.WORKBENCH) table = true; else if (t === T.CHAIR || t === T.BED) chair = true;
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (!inb(nx, ny)) continue;
      const j = ny * W + nx, nt = World.tiles[j];
      if (nt === T.DOOR || nt === T.DOOR_OPEN || nt === T.PLATFORM) { door = true; continue; }
      if (isSolidT[nt] || seen.has(j)) continue;
      seen.add(j); q.push(j);
    }
  }
  res.count = cells.length; res.key = key;
  if (cells.length < 30) res.why = 'This room is too small.';
  else if (missing > 3) res.why = 'This room needs background walls (' + missing + ' gaps).';
  else if (!door) res.why = 'This room needs a door.';
  else if (!light) res.why = 'This room needs a light source.';
  else if (!table) res.why = 'This room needs a table.';
  else if (!chair) res.why = 'This room needs a chair.';
  else {
    let best = 1e9; // a floor cell to stand on, closest to the start
    for (const i of cells) { const x = i % W, y = (i - x) / W, b = tileAt(x, y + 1); if ((isSolidT[b] || b === T.PLATFORM) && !isSolidT[tileAt(x, y - 1)]) { const dd = Math.abs(x - sx) + Math.abs(y - sy) * 2; if (dd < best) { best = dd; res.spot = { x, y }; } } }
    if (res.spot) res.ok = true; else res.why = 'There is nowhere to stand in this room.';
  }
  return res;
}
const Town = {
  timer: 0, cool: {},
  alive(type) { return G.npcs.some(n => n.type === type && !n.dead); },
  update() {
    if (++this.timer < 240) return; this.timer = 0;
    const p = G.player; if (p.dead) return;
    for (const n of G.npcs) if (n.home && !validateHouse(n.home.x, n.home.y).ok) { n.home = null; n.homeKey = -1; UI.msg(n.name + ' the ' + n.d.title + ' no longer has a home.', '#ffb060'); }
    // who needs a house: homeless residents first, then newcomers whose condition is met
    let who = G.npcs.find(n => !n.home), newcomer = null;
    if (!who) for (const t of NPC_ORDER) if (!this.alive(t) && (this.cool[t] || 0) <= G.tick && NPCS[t].cond(p)) { newcomer = t; break; }
    if (!who && !newcomer) return;
    const ptx = Math.floor(p.cx / TS), pty = Math.floor(p.cy / TS), W = World.w;
    for (let y = Math.max(2, pty - 40); y < Math.min(World.h - 2, pty + 40); y++) for (let x = Math.max(2, ptx - 60); x < Math.min(W - 2, ptx + 60); x++) {
      const i = y * W + x; if (World.tiles[i] !== T.CHAIR || World.meta[i] !== 0) continue;
      const v = validateHouse(x, y); if (!v.ok || G.npcs.some(n => n.homeKey === v.key)) continue;
      if (who) { who.home = v.spot; who.homeKey = v.key; UI.msg(who.name + ' the ' + who.d.title + ' has moved in.', '#80e080'); }
      else {
        const n = new NPC(newcomer, 0, 0); n.home = v.spot; n.homeKey = v.key; n.goHome(); G.npcs.push(n);
        UI.msg(n.name + ' the ' + n.d.title + ' has arrived!', '#80e080'); Snd.play('event');
      }
      return;
    }
  }
};
