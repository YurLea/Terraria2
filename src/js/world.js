'use strict';
/* =============================== GAME STATE CONTAINER =============================== */
const G = {
  state: 'title',          // title | gen | game
  tick: 0, frame: 0,
  cam: { x: 0, y: 0, shake: 0 },
  player: null,
  enemies: [], npcs: [], drops: [], projs: [], parts: [], texts: [],
  dlights: [],             // dynamic lights for this frame: {x,y (tile coords), r (light units)}
  paused: false, boss: null,
  dbg: { chunkRenders: 0, lightUpdates: 0, liquid: 0 }
};

/* =============================== WORLD =============================== */
// Tile data lives in flat typed arrays (index = y * w + x) with separate foreground and wall layers.
const World = {
  w: 0, h: 0, tiles: null, walls: null, meta: null, liq: null, sky: null, blk: null, explored: null,
  surf0: null, biome: null, base: 0, sea: 0, oceanW: 0, snowC: 0, desertC: 0, biomeHW: 0,
  seed: 0, seedStr: '', name: '', id: '', time: 0, day: 1, spawnX: 0, spawnY: 0, bed: null,
  chests: new Map(), flags: {},
  chunks: new Map(), lightDirty: new Set(), liqActive: [], liqFlag: null, mapCv: null, mapG: null,
  init(w, h) {
    this.w = w; this.h = h; const n = w * h;
    this.tiles = new Uint8Array(n); this.walls = new Uint8Array(n); this.meta = new Uint8Array(n); this.liq = new Uint8Array(n);
    this.sky = new Uint8Array(n); this.blk = new Uint8Array(n); this.explored = new Uint8Array(n); this.liqFlag = new Uint8Array(n);
    this.surf0 = new Int16Array(w); this.biome = new Uint8Array(w);
    this.chests = new Map(); this.flags = {}; this.chunks = new Map(); this.lightDirty = new Set(); this.liqActive = [];
    this.time = CFG.DAY_TICKS * 0.08; this.day = 1; this.bed = null;
    [this.mapCv, this.mapG] = mkCanvas(w, h);
  },
  // biome of a column: 0 forest, 1 desert, 2 snow, 3 ocean/beach
  biomeAt(x) {
    const de = Math.min(x, this.w - 1 - x);
    if (de < this.oceanW + 20) return 3;
    if (Math.abs(x - this.snowC) < this.biomeHW) return 2;
    if (Math.abs(x - this.desertC) < this.biomeHW) return 1;
    return 0;
  },
  fillBiomes() { for (let x = 0; x < this.w; x++) this.biome[x] = this.biomeAt(x); },
  // smooth [forest, desert, snow] weights used to cross-fade the parallax background
  biomeWeights(x) {
    const f = c => smooth(clamp((this.biomeHW - Math.abs(x - c)) / 30 + 0.5, 0, 1));
    const d = f(this.desertC), s = f(this.snowC);
    return [Math.max(0, 1 - d - s), d, s];
  }
};
const inb = (x, y) => x >= 0 && y >= 0 && x < World.w && y < World.h;
function tileAt(x, y) { if (x < 0 || x >= World.w || y >= World.h) return T.BEDROCK; if (y < 0) return 0; return World.tiles[y * World.w + x]; }
function wallAt(x, y) { return inb(x, y) ? World.walls[y * World.w + x] : 0; }
function metaAt(x, y) { return inb(x, y) ? World.meta[y * World.w + x] : 0; }
function solidAt(x, y) { return isSolidT[tileAt(x, y)] === 1; }
function liquidAt(x, y) { return inb(x, y) ? World.liq[y * World.w + x] : 0; }
// Notify systems that the cell changed: chunk redraw (incl. neighbours for autotiling), relight, liquids, minimap.
function touch(x, y) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) markChunk(x + dx, y + dy);
  World.lightDirty.add(((y >> 4) << 12) | (x >> 4));
  wakeLiquid(x, y);
  if (World.explored[y * World.w + x]) mapPx(x, y);
}
function setTile(x, y, id, m = 0) {
  if (!inb(x, y)) return;
  const i = y * World.w + x;
  if (World.tiles[i] === id && World.meta[i] === m) return;
  World.tiles[i] = id; World.meta[i] = m; touch(x, y);
}
function setWall(x, y, w) { if (!inb(x, y)) return; World.walls[y * World.w + x] = w; touch(x, y); }
function setMeta(x, y, m) { if (!inb(x, y)) return; World.meta[y * World.w + x] = m; markChunk(x, y); }
// origin (top-left) of the multi-tile object occupying x,y
function furnOrigin(x, y) { const d = TD[tileAt(x, y)], p = metaAt(x, y); return [x - (p % d.w), y - ((p / d.w) | 0)]; }

/* --- minimap pixels --- */
function mapColor(x, y) {
  const i = y * World.w + x, t = World.tiles[i];
  if (t) return TD[t].map;
  const l = World.liq[i]; if (l) return l & 16 ? '#f07a28' : '#3a66d8';
  const w = World.walls[i]; if (w) return WD[w].pal[0];
  return y < World.surf0[x] + CFG.SKY_DEPTH ? '#86b4ea' : '#17110f';
}
function mapPx(x, y) { World.mapG.fillStyle = mapColor(x, y); World.mapG.fillRect(x, y, 1, 1); }
function rebuildMap() {
  const g = World.mapG, W = World.w, H = World.h, img = g.createImageData(W, H), d = img.data, cache = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!World.explored[y * W + x]) continue;
    const c = mapColor(x, y); let rgb = cache.get(c); if (!rgb) { rgb = hex2rgb(c); cache.set(c, rgb); }
    const p = (y * W + x) * 4; d[p] = rgb[0]; d[p + 1] = rgb[1]; d[p + 2] = rgb[2]; d[p + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

/* =============================== CHUNK RENDERING =============================== */
// Static tiles + walls are pre-rendered into 256x256 canvases per chunk and only redrawn when flagged dirty.
function markChunk(x, y) { const c = World.chunks.get(((y >> 4) << 12) | (x >> 4)); if (c) c.dirty = true; }
function getChunk(cx, cy) {
  const k = (cy << 12) | cx; let c = World.chunks.get(k);
  if (!c) {
    if (World.chunks.size > 260) for (const [kk, cc] of World.chunks) if (cc.used < G.frame - 240) World.chunks.delete(kk);
    const [cv2, g] = mkCanvas(256, 256); c = { cv: cv2, g, dirty: true, cx, cy, used: 0 }; World.chunks.set(k, c);
  }
  if (c.dirty) renderChunk(c);
  c.used = G.frame; return c;
}
function renderChunk(c) {
  const g = c.g, W = World.w, H = World.h, tiles = World.tiles, walls = World.walls, meta = World.meta;
  g.clearRect(0, 0, 256, 256); c.dirty = false; G.dbg.chunkRenders++;
  for (let ly = 0; ly < 16; ly++) {
    const y = c.cy * 16 + ly; if (y >= H) break;
    for (let lx = 0; lx < 16; lx++) {
      const x = c.cx * 16 + lx; if (x >= W) break;
      const i = y * W + x, t = tiles[i], wl = walls[i], px = lx * 16, py = ly * 16, v = (hash2(x, y, 7) * 3) | 0;
      // neighbour tiles (-1 = outside the world, treated as connected)
      const nU = y > 0 ? tiles[i - W] : -1, nR = x < W - 1 ? tiles[i + 1] : -1, nD = y < H - 1 ? tiles[i + W] : -1, nL = x > 0 ? tiles[i - 1] : -1;
      const d = t ? TD[t] : null;
      let m = 0;
      if (d && d.kind === 'block') {
        const gl = t === T.GLASS, cn = n => n === -1 || (isBlock[n] && ((n === T.GLASS) === gl));
        m = (cn(nU) ? 1 : 0) | (cn(nR) ? 2 : 0) | (cn(nD) ? 4 : 0) | (cn(nL) ? 8 : 0);
      }
      if (wl && !(d && d.opaque && m === 15)) {
        const wc = (n, j) => n === -1 || isBlock[n] || walls[j] ? 1 : 0;
        const wm = wc(nU, i - W) | (wc(nR, i + 1) << 1) | (wc(nD, i + W) << 2) | (wc(nL, i - 1) << 3);
        const wd = WD[wl];
        let wcorn = 0;
        if (wd && wd.natural) {
          const diag = (dx, dy) => { const gx = x + dx, gy = y + dy; return gx < 0 || gy < 0 || gx >= W || gy >= H || isBlock[tiles[gy * W + gx]] || walls[gy * W + gx] !== 0; };
          if ((wm & 9) === 9 && !diag(-1, -1)) wcorn |= 1;
          if ((wm & 3) === 3 && !diag(1, -1)) wcorn |= 2;
          if ((wm & 6) === 6 && !diag(1, 1)) wcorn |= 4;
          if ((wm & 12) === 12 && !diag(-1, 1)) wcorn |= 8;
        }
        TileAtlas.draw(g, TileAtlas.get(128 + wl, wm, 0, v, wcorn), px, py);
        // Same irregular edge as foreground blocks, between two different
        // natural walls: a wiggly strip of the neighbour wall's colours
        // inside this wall instead of a perfectly straight border.
        if (wd && wd.natural) {
          const nws = [y > 0 ? walls[i - W] : 0, x < W - 1 ? walls[i + 1] : 0, y < H - 1 ? walls[i + W] : 0, x > 0 ? walls[i - 1] : 0];
          const nts = [nU, nR, nD, nL];
          for (let s = 0; s < 4; s++) {
            const nw = nws[s], nd = nw ? WD[nw] : null;
            if (!nd || nw === wl || !nd.natural || isBlock[nts[s]]) continue;
            const pal = nd.pal;
            let dep = 1 + ((hash2(x, y, wl * 7 + s * 131) * 2) | 0);
            for (let k2 = 0; k2 < 16; k2++) {
              if (hash2(x * 16 + k2, y * 16 + s, wl * 17 + s * 57) < 0.45) dep = clamp(dep + (hash2(x + k2 * 3, y + s * 29, wl * 13 + s) < 0.5 ? -1 : 1), 0, 3);
              for (let k = 0; k < dep; k++) {
                g.fillStyle = k === dep - 1 ? pal[3] : (hash2(x * 31 + k2 * 7, y * 17 + k * 3, nw * 3 + s * 71) < 0.3 ? pal[0] : pal[1]);
                if (s === 0) g.fillRect(px + k2, py + k, 1, 1);
                else if (s === 1) g.fillRect(px + 15 - k, py + k2, 1, 1);
                else if (s === 2) g.fillRect(px + k2, py + 15 - k, 1, 1);
                else g.fillRect(px + k, py + k2, 1, 1);
              }
            }
          }
        }
      }
      if (!d) continue;
      switch (d.kind) {
        case 'block': {
          let bl = 0;
          if (d.blend) { const dn = n => n === T.DIRT || n === T.GRASS; bl = (dn(nU) ? 1 : 0) | (dn(nR) ? 2 : 0) | (dn(nD) ? 4 : 0) | (dn(nL) ? 8 : 0); }
          let corners = 0;
          if (d.round) {
            if ((m & 9) === 9 && !isBlock[tileAt(x - 1, y - 1)]) corners |= 1;
            if ((m & 3) === 3 && !isBlock[tileAt(x + 1, y - 1)]) corners |= 2;
            if ((m & 6) === 6 && !isBlock[tileAt(x + 1, y + 1)]) corners |= 4;
            if ((m & 12) === 12 && !isBlock[tileAt(x - 1, y + 1)]) corners |= 8;
          }
          TileAtlas.draw(g, TileAtlas.get(t, m, bl, v, corners), px, py);
          // Irregular edge against a *different* block, like the exposed
          // silhouette against air but filled with the neighbour's colours:
          // the boundary between two solids wiggles instead of being a
          // perfectly straight grid line. (Atlas blend already paints
          // blend-tiles against dirt/grass; man-made square tiles stay crisp.)
          if (d.round && t !== T.GLASS) {
            const nbs = [nU, nR, nD, nL];
            for (let s = 0; s < 4; s++) {
              const nt = nbs[s], nd = nt > 0 ? TD[nt] : null;
              if (!nd || nt === t || !isBlock[nt] || !nd.round || nt === T.GLASS || !nd.pal) continue;
              if (d.blend && (nt === T.DIRT || nt === T.GRASS)) continue;
              const pal = nd.pal;
              let dep = 1 + ((hash2(x, y, t * 7 + s * 131) * 2) | 0);
              for (let i = 0; i < 16; i++) {
                if (hash2(x * 16 + i, y * 16 + s, t * 17 + s * 57) < 0.45) dep = clamp(dep + (hash2(x + i * 3, y + s * 29, t * 13 + s) < 0.5 ? -1 : 1), 0, 3);
                for (let k = 0; k < dep; k++) {
                  g.fillStyle = k === dep - 1 ? pal[3] : (hash2(x * 31 + i * 7, y * 17 + k * 3, nt * 3 + s * 71) < 0.3 ? pal[0] : pal[1]);
                  if (s === 0) g.fillRect(px + i, py + k, 1, 1);
                  else if (s === 1) g.fillRect(px + 15 - k, py + i, 1, 1);
                  else if (s === 2) g.fillRect(px + i, py + 15 - k, 1, 1);
                  else g.fillRect(px + k, py + i, 1, 1);
                }
              }
            }
          }
          break;
        }
        case 'tree':
          if (t === T.TREE) { const ty = meta[i] & 3; g.drawImage(meta[i] & 32 ? SPR.trunkBase[ty] : SPR.trunk[ty][v], px, py); }
          else g.drawImage(SPR.cactus[meta[i] & 16 ? 1 : 0], px, py);
          break;
        case 'plant':
          if (t === T.TALLGRASS || t === T.VINE) break; // wind-animated overlay
          g.drawImage(t === T.TALLGRASS ? SPR.plant[meta[i] % 10] : t === T.MUSHROOM ? SPR.mushroom : t === T.VINE ? SPR.vine[(x + y) & 1] : SPR.sapling, px, py); break;
        case 'torch': g.drawImage(SPR.furn[T.TORCH], px, py); break;
        case 'platform': { const pc = n => n === -1 || n === T.PLATFORM || isBlock[n]; g.drawImage(SPR.platform[(pc(nL) ? 1 : 0) | (pc(nR) ? 2 : 0)], px, py); break; }
        case 'climb': g.drawImage(SPR.furn[t], px, py); break;
        case 'furn': { const p = meta[i]; g.drawImage(SPR.furn[t], (p % d.w) * 16, ((p / d.w) | 0) * 16, 16, 16, px, py, 16, 16); break; }
      }
    }
  }
}

/* =============================== LIGHTING =============================== */
// Two channels per tile: "sky" (scaled by the sun at draw time, so day/night needs no recompute) and "blk" (torches,
// lava, glowing ore). Both are flood-filled: stepping into air costs 2, liquid 3, an opaque tile 6.
function isSkySrc(i, x, y) { return !isOpaqueT[World.tiles[i]] && World.walls[i] === 0 && !(World.liq[i] & 16) && y < World.surf0[x] + CFG.SKY_DEPTH; }
function emission(i) { const e = tileLight[World.tiles[i]]; return (World.liq[i] & 16) && e < 26 ? 26 : e; }
function propagate(arr, q, x0, y0, x1, y1) {
  const W = World.w, tiles = World.tiles, liq = World.liq;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], v = arr[i]; if (v <= 2) continue;
    const x = i % W, y = (i - x) / W;
    for (let k = 0; k < 4; k++) {
      const nx = k === 0 ? x - 1 : k === 1 ? x + 1 : x, ny = k === 2 ? y - 1 : k === 3 ? y + 1 : y;
      if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
      const j = ny * W + nx, nv = v - (isOpaqueT[tiles[j]] ? 6 : liq[j] ? 3 : 2);
      if (nv > arr[j]) { arr[j] = nv; q.push(j); }
    }
  }
}
// Recompute the box from scratch, seeding from its sources and from the (still valid) ring just outside it.
function relight(x0, y0, x1, y1) {
  const W = World.w, H = World.h, sky = World.sky, blk = World.blk;
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W - 1, x1); y1 = Math.min(H - 1, y1);
  const qs = [], qb = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x;
    if (isSkySrc(i, x, y)) { sky[i] = CFG.LIGHT_MAX; qs.push(i); } else sky[i] = 0;
    const e = emission(i); blk[i] = e; if (e) qb.push(i);
  }
  const ring = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = y * W + x; if (sky[i] > 2) qs.push(i); if (blk[i] > 2) qb.push(i); };
  for (let x = x0 - 1; x <= x1 + 1; x++) { ring(x, y0 - 1); ring(x, y1 + 1); }
  for (let y = y0; y <= y1; y++) { ring(x0 - 1, y); ring(x1 + 1, y); }
  propagate(sky, qs, x0, y0, x1, y1); propagate(blk, qb, x0, y0, x1, y1);
}
function lightAll() {
  const W = World.w, H = World.h, sky = World.sky, blk = World.blk, qs = [], qb = [];
  sky.fill(0); blk.fill(0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (isSkySrc(i, x, y)) sky[i] = CFG.LIGHT_MAX;
    const e = emission(i); if (e) { blk[i] = e; qb.push(i); }
  }
  // only sky cells on the boundary of the lit region need to seed the flood
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (sky[i] !== CFG.LIGHT_MAX) continue;
    if ((x > 0 && !sky[i - 1]) || (x < W - 1 && !sky[i + 1]) || (y < H - 1 && !sky[i + W]) || (y > 0 && !sky[i - W])) qs.push(i);
  }
  propagate(sky, qs, 0, 0, W - 1, H - 1); propagate(blk, qb, 0, 0, W - 1, H - 1);
  World.lightDirty.clear();
}
// Dirty light chunks: a change inside a chunk can affect at most 16 tiles around it (32 light / 2 per tile).
function processLight(max) {
  let n = 0;
  for (const k of World.lightDirty) {
    World.lightDirty.delete(k);
    const cx = k & 4095, cy = k >> 12;
    relight(cx * 16 - 16, cy * 16 - 16, cx * 16 + 31, cy * 16 + 31);
    G.dbg.lightUpdates++;
    if (++n >= max) break;
  }
}
// Daylight factor (0.22 at night .. 1 at noon) from the day fraction
function sunLevel(f) {
  const D = CFG.DAY_FRAC, e = 0.05;
  if (f < D) return Math.min(1, 0.4 + Math.min(f, D - f) / e * 0.6);
  return Math.max(0.28, 0.4 - Math.min(f - D, 1 - f) / e * 0.12);
}
const dayFrac = () => World.time / CFG.DAY_TICKS;
const isNight = () => dayFrac() >= CFG.DAY_FRAC;
function lightAt(x, y) { if (!inb(x, y)) return y < 0 ? CFG.LIGHT_MAX : 0; const i = y * World.w + x; return Math.max(World.sky[i] * sunLevel(dayFrac()), World.blk[i]); }

const LightR = { cv: null, g: null, img: null, w: 0, h: 0 };
// Draws the darkness overlay: one pixel per tile, stretched with bilinear filtering for smooth falloff.
function drawLight(x0, y0, x1, y1) {
  const w = x1 - x0 + 1, h = y1 - y0 + 1, L = LightR;
  if (w !== L.w || h !== L.h) { [L.cv, L.g] = mkCanvas(w, h); L.img = L.g.createImageData(w, h); L.w = w; L.h = h; }
  const d = L.img.data, W = World.w, H = World.h, sky = World.sky, blk = World.blk, ex = World.explored, sun = sunLevel(dayFrac()), LM = CFG.LIGHT_MAX;
  for (let yy = 0; yy < h; yy++) {
    const y = y0 + yy;
    for (let xx = 0; xx < w; xx++) {
      const x = x0 + xx; let l;
      if (y < 0) l = LM * sun; else if (x < 0 || x >= W || y >= H) l = 0;
      else { const i = y * W + x, s = sky[i] * sun, b = blk[i]; l = s > b ? s : b; if (l > 4 && !ex[i]) { ex[i] = 1; mapPx(x, y); } }
      const p = (yy * w + xx) * 4;
      d[p] = 3; d[p + 1] = 4; d[p + 2] = 12; d[p + 3] = l >= 30 ? 0 : 255 - l * 8.5;
    }
  }
  if (G.dlights.length) { // moving lights (held torch, projectiles, boss): a small flood fill over the visible grid
    const n = w * h, tiles = World.tiles; if (!L.dyn || L.dyn.length < n) L.dyn = new Float32Array(n);
    const dyn = L.dyn, q = []; dyn.fill(0, 0, n);
    for (const dl of G.dlights) { // seed the four cells around the source so the glow glides instead of stepping
      const fx = dl.x - 0.5, fy = dl.y - 0.5, bx = Math.floor(fx), by = Math.floor(fy);
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const x = bx + i, y = by + j; if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        const v = dl.r - Math.hypot(x - fx, y - fy) * 2.2, k = (y - y0) * w + (x - x0); if (v > dyn[k]) { dyn[k] = v; q.push(k); }
      }
    }
    for (let hd = 0; hd < q.length; hd++) {
      const k = q[hd], v = dyn[k]; if (v <= 2) continue;
      const x = k % w, y = (k - x) / w;
      for (let s = 0; s < 4; s++) {
        const nx = s === 0 ? x - 1 : s === 1 ? x + 1 : x, ny = s === 2 ? y - 1 : s === 3 ? y + 1 : y; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const wx = x0 + nx, wy = y0 + ny, nv = v - (wx >= 0 && wy >= 0 && wx < W && wy < H && isOpaqueT[tiles[wy * W + wx]] ? 6 : 2), nk = ny * w + nx;
        if (nv > dyn[nk]) { dyn[nk] = nv; q.push(nk); }
      }
    }
    for (let k = 0; k < n; k++) {
      const l = dyn[k]; if (l <= 0) continue;
      const a = l >= 30 ? 0 : 255 - l * 8.5; if (a < d[k * 4 + 3]) d[k * 4 + 3] = a;
      if (l > 4) { const wx = x0 + k % w, wy = y0 + ((k / w) | 0); if (wx >= 0 && wy >= 0 && wx < W && wy < H && !ex[wy * W + wx]) { ex[wy * W + wx] = 1; mapPx(wx, wy); } }
    }
  }
  L.g.putImageData(L.img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(L.cv, 0, 0, w, h, x0 * TS, y0 * TS, w * TS, h * TS);
  ctx.imageSmoothingEnabled = false;
}

/* =============================== LIQUIDS =============================== */
// Cell value: low nibble = level 0..8, bit 4 = lava. Cellular flow: fall, then level out sideways.
function initLiquids() {
  // Active queues are runtime state, not part of the saved tile arrays.
  World.liqActive = []; World.liqFlag.fill(0);
  for (let i = 0; i < World.liq.length; i++) {
    if (!(World.liq[i] & 15) || isSolidT[World.tiles[i]]) continue;
    World.liqFlag[i] = 1; World.liqActive.push(i);
  }
}
function wakeLiquid(x, y) {
  const W = World.w, liq = World.liq, fl = World.liqFlag, tiles = World.tiles;
  const queue = (cx, cy) => { const i = cy * W + cx; if (liq[i] && !fl[i]) { fl[i] = 1; World.liqActive.push(i); } };
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue;
    queue(nx, ny);
  }
  // A change several tiles below a settled pool must still wake it: if the
  // tiles directly under the water are already empty, a ±1 neighbourhood
  // never reaches the surface cell, so scan up each neighbouring column
  // through empty cells and wake the first liquid cell found.
  for (let cx = x - 1; cx <= x + 1; cx++) {
    if (cx < 0 || cx >= W) continue;
    for (let ny = y - 1; ny >= 0; ny--) {
      const i = ny * W + cx;
      if (isSolidT[tiles[i]]) break;
      if (liq[i]) { queue(cx, ny); break; }
    }
  }
}
function updateLiquids() {
  const list = World.liqActive; G.dbg.liquid = list.length; if (!list.length) return;
  const W = World.w, H = World.h, liq = World.liq, tiles = World.tiles, fl = World.liqFlag;
  const n = Math.min(list.length, 3000); World.liqActive = list.slice(n); G.dbg.liquid = list.length;
  const changedCells = new Set();
  const write = (j, value) => { if (liq[j] !== value) { liq[j] = value; changedCells.add(j); } };
  for (let a = 0; a < n; a++) {
    const i = list[a]; fl[i] = 0;
    const v = liq[i]; if (!v || isSolidT[tiles[i]]) continue;
    let lvl = v & 15; const ty = v & 16, x = i % W, y = (i - x) / W;
    const meet = (j, jx, jy) => { // water touching lava makes obsidian
      // Always solidify the lava cell, independently of queue order.
      const lava = ty ? i : j, lx = lava % W, ly = (lava - lx) / W;
      write(j, 0); write(i, 0); setTile(lx, ly, T.OBSIDIAN); lvl = 0;
      if (G.state === 'game') { Snd.play('splash'); if (typeof burst === 'function') burst(jx * TS + 8, jy * TS + 8, '#c8c8d8', 6, 1.5); }
    };
    if (y + 1 < H) {
      const j = i + W;
      if (!isSolidT[tiles[j]]) {
        const vj = liq[j], lj = vj & 15;
        if (lj && (vj & 16) !== ty) meet(j, x, y + 1);
        else if (lj < 8) { const m = Math.min(lvl, 8 - lj); write(j, (lj + m) | ty); lvl -= m; }
      }
    }
    if (lvl > 0) {
      const first = ((x + y + G.tick) & 1) ? -1 : 1;
      for (let s = 0; s < 2 && lvl > 0; s++) {
        const dir = s ? -first : first, nx = x + dir; if (nx < 0 || nx >= W) continue;
        const j = i + dir; if (isSolidT[tiles[j]]) continue;
        const vj = liq[j], lj = vj & 15;
        if (lj && (vj & 16) !== ty) { meet(j, nx, y); break; }
        const diff = lvl - lj;
        if (diff >= 2) { const m = diff >> 1; write(j, (lj + m) | ty); lvl -= m; }
        else if (diff === 1 && lj > 0) {
          // Carry a unit along a connected surface to prevent a stable staircase
          // of one-unit differences from trapping a mound in the middle of a pool.
          for (let sx = nx + dir; sx >= 0 && sx < W; sx += dir) {
            const k = y * W + sx, kv = liq[k], kl = kv & 15;
            if (isSolidT[tiles[k]] || (kl && (kv & 16) !== ty) || kl >= lvl) break;
            if (kl < lvl - 1) { write(k, (kl + 1) | ty); lvl--; break; }
          }
        }
        else if (lvl === 1 && lj === 0 && y + 1 < H && !isSolidT[tiles[j + W]] && (liq[j + W] & 15) < 8) {
          // A last unit may spill over a ledge, but never evaporates on flat ground.
          write(j, 1 | ty); lvl = 0;
        }
      }
    }
    write(i, lvl ? lvl | ty : 0);
  }
  for (const i of changedCells) {
    const x = i % W, y = (i - x) / W;
    World.lightDirty.add(((y >> 4) << 12) | (x >> 4));
    if (World.explored[i]) mapPx(x, y);
    wakeLiquid(x, y);
  }
}
function drawLiquids(x0, y0, x1, y1) {
  const W = World.w, liq = World.liq; x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W - 1, x1); y1 = Math.min(World.h - 1, y1);
  const lava = [], t = G.tick >> 4;
  ctx.fillStyle = 'rgba(35,92,184,0.7)';
  const tops = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const v = liq[y * W + x]; if (!v || solidAt(x, y)) continue;
    const above = y > 0 && (liq[(y - 1) * W + x] & 15) > 0 && (liq[(y - 1) * W + x] & 16) === (v & 16), h = (v & 15) * 2;
    if (v & 16) { lava.push(x, y, h, above ? 0 : 1); continue; }
    ctx.fillRect(x * TS, y * TS + 16 - h, 16, h);
    // A subtle depth tint separates submerged silhouettes from the far background.
    if (above) {
      ctx.fillStyle = 'rgba(12,48,109,0.18)'; ctx.fillRect(x * TS, y * TS + 16 - h, 16, h);
      ctx.fillStyle = 'rgba(35,92,184,0.7)';
    }
    if (!above) tops.push(x * TS, y * TS + 16 - h);
  }
  ctx.fillStyle = 'rgba(170,214,255,0.75)';
  for (let i = 0; i < tops.length; i += 2) {
    ctx.fillRect(tops[i], tops[i + 1], 16, 1);
    const glint = (Math.floor(G.tick / 6) + tops[i] / TS * 3) & 15;
    ctx.fillStyle = 'rgba(210,236,255,0.45)'; ctx.fillRect(tops[i] + glint, tops[i + 1] + 1, Math.min(4, 16 - glint), 1);
    ctx.fillStyle = 'rgba(170,214,255,0.75)';
  }
  for (let i = 0; i < lava.length; i += 4) {
    const x = lava[i], y = lava[i + 1], h = lava[i + 2];
    ctx.fillStyle = '#e8641e'; ctx.fillRect(x * TS, y * TS + 16 - h, 16, h);
    if (hash2(x, y, t) < 0.3) { ctx.fillStyle = '#ffb040'; ctx.fillRect(x * TS + ((hash2(x, y, t + 9) * 12) | 0), y * TS + 16 - h + ((hash2(x, y, t + 5) * Math.max(1, h - 3)) | 0), 3, 2); }
    if (lava[i + 3]) { ctx.fillStyle = '#ffd860'; ctx.fillRect(x * TS, y * TS + 16 - h, 16, 2); }
  }
}

/* =============================== WORLD DRAWING =============================== */
function drawChunks(x0, y0, x1, y1) {
  const cx0 = Math.max(0, x0 >> 4), cy0 = Math.max(0, y0 >> 4), cx1 = Math.min((World.w - 1) >> 4, x1 >> 4), cy1 = Math.min((World.h - 1) >> 4, y1 >> 4);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) ctx.drawImage(getChunk(cx, cy).cv, cx * 256, cy * 256);
}
// Things that overflow their tile (tree canopies, branches, cactus arms) or animate (torch flames)
function drawTileOverlays(x0, y0, x1, y1) {
  const W = World.w, tiles = World.tiles, meta = World.meta;
  x0 = Math.max(0, x0 - 3); x1 = Math.min(W - 1, x1 + 3); y0 = Math.max(0, y0 - 1); y1 = Math.min(World.h - 1, y1 + 5);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x, t = tiles[i]; if (t < T.TREE) continue;
    if (t === T.TREE) {
      const m = meta[i], ty = m & 3;
      if (m & 4) ctx.drawImage(SPR.branch[ty][0], (x - 1) * TS, y * TS);
      if (m & 8) ctx.drawImage(SPR.branch[ty][1], (x + 1) * TS, y * TS);
      if (m & 16) { const cn = SPR.canopy[ty][(m >> 6) % SPR.canopy[ty].length], sway = Math.round(Math.sin(G.tick * 0.025 + x * 0.7) * 1.5); ctx.drawImage(cn, x * TS + 8 - (cn.width >> 1) + sway, y * TS + 15 - cn.height); }
    } else if (t === T.CACTUS) {
      const m = meta[i];
      if (m & 4) ctx.drawImage(SPR.cactusArm[0], (x - 1) * TS, y * TS);
      if (m & 8) ctx.drawImage(SPR.cactusArm[1], (x + 1) * TS, y * TS);
    } else if (t === T.TALLGRASS || t === T.VINE) {
      const sp = t === T.TALLGRASS ? SPR.plant[meta[i] % 10] : SPR.vine[(x + y) & 1];
      const wind = Math.sin(G.tick * 0.035 + x * 0.55 + y * 0.2);
      for (let strip = 0; strip < 4; strip++) {
        const shift = Math.round(wind * (t === T.VINE ? strip : 3 - strip) * 0.55);
        ctx.drawImage(sp, 0, strip * 4, 16, 4, x * TS + shift, y * TS + strip * 4, 16, 4);
      }
    } else if (t === T.TORCH) ctx.drawImage(SPR.flame[((G.tick >> 3) + x * 7 + y * 3) % 3], x * TS + 4, y * TS - 2);
  }
}

/* =============================== SKY + PARALLAX BACKGROUND =============================== */
const Sky = {
  stars: [], clouds: [], bg: null, bgG: null, tmp: null, tmpG: null,
  init() {
    const r = mulberry32(4242);
    for (let i = 0; i < 150; i++) this.stars.push({ x: r(), y: r() * 0.8, b: 0.4 + r() * 0.6, s: r() < 0.12 ? 2 : 1, p: r() * 6.28 });
    for (let i = 0; i < 16; i++) this.clouds.push({ x: r() * 2000, y: r(), sp: 0.03 + r() * 0.07, i: (r() * 6) | 0, d: 0.3 + r() * 0.7 });
  },
  colors(s) {
    const N = ['#05071a', '#151d44'], K = ['#50529b', '#efa183'], D = ['#626deb', '#a3d0ef'];
    if (s < 0.45) { const t = clamp((s - 0.28) / 0.17, 0, 1); return [mixHex(N[0], K[0], t), mixHex(N[1], K[1], t)]; }
    const t = clamp((s - 0.45) / 0.4, 0, 1); return [mixHex(K[0], D[0], t), mixHex(K[1], D[1], t)];
  },
  // camx/camy: camera top-left in game px; horizon: screen y (game px) of the world's base surface; bw: biome weights
  draw(camx, camy, horizon, bw, f, caveY) {
    const gw = Math.ceil(View.gw), gh = Math.ceil(View.gh);
    if (!this.bg || this.bg.width !== gw || this.bg.height !== gh) { [this.bg, this.bgG] = mkCanvas(gw, gh);[this.tmp, this.tmpG] = mkCanvas(gw, gh); }
    const g = this.bgG, t = this.tmpG, s = sunLevel(f), [ct, cb] = this.colors(s), D = CFG.DAY_FRAC;
    const gr = g.createLinearGradient(0, 0, 0, gh); gr.addColorStop(0, ct); gr.addColorStop(1, cb);
    g.fillStyle = gr; g.fillRect(0, 0, gw, gh);
    if (s < 0.6) { // stars
      const a = clamp((0.6 - s) / 0.3, 0, 1);
      for (const st of this.stars) { g.globalAlpha = a * st.b * (0.7 + 0.3 * Math.sin(G.frame * 0.03 + st.p)); g.fillStyle = '#ffffff'; g.fillRect((st.x * gw) | 0, (st.y * gh) | 0, st.s, st.s); }
      g.globalAlpha = 1;
    }
    const vy = (horizon - gh * 0.6) * 0.06;
    if (f < D) { const p = f / D; g.drawImage(SPR.sun, Math.round(lerp(-30, gw, p)), Math.round(gh * 0.5 - Math.sin(p * Math.PI) * gh * 0.4 + vy)); }
    else { const p = (f - D) / (1 - D); g.drawImage(SPR.moon, Math.round(lerp(-24, gw, p)), Math.round(gh * 0.48 - Math.sin(p * Math.PI) * gh * 0.38 + vy)); }
    t.clearRect(0, 0, gw, gh);
    const span = gw + 400;
    for (const c of this.clouds) {
      const sp = SPR.cloud[c.i], x = (((c.x + G.frame * c.sp - camx * 0.06 * c.d) % span) + span) % span - 120;
      t.globalAlpha = 0.55 + c.d * 0.4; t.drawImage(sp, Math.round(x), Math.round(c.y * gh * 0.42 + vy * 2 + 6));
    }
    t.globalAlpha = 1;
    const order = [0, 1, 2].sort((a, b) => bw[b] - bw[a]);
    for (let l = 0; l < 3; l++) {
      // Far layers sit lower than their ridges alone would suggest: shifting
      // them down hides most of their flat faces behind the nearer ridges and
      // the forest, so no grey valley patches show between the backgrounds —
      // only the distant peaks themselves remain visible above the near ridges.
      const pf = [0.06, 0.13, 0.26][l], top = Math.round(gh * 0.6 - [105, 100, 92][l] + (horizon - gh * 0.6) * [0.1, 0.2, 0.36][l]);
      const ox = -(((camx * pf) % 512) + 512) % 512;
      order.forEach((b, k) => {
        if (k > 0 && bw[b] < 0.02) return;
        const im = SPR.mtn[b][l]; t.globalAlpha = k === 0 ? 1 : clamp(bw[b] * 1.6, 0, 1);
        for (let x = ox; x < gw; x += 512) t.drawImage(im, Math.round(x), top);
        // Stretch the bottom strip of the sprite (not a single row) down to
        // the screen edge: the layer's shading variation survives as strata,
        // instead of one stretched row leaving a flat/striped void below the
        // mountains that foreground trees appeared to float over. The stretch
        // starts 64px above the sprite's bottom edge so no seam shows there.
        if (top + im.height < gh) for (let x = ox; x < gw; x += 512)
          t.drawImage(im, 0, im.height - 64, 512, 64, Math.round(x), top + im.height - 64, 512, gh - top - im.height + 64);
      });
      t.globalAlpha = 1;
    }
    for (let layer = 0; layer < 2; layer++) {
      if (bw[0] < 0.01 || !SPR.forest) continue;
      const pf = layer ? 0.32 : 0.20, top = Math.round(gh * 0.6 - 150 + (horizon - gh * 0.6) * (layer ? 0.65 : 0.48));
      const ox = -(((camx * pf) % 512) + 512) % 512;
      t.globalAlpha = bw[0] * (layer ? 0.85 : 0.65);
      const im = SPR.forest[layer];
      for (let x = ox; x < gw; x += 512) {
        t.drawImage(im, Math.round(x), top);
        for (let y = top + im.height; y < gh; y += 32)
          t.drawImage(im, 0, im.height - 32, 512, 32, Math.round(x), y, 512, 32);
      }
    }
    t.globalAlpha = 1;
    // tint clouds + mountains for dusk and night
    t.globalCompositeOperation = 'source-atop';
    const na = clamp((0.85 - s) / 0.63, 0, 1) * 0.8, da = Math.max(0, 1 - Math.abs(s - 0.5) / 0.22) * 0.28;
    if (da > 0) { t.fillStyle = 'rgba(240,130,70,' + da + ')'; t.fillRect(0, 0, gw, gh); }
    if (na > 0) { t.fillStyle = 'rgba(8,12,40,' + na + ')'; t.fillRect(0, 0, gw, gh); }
    t.globalCompositeOperation = 'source-over';
    g.drawImage(this.tmp, 0, 0);
    if (caveY != null && caveY < gh) { // underground backdrop
      for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(22,17,15,' + (i + 1) / 7 + ')'; g.fillRect(0, caveY - 48 + i * 8, gw, 8); }
      g.fillStyle = '#16110f'; g.fillRect(0, Math.max(0, caveY), gw, gh);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0, gw, gh, 0, 0, gw * View.scale, gh * View.scale);
  }
};
Sky.init();
