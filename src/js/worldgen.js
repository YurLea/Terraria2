'use strict';
/* =============================== WORLD GENERATION =============================== */
// Trees are columns of TREE tiles. meta bits: 0-1 type (0 forest, 1 boreal), 2 branch left, 3 branch right,
// 4 top (draws the canopy), 5 base (root flare), 6-7 canopy variant.
function growTree(x, gy, rng, put) {
  const g = tileAt(x, gy); let type;
  if (g === T.GRASS) type = 0; else if (g === T.SNOW) type = 1; else return false;
  const h = (type ? 6 : 5) + ((rng() * 7) | 0);
  if (gy - h - 4 < 2) return false;
  for (let k = 1; k <= h + 3; k++) { const t = tileAt(x, gy - k); if (t !== 0 && !TD[t].plant && t !== T.SAPLING) return false; if (liquidAt(x, gy - k)) return false; }
  for (let k = 1; k <= h; k++) if (tileAt(x - 1, gy - k) === T.TREE || tileAt(x + 1, gy - k) === T.TREE || tileAt(x - 2, gy - k) === T.TREE) return false;
  for (let k = 1; k <= h; k++) {
    let m = type;
    if (k === 1) m |= 32;
    if (k === h) m |= 16 | (((rng() * 3) | 0) << 6);
    else if (k > 2 && k < h - 1) {
      if (rng() < 0.17 && tileAt(x - 1, gy - k) === 0) m |= 4;
      if (rng() < 0.17 && tileAt(x + 1, gy - k) === 0) m |= 8;
    }
    put(x, gy - k, T.TREE, m);
  }
  return true;
}
function growCactus(x, gy, rng, put) {
  const h = 3 + ((rng() * 4) | 0);
  for (let k = 1; k <= h + 1; k++) if (tileAt(x, gy - k) !== 0 || tileAt(x - 1, gy - k) === T.CACTUS || tileAt(x + 1, gy - k) === T.CACTUS) return false;
  for (let k = 1; k <= h; k++) {
    let m = 0;
    if (k === h) m |= 16;
    else if (k > 1) { if (rng() < 0.25 && tileAt(x - 1, gy - k) === 0) m |= 4; if (rng() < 0.25 && tileAt(x + 1, gy - k) === 0) m |= 8; }
    put(x, gy - k, T.CACTUS, m);
  }
  return true;
}
// Random chest contents; deep = 0 (surface) .. 1 (near the lava layer)
function chestLoot(rng, deep, special) {
  const s = new Array(40).fill(null); let n = 0;
  const add = (id, a, b, p = 1) => { if (rng() < p && n < 40) s[n++] = { id, n: a + ((rng() * (b - a + 1)) | 0) }; };
  add('torch', 6, 16); add('arrow', 20, 50, 0.5); add('healing_potion', 1, 3, 0.65); add('rope', 10, 25, 0.4);
  add('mushroom', 2, 5, 0.3); add('bottle', 2, 5, 0.3); add('acorn', 2, 6, 0.25);
  if (deep < 0.35) add('copper_bar', 3, 8, 0.7); else if (deep < 0.7) add('iron_bar', 3, 8, 0.7); else add('gold_bar', 2, 6, 0.7);
  if (deep > 0.5) add('lumite', 1, 4, 0.4);
  add('heart_crystal', 1, 1, special ? 1 : 0.12); add('mana_crystal', 1, 1, special ? 0.6 : 0.1);
  add('spark_wand', 1, 1, 0.08 + deep * 0.08); add('iron_bow', 1, 1, 0.08); add('flaming_arrow', 15, 30, 0.2);
  if (special) add('gold_bar', 4, 9);
  return s;
}
async function generateWorld(opts, progress) {
  const W = opts.w || CFG.WORLD_W, H = opts.h || CFG.WORLD_H;
  World.init(W, H);
  World.name = opts.name; World.seedStr = String(opts.seed); World.seed = hashStr(World.seedStr);
  World.id = 'w' + Date.now().toString(36) + ((Math.random() * 1e6) | 0).toString(36);
  const rng = mulberry32(World.seed), S = World.seed & 0xffff;
  const tiles = World.tiles, walls = World.walls, meta = World.meta, liq = World.liq, surf0 = World.surf0, biome = World.biome;
  const step = async (label, frac) => { progress(label, frac); await new Promise(r => setTimeout(r, 20)); };
  const put = (x, y, t, m) => { const i = y * W + x; tiles[i] = t; meta[i] = m || 0; };
  const base = World.base = Math.floor(H * 0.26), sea = World.sea = base + 5, mid = W >> 1;
  const OC = World.oceanW = Math.min(80, Math.floor(W * 0.055));
  const snowLeft = rng() < 0.5, cA = Math.floor(W * 0.235), cB = Math.floor(W * 0.765);
  World.snowC = snowLeft ? cA : cB; World.desertC = snowLeft ? cB : cA; World.biomeHW = Math.floor(W * 0.085);
  World.fillBiomes();

  await step('Raising mountains...', 0.03);
  const hmap = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const b = biome[x], mount = vnoise(x / 190, 3.3, S);
    let amp = 6 + 30 * mount * mount; if (b === 1) amp *= 0.45; if (b === 2) amp *= 1.25;
    let h = base + (vnoise(x / 120, 0.5, S + 1) - 0.5) * 2 * amp + (vnoise(x / 38, 1.5, S + 2) - 0.5) * 11 + (vnoise(x / 10, 2.5, S + 3) - 0.5) * 3;
    if (b === 1) h += Math.sin(x * 0.21 + vnoise(x / 30, 9, S) * 6) * 1.5;
    const ds = Math.abs(x - mid); if (ds < 40) h = lerp(h, base - 2, smooth(1 - ds / 40) * 0.85);
    const de = Math.min(x, W - 1 - x);
    if (de < OC + 45) h = lerp(h, sea - 2, smooth(clamp((OC + 45 - de) / 45, 0, 1)));
    if (de < OC) h += smooth(1 - de / OC) * 30;
    hmap[x] = clamp(h, 30, H * 0.45); surf0[x] = Math.round(hmap[x]);
  }
  await step('Layering dirt and stone...', 0.1);
  const cliff = x => (biome[x] === 3 || biome[x] === 1 || Math.abs(x - mid) < 45) ? 0 : smooth(clamp((vnoise(x / 60, 7.7, S + 9) - 0.52) / 0.2, 0, 1));
  for (let x = 0; x < W; x++) {
    const c = cliff(x), h = hmap[x], dirtD = 7 + vnoise(x / 25, 4, S + 4) * 10;
    for (let y = Math.max(1, Math.floor(h) - 22); y < H; y++) {
      const depth = y - h; let d = depth;
      if (c > 0 && d < 20) d += (fbm(x / 16, y / 11, S + 11, 2) - 0.5) * 2 * c * 15;
      if (d < 0) continue;
      const bx = clamp(Math.round(x + (vnoise(x / 9, y / 9, S + 5) - 0.5) * 16), 0, W - 1), b = biome[bx];
      let t;
      if (y >= H - 3 - (hash2(x, y, S) < 0.5 ? 1 : 0)) t = T.BEDROCK;
      else if (y > H - 36 + (vnoise(x / 14, y / 9, S + 6) - 0.5) * 10) t = vnoise(x / 7, y / 7, S + 7) < 0.55 ? T.ASH : T.STONE;
      else if (b === 1) t = depth < 16 + vnoise(x / 20, 5, S + 8) * 8 ? T.SAND : depth < 52 + vnoise(x / 20, 6, S + 8) * 14 ? T.SANDSTONE : T.STONE;
      else if (b === 2) {
        if (depth < 9 + vnoise(x / 20, 5, S + 8) * 6) t = T.SNOW;
        else { const n = fbm(x / 22, y / 22, S + 12, 2); t = depth < 95 && n > 0.58 ? T.ICE : depth < dirtD + 14 && n < 0.42 ? T.SNOW : T.STONE; }
      } else {
        if (b === 3 && depth < 5 + vnoise(x / 15, 2, S + 8) * 5) t = T.SAND;
        else if (depth < dirtD) t = T.DIRT;
        else { const n = fbm(x / 24, y / 24, S + 13, 2); t = depth > dirtD + 45 ? (n < 0.28 ? T.DIRT : T.STONE) : (n + (depth - dirtD) / 30 * 0.35 > 0.62 ? T.STONE : T.DIRT); }
      }
      tiles[y * W + x] = t;
    }
    if ((x & 255) === 255) await step('Layering dirt and stone...', 0.1 + 0.12 * x / W);
  }
  const colTop = x => { for (let y = 1; y < H; y++) if (tiles[y * W + x]) return y; return H - 1; };

  await step('Digging ponds...', 0.24);
  for (let n = 0, tries = 0; n < Math.round(7 * W / 1600) && tries < 600; tries++) {
    const r = 5 + ((rng() * 5) | 0), x = OC + 60 + ((rng() * (W - 2 * OC - 120)) | 0);
    if (Math.abs(x - mid) < 50 || biome[x] !== 0 || cliff(x) > 0) continue;
    let mn = 1e9, mx = -1e9;
    for (let dx = -r - 2; dx <= r + 2; dx++) { const t = colTop(x + dx); mn = Math.min(mn, t); mx = Math.max(mx, t); }
    if (mx - mn > 3) continue;
    for (let dx = -r; dx <= r; dx++) {
      const dep = Math.round((1 - (dx / r) ** 2) * (2 + r * 0.45));
      for (let y = mn; y < mx; y++) tiles[y * W + x + dx] = 0;
      for (let y = mx; y <= mx + dep; y++) { tiles[y * W + x + dx] = 0; liq[y * W + x + dx] = 8; }
    }
    n++;
  }
  const orig = tiles.slice(); // terrain before caves: used to decide where background walls go

  await step('Carving caves...', 0.3);
  const carve = (cx, cy, r, minDepth) => {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (x < 2 || x >= W - 2 || y < 1 || y >= H - 5 || (x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      if (minDepth != null && y < surf0[x] + minDepth) continue;
      const i = y * W + x; if (tiles[i] !== T.BEDROCK) tiles[i] = 0;
    }
  };
  const worms = Math.floor(W * H / 5200);
  for (let k = 0; k < worms; k++) {
    const fromSurface = rng() < 0.09;
    let x = 20 + rng() * (W - 40), xi = x | 0;
    if (fromSurface && (biome[xi] === 3 || Math.abs(x - mid) < 30)) continue;
    let y = fromSurface ? surf0[xi] - 1 : surf0[xi] + 12 + rng() * (H - 60 - surf0[xi] - 12);
    let a = fromSurface ? Math.PI / 2 + (rng() - 0.5) * 1.2 : rng() * 6.283, r = 1.3 + rng() * 1.8;
    const len = 40 + ((rng() * 140) | 0);
    for (let s = 0; s < len; s++) {
      carve(x, y, r, fromSurface ? null : 5);
      a += (rng() - 0.5) * 0.55; x += Math.cos(a) * 1.3; y += Math.sin(a) * (fromSurface && s < 30 ? 1.2 : 0.95);
      r = clamp(r + (rng() - 0.5) * 0.35, 1.1, 3.4);
      if (y > H - 8 || y < 5 || x < 6 || x > W - 6) break;
      if (biome[x | 0] === 3 && y < surf0[x | 0] + 12) break;
    }
  }
  await step('Hollowing caverns...', 0.4);
  { // cellular-automata caverns in the deep layer
    const y0 = base + 50, y1 = H - 6; let ca = new Uint8Array(W * H).fill(1), cb = new Uint8Array(W * H).fill(1);
    const elig = new Uint8Array(W * H);
    for (let y = y0; y < y1; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x; elig[i] = fbm(x / 75, y / 48, S + 20, 2) > 0.52 ? 1 : 0; ca[i] = (!elig[i] || rng() < 0.47) ? 1 : 0; }
    for (let it = 0; it < 5; it++) {
      for (let y = y0; y < y1; y++) for (let x = 2; x < W - 2; x++) {
        const i = y * W + x, c = ca[i - W - 1] + ca[i - W] + ca[i - W + 1] + ca[i - 1] + ca[i + 1] + ca[i + W - 1] + ca[i + W] + ca[i + W + 1];
        cb[i] = c >= 5 ? 1 : c <= 3 ? 0 : ca[i];
      }
      const t = ca; ca = cb; cb = t;
      await step('Hollowing caverns...', 0.4 + it * 0.02);
    }
    for (let y = y0; y < y1; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x; if (!ca[i] && elig[i] && tiles[i] !== T.BEDROCK) tiles[i] = 0; }
  }

  await step('Seeding ore veins...', 0.52);
  const vein = (x, y, t, n) => {
    for (let k = 0; k < n; k++) {
      if (x > 1 && x < W - 2 && y > 1 && y < H - 4) { const i = y * W + x, c = tiles[i]; if (c === T.STONE || c === T.DIRT || c === T.ICE || c === T.SANDSTONE || c === T.ASH || c === T.SNOW) tiles[i] = t; }
      x += ((rng() * 3) | 0) - 1; y += ((rng() * 3) | 0) - 1;
    }
  };
  const A = W * H / 720000;
  const scatter = (t, count, s0, s1, dMin, yMax) => {
    for (let k = 0; k < count * A; k++) {
      const x = 4 + ((rng() * (W - 8)) | 0), ymin = surf0[x] + dMin; if (ymin >= yMax) continue;
      vein(x, ymin + ((rng() * (yMax - ymin)) | 0), t, s0 + ((rng() * (s1 - s0)) | 0));
    }
  };
  scatter(T.DIRT, 260, 20, 60, 25, H - 40); scatter(T.STONE, 200, 15, 40, 3, base + 60);
  scatter(T.COAL, 330, 8, 20, 4, H - 45); scatter(T.COPPER, 420, 8, 18, 6, H - 50); scatter(T.IRON, 330, 7, 15, 28, H - 45);
  scatter(T.GOLD, 210, 5, 11, 80, H - 40); scatter(T.LUMITE, 150, 4, 9, 150, H - 38);

  await step('Lifting islands into the sky...', 0.58);
  const islands = [];
  for (let k = 0, tries = 0; k < Math.max(3, Math.round(5 * W / 1600)) && tries < 200; tries++) {
    const cx = OC + 80 + ((rng() * (W - 2 * OC - 160)) | 0), cy = 26 + ((rng() * 20) | 0), hw = 12 + ((rng() * 10) | 0);
    if (Math.abs(cx - mid) < 60 || islands.some(q => Math.abs(q.x - cx) < 90)) continue;
    let ok = true; for (let dx = -hw; dx <= hw; dx++) if (surf0[cx + dx] - cy < 38) ok = false;
    if (!ok) continue;
    for (let dx = -hw; dx <= hw; dx++) {
      const e = 1 - (dx / hw) ** 2, top = cy + Math.round((vnoise((cx + dx) / 6, cy, S + 30) - 0.5) * 2.4);
      const dep = Math.round(Math.pow(e, 0.6) * (5 + hw * 0.35) + vnoise((cx + dx) / 4, 3, S + 31) * 2);
      for (let y = top; y < top + dep; y++) tiles[y * W + cx + dx] = (y - top < 3 || y - top < dep * 0.45) ? T.DIRT : T.STONE;
    }
    islands.push({ x: cx, y: cy }); k++;
  }

  await step('Filling oceans and lakes...', 0.63);
  for (let x = 0; x < W; x++) { if (biome[x] !== 3) continue; for (let y = sea; y < H && tiles[y * W + x] === 0; y++) liq[y * W + x] = 8; }
  const flood = (sx, sy, level, type, max) => {
    const st = [sy * W + sx], seen = new Set(st);
    for (let h = 0; h < st.length; h++) {
      if (st.length > max) return false;
      const i = st[h], x = i % W;
      for (const j of [i + 1, i - 1, i + W, i - W]) {
        const jy = (j / W) | 0, jx = j - jy * W;
        if (jy >= H - 3 || Math.abs(jx - x) > 1 || tiles[j] !== 0 || seen.has(j)) continue;
        if (liq[j]) { if ((liq[j] & 16) !== type) return false; continue; } // never let water and lava pools touch
        if (jy < level) continue;
        seen.add(j); st.push(j);
      }
    }
    if (st.length < 6) return false;
    for (const i of st) liq[i] = 8 | type; return true;
  };
  const pool = (count, yA, yB, type, max) => {
    for (let k = 0, tries = 0; k < count * A && tries < count * A * 30; tries++) {
      const x = 5 + ((rng() * (W - 10)) | 0); let y = yA(x) + ((rng() * Math.max(1, yB - yA(x))) | 0);
      if (y >= H - 6 || tiles[y * W + x] !== 0 || liq[y * W + x]) continue;
      while (y < H - 6 && tiles[(y + 1) * W + x] === 0) y++;
      if (flood(x, y, y - (1 + ((rng() * 4) | 0)), type, max)) k++;
    }
  };
  pool(90, x => surf0[x] + 30, H - 60, 0, 500);
  pool(40, () => H - 135, H - 42, 16, 400);
  for (let y = H - 40; y < H - 3; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (tiles[i] === 0) liq[i] = 24; }

  await step('Growing grass...', 0.7);
  const open = j => tiles[j] === 0 && liq[j] === 0;
  for (let x = 1; x < W - 1; x++) for (let y = 2; y < Math.min(H - 2, surf0[x] + 14); y++) {
    const i = y * W + x; if (tiles[i] !== T.DIRT) continue;
    if (open(i - 1) || open(i + 1) || open(i - W) || open(i + W) || open(i - W - 1) || open(i - W + 1)) tiles[i] = T.GRASS;
  }
  await step('Painting cave walls...', 0.74);
  for (let y = 3; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, o = orig[i];
    if (!o || !orig[i - W] || !orig[i + W] || !orig[i - 1] || !orig[i + 1] || !orig[i - 2 * W]) continue;
    walls[i] = o === T.DIRT ? 1 : (o === T.SAND || o === T.SANDSTONE) ? 3 : (o === T.SNOW || o === T.ICE) ? 4 : 2;
  }

  await step('Planting trees...', 0.8);
  for (let x = OC; x < W - OC; x++) {
    const b = biome[x]; if (b === 3 || Math.abs(x - mid) < 4) continue;
    const gy = colTop(x), g = tiles[gy * W + x];
    if (gy < 12 || liq[(gy - 1) * W + x]) continue;
    if ((g === T.GRASS && rng() < 0.17) || (g === T.SNOW && rng() < 0.12)) { if (growTree(x, gy, rng, put)) x += 1; }
    else if (g === T.SAND && b === 1 && rng() < 0.06) growCactus(x, gy, rng, put);
  }
  await step('Scattering flowers and vines...', 0.85);
  for (let x = 2; x < W - 2; x++) {
    const gy = colTop(x), i = gy * W + x; if (gy < 3 || tiles[i - W] !== 0 || liq[i - W]) continue;
    const g = tiles[i], r = rng();
    if (g === T.GRASS) { if (r < 0.42) put(x, gy - 1, T.TALLGRASS, (rng() * 4) | 0); else if (r < 0.53) put(x, gy - 1, T.TALLGRASS, 4 + ((rng() * 5) | 0)); else if (r < 0.56) put(x, gy - 1, T.MUSHROOM, 0); }
    else if (g === T.SAND && biome[x] === 1 && r < 0.06) put(x, gy - 1, T.TALLGRASS, 9);
  }
  for (let y = 2; y < H - 12; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x, t = tiles[i]; if (tiles[i + W] !== 0 || liq[i + W]) continue;
    let p = 0; if (t === T.GRASS) p = 0.45; else if ((t === T.DIRT || t === T.STONE) && y > surf0[x] + 4 && y < surf0[x] + 70) p = 0.03;
    if (p && rng() < p) { const n = 2 + ((rng() * 8) | 0); for (let k = 1; k <= n; k++) { const j = i + k * W; if (tiles[j] !== 0 || liq[j]) break; tiles[j] = T.VINE; } }
  }
  for (let k = 0; k < 900 * A; k++) { // a few mushrooms on dirt floors underground
    const x = 3 + ((rng() * (W - 6)) | 0), y = surf0[x] + 8 + ((rng() * 120) | 0), i = y * W + x;
    if (y < H - 50 && tiles[i] === 0 && !liq[i] && (tiles[i + W] === T.DIRT || tiles[i + W] === T.GRASS)) put(x, y, T.MUSHROOM, 0);
  }

  await step('Hiding treasure...', 0.9);
  const spots = (count, dMin, fn) => {
    for (let k = 0, tries = 0; k < count * A && tries < 40000; tries++) {
      const x = 4 + ((rng() * (W - 8)) | 0), y0 = surf0[x] + dMin, y = y0 + ((rng() * Math.max(1, H - 48 - y0)) | 0), i = y * W + x;
      if (tiles[i] || tiles[i + 1] || tiles[i - W] || tiles[i - W + 1] || liq[i] || liq[i + 1] || !isBlock[tiles[i + W]] || !isBlock[tiles[i + W + 1]]) continue;
      fn(x, y); k++;
    }
  };
  const placeChest = (x, y, loot) => { put(x, y - 1, T.CHEST, 0); put(x + 1, y - 1, T.CHEST, 1); put(x, y, T.CHEST, 2); put(x + 1, y, T.CHEST, 3); World.chests.set(x + ',' + (y - 1), loot); };
  spots(70, 10, (x, y) => placeChest(x, y, chestLoot(rng, clamp((y - base) / (H - base), 0, 1), false)));
  spots(55, 30, (x, y) => put(x, y, T.HEART, 0));
  for (const q of islands) { // island tops: grass, a tree and a treasure chest
    for (let dx = -30; dx <= 30; dx++) { const x = q.x + dx; for (let y = q.y - 4; y < q.y + 4; y++) { const i = y * W + x; if (tiles[i] === T.DIRT && tiles[i - W] === 0) tiles[i] = T.GRASS; } }
    const gy = colTop(q.x); if (tiles[gy * W + q.x + 1] && !tiles[(gy - 1) * W + q.x + 1] && !tiles[(gy - 1) * W + q.x]) placeChest(q.x, gy - 1, chestLoot(rng, 0.8, true));
    growTree(q.x - 5, colTop(q.x - 5), rng, put); growTree(q.x + 6, colTop(q.x + 6), rng, put);
  }
  World.spawnX = mid; World.spawnY = H - 1;
  for (let y = 1; y < H; y++) if (isBlock[tiles[y * W + mid]]) { World.spawnY = y; break; }
  for (let k = 1; k <= 3; k++) for (let dx = -1; dx <= 1; dx++) { const i = (World.spawnY - k) * W + mid + dx; if (!isBlock[tiles[i]]) { tiles[i] = 0; meta[i] = 0; } }

  await step('Letting the sun in...', 0.94);
  initLiquids();
  lightAll();
  await step('Done!', 1);
}
