'use strict';
/* =============================== PHYSICS =============================== */
// AABB vs tile grid. Movement is split into sub-steps of at most 7px so nothing tunnels through tiles.
function tileSolidFor(e, tx, ty) { const t = tileAt(tx, ty); if (!isSolidT[t]) return false; return !(e.passDoors && t === T.DOOR); }
function boxFree(e, x, y, w, h) {
  const x0 = Math.floor(x / TS), x1 = Math.floor((x + w - 0.001) / TS), y0 = Math.floor(y / TS), y1 = Math.floor((y + h - 0.001) / TS);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tileSolidFor(e, tx, ty)) return false;
  return true;
}
function moveEntity(e) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(e.vx), Math.abs(e.vy)) / 7)), sx = e.vx / n, sy = e.vy / n;
  const wasGround = e.onGround;
  e.hitWall = false; e.onGround = false; e.hitCeil = false;
  for (let s = 0; s < n; s++) {
    if (sx !== 0) {
      const nx = e.x + sx;
      if (boxFree(e, nx, e.y, e.w, e.h)) e.x = nx;
      else {
        let stepped = false;
        if (e.canStep && (wasGround || e.onGround) && e.vy >= 0) { // auto-step up a one-tile ledge
          const stepY = Math.floor((e.y + e.h - 0.001) / TS) * TS - e.h;
          if (boxFree(e, nx, stepY, e.w, e.h) && boxFree(e, e.x, stepY, e.w, e.h)) { e.stepVis = (e.stepVis || 0) + (e.y - stepY); e.y = stepY; e.x = nx; stepped = true; }
        }
        if (!stepped) {
          if (sx > 0) e.x = Math.max(e.x, Math.floor((nx + e.w - 0.001) / TS) * TS - e.w); else e.x = Math.min(e.x, (Math.floor(nx / TS) + 1) * TS);
          e.vx = 0; e.hitWall = true;
        }
      }
    }
    if (sy !== 0) {
      const ny = e.y + sy;
      if (sy > 0) {
        const feet0 = e.y + e.h, row = Math.floor((ny + e.h - 0.001) / TS);
        if (!boxFree(e, e.x, ny, e.w, e.h)) { e.y = row * TS - e.h; e.landVy = e.vy; e.vy = 0; e.onGround = true; }
        else {
          let plat = false;
          if (!e.dropThrough && feet0 <= row * TS + 0.01) { // one-way platforms: only when the feet were above the top
            const x0 = Math.floor(e.x / TS), x1 = Math.floor((e.x + e.w - 0.001) / TS);
            for (let tx = x0; tx <= x1; tx++) if (tileAt(tx, row) === T.PLATFORM) { plat = true; break; }
          }
          if (plat) { e.y = row * TS - e.h; e.landVy = e.vy; e.vy = 0; e.onGround = true; } else e.y = ny;
        }
      } else if (boxFree(e, e.x, ny, e.w, e.h)) e.y = ny;
      else { e.y = (Math.floor(ny / TS) + 1) * TS; e.vy = 0; e.hitCeil = true; }
    }
    if (e.vx === 0 && e.vy === 0) break;
  }
}

/* =============================== ENTITY BASE =============================== */
class Entity {
  constructor(x, y, w, h) {
    this.x = x; this.y = y; this.w = w; this.h = h; this.vx = 0; this.vy = 0; this.dir = 1;
    this.onGround = false; this.hitWall = false; this.hitCeil = false; this.hp = 1; this.maxHp = 1; this.def = 0;
    this.dead = false; this.inv = 0; this.flash = 0; this.grav = CFG.GRAVITY; this.canStep = false; this.inLiq = 0; this.stepVis = 0;
  }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
  overlaps(o) { return this.x < o.x + o.w && this.x + this.w > o.x && this.y < o.y + o.h && this.y + this.h > o.y; }
  // gravity, liquid drag, tile collision, world bounds
  physics() {
    const l = liquidAt(Math.floor(this.cx / TS), Math.floor(this.cy / TS)), was = this.inLiq;
    const liquidTop = (Math.floor(this.cy / TS) + 1) * TS - (l & 15) * 2;
    this.inLiq = (l & 15) && this.cy >= liquidTop ? ((l & 16) ? 2 : 1) : 0;
    if (this.inLiq && !was && Math.abs(this.vy) > 2.5 && onScreen(this.cx, this.cy, 40)) { Snd.play('splash'); burst(this.cx, this.y + this.h, this.inLiq === 2 ? '#ffb040' : '#9ac4ff', 8, 2.2); }
    if (this.grav) { this.vy += this.inLiq ? this.grav * 0.35 : this.grav; const mf = this.inLiq ? 3 : CFG.MAX_FALL; if (this.vy > mf) this.vy = Math.max(mf, this.vy - 1); }
    if (this.inLiq) this.vx *= 0.9;
    moveEntity(this);
    if (this.y < -400) { this.y = -400; this.vy = 0; }
    if (this.stepVis > 0) this.stepVis = Math.max(0, this.stepVis - 2.5);
  }
}
function onScreen(x, y, m = 0) { return x > G.cam.x - m && x < G.cam.x + View.gw + m && y > G.cam.y - m && y < G.cam.y + View.gh + m; }

/* =============================== PARTICLES + FLOATING TEXT =============================== */
function spawnPart(x, y, vx, vy, life, color, size = 2, grav = 0.25) {
  if (G.parts.length >= CFG.MAX_PARTICLES) G.parts.shift();
  G.parts.push({ x, y, vx, vy, life, max: life, color, size, grav });
}
function burst(x, y, color, n, speed = 2, grav = 0.25) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = Math.random() * speed; spawnPart(x, y, Math.cos(a) * s, Math.sin(a) * s - speed * 0.3, rndi(14, 30), color, Math.random() < 0.3 ? 3 : 2, grav); }
}
function tileDebris(tx, ty, t, n) {
  const d = TD[t]; if (!d) return;
  const cols = d.grass ? [d.grass[1], d.pal[1], d.pal[0]] : d.pal ? [d.pal[0], d.pal[1], d.pal[2]] : [d.map, shade(d.map, 0.7)];
  for (let i = 0; i < n; i++) spawnPart(tx * TS + rnd(2, 14), ty * TS + rnd(2, 14), rnd(-1.4, 1.4), rnd(-2.2, 0.4), rndi(14, 28), pick(cols), Math.random() < 0.35 ? 3 : 2);
}
function updateParts() {
  const a = G.parts;
  for (let i = a.length - 1; i >= 0; i--) {
    const p = a[i]; p.vy += p.grav; p.x += p.vx; p.y += p.vy; p.vx *= 0.98;
    if (--p.life <= 0 || (p.grav > 0 && solidAt(Math.floor(p.x / TS), Math.floor(p.y / TS)))) a.splice(i, 1);
  }
  const t = G.texts;
  for (let i = t.length - 1; i >= 0; i--) { const p = t[i]; p.y += p.vy; p.vy *= 0.94; if (--p.life <= 0) t.splice(i, 1); }
}
function drawParts() {
  for (const p of G.parts) { ctx.globalAlpha = Math.min(1, p.life / p.max * 2); ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size); }
  ctx.globalAlpha = 1;
}
function floatText(x, y, str, color = '#ffffff', big = false) {
  if (G.texts.length > 40) G.texts.shift();
  G.texts.push({ x: x + rnd(-6, 6), y, vy: -1.6, life: big ? 70 : 50, str: String(str), color, big });
}
function drawTexts() {
  for (const p of G.texts) { ctx.globalAlpha = Math.min(1, p.life / 20); text(ctx, p.str, p.x, p.y, p.color, 0.5, 1); }
  ctx.globalAlpha = 1;
}
const _white = new WeakMap();
function whiteOf(c) { // white silhouette of a sprite, used for hit flashes
  let w = _white.get(c);
  if (!w) { const [cv2, g] = mkCanvas(c.width, c.height); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); w = cv2; _white.set(c, w); }
  return w;
}
function shake(a) { G.cam.shake = Math.max(G.cam.shake, a); }

/* =============================== ITEM DROPS =============================== */
// id '$' is money (n = value in copper), it goes straight to the purse instead of the inventory.
class Drop extends Entity {
  constructor(id, n, x, y) {
    super(x - 5, y - 5, 10, 10);
    this.id = id; this.n = n; this.delay = 30; this.life = 60 * 300; this.vx = rnd(-1.2, 1.2); this.vy = rnd(-2.5, -1); this.bob = Math.random() * 6.28;
  }
  update() {
    const p = G.player;
    if (--this.life <= 0) { this.dead = true; return; }
    if (this.delay > 0) this.delay--;
    let pulled = false;
    if (!p.dead && this.delay === 0) {
      const dx = p.cx - this.cx, dy = p.cy - this.cy, d = Math.hypot(dx, dy);
      if (d < 44) {
        if (this.id === '$' || p.canFit(this.id)) {
          pulled = true;
          if (d < 12) {
            if (this.id === '$') { p.coins += this.n; UI.pickup('$', this.n); Snd.play('coin'); this.dead = true; }
            else { const left = p.give(this.id, this.n); if (left < this.n) { UI.pickup(this.id, this.n - left); Snd.play('pickup'); } this.n = left; if (!left) this.dead = true; }
            return;
          }
          this.vx = lerp(this.vx, dx / d * 5, 0.25); this.vy = lerp(this.vy, dy / d * 5, 0.25); this.x += this.vx; this.y += this.vy;
        }
      }
    }
    if (!pulled) { this.physics(); if (this.onGround) this.vx *= 0.8; if (this.inLiq === 2 && this.id !== 'obsidian') { this.dead = true; burst(this.cx, this.cy, '#ffb040', 5, 1.5); } }
  }
  draw() {
    const ic = this.id === '$' ? SPR.coin[this.n >= 10000 ? 2 : this.n >= 100 ? 1 : 0] : SPR.icon[this.id]; if (!ic) return;
    const b = Math.round(Math.sin(G.tick * 0.08 + this.bob) * 1.5);
    ctx.drawImage(ic, snap(this.cx - ic.width / 2), snap(this.y + this.h - ic.height + 2) + b);
  }
}
function spawnDrop(id, n, x, y) {
  if (n <= 0) return;
  for (const d of G.drops) if (d.id === id && id !== '$' && !d.dead && Math.abs(d.cx - x) < 20 && Math.abs(d.cy - y) < 20 && d.n + n <= ITEMS[id].stack) { d.n += n; return d; }
  if (G.drops.length >= CFG.MAX_DROPS) G.drops.shift();
  const d = new Drop(id, n, x, y); G.drops.push(d); return d;
}
function spawnCoins(amount, x, y) {
  const g = Math.floor(amount / 10000) * 10000, s = Math.floor((amount - g) / 100) * 100, c = amount - g - s;
  for (const v of [g, s, c]) if (v > 0) { if (G.drops.length >= CFG.MAX_DROPS) G.drops.shift(); G.drops.push(new Drop('$', v, x, y)); }
}

/* =============================== PROJECTILES =============================== */
const PROJ = {
  arrow: { grav: 0.12, icon: 'arrow', drop: 'arrow' },
  iron_arrow: { grav: 0.11, icon: 'iron_arrow', drop: 'iron_arrow' },
  fire_arrow: { grav: 0.12, icon: 'flaming_arrow', light: 13, trail: '#ff9a30' },
  spark: { grav: 0.07, color: '#ffb040', light: 12, life: 70, trail: '#ff7a20', magic: true },
  ember: { grav: 0, color: '#5af0d0', light: 14, life: 80, pierce: 2, trail: '#b0fff0', magic: true },
  gaze: { grav: 0, color: '#ff5078', light: 15, life: 90, pierce: 3, trail: '#ff9ab0', magic: true },
  bone: { grav: 0.16, icon: 'bone', spin: true, enemy: true, life: 200 },
  ebolt: { grav: 0, color: '#ff3040', light: 12, life: 200, enemy: true, noclip: true, trail: '#a01020', magic: true }
};
class Proj {
  constructor(kind, x, y, vx, vy, dmg, kb = 2) {
    const d = PROJ[kind]; this.kind = kind; this.d = d; this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.dmg = dmg; this.kb = kb;
    this.life = d.life || 300; this.pierce = d.pierce || 0; this.hit = new Set(); this.dead = false; this.rot = 0;
  }
  update() {
    const d = this.d;
    if (--this.life <= 0) { this.dead = true; return; }
    this.vy += d.grav;
    const n = Math.max(1, Math.ceil(Math.hypot(this.vx, this.vy) / 6));
    for (let s = 0; s < n && !this.dead; s++) {
      this.x += this.vx / n; this.y += this.vy / n;
      if (!d.noclip && solidAt(Math.floor(this.x / TS), Math.floor(this.y / TS))) { this.hitTile(); return; }
      if (d.enemy) {
        const p = G.player;
        if (!p.dead && this.x > p.x - 2 && this.x < p.x + p.w + 2 && this.y > p.y - 2 && this.y < p.y + p.h + 2) { p.hurt(this.dmg, this.x - this.vx, 'a projectile'); this.fx(); this.dead = true; }
        for (const q of G.npcs) if (this.x > q.x && this.x < q.x + q.w && this.y > q.y && this.y < q.y + q.h) { q.hurt(this.dmg, sign(this.vx) * 2, -1); this.fx(); this.dead = true; break; }
      } else {
        for (const e of G.enemies) {
          if (e.dead || this.hit.has(e) || this.x < e.x - 3 || this.x > e.x + e.w + 3 || this.y < e.y - 3 || this.y > e.y + e.h + 3) continue;
          const crit = Math.random() < 0.05;
          e.hurt(Math.round(this.dmg * rnd(0.85, 1.15) * (crit ? 2 : 1)), sign(this.vx) * this.kb, -this.kb * 0.4, crit);
          this.hit.add(e); this.fx();
          if (--this.pierce < 0) { this.dead = true; break; }
        }
      }
    }
    if (d.spin) this.rot += 0.3; else this.rot = Math.atan2(this.vy, this.vx);
    if (d.trail && G.tick % 2 === 0) spawnPart(this.x + rnd(-1, 1), this.y + rnd(-1, 1), rnd(-0.3, 0.3), rnd(-0.3, 0.3), 14, d.trail, 2, d.magic ? 0 : -0.02);
    if (d.light) G.dlights.push({ x: this.x / TS, y: this.y / TS, r: d.light });
  }
  fx() { burst(this.x, this.y, this.d.color || '#d8c8a8', 5, 1.5); }
  hitTile() {
    this.dead = true; this.fx();
    if (this.d.magic) Snd.play('tink'); else Snd.play('wood');
    if (this.d.drop && Math.random() < 0.5) spawnDrop(this.d.drop, 1, this.x - this.vx, this.y - this.vy);
  }
  draw() {
    const d = this.d, x = Math.round(this.x), y = Math.round(this.y);
    const ic = d.icon ? SPR.icon[d.icon] : null;
    if (ic) { ctx.save(); ctx.translate(x, y); ctx.rotate(this.rot + Math.PI / 4); ctx.drawImage(ic, -11, -5); ctx.restore(); }
    else if (d.color) {
      ctx.globalAlpha = 0.35; ctx.fillStyle = d.color; ctx.fillRect(x - 4, y - 3, 8, 6); ctx.fillRect(x - 3, y - 4, 6, 8);
      ctx.globalAlpha = 1; ctx.fillRect(x - 2, y - 2, 4, 4); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
}

/* =============================== ENEMIES =============================== */
const Z_LOOK = { skin: '#6f9a5c', hair: '#3a3a2a', hairStyle: 0, shirt: '#6a5a4a', pants: '#3a4660', eye: '#c02020', zombie: true };
// loot rows: [item, chance, min, max]; coins: [min,max] in copper
const ENEMIES = {
  slime: { name: 'Green Slime', hp: 16, dmg: 7, w: 14, h: 10, ai: 'slime', col: '#58c048', coins: [4, 12], loot: [['gel', 1, 1, 2]] },
  blue_slime: { name: 'Blue Slime', hp: 28, dmg: 10, w: 14, h: 10, ai: 'slime', col: '#4a7cf0', coins: [8, 22], loot: [['gel', 1, 1, 3]] },
  ice_slime: { name: 'Ice Slime', hp: 32, dmg: 11, w: 14, h: 10, ai: 'slime', col: '#9fe0f8', coins: [8, 22], loot: [['gel', 1, 1, 3], ['ice', 0.3, 1, 3]] },
  sand_slime: { name: 'Sand Slime', hp: 30, dmg: 12, w: 14, h: 10, ai: 'slime', col: '#e2c46e', coins: [8, 22], loot: [['gel', 1, 1, 3], ['sand', 0.3, 1, 3]] },
  lava_slime: { name: 'Lava Slime', hp: 55, dmg: 20, w: 14, h: 10, ai: 'slime', col: '#f07a28', lavaProof: true, light: 13, coins: [30, 70], loot: [['gel', 1, 2, 4], ['obsidian', 0.3, 1, 2]] },
  zombie: { name: 'Zombie', hp: 45, dmg: 14, def: 3, w: 12, h: 28, ai: 'walker', speed: 0.95, night: true, look: Z_LOOK, coins: [25, 70], loot: [['fiber', 0.4, 1, 3], ['mushroom', 0.15, 1, 1], ['iron_ore', 0.1, 1, 3]] },
  frost_zombie: { name: 'Frozen Zombie', hp: 55, dmg: 16, def: 4, w: 12, h: 28, ai: 'walker', speed: 0.85, night: true, look: Object.assign({}, Z_LOOK, { skin: '#8fb8d0', hat: '#d8e8f4', hatKind: 'hood', shirt: '#7a8aa0' }), coins: [30, 80], loot: [['snow', 0.4, 2, 5], ['iron_ore', 0.12, 1, 3]] },
  mummy: { name: 'Mummy', hp: 60, dmg: 17, def: 5, w: 12, h: 28, ai: 'walker', speed: 0.9, night: true, look: Object.assign({}, Z_LOOK, { skin: '#d8c8a0', hair: null, shirt: '#cbb98f', pants: '#b8a67c', shoes: '#a8966c', eye: '#f0e040' }), coins: [35, 90], loot: [['fiber', 0.6, 2, 5], ['gold_ore', 0.08, 1, 2]] },
  skeleton: { name: 'Skeleton', hp: 55, dmg: 16, def: 4, w: 12, h: 28, ai: 'walker', speed: 0.85, ranged: true, look: { skin: '#e8e4d4', shirt: '#d8d4c4', pants: '#c8c4b4', shoes: '#b8b4a4', skeleton: true }, blood: '#e8e4d4', coins: [40, 100], loot: [['bone', 1, 1, 3], ['arrow', 0.3, 5, 12], ['gold_ore', 0.08, 1, 3]] },
  bat: { name: 'Cave Bat', hp: 14, dmg: 8, w: 12, h: 8, ai: 'bat', fly: true, coins: [6, 18], loot: [] },
  eyeling: { name: 'Eyeling', hp: 26, dmg: 11, w: 12, h: 12, ai: 'flyer', fly: true, night: true, coins: [15, 40], loot: [['lens', 0.4, 1, 1]] },
  gazer: { name: 'The Gazer', boss: true, hp: 1400, dmg: 26, def: 6, w: 44, h: 44, ai: 'gazer', fly: true, kbRes: 1, light: 18, lavaProof: true, coins: [40000, 60000], loot: [['healing_potion', 1, 5, 10], ['lens', 1, 4, 8], ['lumite', 1, 6, 12]] }
};
const AI = {
  slime(e, p) {
    e.physics();
    if (e.onGround) {
      e.vx *= 0.7;
      if (--e.timer <= 0) {
        const ag = !p.dead && (e.aggro > 0 || (Math.abs(p.cx - e.cx) < 260 && Math.abs(p.cy - e.cy) < 160));
        e.dir = ag ? (sign(p.cx - e.cx) || 1) : (Math.random() < 0.5 ? -1 : 1);
        e.vx = e.dir * rnd(1.4, 2.6); e.vy = -rnd(4.2, 6.8); e.timer = ag ? rndi(25, 60) : rndi(70, 170);
      }
    }
    if (e.inLiq === 1) e.vy -= 0.3;
  },
  walker(e, p) {
    const dx = p.cx - e.cx, far = p.dead || Math.abs(dx) > 520 || Math.abs(p.cy - e.cy) > 320;
    let want;
    if (far) { if (--e.timer <= 0) { e.timer = rndi(60, 200); e.wdir = rndi(-1, 1); } want = e.wdir || 0; }
    else {
      want = sign(dx);
      if (e.d.ranged && Math.abs(dx) < 250 && Math.abs(p.cy - e.cy) < 150) {
        if (Math.abs(dx) < 70) want = -sign(dx); else if (Math.abs(dx) < 170) want = 0;
        if (--e.timer <= 0) {
          e.timer = rndi(90, 140); e.throwT = 14;
          const t = Math.max(20, Math.abs(dx) / 4.2);
          G.projs.push(new Proj('bone', e.cx, e.y + 8, dx / t, (p.cy - e.y - 8) / t - 0.5 * 0.16 * t, 12));
        }
      }
      e.dir = sign(dx) || e.dir;
    }
    if (far && want) e.dir = want;
    e.vx = clamp(e.vx + want * 0.12, -e.d.speed, e.d.speed); if (!want) e.vx *= 0.8;
    e.physics();
    if (e.onGround && e.hitWall && want) e.vy = -6.5;
    if (e.inLiq) e.vy -= 0.5;
    e.walk = Math.abs(e.vx) > 0.2 && e.onGround ? ((e.walk < 0 ? 0 : e.walk) + Math.abs(e.vx) * 0.04) % 1 : -1;
    if (e.throwT > 0) e.throwT--;
    if (e.d.night && !isNight() && !onScreen(e.cx, e.cy, 40)) e.dead = true;
  },
  bat(e, p) {
    if (--e.timer <= 0) {
      e.timer = rndi(20, 50);
      if (!p.dead && Math.abs(p.cx - e.cx) < 400 && Math.abs(p.cy - e.cy) < 300) { e.tx = p.cx + rnd(-60, 60); e.ty = p.cy - 8 + rnd(-50, 40); }
      else { e.tx = e.cx + rnd(-80, 80); e.ty = e.cy + rnd(-50, 50); }
    }
    e.vx = clamp(e.vx + sign(e.tx - e.cx) * 0.14 + rnd(-0.1, 0.1), -2.2, 2.2); e.vy = clamp(e.vy + sign(e.ty - e.cy) * 0.14 + rnd(-0.1, 0.1), -2, 2);
    const pvx = e.vx, pvy = e.vy; moveEntity(e);
    if (e.hitWall) e.vx = -pvx * 0.7; if (e.onGround || e.hitCeil) e.vy = -pvy * 0.7;
    e.dir = sign(e.vx) || e.dir;
  },
  flyer(e, p) {
    if (!isNight() && !G.boss) { e.vy -= 0.08; e.x += e.vx; e.y += e.vy; if (!onScreen(e.cx, e.cy, 60)) e.dead = true; return; }
    const dx = p.cx - e.cx, dy = p.cy - 10 - e.cy + Math.sin(e.anim * 0.07) * 20, d = Math.hypot(dx, dy) || 1;
    if (!p.dead) { e.vx += dx / d * 0.09; e.vy += dy / d * 0.09; }
    const sp = Math.hypot(e.vx, e.vy); if (sp > 2.7) { e.vx *= 2.7 / sp; e.vy *= 2.7 / sp; }
    const pvx = e.vx, pvy = e.vy; moveEntity(e);
    if (e.hitWall) e.vx = -pvx * 0.8; if (e.onGround || e.hitCeil) e.vy = -pvy * 0.8;
    if (!p.dead && e.overlaps(p)) { e.vx = -sign(dx) * 3; e.vy = -2; }
    e.rot = Math.atan2(dy, dx);
  },
  gazer(e, p) {
    e.t = (e.t || 0) + 1;
    const p2 = e.hp < e.maxHp * 0.5;
    if (p2 && !e.enraged) { e.enraged = true; Snd.play('roar'); shake(8); UI.msg('The Gazer\'s pupil narrows with rage!', '#ff6080'); burst(e.cx, e.cy, '#e03030', 30, 4); }
    if (p.dead || !isNight()) { // gives up and drifts away
      e.vy -= 0.12; e.x += e.vx; e.y += e.vy;
      if (!onScreen(e.cx, e.cy, 300)) { e.dead = true; G.boss = null; UI.msg('The Gazer drifts back into the dark...', '#b0a0ff'); }
      return;
    }
    const dx = p.cx - e.cx, dy = p.cy - e.cy;
    if (e.state === 0) { // hover above the player and shoot
      const tx = p.cx + Math.sin(e.t * 0.02) * 130, ty = p.cy - 120;
      e.vx += (tx - e.cx) * 0.0035; e.vy += (ty - e.cy) * 0.0035; e.vx *= 0.95; e.vy *= 0.95;
      e.rot = Math.atan2(dy, dx);
      if (e.t % (p2 ? 38 : 58) === 0) {
        Snd.play('magic');
        for (let i = (p2 ? -1 : 0); i <= (p2 ? 1 : 0); i++) { const a = e.rot + i * 0.22; G.projs.push(new Proj('ebolt', e.cx + Math.cos(a) * 20, e.cy + Math.sin(a) * 20, Math.cos(a) * 3.5, Math.sin(a) * 3.5, 16)); }
      }
      if (e.t % 260 === 130 && G.enemies.filter(q => q.type === 'eyeling').length < (p2 ? 5 : 3)) { const m = new Enemy('eyeling', e.cx - 6, e.cy - 6); m.vx = rnd(-2, 2); m.vy = rnd(-2, 2); G.enemies.push(m); burst(e.cx, e.cy, '#ece8e0', 8, 2); }
      if (e.t > (p2 ? 240 : 320)) { e.state = 1; e.t = 0; e.charges = p2 ? 4 : 3; }
    } else { // wind up, then dash through the player
      const cyc = p2 ? 62 : 78, k = e.t % cyc;
      if (k < 26) { e.vx *= 0.88; e.vy *= 0.88; e.rot = Math.atan2(dy, dx); }
      else if (k === 26) { const sp = p2 ? 8 : 6.2, d = Math.hypot(dx, dy) || 1; e.vx = dx / d * sp; e.vy = dy / d * sp; Snd.play('swing'); }
      if (k === cyc - 1 && --e.charges <= 0) { e.state = 0; e.t = 0; }
    }
    e.x += e.vx; e.y += e.vy;
    if (G.tick % 3 === 0 && e.state === 1) spawnPart(e.cx + rnd(-16, 16), e.cy + rnd(-16, 16), 0, 0, 18, p2 ? '#e03030' : '#8090d0', 3, 0);
  }
};
class Enemy extends Entity {
  constructor(type, x, y) {
    const d = ENEMIES[type]; super(x, y, d.w, d.h);
    this.type = type; this.d = d; this.hp = this.maxHp = d.hp; this.def = d.def || 0; this.timer = rndi(20, 70); this.anim = rndi(0, 100);
    this.state = 0; this.aggro = 0; this.walk = -1; this.canStep = d.ai === 'walker'; this.rot = 0; this.tx = x; this.ty = y;
    if (d.fly) this.grav = 0;
  }
  update() {
    const p = G.player; this.anim++;
    if (this.flash > 0) this.flash--; if (this.aggro > 0) this.aggro--;
    AI[this.d.ai](this, p);
    if (this.dead) return;
    if (!p.dead && this.overlaps(p)) p.hurt(this.d.dmg, this.cx, this.d.name);
    for (const n of G.npcs) if (!n.dead && this.overlaps(n)) n.hurt(this.d.dmg, sign(n.cx - this.cx) * 3, -2.5);
    if (this.inLiq === 2 && !this.d.lavaProof && G.tick % 30 === 0) this.hurt(20, 0, -2);
    if (this.d.light) G.dlights.push({ x: this.cx / TS, y: this.cy / TS, r: this.d.light });
    if (!this.d.boss && (Math.abs(this.cx - p.cx) > View.gw * 0.5 + 640 || Math.abs(this.cy - p.cy) > View.gh * 0.5 + 480 || this.y > World.h * TS)) this.dead = true; // silently despawn
  }
  hurt(dmg, kx, ky, crit) {
    if (this.dead) return;
    const d = Math.max(1, Math.round(dmg - this.def * 0.5)); this.hp -= d; this.flash = 6; this.aggro = 600;
    const k = 1 - (this.d.kbRes || 0); this.vx = clamp(this.vx + kx * k, -6, 6); if (ky && k) this.vy = Math.min(this.vy, ky * k);
    floatText(this.cx, this.y - 4, d, crit ? '#ffe040' : '#ffb060'); burst(this.cx, this.cy, this.d.blood || this.d.col || '#c03030', 6, 2); Snd.play('hit');
    if (this.d.boss) shake(2);
    if (this.hp <= 0) this.die();
  }
  die() {
    const d = this.d; this.dead = true; Snd.play('kill'); burst(this.cx, this.cy, d.blood || d.col || '#c03030', d.boss ? 60 : 16, d.boss ? 5 : 3);
    for (const [id, pch, a, b] of d.loot) if (Math.random() < pch) spawnDrop(id, rndi(a, b), this.cx, this.cy);
    spawnCoins(rndi(d.coins[0], d.coins[1]), this.cx, this.cy);
    if (d.boss) {
      G.boss = null; World.flags.bossDefeated = true; shake(14); Snd.play('event');
      spawnDrop(Math.random() < 0.5 ? 'gazer_staff' : 'dusk_cleaver', 1, this.cx, this.cy);
      UI.msg('The Gazer has been defeated!', '#ffd040');
      for (const e of G.enemies) if (e.type === 'eyeling') e.hp = 0, e.dead = true;
    }
  }
  draw() {
    const d = this.d, x = snap(this.x), y = snap(this.y + this.stepVis), fl = this.flash > 0;
    const img = (s, dx, dy, w, h) => { ctx.drawImage(s, dx, dy, w, h); if (fl) { ctx.globalAlpha = 0.75; ctx.drawImage(whiteOf(s), dx, dy, w, h); ctx.globalAlpha = 1; } };
    if (d.ai === 'slime') {
      const s = SPR.makeSlime(d.col), sy = this.onGround ? 1 - 0.14 * Math.max(0, (16 - this.timer) / 16) : 1.14, sx = 1 / sy, w = Math.round(16 * sx), h = Math.round(12 * sy);
      img(s, snap(this.cx - w / 2), y + this.h - h + 1, w, h);
    } else if (d.ai === 'walker') {
      drawHumanoid(ctx, this.cx, y + this.h, this.dir, d.look, { walk: this.walk, air: !this.onGround, vy: this.vy, swim: this.inLiq, time: G.tick, short: this.h <= 30, arm: this.throwT > 0 ? 2.8 - this.throwT * 0.15 : null, flash: fl });
    } else if (d.ai === 'bat') {
      const s = SPR.bat[(this.anim >> 3) & 1]; ctx.save(); ctx.translate(snap(this.cx), snap(this.cy)); ctx.scale(this.dir, 1); img(s, -9, -6, 18, 12); ctx.restore();
    } else if (d.ai === 'flyer') {
      ctx.save(); ctx.translate(Math.round(this.cx), Math.round(this.cy)); ctx.rotate(this.rot); img(SPR.eyeling, -7, -7, 14, 14); ctx.restore();
    } else if (d.ai === 'gazer') {
      ctx.save(); ctx.translate(Math.round(this.cx), Math.round(this.cy)); ctx.rotate(this.rot);
      for (let i = -2; i <= 2; i++) { // trailing tendrils
        ctx.fillStyle = i & 1 ? '#8a2030' : '#b83a3a';
        for (let k = 0; k < 9; k++) ctx.fillRect(-24 - k * 4, i * 7 + Math.sin(this.anim * 0.15 + k * 0.7 + i) * (2 + k * 0.5) - 1, 5, 3 - (k > 5 ? 1 : 0));
      }
      img(SPR.boss[this.enraged ? 1 : 0], -26, -26, 52, 52); ctx.restore();
    }
    if (!d.boss && this.hp < this.maxHp) { // little health bar
      const w = 16, bx = Math.round(this.cx - w / 2), by = y + this.h + 3;
      ctx.fillStyle = '#1a1420'; ctx.fillRect(bx - 1, by - 1, w + 2, 4); ctx.fillStyle = '#48d048'; ctx.fillRect(bx, by, Math.max(1, Math.round(w * this.hp / this.maxHp)), 2);
    }
  }
}

/* =============================== SPAWNING =============================== */
function weighted(list) { let t = 0; for (const [, w] of list) t += w; let r = Math.random() * t; for (const [v, w] of list) { r -= w; if (r <= 0) return v; } return list[0][0]; }
function trySpawnEnemy() {
  const p = G.player; if (p.dead || G.boss) return;
  const night = isNight(), ptx = Math.floor(p.cx / TS), pty = Math.floor(p.cy / TS);
  const under = pty - World.surf0[clamp(ptx, 0, World.w - 1)] > 18;
  let town = 0; for (const n of G.npcs) if (Math.abs(n.cx - p.cx) < 45 * TS && Math.abs(n.cy - p.cy) < 30 * TS) town++;
  let chance = under ? 0.5 : night ? 0.55 : 0.28; if (town >= 2) chance *= 0.2;
  const cap = under ? CFG.MAX_ENEMIES : night ? CFG.MAX_ENEMIES - 2 : 6;
  if (G.enemies.length >= cap || Math.random() > chance) return;
  const side = Math.random() < 0.5 ? -1 : 1, tx = ptx + side * (Math.ceil(View.gw / 2 / TS) + 3 + rndi(0, 16)), ty0 = pty + rndi(-14, 10);
  if (tx < 3 || tx >= World.w - 3) return;
  let gy = -1;
  for (let k = 0; k < 26; k++) { const y = ty0 + k; if (y > 2 && y < World.h - 3 && !solidAt(tx, y) && !solidAt(tx, y - 1) && solidAt(tx, y + 1) && !liquidAt(tx, y)) { gy = y; break; } }
  if (gy < 0) return;
  const depth = gy - World.surf0[tx], b = World.biome[tx], i = gy * World.w + tx, surface = depth < 12 && World.walls[i] === 0;
  let type;
  if (surface) {
    if (b === 3) return;
    if (night) type = weighted([[b === 2 ? 'frost_zombie' : b === 1 ? 'mummy' : 'zombie', 60], ['eyeling', 25], [b === 2 ? 'ice_slime' : b === 1 ? 'sand_slime' : 'blue_slime', 15]]);
    else type = b === 2 ? 'ice_slime' : b === 1 ? 'sand_slime' : weighted([['slime', 70], ['blue_slime', 30]]);
  } else {
    if (World.blk[i] > 10) return; // well-lit caves are safe
    if (gy > World.h - 80) type = weighted([['lava_slime', 50], ['skeleton', 30], ['bat', 20]]);
    else if (depth > 85) type = weighted([['skeleton', 40], ['bat', 30], ['blue_slime', 30]]);
    else type = weighted([['bat', 35], [b === 2 ? 'ice_slime' : b === 1 ? 'sand_slime' : 'blue_slime', 45], ['skeleton', depth > 45 ? 20 : 0]]);
  }
  const d = ENEMIES[type], e = new Enemy(type, tx * TS + 8 - d.w / 2, (gy + 1) * TS - d.h - (d.fly ? 40 : 0));
  if (d.fly && !boxFree(e, e.x, e.y, e.w, e.h)) e.y = (gy + 1) * TS - d.h;
  if (onScreen(e.cx, e.cy, 24)) return;
  G.enemies.push(e);
}
function spawnBoss() {
  if (G.boss) return false;
  const p = G.player, e = new Enemy('gazer', p.cx + (Math.random() < 0.5 ? -1 : 1) * (View.gw / 2 + 80), p.cy - View.gh / 2 - 60);
  G.enemies.push(e); G.boss = e; Snd.play('roar'); shake(6);
  UI.msg('The Gazer has opened its eye!', '#ff6080');
  return true;
}
