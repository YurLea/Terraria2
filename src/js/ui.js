'use strict';
/* =============================== UI HELPERS =============================== */
function fmtCoins(c) { const g = Math.floor(c / 10000), s = Math.floor(c % 10000 / 100), k = c % 100; return (g ? g + 'g ' : '') + (g || s ? s + 's ' : '') + k + 'c'; }
// stack `n` of item into arr[a..b), returns leftover
function invAdd(arr, id, n, a = 0, b = arr.length) {
  const st = ITEMS[id].stack;
  for (let i = a; i < b && n > 0; i++) { const s = arr[i]; if (s && s.id === id && s.n < st) { const m = Math.min(n, st - s.n); s.n += m; n -= m; } }
  for (let i = a; i < b && n > 0; i++) if (!arr[i]) { const m = Math.min(n, st); arr[i] = { id, n: m }; n -= m; }
  return n;
}
function uiPanel(x, y, w, h, a = 0.85) {
  ctx.fillStyle = 'rgba(18,20,46,' + a + ')'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#0a0c1e'; ctx.fillRect(x - 1, y - 1, w + 2, 1); ctx.fillRect(x - 1, y + h, w + 2, 1); ctx.fillRect(x - 1, y, 1, h); ctx.fillRect(x + w, y, 1, h);
  ctx.fillStyle = '#5a6ab0'; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillStyle = '#343e7a'; ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x + w - 1, y, 1, h);
}

/* =============================== IN-GAME UI =============================== */
const UI = {
  invOpen: false, chest: null, dialog: null, dlgText: '', shop: null, shopArr: null, guide: false, held: null,
  mapMode: 1, mapZoom: 1, msgs: [], pickups: [], mouseOver: false, tip: null, craftScroll: 0, dragFrom: null, craftHold: 0, craftCache: null,
  debug: false, mx: 0, my: 0,
  blocking() { return G.paused; },
  msg(s, color) { this.msgs.push({ s, color: color || '#ffffff', t: 480 }); if (this.msgs.length > 7) this.msgs.shift(); },
  pickup(id, n) { const p = this.pickups.find(q => q.id === id); if (p) { p.n += n; p.t = 150; } else { this.pickups.push({ id, n, t: 150 }); if (this.pickups.length > 6) this.pickups.shift(); } },
  over(x, y, w, h) { return this.mx >= x && this.mx < x + w && this.my >= y && this.my < y + h; },
  stashHeld() { if (!this.held) return; const p = G.player, left = p.give(this.held.id, this.held.n); if (left) spawnDrop(this.held.id, left, p.cx, p.cy); this.held = null; },
  toggleInv() { this.invOpen = !this.invOpen; Snd.play(this.invOpen ? 'open' : 'close'); if (!this.invOpen) { this.stashHeld(); this.chest = null; this.shop = null; this.guide = false; } },
  closeAll() { this.stashHeld(); this.invOpen = false; this.chest = null; this.shop = null; this.dialog = null; this.guide = false; if (this.mapMode === 2) this.mapMode = 1; },
  openChest(key) { if (!World.chests.has(key)) World.chests.set(key, new Array(40).fill(null)); this.chest = key; this.invOpen = true; this.shop = null; this.dialog = null; Snd.play('open'); },
  openDialog(n) { this.dialog = n; this.dlgText = pick(n.d.lines); this.shop = null; this.chest = null; this.guide = false; Snd.play('open'); },
  closeDialog() { this.dialog = null; this.shop = null; this.guide = false; },
  anyOpen() { return this.invOpen || this.dialog || this.mapMode === 2; },
  // ----- slots -----
  icon(s, x, y) { const ic = SPR.icon[s.id]; if (ic) ctx.drawImage(ic, x, y); if (s.n > 1) text(ctx, s.n, x + 17, y + 9, '#ffffff', 1); },
  slot(x, y, arr, i, opt) {
    const s = arr[i], over = this.over(x, y, 20, 20);
    ctx.drawImage(opt.sel ? SPR.slotSel : opt.spr || SPR.slot, x, y);
    if (opt.label) text(ctx, opt.label, x + 2, y + 1, opt.sel ? '#ffe890' : '#8a96c8');
    if (s) this.icon(s, x + 2, y + 2);
    if (!over) return;
    this.mouseOver = true;
    if (!this.invOpen && opt.hot) { if (Input.ul) { G.player.sel = i; Snd.play('click'); } return; }
    if (s) this.tip = { s, kind: opt.kind };
    if (Input.ul) this.clickSlot(arr, i, opt, false);
    else if (Input.ur) this.clickSlot(arr, i, opt, true);
    else if (Input.uUp && this.held && this.dragFrom && (this.dragFrom.arr !== arr || this.dragFrom.i !== i)) this.clickSlot(arr, i, opt, false);
  },
  clickSlot(arr, i, opt, right) {
    const s = arr[i], h = this.held, p = G.player;
    if (opt.kind === 'shop') { // buy one
      if (!s) return; const d = ITEMS[s.id];
      if (p.coins < d.value) { Snd.play('deny'); this.msg('Not enough coins.', '#c0c0c0'); return; }
      if (h && (h.id !== s.id || h.n >= d.stack)) return;
      p.coins -= d.value; if (h) h.n++; else this.held = { id: s.id, n: 1 }; Snd.play('coin'); return;
    }
    if (Input.shift && !right && s) { // quick move / sell
      if (this.shop && opt.kind === 'inv') { const v = Math.floor(ITEMS[s.id].value * 0.25) * s.n; p.coins += v; arr[i] = null; Snd.play('coin'); if (v) floatText(p.cx, p.y - 8, '+' + fmtCoins(v), '#ffe060'); return; }
      let left = s.n;
      if (this.chest && opt.kind === 'inv') left = invAdd(World.chests.get(this.chest), s.id, s.n);
      else if (opt.kind === 'chest') left = invAdd(p.inv, s.id, s.n);
      else if (opt.kind === 'armor') left = invAdd(p.inv, s.id, s.n);
      else if (opt.kind === 'inv') left = i < 10 ? invAdd(p.inv, s.id, s.n, 10, 50) : invAdd(p.inv, s.id, s.n, 0, 10);
      if (left !== s.n) { arr[i] = null; if (left) arr[i] = { id: s.id, n: left }; Snd.play('click'); }
      return;
    }
    if (opt.kind === 'armor') {
      if (h) { const d = ITEMS[h.id]; if (d.type !== 'armor' || d.slot !== i) { Snd.play('deny'); return; } }
      arr[i] = h; this.held = s; Snd.play('click'); return;
    }
    if (right && !h && s && ITEMS[s.id].type === 'armor' && opt.kind === 'inv') { const sl = ITEMS[s.id].slot; arr[i] = p.armor[sl]; p.armor[sl] = s; Snd.play('click'); return; }
    if (!right) {
      if (h && s && h.id === s.id && s.n < ITEMS[s.id].stack) { const m = Math.min(h.n, ITEMS[s.id].stack - s.n); s.n += m; h.n -= m; if (!h.n) this.held = null; }
      else { arr[i] = h; this.held = s; this.dragFrom = (s && !h) ? { arr, i } : null; }
    } else {
      if (!h && s) { const take = Math.ceil(s.n / 2); this.held = { id: s.id, n: take }; s.n -= take; if (!s.n) arr[i] = null; }
      else if (h && (!s || (s.id === h.id && s.n < ITEMS[h.id].stack))) { if (s) s.n++; else arr[i] = { id: h.id, n: 1 }; if (--h.n <= 0) this.held = null; }
    }
    if (h || s) Snd.play('click');
  },
  craft(r) {
    const p = G.player, h = this.held, st = ITEMS[r.out].stack;
    if (!canCraft(r, p)) { Snd.play('deny'); return false; }
    if (h && (h.id !== r.out || h.n + r.n > st)) return false;
    for (const [id, n] of r.in) p.take(id, n);
    if (h) h.n += r.n; else this.held = { id: r.out, n: r.n };
    if (r.out.endsWith('_bar')) World.flags.smelted = true;
    Snd.play('craft'); this.craftCache = null; return true;
  },
  // ----- tooltips -----
  itemLines(s, kind) {
    const d = ITEMS[s.id], L = [[d.name + (s.n > 1 ? ' (' + s.n + ')' : ''), RARITY[d.rar]]];
    if (d.dmg) L.push([d.dmg + (d.type === 'bow' ? ' ranged' : d.type === 'staff' ? ' magic' : d.type === 'ammo' ? ' ammo' : ' melee') + ' damage', '#ffffff']);
    if (d.pick) L.push([d.pick + '% pickaxe power', '#ffffff']); if (d.axe) L.push([d.axe + '% axe power', '#ffffff']); if (d.hammer) L.push([d.hammer + '% hammer power (breaks walls)', '#ffffff']);
    if (d.useTime) L.push([(d.useTime <= 14 ? 'Very fast' : d.useTime <= 18 ? 'Fast' : d.useTime <= 22 ? 'Average' : 'Slow') + ' speed', '#ffffff']);
    if (d.type === 'staff') L.push(['Uses ' + d.mana + ' mana', '#8fb4ff']);
    if (d.def) L.push([d.def + ' defense', '#ffffff']);
    if (d.type === 'armor') L.push(['Right-click to equip', '#a0a8c8']);
    if (d.type === 'material') L.push(['Material', '#a0a8c8']);
    if (d.type === 'bow') L.push(['Uses arrows as ammunition', '#a0a8c8']);
    if (d.desc) L.push([d.desc, '#c8d0e8']);
    if (kind === 'shop') L.push(['Buy: ' + fmtCoins(d.value), G.player.coins >= d.value ? '#ffe060' : '#ff7070']);
    else if (this.shop && kind === 'inv') L.push(['Shift-click to sell: ' + fmtCoins(Math.floor(d.value * 0.25) * s.n), '#ffe060']);
    return L;
  },
  recipeLines(r) {
    const p = G.player, L = this.itemLines({ id: r.out, n: r.n }, 'recipe');
    L.push(['Requires:', '#ffe890']);
    for (const [id, n] of r.in) { const h = p.count(id); L.push(['  ' + ITEMS[id].name + '  ' + Math.min(h, 999) + '/' + n, h >= n ? '#80e080' : '#ff7070']); }
    if (r.st) L.push(['  at a ' + STATION_NAME[r.st], p.stations.has(r.st) ? '#80e080' : '#ff7070']); else L.push(['  by hand', '#a0a8c8']);
    return L;
  },
  drawTip(L) {
    let w = 0; for (const [s] of L) w = Math.max(w, Font.width(s));
    const h = L.length * 10 + 5; let x = this.mx + 12, y = this.my + 12;
    if (x + w + 8 > View.uw) x = View.uw - w - 9; if (y + h > View.uh) y = View.uh - h - 1;
    uiPanel(x | 0, y | 0, w + 8, h, 0.93);
    L.forEach(([s, c], i) => text(ctx, s, (x | 0) + 4, (y | 0) + 4 + i * 10, c));
  },
  // ----- world-space overlays (called inside the camera transform) -----
  drawWorldOverlay() {
    const p = G.player; if (p.dead || G.paused) return;
    const mn = p.mine, tg = p.target;
    if (mn.dmg > 0 && mn.x >= 0) ctx.drawImage(SPR.crack[Math.min(3, Math.floor(mn.dmg / mn.hp * 4))], mn.x * TS, mn.y * TS);
    if (!tg || this.mouseOver) return;
    const it = p.held(), def = it ? ITEMS[it.id] : null;
    const box = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h); };
    if (def && tg.place && (def.type === 'block' || def.type === 'wall' || def.type === 'seed') && !(tg.mine && def.type !== 'wall')) {
      if (def.type === 'block') {
        const o = findPlace(def.tile, tg.x, tg.y), d = TD[def.tile];
        if (o) {
          ctx.globalAlpha = 0.5;
          if (d.kind === 'block') TileAtlas.draw(ctx, TileAtlas.get(def.tile, 0, 0, 0), o[0] * TS, o[1] * TS);
          else { const sp = def.tile === T.PLATFORM ? SPR.platform[0] : SPR.furn[def.tile]; if (sp) ctx.drawImage(sp, o[0] * TS, o[1] * TS); }
          ctx.globalAlpha = 1; box(o[0] * TS, o[1] * TS, d.w * TS, d.h * TS, 'rgba(160,255,160,0.7)');
        } else box(tg.x * TS, tg.y * TS, TS, TS, 'rgba(255,90,90,0.55)');
      } else box(tg.x * TS, tg.y * TS, TS, TS, (def.type === 'wall' ? canPlaceWall(tg.x, tg.y) : true) ? 'rgba(160,255,160,0.7)' : 'rgba(255,90,90,0.55)');
    } else if (tg.mine) box(tg.x * TS, tg.y * TS, TS, TS, 'rgba(255,240,150,' + (0.55 + 0.25 * Math.sin(G.frame * 0.15)) + ')');
  },
  // ----- main HUD draw (UI pixel space) -----
  draw() {
    const p = G.player, u = View.ui, UW = View.uw, UH = View.uh;
    ctx.setTransform(u, 0, 0, u, 0, 0);
    this.mx = Input.mx / u; this.my = Input.my / u; this.mouseOver = false; this.tip = null;
    if (this.mapMode === 2) { this.drawBigMap(); this.mouseOver = true; }
    else {
      this.drawHotbar(p); this.drawVitals(p, UW);
      if (this.mapMode === 1) this.drawMinimap(p, UW);
      if (this.invOpen) this.drawInventory(p);
      if (this.dialog) this.drawDialog(p, UW);
    }
    this.drawMessages(p, UW, UH);
    if (G.boss) {
      const b = G.boss, w = 240, x = ((UW - w) / 2) | 0, y = UH - 26;
      text(ctx, b.d.name, UW / 2, y - 11, '#ffb0c0', 0.5);
      uiPanel(x, y, w, 9); ctx.fillStyle = '#5a1420'; ctx.fillRect(x + 2, y + 2, w - 4, 5);
      ctx.fillStyle = b.enraged ? '#ff4030' : '#e03c50'; ctx.fillRect(x + 2, y + 2, Math.max(0, Math.round((w - 4) * b.hp / b.maxHp)), 5);
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x + 2, y + 2, Math.max(0, Math.round((w - 4) * b.hp / b.maxHp)), 1);
    }
    if (p.dead) {
      ctx.fillStyle = 'rgba(60,0,0,0.35)'; ctx.fillRect(0, 0, UW, UH);
      text(ctx, 'You were slain...', UW / 2, UH / 2 - 20, '#ff5050', 0.5, 2); text(ctx, 'Respawning in ' + Math.ceil(p.respawnT / 60), UW / 2, UH / 2 + 6, '#e8e8f0', 0.5);
    }
    // dropping a held item into the world
    if (this.held && Input.ul && !this.mouseOver) { const m = mouseWorld(), d = spawnDrop(this.held.id, this.held.n, p.cx + p.dir * 10, p.cy - 6); if (d) { d.vx = sign(m.x - p.cx) * 3; d.vy = -2; d.delay = 90; } this.held = null; this.mouseOver = true; }
    if (Input.uUp) this.dragFrom = null;
    if (this.tip && !this.held) this.drawTip(this.tip.r ? this.recipeLines(this.tip.r) : this.itemLines(this.tip.s, this.tip.kind));
    if (this.held) this.icon(this.held, (this.mx + 4) | 0, (this.my + 4) | 0);
    if (this.debug) this.drawDebug(p, UW);
  },
  drawHotbar(p) {
    const h = p.held();
    if (this.invOpen) text(ctx, 'Inventory', 8, 5, '#ffe890'); else if (h) text(ctx, ITEMS[h.id].name, 8, 5, RARITY[ITEMS[h.id].rar]);
    for (let i = 0; i < 10; i++) this.slot(8 + i * 22, 16, p.inv, i, { kind: 'inv', sel: i === p.sel, label: String((i + 1) % 10), hot: true });
  },
  drawVitals(p, UW) {
    const nh = Math.ceil(p.maxHp / 10), x0 = UW - 24 - 100;
    text(ctx, 'Life: ' + Math.max(0, Math.ceil(p.hp)) + '/' + p.maxHp, x0 + 50, 3, '#ffffff', 0.5);
    for (let i = 0; i < nh; i++) { const v = p.hp - i * 10; ctx.drawImage(v > 5 ? SPR.heart : v > 0 ? SPR.heartHalf : SPR.heartEmpty, x0 + (i % 10) * 10, 13 + ((i / 10) | 0) * 9); }
    const ns = Math.ceil(p.maxMana / 20);
    text(ctx, 'Mana', UW - 3, 3, '#a8c8ff', 1);
    for (let i = 0; i < ns; i++) ctx.drawImage(p.mana - i * 20 >= 10 ? SPR.star : SPR.starEmpty, UW - 15, 13 + i * 10);
    if (p.potionCd > 0) text(ctx, 'Potion ' + Math.ceil(p.potionCd / 60) + 's', x0 + 100, 33, '#ff9aa8', 1);
  },
  drawMinimap(p, UW) {
    const mw = 100, mh = 62, x = UW - 24 - mw, y = 44, W = World.w, H = World.h;
    const sx = clamp(Math.floor(p.cx / TS) - (mw >> 1), 0, W - mw), sy = clamp(Math.floor(p.cy / TS) - (mh >> 1), 0, H - mh);
    uiPanel(x - 2, y - 2, mw + 4, mh + 4, 0.9); ctx.fillStyle = '#06060c'; ctx.fillRect(x, y, mw, mh);
    ctx.drawImage(World.mapCv, sx, sy, mw, mh, x, y, mw, mh);
    const dot = (e, c) => { const dx = Math.floor(e.cx / TS) - sx, dy = Math.floor(e.cy / TS) - sy; if (dx < 1 || dy < 1 || dx >= mw - 1 || dy >= mh - 1) return; ctx.fillStyle = '#000'; ctx.fillRect(x + dx - 2, y + dy - 2, 4, 4); ctx.fillStyle = c; ctx.fillRect(x + dx - 1, y + dy - 1, 2, 2); };
    for (const n of G.npcs) dot(n, '#60e060'); if (G.boss) dot(G.boss, '#ff4060'); dot(p, '#ffffff');
    const f = dayFrac(), hr = (6 + f / CFG.DAY_FRAC * 12 + (f > CFG.DAY_FRAC ? 0 : 0)), hh = f < CFG.DAY_FRAC ? 6 + f / CFG.DAY_FRAC * 13.5 : 19.5 + (f - CFG.DAY_FRAC) / (1 - CFG.DAY_FRAC) * 10.5;
    const h24 = Math.floor(hh) % 24, mm = Math.floor((hh % 1) * 60);
    text(ctx, 'Day ' + World.day + '  ' + String(h24).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), x + mw, y + mh + 5, isNight() ? '#a8b4ff' : '#ffe890', 1);
  },
  drawBigMap() {
    const p = G.player, UW = View.uw, UH = View.uh, W = World.w, H = World.h;
    if (Input.uwheel) { const zs = [0.4, 1, 2, 3], k = clamp(zs.indexOf(this.mapZoom) - sign(Input.uwheel), 0, 3); this.mapZoom = zs[k < 0 ? 1 : k]; }
    const z = this.mapZoom;
    ctx.fillStyle = 'rgba(4,4,10,0.88)'; ctx.fillRect(0, 0, UW, UH);
    const vw = UW / z, vh = UH / z; let sx = p.cx / TS - vw / 2, sy = p.cy / TS - vh / 2;
    if (vw >= W) sx = (W - vw) / 2; else sx = clamp(sx, 0, W - vw); if (vh >= H) sy = (H - vh) / 2; else sy = clamp(sy, 0, H - vh);
    ctx.drawImage(World.mapCv, 0, 0, W, H, Math.round(-sx * z), Math.round(-sy * z), W * z, H * z);
    const dot = (e, c, r) => { const x = Math.round((e.cx / TS - sx) * z), y = Math.round((e.cy / TS - sy) * z); ctx.fillStyle = '#000'; ctx.fillRect(x - r - 1, y - r - 1, r * 2 + 2, r * 2 + 2); ctx.fillStyle = c; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const n of G.npcs) dot(n, '#60e060', 1); if (G.boss) dot(G.boss, '#ff4060', 2); dot(p, '#ffffff', 2);
    dot({ cx: World.spawnX * TS, cy: World.spawnY * TS }, '#ffe060', 1);
    text(ctx, World.name + '  -  mouse wheel: zoom   M: close', UW / 2, UH - 14, '#e8e8f0', 0.5);
  },
  drawInventory(p) {
    for (let r = 1; r < 5; r++) for (let c = 0; c < 10; c++) this.slot(8 + c * 22, 16 + r * 22, p.inv, r * 10 + c, { kind: 'inv' });
    // coins
    const cv2 = [Math.floor(p.coins / 10000), Math.floor(p.coins % 10000 / 100), p.coins % 100];
    let x = 8; for (let i = 0; i < 3; i++) { ctx.drawImage(SPR.coin[2 - i], x, 127); x = text(ctx, cv2[i], x + 11, 128, ['#ffe060', '#d8dce8', '#f0a060'][i]) + 6; }
    // armor
    const ax = 426; text(ctx, 'Armor', ax, 5, '#ffe890');
    for (let i = 0; i < 3; i++) this.slot(ax, 16 + i * 22, p.armor, i, { kind: 'armor', spr: SPR.slotArmor });
    text(ctx, p.defense() + ' def', ax, 84, '#c8d0e8');
    // crafting grid
    const cx0 = 240, cols = 8, rowsVis = 5;
    if (!this.craftCache || G.frame % 8 === 0) this.craftCache = craftableList(p);
    const { list, nCan } = this.craftCache, rows = Math.ceil(list.length / cols);
    text(ctx, 'Crafting', cx0, 5, '#ffe890');
    const st = [...p.stations].map(s => STATION_NAME[s]).join(', '); text(ctx, st ? 'near: ' + st : 'no station nearby', cx0 + 48, 5, st ? '#80e080' : '#7a84b0');
    if (this.over(cx0, 16, cols * 22, rowsVis * 22)) { this.mouseOver = true; if (Input.uwheel) this.craftScroll = clamp(this.craftScroll + sign(Input.uwheel), 0, Math.max(0, rows - rowsVis)); }
    this.craftScroll = clamp(this.craftScroll, 0, Math.max(0, rows - rowsVis));
    let hovered = null;
    for (let k = 0; k < cols * rowsVis; k++) {
      const idx = k + this.craftScroll * cols; if (idx >= list.length) break;
      const r = list[idx], sx = cx0 + (k % cols) * 22, sy = 16 + ((k / cols) | 0) * 22, can = idx < nCan;
      ctx.globalAlpha = can ? 1 : 0.4; ctx.drawImage(can ? SPR.slotShop : SPR.slot, sx, sy); this.icon({ id: r.out, n: r.n }, sx + 2, sy + 2); ctx.globalAlpha = 1;
      if (this.over(sx, sy, 20, 20)) { this.tip = { r }; hovered = r; if (Input.ul) { this.craft(r); this.craftHold = 0; } }
    }
    if (hovered && Input.lmb && hovered === this.lastCraft) { if (++this.craftHold > 26 && this.craftHold % 4 === 0) this.craft(hovered); } else this.craftHold = 0;
    this.lastCraft = hovered;
    if (rows > rowsVis) { const bh = rowsVis * 22, th = Math.max(8, bh * rowsVis / rows), ty = 16 + (bh - th) * this.craftScroll / (rows - rowsVis); ctx.fillStyle = '#141a38'; ctx.fillRect(cx0 + cols * 22, 16, 3, bh); ctx.fillStyle = '#5a6ab0'; ctx.fillRect(cx0 + cols * 22, ty | 0, 3, th | 0); }
    // chest or shop
    const y0 = 142;
    if (this.chest) {
      const arr = World.chests.get(this.chest), [kx, ky] = this.chest.split(',').map(Number);
      if (!arr || Math.hypot((kx + 1) * TS - p.cx, (ky + 1) * TS - p.cy) > 9 * TS) { this.chest = null; Snd.play('close'); return; }
      text(ctx, 'Chest', 8, y0, '#ffe890');
      if (this.button('Loot All', 50, y0 - 2)) { for (let i = 0; i < arr.length; i++) if (arr[i]) { const l = p.give(arr[i].id, arr[i].n); arr[i] = l ? { id: arr[i].id, n: l } : null; } }
      if (this.button('Deposit All', 104, y0 - 2)) { for (let i = 10; i < 50; i++) if (p.inv[i]) { const l = invAdd(arr, p.inv[i].id, p.inv[i].n); p.inv[i] = l ? { id: p.inv[i].id, n: l } : null; } }
      for (let i = 0; i < 40; i++) this.slot(8 + (i % 10) * 22, y0 + 12 + ((i / 10) | 0) * 22, arr, i, { kind: 'chest', spr: SPR.slotChest });
    } else if (this.shop) {
      const n = this.shop;
      if (n.dead || Math.hypot(n.cx - p.cx, n.cy - p.cy) > 10 * TS) { this.shop = null; return; }
      text(ctx, n.name + "'s shop  -  click to buy, shift-click your items to sell", 8, y0, '#ffe890');
      for (let i = 0; i < 20; i++) this.slot(8 + (i % 10) * 22, y0 + 12 + ((i / 10) | 0) * 22, this.shopArr, i, { kind: 'shop', spr: SPR.slotShop });
    }
  },
  button(label, x, y) {
    const w = Font.width(label) + 8, ov = this.over(x, y, w, 12);
    uiPanel(x, y, w, 12, ov ? 1 : 0.8); text(ctx, label, x + 4, y + 2, ov ? '#ffe890' : '#e8e8f0');
    if (ov) { this.mouseOver = true; if (Input.ul) { Snd.play('click'); return true; } }
    return false;
  },
  drawDialog(p, UW) {
    const n = this.dialog;
    if (n.dead || Math.hypot(n.cx - p.cx, n.cy - p.cy) > 11 * TS) { this.closeDialog(); return; }
    const w = 320, x = ((UW - w) / 2) | 0, y = this.invOpen ? 250 : 48, lines = wrapText(this.dlgText, w - 16), h = 40 + lines.length * 10;
    uiPanel(x, y, w, h, 0.92); if (this.over(x, y, w, h)) this.mouseOver = true;
    text(ctx, n.name + ' the ' + n.d.title, x + 8, y + 6, '#ffe890');
    lines.forEach((l, i) => text(ctx, l, x + 8, y + 19 + i * 10, '#e8e8f0'));
    let bx = x + 8; const by = y + h - 17, B = (lab) => { const r = this.button(lab, bx, by); bx += Font.width(lab) + 14; return r; };
    if (n.d.shop && B('Shop')) { this.shop = n; this.shopArr = n.d.shop.map(id => ({ id, n: 1 })); while (this.shopArr.length < 20) this.shopArr.push(null); this.invOpen = true; this.chest = null; this.dialog = null; return; }
    if (n.type === 'nurse') {
      const miss = p.maxHp - Math.ceil(p.hp), cost = miss * 3;
      if (B(miss > 0 ? 'Heal (' + fmtCoins(cost) + ')' : 'Heal')) {
        if (miss <= 0) this.dlgText = 'You are perfectly healthy. Stop wasting my time.';
        else if (p.coins < cost) { this.dlgText = 'That will cost ' + fmtCoins(cost) + '. Come back with coin.'; Snd.play('deny'); }
        else { p.coins -= cost; p.hp = p.maxHp; Snd.play('heal'); floatText(p.cx, p.y - 6, '+' + miss, '#60e060'); this.dlgText = 'There. Good as new. Try to stay that way.'; }
      }
    }
    if (n.type === 'guide') {
      if (B('Advice')) { let t; do { t = pick(n.d.lines); } while (t === this.dlgText); this.dlgText = t; }
      if (B('Recipes')) this.guide = !this.guide;
      if (B('Is this a house?')) { const v = validateHouse(Math.floor(p.cx / TS), Math.floor(p.cy / TS)); this.dlgText = v.ok ? 'This room would make a fine home.' : v.why; }
    }
    if (B('Talk') && n.type !== 'guide') { let t; do { t = pick(n.d.lines); } while (t === this.dlgText && n.d.lines.length > 1); this.dlgText = t; }
    if (B('Close')) { this.closeDialog(); return; }
    if (this.guide) { // "what can I make with this?" helper
      const it = this.held || p.held(), gy = y + h + 4;
      const rs = it ? RECIPES.filter(r => r.in.some(q => q[0] === it.id)) : [];
      const gh = it ? 18 + Math.max(1, Math.min(rs.length, 9)) * 18 : 26;
      uiPanel(x, gy, w, gh, 0.92);
      if (!it) text(ctx, 'Select an item in your hotbar and I will tell you what it makes.', x + 8, gy + 8, '#e8e8f0');
      else {
        text(ctx, 'Made with ' + ITEMS[it.id].name + ':', x + 8, gy + 5, '#ffe890');
        if (!rs.length) text(ctx, 'Nothing that I know of.', x + 8, gy + 20, '#a0a8c8');
        rs.slice(0, 9).forEach((r, i) => {
          const ry = gy + 16 + i * 18; ctx.drawImage(SPR.icon[r.out], x + 8, ry);
          text(ctx, ITEMS[r.out].name + (r.n > 1 ? ' x' + r.n : ''), x + 28, ry, canCraft(r, p) ? '#80e080' : '#e8e8f0');
          text(ctx, r.in.map(q => q[1] + ' ' + ITEMS[q[0]].name).join(', ') + (r.st ? '  @ ' + STATION_NAME[r.st] : ''), x + 28, ry + 9, '#a0a8c8');
        });
      }
    }
  },
  drawMessages(p, UW, UH) {
    let y = UH - 14;
    for (let i = this.msgs.length - 1; i >= 0; i--) { const m = this.msgs[i]; ctx.globalAlpha = Math.min(1, m.t / 60); text(ctx, m.s, 8, y, m.color); y -= 11; }
    y = UH - 14;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const q = this.pickups[i]; ctx.globalAlpha = Math.min(1, q.t / 30);
      text(ctx, q.id === '$' ? '+' + fmtCoins(q.n) : '+' + q.n + ' ' + ITEMS[q.id].name + ' (' + p.count(q.id) + ')', UW - 8, y, q.id === '$' ? '#ffe060' : '#d8f0d8', 1); y -= 11;
    }
    ctx.globalAlpha = 1;
  },
  tick() { // timers that should follow game time
    for (let i = this.msgs.length - 1; i >= 0; i--) if (--this.msgs[i].t <= 0) this.msgs.splice(i, 1);
    for (let i = this.pickups.length - 1; i >= 0; i--) if (--this.pickups[i].t <= 0) this.pickups.splice(i, 1);
  },
  drawDebug(p, UW) {
    const L = ['FPS ' + G.fps + '  (' + G.frameMs.toFixed(1) + ' ms)', 'Tile ' + Math.floor(p.cx / TS) + ', ' + Math.floor(p.cy / TS) + '   depth ' + (Math.floor(p.cy / TS) - World.surf0[clamp(Math.floor(p.cx / TS), 0, World.w - 1)]),
      'Biome ' + ['forest', 'desert', 'snow', 'ocean'][World.biome[clamp(Math.floor(p.cx / TS), 0, World.w - 1)]] + '   light ' + lightAt(Math.floor(p.cx / TS), Math.floor(p.cy / TS)).toFixed(1),
      'Chunks cached ' + World.chunks.size + '  redrawn ' + G.dbg.chunkRenders + '  relit ' + G.dbg.lightUpdates, 'Entities ' + (G.enemies.length + G.npcs.length + G.drops.length + G.projs.length) + ' (enemies ' + G.enemies.length + ', drops ' + G.drops.length + ')  particles ' + G.parts.length,
      'Liquid cells active ' + World.liqActive.length + '   atlas sprites ' + TileAtlas.n, 'Seed "' + World.seedStr + '"  ' + World.w + 'x' + World.h];
    uiPanel(8, 150, 250, L.length * 10 + 6, 0.8);
    L.forEach((s, i) => text(ctx, s, 12, 154 + i * 10, '#c8ffc8'));
  }
};

/* =============================== MENUS (title, character/world select, settings, pause) =============================== */
const Menu = {
  screen: 'main', chars: [], worlds: [], ch: null, form: {}, focus: null, confirm: null, back: [], scroll: 0, gen: { label: '', frac: 0 }, mx: 0, my: 0, note: '',
  go(s) { this.back.push(this.screen); this.screen = s; this.confirm = null; this.focus = null; this.scroll = 0; },
  pop() { this.screen = this.back.pop() || 'main'; this.confirm = null; this.focus = null; },
  over(x, y, w, h) { return this.mx >= x && this.mx < x + w && this.my >= y && this.my < y + h; },
  // biggest integer pixel scale (1..2) at which the title logo still fits the screen
  logoScale(uw) { return clamp(Math.floor((uw - 24) / SPR.logo.width), 1, 2); },
  button(label, cx, y, sc = 2, col = '#e8e8f0') {
    const w = Font.width(label) * sc, ov = this.over(cx - w / 2 - 6, y - 3, w + 12, 9 * sc + 4);
    text(ctx, label, cx, y, ov ? '#ffe890' : col, 0.5, sc);
    if (ov && Input.ul) { Snd.play('click'); Input.ul = false; return true; }
    return false;
  },
  field(key, x, y, w, max) {
    const f = this.focus === key, v = this.form[key] || '';
    uiPanel(x, y, w, 15, f ? 1 : 0.8); if (f) { ctx.fillStyle = '#ffe890'; ctx.fillRect(x, y + 14, w, 1); }
    text(ctx, v + (f && (G.frame >> 5) & 1 ? '_' : ''), x + 4, y + 4, '#ffffff');
    if (Input.ul) { if (this.over(x, y, w, 15)) { this.focus = key; Snd.play('click'); } else if (f) this.focus = null; }
    if (f) for (const k of Input.text) {
      if (k === 'Backspace') this.form[key] = v.slice(0, -1);
      else if (k.length === 1 && Font.glyphs[k] && (this.form[key] || '').length < max) this.form[key] = (this.form[key] || '') + k;
    }
  },
  slider(label, x, y, w, v) {
    text(ctx, label, x - 6, y, '#e8e8f0', 1);
    ctx.fillStyle = '#0a0c1e'; ctx.fillRect(x - 1, y + 1, w + 2, 6); ctx.fillStyle = '#343e7a'; ctx.fillRect(x, y + 2, w, 4); ctx.fillStyle = '#8a9aff'; ctx.fillRect(x, y + 2, Math.round(w * v), 4);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x + Math.round(w * v) - 2, y - 1, 4, 10);
    text(ctx, Math.round(v * 100) + '%', x + w + 8, y, '#a0a8c8');
    if (Input.lmb && this.over(x - 6, y - 4, w + 12, 16)) return clamp((this.mx - x) / w, 0, 1);
    return v;
  },
  // scrolling title backdrop: parallax sky plus a strip of live-generated terrain
  drawBackdrop() {
    const s = View.scale, gw = View.gw, gh = View.gh, scroll = G.frame * 0.4;
    Sky.draw(scroll * 2.2, 0, gh * 0.8, [1, 0, 0], 0.16 + 0.1 * Math.sin(G.frame * 0.0006), null);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    const c0 = Math.floor(scroll / TS), off = -(scroll % TS), rows = Math.ceil(gh / TS) + 1;
    const hgt = wx => Math.floor(rows * 0.8 + (vnoise(wx / 14, 0, 5) - 0.5) * 6 + (vnoise(wx / 5, 1, 6) - 0.5) * 2);
    // tile id the backdrop generates at a given world column/row (0 = air),
    // so neighbour-dependent rendering matches the tile being drawn
    const mtile = (wx, r) => {
      const hh = hgt(wx);
      if (r < hh) return 0;
      const mm = (r > hh ? 1 : 0) | (r >= hgt(wx + 1) ? 2 : 0) | 4 | (r >= hgt(wx - 1) ? 8 : 0);
      return mm !== 15 ? T.GRASS : (r > hh + 4 + hash2(wx, r, 2) * 2 ? T.STONE : T.DIRT);
    };
    for (let c = -4; c <= Math.ceil(gw / TS) + 4; c++) {
      const wx = c0 + c, h = hgt(wx), hl = hgt(wx - 1), hr = hgt(wx + 1), x = Math.round(c * TS + off);
      if (hash2(wx, 3, 9) < 0.1 && hl === h && hr === h) { // a tree
        const th = 5 + ((hash2(wx, 4, 9) * 6) | 0), cn = SPR.canopy[0][wx % 3 < 0 ? 0 : wx % 3];
        for (let k = 1; k <= th; k++) ctx.drawImage(k === 1 ? SPR.trunkBase[0] : SPR.trunk[0][k % 3], x, (h - k) * TS);
        ctx.drawImage(cn, x + 8 - (cn.width >> 1), (h - th) * TS + 15 - cn.height);
      } else if (hash2(wx, 5, 9) < 0.5) ctx.drawImage(SPR.plant[(hash2(wx, 6, 9) * 9) | 0], x, (h - 1) * TS);
      for (let r = h; r < rows; r++) {
        const m = (r > h ? 1 : 0) | (r >= hr ? 2 : 0) | 4 | (r >= hl ? 8 : 0), v = (hash2(wx, r, 7) * 3) | 0;
        const t = m !== 15 ? T.GRASS : (r > h + 4 + hash2(wx, r, 2) * 2 ? T.STONE : T.DIRT);
        // same rendering as in-world chunks: atlas blend against dirt/grass,
        // concave corners at surface steps, and irregular colour strips
        // along borders with other materials
        const td = TD[t];
        let bl = 0;
        if (td && td.blend) { const dn = n => n === T.DIRT || n === T.GRASS; bl = (dn(mtile(wx, r - 1)) ? 1 : 0) | (dn(mtile(wx + 1, r)) ? 2 : 0) | (dn(mtile(wx, r + 1)) ? 4 : 0) | (dn(mtile(wx - 1, r)) ? 8 : 0); }
        let corners = 0;
        if (td && td.round) {
          if ((m & 9) === 9 && !mtile(wx - 1, r - 1)) corners |= 1;
          if ((m & 3) === 3 && !mtile(wx + 1, r - 1)) corners |= 2;
          if ((m & 6) === 6 && !mtile(wx + 1, r + 1)) corners |= 4;
          if ((m & 12) === 12 && !mtile(wx - 1, r + 1)) corners |= 8;
        }
        TileAtlas.draw(ctx, TileAtlas.get(t, m, bl, v, corners), x, r * TS);
        if (td && td.round && t !== T.GLASS) {
          const nbs = [mtile(wx, r - 1), mtile(wx + 1, r), mtile(wx, r + 1), mtile(wx - 1, r)];
          for (let s = 0; s < 4; s++) {
            const nt = nbs[s], nd = nt ? TD[nt] : null;
            if (!nd || nt === t || !isBlock[nt] || !nd.round || nt === T.GLASS || !nd.pal) continue;
            if (td.blend && (nt === T.DIRT || nt === T.GRASS)) continue;
            paintEdgeStrip(ctx, x, r * TS, nd.pal, s, wx, r, t, nt);
          }
        }
      }
    }
  },
  drawSettings(cx, y) {
    const x = cx - 60;
    Settings.master = this.slider('Master volume', x, y, 120, Settings.master);
    Settings.music = this.slider('Music', x, y + 20, 120, Settings.music);
    Settings.sfx = this.slider('Sound effects', x, y + 40, 120, Settings.sfx);
    Snd.volumes();
    if (this.button('Zoom: ' + (Settings.zoom ? Settings.zoom + 'x' : 'Auto (' + View.scale + 'x)'), cx, y + 64, 1)) { Settings.zoom = Settings.zoom >= 4 ? 0 : Settings.zoom === 0 ? 1 : Settings.zoom + 1; resize(); }
    if (this.button('Show FPS: ' + (Settings.showFps ? 'On' : 'Off'), cx, y + 80, 1)) Settings.showFps = !Settings.showFps;
    if (this.button('Mute: ' + (Settings.mute ? 'On' : 'Off'), cx, y + 96, 1)) { Settings.mute = !Settings.mute; Snd.volumes(); }
    if (this.button('Controls', cx, y + 112, 1)) this.go('controls');
    if (this.button('Back', cx, y + 136, 2)) { Settings.save(); this.pop(); }
  },
  drawControls(cx, y) {
    const L = [['A / D', 'Move'], ['W / Space', 'Jump, swim, climb'], ['S', 'Drop through platforms, climb down'], ['Left mouse', 'Mine, attack, use item'], ['Right mouse', 'Place block or wall, interact'],
      ['1-0 / Wheel', 'Select hotbar slot'], ['E / Tab', 'Inventory and crafting'], ['Shift + click', 'Quick-move or sell items'], ['M', 'Minimap / world map'], ['N', 'Mute'], ['F3', 'Debug overlay'], ['Esc', 'Pause menu']];
    L.forEach(([a, b], i) => { text(ctx, a, cx - 10, y + i * 12, '#ffe890', 1); text(ctx, b, cx + 10, y + i * 12, '#e8e8f0'); });
    if (this.button('Back', cx, y + L.length * 12 + 12, 2)) this.pop();
  },
  listBox(items, cx, y, drawRow, onPick, onDelete) {
    const w = 300, x = cx - w / 2, vis = 5;
    if (Input.uwheel) this.scroll = clamp(this.scroll + sign(Input.uwheel), 0, Math.max(0, items.length - vis));
    if (!items.length) text(ctx, 'Nothing here yet.', cx, y + 40, '#a0a8c8', 0.5);
    for (let k = 0; k < vis; k++) {
      const it = items[k + this.scroll]; if (!it) break;
      const ry = y + k * 36, ov = this.over(x, ry, w - 44, 32), dv = this.over(x + w - 40, ry, 40, 32);
      uiPanel(x, ry, w, 32, ov ? 0.98 : 0.8); drawRow(it, x, ry, ov);
      const cf = this.confirm === it.id; text(ctx, cf ? 'Sure?' : 'Delete', x + w - 6, ry + 12, dv ? '#ff7070' : cf ? '#ffb060' : '#7a84b0', 1);
      if (Input.ul) { if (ov) { Snd.play('click'); Input.ul = false; onPick(it); return; } if (dv) { Snd.play('click'); Input.ul = false; if (cf) { this.confirm = null; onDelete(it); } else this.confirm = it.id; return; } }
    }
    if (items.length > vis) text(ctx, (this.scroll + 1) + '-' + Math.min(items.length, this.scroll + vis) + ' of ' + items.length + '  (scroll)', cx, y + vis * 36, '#7a84b0', 0.5);
  },
  draw() {
    const u = View.ui, UW = View.uw, UH = View.uh, cx = UW / 2;
    this.drawBackdrop();
    ctx.setTransform(u, 0, 0, u, 0, 0); this.mx = Input.mx / u; this.my = Input.my / u;
    const sc = this.screen;
    if (sc === 'main' || sc === 'gen') { const lg = SPR.logo, k = this.logoScale(UW); ctx.drawImage(lg, Math.round(cx - lg.width * k / 2), Math.round(14 + Math.sin(G.frame * 0.03) * 3), lg.width * k, lg.height * k); }
    else { ctx.fillStyle = 'rgba(6,8,24,0.45)'; ctx.fillRect(0, 0, UW, UH); }
    const title = s => text(ctx, s, cx, 22, '#ffe890', 0.5, 2);
    if (sc === 'main') {
      const y = 128;
      if (this.button('Single Player', cx, y)) { Game.refreshLists(); this.go('chars'); }
      if (this.button('Settings', cx, y + 28)) this.go('settings');
      if (this.button('Credits', cx, y + 56)) this.go('credits');
      text(ctx, 'v1.0', 6, UH - 12, '#e8e8f0'); if (this.note) text(ctx, this.note, cx, UH - 12, '#ffb060', 0.5);
    } else if (sc === 'chars') {
      title('Select Character');
      this.listBox(this.chars, cx, 50, (c, x, y) => {
        drawHumanoid(ctx, x + 16, y + 31, 1, c.look, { walk: -1, k: 0.85 });
        text(ctx, c.name, x + 34, y + 6, '#ffffff'); text(ctx, c.maxHp + ' life   ' + c.maxMana + ' mana   ' + fmtCoins(c.coins), x + 34, y + 18, '#a0a8c8');
      }, c => { this.ch = c; this.go('worlds'); }, c => Game.deleteChar(c));
      if (this.button('New Character', cx - 70, UH - 44)) { this.form = { name: '' }; this.look = randomLook(); this.go('newchar'); this.focus = 'name'; }
      if (this.button('Back', cx + 90, UH - 44)) this.pop();
    } else if (sc === 'newchar') {
      title('Create Character');
      const L = this.look, x0 = cx - 150;
      uiPanel(x0, 50, 90, 130); ctx.save(); ctx.translate(x0 + 45, 164); ctx.scale(3.6, 3.6); drawHumanoid(ctx, 0, 0, 1, L, { walk: (G.frame * 0.012) % 1 }); ctx.restore();
      text(ctx, 'Name', x0 + 104, 54, '#e8e8f0'); this.field('name', x0 + 136, 50, 150, 16);
      const row = (label, key, y) => {
        text(ctx, label, x0 + 104, y + 3, '#e8e8f0');
        SWATCH[key].forEach((c, i) => {
          const sx = x0 + 136 + i * 15; ctx.fillStyle = L[key] === c ? '#ffe890' : '#0a0c1e'; ctx.fillRect(sx - 1, y - 1, 13, 13); ctx.fillStyle = c; ctx.fillRect(sx, y, 11, 11);
          if (Input.ul && this.over(sx - 1, y - 1, 14, 14)) { L[key] = c; Snd.play('click'); }
        });
      };
      row('Skin', 'skin', 76); row('Hair', 'hair', 96); row('Shirt', 'shirt', 116); row('Pants', 'pants', 136);
      text(ctx, 'Style', x0 + 104, 159, '#e8e8f0');
      if (this.button('<', x0 + 144, 158, 1)) L.hairStyle = (L.hairStyle + 4) % 5;
      text(ctx, ['Short', 'Long', 'Spiky', 'Buzz', 'Ponytail'][L.hairStyle], x0 + 180, 159, '#ffffff', 0.5);
      if (this.button('>', x0 + 216, 158, 1)) L.hairStyle = (L.hairStyle + 1) % 5;
      if (this.button('Randomize', x0 + 45, 188, 1)) this.look = randomLook();
      if (this.button('Create', cx - 50, UH - 44) || (this.focus === 'name' && Input.text.includes('Enter'))) { Game.createChar((this.form.name || '').trim() || 'Wanderer', this.look); this.pop(); }
      if (this.button('Back', cx + 60, UH - 44)) this.pop();
    } else if (sc === 'worlds') {
      title('Select World');
      this.listBox(this.worlds, cx, 50, (w, x, y) => {
        ctx.drawImage(SPR.canopy[0][0], x + 4, y + 3, 32, 26);
        text(ctx, w.name, x + 42, y + 6, '#ffffff'); text(ctx, w.w + 'x' + w.h + '   seed "' + w.seedStr + '"   day ' + w.day, x + 42, y + 18, '#a0a8c8');
      }, w => Game.enter(this.ch, w), w => Game.deleteWorld(w));
      if (this.button('New World', cx - 70, UH - 44)) { this.form = { wname: 'World ' + (this.worlds.length + 1), seed: String((Math.random() * 1e9) | 0), size: 1 }; this.go('newworld'); }
      if (this.button('Back', cx + 90, UH - 44)) this.pop();
    } else if (sc === 'newworld') {
      title('Create World');
      text(ctx, 'Name', cx - 86, 74, '#e8e8f0', 1); this.field('wname', cx - 80, 70, 180, 20);
      text(ctx, 'Seed', cx - 86, 98, '#e8e8f0', 1); this.field('seed', cx - 80, 94, 180, 20);
      const sizes = [['Small', 1000, 350], ['Medium', 1600, 450], ['Large', 2400, 520]], sz = sizes[this.form.size];
      if (this.button('Size: ' + sz[0] + ' (' + sz[1] + ' x ' + sz[2] + ')', cx, 124, 1)) this.form.size = (this.form.size + 1) % 3;
      text(ctx, 'The same seed always produces the same world.', cx, 144, '#a0a8c8', 0.5);
      if (this.button('Create', cx - 50, UH - 44) || Input.text.includes('Enter')) Game.createWorld(this.ch, { name: (this.form.wname || '').trim() || 'World', seed: this.form.seed || '0', w: sz[1], h: sz[2] });
      if (this.button('Back', cx + 60, UH - 44)) this.pop();
    } else if (sc === 'gen') {
      const w = 260, x = cx - w / 2, y = UH * 0.62;
      text(ctx, this.gen.label, cx, y - 16, '#ffffff', 0.5);
      uiPanel(x, y, w, 12); ctx.fillStyle = '#3aa83c'; ctx.fillRect(x + 2, y + 2, Math.round((w - 4) * this.gen.frac), 8); ctx.fillStyle = '#74d655'; ctx.fillRect(x + 2, y + 2, Math.round((w - 4) * this.gen.frac), 2);
      text(ctx, Math.round(this.gen.frac * 100) + '%', cx, y + 18, '#a0a8c8', 0.5);
    } else if (sc === 'settings') { title('Settings'); this.drawSettings(cx, 60); }
    else if (sc === 'controls') { title('Controls'); this.drawControls(cx, 52); }
    else if (sc === 'credits') {
      title('Credits');
      ['EXPLORRARIA', '', 'A tiny sandbox made entirely of code:', 'every tile, creature, letter and sound', 'is generated when the game starts.', '', 'No image, font or audio files were used.', '', 'Dig deep. Build something. Mind the eye.']
        .forEach((s, i) => text(ctx, s, cx, 60 + i * 13, i === 0 ? '#74d655' : '#e8e8f0', 0.5));
      if (this.button('Back', cx, UH - 44)) this.pop();
    }
    if (Input.up.Escape && sc !== 'main' && sc !== 'gen') this.pop();
    ctx.drawImage(SPR.cursor, Math.round(this.mx), Math.round(this.my));
  },
  // pause overlay drawn on top of the frozen game
  drawPause() {
    const u = View.ui, UW = View.uw, UH = View.uh, cx = UW / 2;
    ctx.setTransform(u, 0, 0, u, 0, 0); this.mx = Input.mx / u; this.my = Input.my / u;
    ctx.fillStyle = 'rgba(6,8,24,0.6)'; ctx.fillRect(0, 0, UW, UH);
    const sc = this.screen;
    if (sc === 'settings') { text(ctx, 'Settings', cx, 22, '#ffe890', 0.5, 2); this.drawSettings(cx, 60); }
    else if (sc === 'controls') { text(ctx, 'Controls', cx, 22, '#ffe890', 0.5, 2); this.drawControls(cx, 52); }
    else {
      text(ctx, 'Paused', cx, 50, '#ffe890', 0.5, 3);
      const y = 110;
      if (this.button('Resume', cx, y)) G.paused = false;
      if (this.button('Save', cx, y + 28)) Game.save(true, true);
      if (this.button('Settings', cx, y + 56)) { this.back = ['pause']; this.screen = 'settings'; }
      if (this.button('Quit to Title', cx, y + 84)) Game.quit();
      if (this.note) text(ctx, this.note, cx, y + 120, '#80e080', 0.5);
    }
  }
};
