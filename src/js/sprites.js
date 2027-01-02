'use strict';
/* =============================== SPRITES (all art is drawn by code and cached) =============================== */
// Small pixel buffer used to "paint" sprites, with helpers and an automatic outline pass.
class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
  get(x, y) { return (x >= 0 && y >= 0 && x < this.w && y < this.h) ? this.d[y * this.w + x] : null; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  line(x0, y0, x1, y1, c, t = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); if (t > 1) this.rect(x, y, t, t, c); else this.set(x, y, c); }
  }
  disc(cx, cy, r, c) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.3) this.set(x, y, c); }
  curve(x0, y0, cx, cy, x1, y1, c, t = 1) {
    for (let i = 0; i <= 28; i++) {
      const u = i / 28, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), d = u * u;
      const x = Math.round(a * x0 + b * cx + d * x1), y = Math.round(a * y0 + b * cy + d * y1);
      if (t > 1) this.rect(x, y, t, t, c); else this.set(x, y, c);
    }
  }
  outline(c) {
    const o = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (!this.get(x, y) && (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1))) o.push(y * this.w + x);
    for (const i of o) this.d[i] = c;
    return this;
  }
  mirror() { const p = new Pix(this.w, this.h); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) p.d[y * this.w + (this.w - 1 - x)] = this.d[y * this.w + x]; return p; }
  blit(g, ox = 0, oy = 0) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const c = this.d[y * this.w + x]; if (c) { g.fillStyle = c; g.fillRect(ox + x, oy + y, 1, 1); } } }
  canvas() { const [c, g] = mkCanvas(this.w, this.h); this.blit(g); return c; }
}
function R(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function artSprite(rows, pal) { const p = new Pix(rows[0].length, rows.length); rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (pal[r[x]]) p.set(x, y, pal[r[x]]); }); return p.canvas(); }

// ---- tile textures ----
function paintArt(p, art, pal, r, v, ore) {
  const [dk, md, lt] = pal;
  const sp = (c, n, len) => { for (let i = 0; i < n; i++) { const x = r() * 16 | 0, y = r() * 16 | 0, l = 1 + (r() * len | 0), hz = r() < 0.6; for (let k = 0; k < l; k++) p.set((x + (hz ? k : 0)) & 15, (y + (hz ? 0 : k)) & 15, c); } };
  p.rect(0, 0, 16, 16, md);
  switch (art) {
    case 'dirt':
      // Small, low-contrast clusters read as soil rather than a grid of pebbles.
      sp(shade(md, 0.92), 24, 3); sp(dk, 8, 2); sp(lt, 5, 2);
      for (let i = 0; i < 3; i++) {
        const x = r() * 14 | 0, y = r() * 14 | 0;
        p.rect(x, y, 2, 2, dk); p.set(x, y, shade(md, 1.12));
      }
      break;
    case 'ore':
    case 'stone':
      for (let i = 0; i < 4; i++) {
        const x = r() * 12 | 0, y = r() * 13 | 0, w = 3 + (r() * 3 | 0), h = 2 + (r() * 2 | 0);
        p.rect(x, y, w, h, lt); p.rect(x + 1, y + h, w, 1, dk); p.rect(x + w, y + 1, 1, h, dk); p.set(x, y, md);
      }
      sp(dk, 6, 2);
      if (art === 'ore') {
        const n = 4 + (r() * 2 | 0);
        for (let i = 0; i < n; i++) {
          const x = 1 + (r() * 12 | 0), y = 1 + (r() * 12 | 0);
          p.set(x, y, ore[2]); p.set(x + 1, y, ore[1]); p.set(x, y + 1, ore[1]); p.set(x + 1, y + 1, ore[1]); p.set(x + 2, y + 1, ore[0]);
          if (r() < 0.6) { p.set(x + 1, y + 2, ore[0]); p.set(x + 2, y, ore[1]); }
        }
      }
      break;
    case 'sand': for (let i = 0; i < 256; i++) { const q = r(); if (q < 0.13) p.d[i] = dk; else if (q < 0.26) p.d[i] = lt; } break;
    case 'strata':
      for (let y = 0; y < 16; y++) p.rect(0, y, 16, 1, [md, shade(md, 0.92), shade(md, 1.08), md][((y + v * 2) >> 1) & 3]);
      sp(dk, 5, 3); sp(lt, 4, 3); break;
    case 'snow': sp(dk, 5, 2); sp(lt, 7, 2); break;
    case 'ice':
      for (let i = 0; i < 3; i++) { const x0 = r() * 16 | 0, y0 = r() * 10 | 0; for (let k = 0; k < 6; k++) p.set((x0 - k) & 15, (y0 + k) & 15, lt); }
      sp(dk, 5, 2); break;
    case 'obsidian':
      sp(dk, 10, 2);
      for (let i = 0; i < 2; i++) { const x0 = 3 + (r() * 12 | 0), y0 = r() * 12 | 0; for (let k = 0; k < 3; k++) p.set((x0 - k) & 15, (y0 + k) & 15, lt); }
      break;
    case 'log':
      for (let x = 0; x < 16; x++) p.rect(x, 0, 1, 16, [md, md, dk, md, lt, md, md, dk][(x + v * 3) & 7]);
      sp(dk, 5, 3); sp(md, 6, 3); break;
    case 'planks':
      for (let b = 0; b < 4; b++) {
        const y0 = b * 4; p.rect(0, y0, 16, 3, [md, shade(md, 0.93), shade(md, 1.06), md][(b + v) & 3]); p.rect(0, y0 + 3, 16, 1, dk);
        const jx = (b * 5 + v * 3 + 3) & 15; p.rect(jx, y0, 1, 3, dk); p.set((jx + 2) & 15, y0 + 1, lt); p.set((jx + 9) & 15, y0, lt);
      }
      break;
    case 'brick':
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const row = y >> 2, xx = (x + (row & 1 ? 4 : 0)) & 7;
        if ((y & 3) === 3 || xx === 7) p.set(x, y, dk);
        else if ((y & 3) === 0) p.set(x, y, lt);
        else if (hash2((x + (row & 1 ? 4 : 0)) >> 3, row, v * 13 + 3) < 0.3) p.set(x, y, shade(md, 0.93));
      }
      break;
    case 'glass':
      p.rect(0, 0, 16, 16, 'rgba(190,228,245,0.22)');
      p.line(3, 8, 8, 3, 'rgba(255,255,255,0.55)'); p.line(9, 13, 13, 9, 'rgba(255,255,255,0.35)'); break;
    case 'vplanks':
      for (let x = 0; x < 16; x++) {
        const edge = x & 7;
        p.rect(x, 0, 1, 16, edge === 7 ? dk : edge === 0 ? lt : edge === 6 ? shade(md, 0.85) : md);
      }
      for (let i = 0; i < 4; i++) {
        const x = 2 + (r() * 12 | 0), y = r() * 12 | 0;
        p.rect(x, y, 1, 3 + (r() * 4 | 0), shade(md, 0.88));
      }
      break;
    case 'pane':
      p.rect(0, 0, 16, 16, 'rgba(150,200,225,0.30)');
      for (let i = 0; i < 16; i++) { p.set(i, 0, md); p.set(i, 8, md); p.set(0, i, md); p.set(8, i, md); }
      p.line(2, 5, 5, 2, 'rgba(255,255,255,0.4)'); p.line(10, 14, 14, 10, 'rgba(255,255,255,0.3)'); break;
  }
}
// Builds the 16x16 sprite for a block given its 4-bit neighbour mask (1=up 2=right 4=down 8=left connected)
// and a 4-bit "dirt neighbour" mask used to blend stone-like tiles into dirt.
function buildTileSprite(id, mask, bl, v, corners = 0) {
  const d = TD[id], p = new Pix(16, 16);
  paintArt(p, d.art, d.pal, mulberry32(id * 7919 + v * 104729 + 17), v, d.ore);
  const r = mulberry32(id * 31 + mask * 977 + bl * 131 + v * 613 + 5);
  const U = !(mask & 1), Rr = !(mask & 2), D = !(mask & 4), L = !(mask & 8);
  if (d.blend && bl) {
    const dp = TD[T.DIRT].pal;
    for (let s = 0; s < 4; s++) if (bl & (1 << s)) {
      let dep = 1 + (r() * 2 | 0);
      for (let i = 0; i < 16; i++) {
        if (r() < 0.45) dep = clamp(dep + (r() < 0.5 ? -1 : 1), 1, 3);
        for (let k = 0; k <= dep; k++) {
          const c = k === dep ? d.pal[0] : (r() < 0.25 ? dp[0] : dp[1]);
          if (s === 0) p.set(i, k, c); else if (s === 1) p.set(15 - k, i, c); else if (s === 2) p.set(i, 15 - k, c); else p.set(k, i, c);
        }
      }
    }
  }
  const iT = new Int8Array(16), iB = new Int8Array(16), iL = new Int8Array(16), iR = new Int8Array(16);
  if (d.round) {
    const prof = (arr, on, c0, c1) => {
      if (!on) return;
      for (let i = 2; i < 13; i++) if (r() < 0.1) { const n = 2 + (r() * 3 | 0); for (let k = 0; k < n && i + k < 14; k++) arr[i + k] = 1; i += n + 2; }
      if (c0) { arr[0] = 2; arr[1] = Math.max(arr[1], 1); } if (c1) { arr[15] = 2; arr[14] = Math.max(arr[14], 1); }
    };
    prof(iT, U, L, Rr); prof(iB, D, L, Rr); prof(iL, L, U, D); prof(iR, Rr, U, D);
  }
  const inside = (x, y) => x >= iL[y] && x <= 15 - iR[y] && y >= iT[x] && y <= 15 - iB[x];
  const ext = (x, y) => x < 0 ? L : x > 15 ? Rr : y < 0 ? U : y > 15 ? D : !inside(x, y);
  const out = new Pix(16, 16), ec = d.pal[3];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!inside(x, y)) continue;
    let c = p.get(x, y);
    if (ext(x - 1, y) || ext(x + 1, y) || ext(x, y - 1) || ext(x, y + 1)) c = ec;
    else if (U && y === iT[x] + 1 && d.art !== 'glass') c = d.pal[2];
    else if (D && y === 14 - iB[x] && d.art !== 'glass') c = d.pal[0];
    out.set(x, y, c);
  }
  if (d.grass) {
    const [gd, gm, gl, ge] = d.grass;
    const tT = new Int8Array(16), tB = new Int8Array(16), tL = new Int8Array(16), tR = new Int8Array(16);
    for (let i = 0; i < 16; i++) { tT[i] = 2 + (r() * 2 | 0); tB[i] = 1 + (r() * 2 | 0); tL[i] = 2; tR[i] = 2; }
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (!inside(x, y)) continue;
      let best = 99, th = 0, top = false, dd;
      if (U) { dd = y - iT[x]; if (dd < tT[x] && dd < best) { best = dd; th = tT[x]; top = true; } }
      if (L) { dd = x - iL[y]; if (dd < tL[y] && dd < best) { best = dd; th = tL[y]; top = false; } }
      if (Rr) { dd = 15 - iR[y] - x; if (dd < tR[y] && dd < best) { best = dd; th = tR[y]; top = false; } }
      if (D) { dd = 15 - iB[x] - y; if (dd < tB[x] && dd < best) { best = dd; th = tB[x]; top = false; } }
      if (best < 99) out.set(x, y, best === 0 ? ge : best === 1 ? (top ? gl : gm) : (best === th - 1 && th > 2) ? gd : gm);
    }
  }
  // Concave corners connect silhouettes across diagonals instead of leaving
  // perfectly square holes at every stair step in natural terrain.
  if (d.round && corners) for (let corner = 0; corner < 4; corner++) {
    if (!(corners & (1 << corner))) continue;
    const right = corner === 1 || corner === 2, bottom = corner >= 2;
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) {
      const dist = dx + dy, x = right ? 15 - dx : dx, y = bottom ? 15 - dy : dy;
      if (dist < 2) out.set(x, y, null);
      else if (dist === 2) out.set(x, y, d.grass ? d.grass[3] : d.pal[3]);
      else if (dist === 3) out.set(x, y, d.grass ? d.grass[1] : d.pal[0]);
    }
  }
  return out;
}
function buildWallSprite(wid, mask, v, corners = 0) {
  const d = WD[wid], p = new Pix(16, 16);
  paintArt(p, d.art, d.pal, mulberry32(wid * 5381 + v * 7717 + 3), v);
  const ec = d.pal[3];
  if (!d.natural) {
    // man-made walls (planks, bricks, glass) keep crisp straight edges
    if (!(mask & 1)) p.rect(0, 0, 16, 1, ec); if (!(mask & 2)) p.rect(15, 0, 1, 16, ec);
    if (!(mask & 4)) p.rect(0, 15, 16, 1, ec); if (!(mask & 8)) p.rect(0, 0, 1, 16, ec);
    return p;
  }
  // Natural walls get the same irregular silhouette as natural blocks:
  // random 1-2px notches along exposed sides, dark outline following the
  // wiggly contour, instead of a perfectly straight grid-aligned edge.
  const r = mulberry32(wid * 31 + mask * 977 + v * 613 + 5);
  const U = !(mask & 1), Rr = !(mask & 2), D = !(mask & 4), L = !(mask & 8);
  const iT = new Int8Array(16), iB = new Int8Array(16), iL = new Int8Array(16), iR = new Int8Array(16);
  // Walls span wide flat areas, so their notches are a touch deeper and more
  // frequent than blocks' — otherwise long straight edges still read straight.
  const prof = (arr, on, c0, c1) => {
    if (!on) return;
    for (let i = 2; i < 13; i++) if (r() < 0.26) { const n = 2 + (r() * 3 | 0), dep = r() < 0.3 ? 3 : r() < 0.55 ? 2 : 1; for (let k = 0; k < n && i + k < 14; k++) arr[i + k] = dep; i += n + 2; }
    if (c0) { arr[0] = 2; arr[1] = Math.max(arr[1], 1); } if (c1) { arr[15] = 2; arr[14] = Math.max(arr[14], 1); }
  };
  prof(iT, U, L, Rr); prof(iB, D, L, Rr); prof(iL, L, U, D); prof(iR, Rr, U, D);
  const inside = (x, y) => x >= iL[y] && x <= 15 - iR[y] && y >= iT[x] && y <= 15 - iB[x];
  const ext = (x, y) => x < 0 ? L : x > 15 ? Rr : y < 0 ? U : y > 15 ? D : !inside(x, y);
  const out = new Pix(16, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!inside(x, y)) continue;
    let c = p.get(x, y);
    if (ext(x - 1, y) || ext(x + 1, y) || ext(x, y - 1) || ext(x, y + 1)) c = ec;
    else if (U && y === iT[x] + 1) c = d.pal[2];
    else if (D && y === 14 - iB[x]) c = d.pal[0];
    out.set(x, y, c);
  }
  // concave corners join silhouettes across stair steps, like blocks
  if (corners) for (let corner = 0; corner < 4; corner++) {
    if (!(corners & (1 << corner))) continue;
    const right = corner === 1 || corner === 2, bottom = corner >= 2;
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) {
      const dist = dx + dy, x = right ? 15 - dx : dx, y = bottom ? 15 - dy : dy;
      if (dist < 2) out.set(x, y, null);
      else if (dist === 2) out.set(x, y, ec);
      else if (dist === 3) out.set(x, y, d.pal[0]);
    }
  }
  return out;
}
// Lazily-filled sprite atlas: key (id,mask,blend,variant) -> slot in 512x512 pages
const TileAtlas = {
  pages: [], map: new Map(), n: 0,
  get(id, mask, bl, v, corners = 0) {
    const k = (((id * 16 + mask) * 16 + bl) * 4 + v) * 16 + corners; let s = this.map.get(k);
    if (s === undefined) {
      s = this.n++; const pg = s >> 10; if (!this.pages[pg]) this.pages[pg] = mkCanvas(512, 512);
      const i = s & 1023, px = id >= 128 ? buildWallSprite(id - 128, mask, v, corners) : buildTileSprite(id, mask, bl, v, corners);
      px.blit(this.pages[pg][1], (i & 31) * 16, (i >> 5) * 16);
      this.map.set(k, s);
    }
    return s;
  },
  draw(g, s, dx, dy) { const i = s & 1023; g.drawImage(this.pages[s >> 10][0], (i & 31) * 16, (i >> 5) * 16, 16, 16, dx, dy, 16, 16); }
};

// ---- big sprite collection ----
const SPR = { furn: {}, plant: [], trunk: [], canopy: [], icon: {}, slime: {}, cloud: [], mtn: [] };
// Foliage / cloud generator: overlapping shaded clumps with an outline
function leafBlob(w, h, pal, r, n, opt = {}) {
  const p = new Pix(w, h), cs = [];
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()), rad = (opt.rmin || 6) + r() * (opt.rvar || 5);
    cs.push([w / 2 + Math.cos(a) * d * (w / 2 - rad - 1), (opt.flat ? h - rad * 0.6 - 2 - r() * (h - rad * 1.6 - 2) * d : h / 2 + Math.sin(a) * d * (h / 2 - rad - 1)), rad]);
  }
  cs.sort((a, b) => b[1] - a[1]);
  const sd = (r() * 1000) | 0;
  for (const [cx, cy, rad] of cs)
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
      const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy > rad * rad) continue;
      if (opt.flat && y > h - 3) continue;
      const t = (dx * 0.45 + dy) / rad + (hash2(x >> 1, y >> 1, sd) - 0.5) * 0.18;
      p.set(x, y, t < -0.45 ? pal[2] : t > 0.42 ? pal[0] : pal[1]);
    }
  if (pal[3]) p.outline(pal[3]);
  return p;
}
function buildSprites() {
  const O = '#2a1a10', W1 = '#8a5e38', W2 = '#a9764a', W3 = '#c4905e';
  const S1 = '#5d6068', S2 = '#80858f', S3 = '#a9acb4';
  const mk = (w, h, f) => { const [c, g] = mkCanvas(w, h); f(g); return c; };
  const F = SPR.furn;
  F[T.WORKBENCH] = mk(32, 16, g => {
    R(g, O, 0, 3, 32, 5); R(g, W2, 1, 4, 30, 3); R(g, W3, 1, 4, 30, 1);
    R(g, O, 3, 8, 5, 8); R(g, W1, 4, 8, 3, 8); R(g, O, 24, 8, 5, 8); R(g, W1, 25, 8, 3, 8);
    R(g, W1, 8, 10, 16, 2); R(g, shade(W1, 0.7), 8, 12, 16, 1);
    R(g, O, 17, 0, 12, 3); R(g, '#c9d0da', 18, 1, 7, 2); R(g, '#8a929e', 18, 2, 7, 1); R(g, '#6b4a2b', 25, 1, 3, 2);
  });
  F[T.FURNACE] = mk(32, 32, g => {
    R(g, O, 9, 0, 14, 8); R(g, S2, 10, 1, 12, 7); R(g, S3, 10, 1, 12, 1); R(g, S1, 10, 4, 12, 1);
    R(g, O, 2, 6, 28, 26); R(g, S2, 3, 7, 26, 24); R(g, S3, 3, 7, 26, 1);
    for (let y = 12; y < 30; y += 6) R(g, S1, 3, y, 26, 1);
    for (let y = 8; y < 30; y += 6) for (let x = (y % 12 ? 7 : 12); x < 28; x += 10) R(g, S1, x, y, 1, 4);
    R(g, O, 9, 15, 14, 14); R(g, '#3a1c10', 10, 16, 12, 12); R(g, '#c8501c', 11, 21, 10, 7); R(g, '#f07a28', 12, 22, 8, 6);
    R(g, '#ffd040', 13, 24, 6, 4); R(g, '#fff3a0', 15, 26, 2, 2); R(g, S1, 3, 29, 26, 2);
  });
  const A1 = '#3e4450', A2 = '#5b6270', A3 = '#8a93a3', AO = '#1c1f26';
  F[T.ANVIL] = mk(32, 16, g => {
    R(g, AO, 0, 4, 5, 4); R(g, A2, 1, 5, 4, 2); R(g, AO, 4, 3, 25, 6); R(g, A2, 5, 4, 23, 4); R(g, A3, 5, 4, 23, 1); R(g, A1, 5, 7, 23, 1);
    R(g, AO, 10, 9, 12, 3); R(g, A1, 11, 9, 10, 3); R(g, AO, 6, 12, 20, 4); R(g, A2, 7, 12, 18, 3); R(g, A3, 7, 12, 18, 1); R(g, A1, 7, 14, 18, 1);
  });
  F[T.CHEST] = mk(32, 32, g => {
    R(g, O, 2, 9, 28, 23); R(g, W2, 3, 10, 26, 21); R(g, W3, 3, 10, 26, 2); R(g, O, 3, 18, 26, 1); R(g, W1, 3, 24, 26, 1); R(g, W1, 3, 29, 26, 2);
    for (const x of [6, 23]) { R(g, '#b98a1c', x, 10, 3, 21); R(g, '#f0c83c', x, 10, 1, 21); R(g, O, x, 18, 3, 1); }
    R(g, O, 14, 15, 4, 7); R(g, '#f0c83c', 15, 16, 2, 5); R(g, '#b98a1c', 15, 19, 2, 1);
  });
  // Doors read as a real object next to plank walls: dark frame, two recessed
  // panels, iron hinges on the left and a brass handle on the right.
  F[T.DOOR] = mk(16, 48, g => {
    R(g, O, 2, 0, 12, 48); R(g, shade(W1, 0.7), 3, 1, 10, 46); R(g, W2, 4, 2, 8, 44);
    R(g, W3, 4, 2, 1, 44); R(g, W1, 4, 23, 8, 1);
    for (const y of [5, 28]) { R(g, shade(W1, 0.55), 5, y, 6, 14); R(g, shade(W1, 1.25), 5, y, 6, 1); R(g, W3, 5, y, 1, 14); }
    R(g, '#8a929e', 3, 6, 2, 2); R(g, '#8a929e', 3, 40, 2, 2); R(g, '#f0c83c', 10, 23, 2, 2); R(g, '#b98a1c', 11, 24, 1, 1);
    R(g, W3, 4, 46, 8, 1);
  });
  F[T.DOOR_OPEN] = mk(16, 48, g => {
    R(g, O, 0, 0, 6, 48); R(g, shade(W1, 0.7), 1, 1, 4, 46); R(g, W2, 2, 2, 2, 44); R(g, W3, 2, 2, 1, 44);
    R(g, '#8a929e', 1, 6, 1, 2); R(g, '#8a929e', 1, 40, 1, 2); R(g, '#f0c83c', 3, 23, 1, 2);
  });
  F[T.BED] = mk(48, 32, g => {
    R(g, O, 0, 9, 6, 23); R(g, W2, 1, 10, 4, 21); R(g, W3, 1, 10, 1, 21); R(g, O, 42, 15, 6, 17); R(g, W2, 43, 16, 4, 15); R(g, W3, 43, 16, 1, 15);
    R(g, O, 5, 19, 38, 9); R(g, W1, 6, 25, 36, 2); R(g, '#e4e4ec', 6, 20, 36, 5);
    R(g, O, 6, 15, 11, 6); R(g, '#ffffff', 7, 16, 9, 4); R(g, '#d0d4e0', 7, 19, 9, 1);
    R(g, '#c84a4a', 18, 19, 24, 6); R(g, '#e86a6a', 18, 19, 24, 1); R(g, '#963434', 18, 24, 24, 1); R(g, '#e8c8c8', 18, 21, 24, 1);
  });
  F[T.TABLE] = mk(48, 32, g => {
    R(g, O, 0, 12, 48, 5); R(g, W2, 1, 13, 46, 3); R(g, W3, 1, 13, 46, 1);
    R(g, O, 4, 17, 5, 15); R(g, W1, 5, 17, 3, 15); R(g, O, 39, 17, 5, 15); R(g, W1, 40, 17, 3, 15); R(g, W1, 9, 17, 30, 2); R(g, O, 9, 19, 30, 1);
  });
  F[T.CHAIR] = mk(16, 32, g => {
    R(g, O, 2, 5, 4, 20); R(g, W2, 3, 6, 2, 18); R(g, W3, 3, 6, 1, 18); R(g, O, 2, 17, 13, 4); R(g, W2, 3, 18, 11, 2); R(g, W3, 3, 18, 11, 1);
    R(g, O, 2, 21, 4, 11); R(g, W1, 3, 21, 2, 11); R(g, O, 11, 21, 4, 11); R(g, W1, 12, 21, 2, 11);
  });
  { // heart crystal
    const p = new Pix(16, 16); p.disc(5.5, 7, 3, '#e03c50'); p.disc(10.5, 7, 3, '#e03c50');
    for (let y = 8; y < 15; y++) p.rect(3 + (y - 8), y, 11 - 2 * (y - 8), 1, y > 11 ? '#a82238' : '#e03c50');
    p.set(5, 5, '#ffb0bc'); p.set(4, 6, '#ffb0bc'); p.set(5, 6, '#ff8a9a'); p.set(10, 5, '#ff8a9a'); p.outline('#5a0c1c');
    F[T.HEART] = p.canvas();
  }
  F[T.TORCH] = mk(16, 16, g => { R(g, '#2c1c10', 6, 8, 4, 8); R(g, '#7a5232', 7, 8, 2, 8); R(g, '#a9764a', 7, 8, 1, 8); R(g, '#c8501c', 6, 6, 4, 3); });
  SPR.flame = [0, 1, 2].map(i => { const p = new Pix(8, 9); p.disc(4, 6, 2.2, '#f07a28'); p.disc(4, 6, 1.2, '#ffd040'); p.set(4, 6, '#fff3a0'); p.set(3 + i, 2, '#f07a28'); p.set(4, 3, '#ffd040'); p.set(3 + (i & 1), 3, '#f07a28'); p.set(4, 4, '#ffd040'); p.set(3, 4, '#f07a28'); p.set(5, 4, '#f07a28'); return p.canvas(); });
  SPR.platform = [0, 1, 2, 3].map(m => mk(16, 16, g => { // m bit0: has left neighbour, bit1: has right
    R(g, O, 0, 0, 16, 6); R(g, W2, 0, 1, 16, 4); R(g, W3, 0, 1, 16, 1); R(g, W1, 0, 4, 16, 1); R(g, W1, 7, 1, 1, 3);
    if (!(m & 1)) { R(g, O, 0, 0, 1, 6); R(g, W1, 1, 5, 2, 3); } if (!(m & 2)) { R(g, O, 15, 0, 1, 6); R(g, W1, 13, 5, 2, 3); }
  }));
  F[T.ROPE] = mk(16, 16, g => { for (let y = 0; y < 16; y++) { const x = 7 + ((y >> 1) & 1); R(g, '#5e4a26', x - 1, y, 4, 1); R(g, y & 1 ? '#b89a5e' : '#d8bc80', x, y, 2, 1); } });
  F[T.LADDER] = mk(16, 16, g => {
    R(g, O, 2, 0, 4, 16); R(g, W2, 3, 0, 2, 16); R(g, W3, 3, 0, 1, 16); R(g, O, 10, 0, 4, 16); R(g, W2, 11, 0, 2, 16); R(g, W3, 11, 0, 1, 16);
    for (const y of [2, 7, 12]) { R(g, O, 6, y - 1, 4, 4); R(g, W1, 5, y, 6, 2); R(g, W3, 5, y, 6, 1); }
  });
  // plants: 0-3 grass blades, 4-8 flowers, 9 dry shrub
  const G = TD[T.GRASS].grass, FL = ['#e04848', '#f0d040', '#6a8cf0', '#f4f4f4', '#f08ac0'];
  for (let v = 0; v < 10; v++) {
    const p = new Pix(16, 16), r = mulberry32(900 + v * 37);
    if (v < 4) { const n = 3 + (r() * 3 | 0); for (let i = 0; i < n; i++) { const x = 2 + (r() * 12 | 0), h = 4 + (r() * 8 | 0), ln = (r() * 3 | 0) - 1; p.line(x, 15, x + ln, 15 - h, G[1]); p.set(x + ln, 15 - h, G[2]); p.set(x, 15, G[0]); } }
    else if (v < 9) {
      p.line(4, 15, 3, 10, G[1]); p.line(11, 15, 12, 11, G[1]); p.line(8, 15, 8, 6, G[0]); p.line(7, 15, 7, 7, G[1]); p.set(9, 11, G[1]); p.set(10, 10, G[2]); p.set(6, 12, G[1]); p.set(5, 11, G[2]);
      const c = FL[v - 4]; p.rect(6, 3, 4, 4, c); p.set(6, 3, null); p.set(9, 3, null); p.set(6, 6, null); p.set(9, 6, null); p.rect(7, 2, 2, 1, c); p.rect(5, 4, 1, 2, c); p.rect(10, 4, 1, 2, c);
      p.rect(7, 4, 2, 2, v === 5 ? '#c87a20' : '#ffe060'); p.set(7, 3, shade(c, 1.4));
    } else { for (let i = 0; i < 5; i++) { const x = 3 + i * 2 + (r() * 2 | 0), h = 3 + (r() * 6 | 0); p.line(8, 15, x, 15 - h, '#9a7a48'); p.set(x, 15 - h, '#c8a468'); } }
    SPR.plant[v] = p.canvas();
  }
  { const p = new Pix(16, 16); p.rect(7, 11, 2, 5, '#e8dcc8'); p.set(8, 12, '#c8b8a0'); p.rect(5, 8, 6, 3, '#c8463c'); p.rect(6, 7, 4, 1, '#c8463c'); p.rect(4, 9, 8, 2, '#c8463c'); p.set(6, 8, '#fff'); p.set(9, 9, '#fff'); p.rect(5, 10, 6, 1, '#963028'); p.outline('#3a1410'); SPR.mushroom = p.canvas(); }
  SPR.vine = [0, 1].map(v => { const p = new Pix(16, 16); for (let y = 0; y < 16; y++) { const x = 7 + [0, 1, 1, 0, -1, -1][(y + v * 3) % 6]; p.set(x, y, G[1]); p.set(x + 1, y, G[0]); if ((y + v * 2) % 5 === 2) { p.set(x + 2, y, G[2]); p.set(x + 3, y + 1, G[1]); } if ((y + v) % 7 === 4) { p.set(x - 1, y, G[2]); p.set(x - 2, y + 1, G[1]); } } return p.canvas(); });
  { const p = new Pix(16, 16); p.rect(7, 9, 2, 7, '#7a5232'); p.disc(5, 7, 2.2, G[1]); p.disc(10, 6, 2.5, G[1]); p.disc(8, 4, 2.2, G[2]); p.set(10, 5, G[2]); p.outline('#124a22'); SPR.sapling = p.canvas(); }
  // trees: type 0 forest, 1 boreal. trunk[type][variant], trunkBase[type], branch[type][side], canopy[type][variant]
  const BARK = [['#5d3d24', '#7a5232', '#946a44', '#2c1c10'], ['#473629', '#5f4c3b', '#786350', '#221810']];
  const LEAF = [[['#1f6b2e', '#2f9a3c', '#5ccc4c', '#103d1c'], ['#226a3e', '#34a04e', '#70d060', '#103d1c'], ['#2a6e22', '#48a030', '#86d048', '#143c12']], [['#1c4a3a', '#2a6a4e', '#eef4fa', '#0e2a22']]];
  SPR.trunkBase = []; SPR.branch = [];
  for (let ty = 0; ty < 2; ty++) {
    const B = BARK[ty]; SPR.trunk[ty] = [];
    const trunk = (v, base) => {
      const p = new Pix(16, 16), r = mulberry32(ty * 91 + v * 17 + (base ? 500 : 0));
      for (let x = 4; x < 12; x++) p.rect(x, 0, 1, 16, [B[1], B[2], B[1], B[1], B[0], B[1], B[0], B[0]][x - 4]);
      for (let i = 0; i < 7; i++) { const x = 4 + (r() * 8 | 0), y = r() * 14 | 0; p.rect(x, y, 1, 2 + (r() * 2 | 0), r() < 0.5 ? B[0] : B[2]); }
      p.rect(3, 0, 1, 16, B[3]); p.rect(12, 0, 1, 16, B[3]);
      if (base) { p.rect(2, 12, 1, 4, B[3]); p.rect(3, 12, 1, 4, B[1]); p.rect(13, 12, 1, 4, B[3]); p.rect(12, 12, 1, 4, B[0]); p.rect(1, 14, 1, 2, B[3]); p.rect(2, 14, 1, 2, B[1]); p.rect(14, 14, 1, 2, B[3]); p.rect(13, 14, 1, 2, B[0]); }
      return p.canvas();
    };
    for (let v = 0; v < 3; v++) SPR.trunk[ty][v] = trunk(v, false);
    SPR.trunkBase[ty] = trunk(0, true);
    const lf = LEAF[ty][0], bp = new Pix(16, 16);
    bp.line(15, 10, 8, 8, B[1]); bp.line(15, 11, 9, 9, B[0]);
    const lb = leafBlob(12, 11, [lf[0], lf[1], ty ? '#3f8a62' : lf[2], null], mulberry32(77 + ty), 4, { rmin: 3, rvar: 2 });
    for (let y = 0; y < 11; y++) for (let x = 0; x < 12; x++) if (lb.get(x, y)) bp.set(x, y + 1, lb.get(x, y));
    if (ty) { bp.rect(3, 2, 5, 1, '#eef4fa'); bp.rect(2, 3, 3, 1, '#eef4fa'); }
    bp.outline(lf[3]); SPR.branch[ty] = [bp.canvas(), bp.mirror().canvas()];
  }
  SPR.canopy[0] = [0, 1, 2].map(v => {
    const r = mulberry32(300 + v * 11), pal = LEAF[0][v];
    const p = leafBlob(62 + v * 4, 42 + v * 3, pal, r, 24, { rmin: 5, rvar: 5 });
    // Broken clusters and hanging leaf tips, rather than a smooth round crown.
    for (let y = 3; y < p.h - 4; y++) for (let x = 3; x < p.w - 3; x++) {
      if (!p.get(x, y) || p.get(x, y) === pal[3]) continue;
      const h = hash2(x >> 1, y >> 1, v + 301);
      if (h < 0.13) p.set(x, y, pal[0]);
      else if (h > 0.83 && p.get(x, y - 2)) p.set(x, y, pal[2]);
      if (!p.get(x, y + 2) && r() < 0.22) p.line(x, y, x - 1, y + 3, pal[0]);
    }
    return p.canvas();
  });
  SPR.canopy[1] = [0, 1].map(v => {
    const p = new Pix(44, 62), L = LEAF[1][0];
    for (let k = 0; k < 4; k++) {
      const top = 1 + k * 12, hh = 22, hw0 = 9 + k * 4;
      for (let y = 0; y < hh; y++) {
        const hw = Math.round(1 + (hw0 - 1) * y / hh + (hash2(y, k, v) < 0.3 ? 1 : 0));
        for (let x = -hw; x <= hw; x++) {
          const t = x / hw + (hash2(x, y + k * 31, v + 9) - 0.5) * 0.6;
          p.set(22 + x, top + y, y < 3 + (hash2(x, k, v + 3) * 3 | 0) && t < 0.5 ? L[2] : t < -0.35 ? '#3f8a62' : t > 0.4 ? L[0] : L[1]);
        }
      }
    }
    p.outline(L[3]); return p.canvas();
  });
  { // cactus: trunk variants, top, arms
    const C = ['#3f7f3a', '#57a34a', '#86c96a', '#1f4720'];
    const col = x => [C[1], C[2], C[1], C[0], C[1], C[1], C[0], C[0]][x - 4];
    const body = (top) => { const p = new Pix(16, 16); for (let x = 4; x < 12; x++) p.rect(x, 0, 1, 16, col(x)); p.rect(3, 0, 1, 16, C[3]); p.rect(12, 0, 1, 16, C[3]); for (let y = 2; y < 16; y += 5) { p.set(5, y, '#e8f0c0'); p.set(9, y + 2, '#e8f0c0'); } if (top) { p.rect(3, 0, 10, 2, null); p.rect(5, 0, 6, 1, C[3]); p.rect(4, 1, 1, 1, C[3]); p.rect(11, 1, 1, 1, C[3]); p.rect(5, 1, 6, 1, C[2]); p.rect(3, 0, 1, 2, null); p.rect(12, 0, 1, 2, null); p.rect(7, 0, 2, 1, '#f08ac0'); } return p; };
    SPR.cactus = [body(false).canvas(), body(true).canvas()];
    const arm = new Pix(16, 16); arm.rect(5, 8, 11, 4, C[1]); arm.rect(5, 3, 4, 9, C[1]); arm.rect(5, 3, 1, 9, C[2]); arm.rect(6, 8, 10, 1, C[2]); arm.rect(8, 4, 1, 4, C[0]); arm.rect(6, 11, 10, 1, C[0]); arm.set(6, 5, '#e8f0c0'); arm.set(11, 9, '#e8f0c0'); arm.rect(6, 2, 2, 1, C[1]); arm.outline(C[3]);
    SPR.cactusArm = [arm.canvas(), arm.mirror().canvas()];
  }
  for (let i = 0; i < 6; i++) SPR.cloud[i] = leafBlob(88 + i * 18, 32 + (i % 3) * 8, ['#8db9dd', '#b9dced', '#dcf1f7', null], mulberry32(40 + i * 7), 15 + i * 3, { flat: true, rmin: 8, rvar: 9 }).canvas();
  // crack overlays
  SPR.crack = [0, 1, 2, 3].map(s => { const p = new Pix(16, 16), r = mulberry32(555); for (let i = 0; i < (s + 1) * 3; i++) { let x = 8 + (r() - 0.5) * 6, y = 8 + (r() - 0.5) * 6; const a = r() * 6.283; for (let k = 0; k < 4 + s; k++) { p.set(x, y, 'rgba(10,8,14,0.75)'); x += Math.cos(a) + (r() - 0.5); y += Math.sin(a) + (r() - 0.5); } } return p.canvas(); });
  // UI bits
  const hp = { '#': '#3a0c14', 'r': '#e03c50', 'R': '#ff8a9a', 'd': '#a82238' };
  const heartRows = ['.##...##.', '#Rr#.#rr#', '#Rrr#rrr#', '#rrrrrrr#', '.#rrrrd#.', '..#rrd#..', '...#d#...', '....#....'];
  SPR.heart = artSprite(heartRows, hp);
  SPR.heartEmpty = artSprite(heartRows, { '#': '#241820', 'r': '#4a3440', 'R': '#5a4450', 'd': '#3a2832' });
  SPR.heartHalf = (() => { const [c, g] = mkCanvas(9, 8); g.drawImage(SPR.heartEmpty, 0, 0); g.drawImage(SPR.heart, 0, 0, 5, 8, 0, 0, 5, 8); return c; })();
  const starRows = ['....#....', '...#Y#...', '####y####', '#Yyyyyyy#', '.#yyyyy#.', '..#yyy#..', '.#yy#yd#.', '.#y#.#d#.', '.##...##.'];
  SPR.star = artSprite(starRows, { '#': '#101a4a', 'y': '#4a8cf0', 'Y': '#a8d0ff', 'd': '#2c5ac0' });
  SPR.starEmpty = artSprite(starRows, { '#': '#181c2c', 'y': '#343a54', 'Y': '#444a64', 'd': '#2a2e44' });
  SPR.cursor = artSprite(['#.......', '##......', '#w#.....', '#ww#....', '#www#...', '#wwww#..', '#wwwww#.', '#www###.', '#w#w#...', '##.#w#..', '...#w#..', '....#...'], { '#': '#1a1420', 'w': '#ffffff' });
  const slot = (bg, bd, hi) => mk(20, 20, g => { R(g, bd, 1, 0, 18, 20); R(g, bd, 0, 1, 20, 18); R(g, bg, 1, 1, 18, 18); R(g, hi, 1, 1, 18, 1); R(g, hi, 1, 1, 1, 18); R(g, shade(bg, 0.75), 2, 18, 17, 1); R(g, shade(bg, 0.75), 18, 2, 1, 17); });
  SPR.slot = slot('#2d3a6e', '#141a38', '#4a5a9a'); SPR.slotSel = slot('#5a6ab0', '#f0c83c', '#ffe890'); SPR.slotChest = slot('#6a4a2e', '#2c1c10', '#8a6a4a');
  SPR.slotShop = slot('#2e5a4a', '#10261e', '#4a8a72'); SPR.slotArmor = slot('#4a3a6e', '#1c1434', '#6a5a9a');
  // sun and moon
  { const p = new Pix(32, 32); p.disc(16, 16, 15, 'rgba(255,240,170,0.12)'); p.disc(16, 16, 12, 'rgba(255,240,170,0.25)'); p.disc(16, 16, 9, '#ffe890'); p.disc(15, 15, 7, '#fff8d0'); SPR.sun = p.canvas(); }
  { const p = new Pix(24, 24); p.disc(12, 12, 10, '#d8dcec'); p.disc(14, 13, 8.5, '#eef0fa'); p.disc(9, 9, 2, '#b8bcd0'); p.disc(14, 15, 1.5, '#c4c8dc'); p.disc(8, 15, 1.2, '#b8bcd0'); p.set(15, 8, '#c4c8dc'); SPR.moon = p.canvas(); }
  buildIcons(); buildCreatures(); buildMountains(); buildForest(); buildLogo();
}
// ---- item icons (16x16). Tools point to the upper-right so they rotate nicely in the hand ----
function buildIcons() {
  const OL = '#1a1420', HD = ['#5d3d24', '#8a5e38'];
  const handle = p => { p.line(2, 13, 10, 5, HD[1]); p.line(3, 14, 11, 6, HD[0]); };
  const make = {
    pick(M) { const p = new Pix(16, 16); handle(p); p.curve(3, 4, 13, 2, 12, 12, M[1], 2); p.curve(3, 4, 13, 2, 12, 12, M[2]); p.set(3, 5, M[0]); p.set(13, 12, M[0]); p.set(12, 13, M[0]); return p; },
    axe(M) { const p = new Pix(16, 16); for (const [y, a, b] of [[1, 8, 11], [2, 6, 12], [3, 5, 12], [4, 5, 11], [5, 5, 9], [6, 6, 8], [7, 7, 7]]) for (let x = a; x <= b; x++) p.set(x, y, x === a || y === 1 ? M[2] : x >= b - 1 ? M[0] : M[1]); p.line(2, 13, 12, 3, HD[1]); p.line(3, 14, 13, 4, HD[0]); return p; },
    hammer(M) { const p = new Pix(16, 16); handle(p); p.line(6, 2, 12, 8, M[1], 3); p.line(7, 2, 13, 8, M[2]); p.line(6, 4, 12, 10, M[0]); return p; },
    sword(M) { const p = new Pix(16, 16); p.line(1, 13, 3, 11, HD[1], 2); p.line(6, 9, 13, 2, M[1], 2); p.line(6, 9, 13, 2, M[2]); p.set(14, 1, M[2]); p.set(14, 2, M[1]); p.line(2, 8, 7, 13, M[0], 2); p.line(2, 8, 6, 12, M[1]); p.set(1, 14, M[1]); return p; },
    bow(M) { const p = new Pix(16, 16); p.line(3, 3, 12, 12, '#d8d8e0'); p.curve(3, 2, 15, 0, 13, 12, M[1], 2); p.curve(3, 2, 15, 0, 13, 12, M[2]); p.set(3, 2, M[0]); p.set(13, 13, M[0]); return p; },
    staff(M, glow) { const p = new Pix(16, 16); p.line(2, 13, 9, 6, HD[1]); p.line(3, 14, 10, 7, HD[0]); p.disc(11.5, 4.5, 3, M[1]); p.disc(11.5, 4.5, 2, glow); p.set(11, 3, '#ffffff'); p.set(10, 4, shade(glow, 1.5)); return p; },
    helmet(M) { const p = new Pix(16, 16); p.disc(8, 8, 5.2, M[1]); p.rect(0, 10, 16, 6, null); p.rect(3, 9, 10, 2, M[0]); p.rect(3, 11, 3, 2, M[1]); p.rect(8, 7, 5, 1, OL); p.set(6, 4, M[2]); p.set(5, 5, M[2]); p.set(7, 3, M[2]); p.rect(7, 2, 2, 1, M[2]); return p; },
    chest(M) { const p = new Pix(16, 16); p.rect(4, 3, 8, 10, M[1]); p.rect(2, 3, 3, 4, M[1]); p.rect(11, 3, 3, 4, M[1]); p.rect(7, 3, 2, 1, null); p.rect(4, 3, 1, 10, M[2]); p.rect(2, 3, 1, 3, M[2]); p.rect(5, 11, 7, 1, M[0]); p.rect(11, 7, 1, 6, M[0]); p.rect(7, 5, 2, 5, M[0]); p.set(7, 5, M[2]); return p; },
    legs(M) { const p = new Pix(16, 16); p.rect(4, 2, 8, 3, M[1]); p.rect(4, 5, 3, 7, M[1]); p.rect(9, 5, 3, 7, M[1]); p.rect(4, 2, 1, 10, M[2]); p.rect(9, 5, 1, 7, M[2]); p.rect(3, 12, 4, 2, M[0]); p.rect(9, 12, 4, 2, M[0]); p.rect(4, 4, 8, 1, M[0]); return p; },
    bar(M) { const p = new Pix(16, 16); p.rect(4, 5, 9, 2, M[2]); p.rect(3, 7, 10, 4, M[1]); p.rect(3, 10, 10, 1, M[0]); p.rect(12, 7, 1, 4, M[0]); p.set(3, 5, null); p.set(5, 8, M[2]); p.set(6, 8, M[2]); return p; },
    arrow(M) { const p = new Pix(16, 16); p.line(3, 12, 11, 4, HD[1]); p.rect(11, 2, 3, 3, M[1]); p.set(13, 2, M[2]); p.set(11, 4, M[0]); p.set(14, 1, M[2]); p.rect(2, 12, 2, 2, '#e8e8f0'); p.set(1, 13, '#d04848'); p.set(2, 14, '#d04848'); return p; },
    fire_arrow(M) { const p = make.arrow(M); p.disc(3, 11, 2.2, 'rgba(255,120,30,0.55)'); p.set(3, 12, '#ffb040'); p.set(2, 11, '#ff7a20'); p.set(4, 10, '#ffe890'); p.set(3, 9, '#ff9a30'); p.set(1, 12, '#ff7a20'); return p; }
  };
  const put = (id, p) => { p.outline(OL); SPR.icon[id] = p.canvas(); };
  for (const id in ITEMS) {
    const it = ITEMS[id];
    if (it.icon) put(id, make[it.icon](MAT[it.mat], it.glow));
    else if (it.type === 'block' && isBlock[it.tile]) { // cube icon from the tile texture
      const d = TD[it.tile], t = new Pix(16, 16), p = new Pix(16, 16); paintArt(t, d.art, d.pal, mulberry32(it.tile * 7919 + 17), 0, d.ore);
      for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) p.set(x + 2, y + 2, y === 0 ? shade(d.pal[1], 1.25) : (x === 11 || y === 11) ? d.pal[0] : t.get(x + 2, y + 2));
      if (d.art === 'glass') { p.rect(2, 2, 12, 12, 'rgba(190,228,245,0.4)'); p.line(5, 9, 9, 5, '#ffffff'); }
      p.outline(d.pal[3]); SPR.icon[id] = p.canvas();
    } else if (it.type === 'wall') {
      const d = WD[it.wall], t = new Pix(16, 16), p = new Pix(16, 16); paintArt(t, d.art, d.pal, mulberry32(it.wall * 5381 + 3), 0);
      for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) p.set(x + 3, y + 3, t.get(x, y));
      p.outline(shade(d.pal[2], 1.3)); p.outline(d.pal[3]); SPR.icon[id] = p.canvas();
    } else if (it.type === 'block') { // furniture: shrink the sprite
      const s = it.tile === T.PLATFORM ? SPR.platform[0] : SPR.furn[it.tile], [c, g] = mkCanvas(16, 16), k = Math.min(16 / s.width, 16 / s.height, 1);
      const w = Math.round(s.width * k), h = Math.round(s.height * k); g.drawImage(s, 0, 0, s.width, s.height, (16 - w) >> 1, (16 - h) >> 1, w, h);
      if (it.tile === T.TORCH) g.drawImage(SPR.flame[0], 4, 0);
      SPR.icon[id] = c;
    }
  }
  let p;
  p = new Pix(16, 16); p.disc(8, 9, 4.2, '#2b2b33'); p.set(6, 7, '#5a5a68'); p.set(7, 6, '#5a5a68'); p.set(10, 10, '#15151a'); p.set(9, 11, '#15151a'); p.set(9, 8, '#4a4a56'); put('coal', p);
  p = new Pix(16, 16); p.line(5, 13, 9, 3, '#5af0d0', 2); p.line(8, 12, 12, 6, '#1fae96', 2); p.line(5, 12, 8, 4, '#d6fff5'); p.set(4, 10, '#1fae96'); p.rect(4, 12, 8, 2, '#1fae96'); put('lumite', p);
  ['copper', 'iron', 'gold'].forEach(m => put(m + '_bar', make.bar(MAT[m])));
  p = new Pix(16, 16); p.disc(8, 9, 4.3, '#5a8cf0'); p.rect(4, 12, 9, 2, '#3a66c8'); p.set(6, 7, '#c8dcff'); p.set(7, 6, '#c8dcff'); p.set(6, 8, '#9abcff'); put('gel', p);
  p = new Pix(16, 16); p.line(5, 11, 11, 5, '#e8e4d4', 2); p.disc(4.5, 12, 1.5, '#e8e4d4'); p.disc(12, 4.5, 1.5, '#e8e4d4'); p.set(6, 12, '#b8b4a4'); p.set(8, 10, '#b8b4a4'); put('bone', p);
  p = new Pix(16, 16); p.curve(4, 13, 5, 6, 10, 3, '#3aa83c'); p.curve(7, 13, 9, 8, 13, 6, '#74d655'); p.curve(3, 10, 8, 10, 12, 12, '#1f7a32'); put('fiber', p);
  p = new Pix(16, 16); p.disc(8, 8, 4.5, '#cfeaff'); p.disc(8, 8, 2.5, '#3c6ac8'); p.set(8, 8, '#0c0a12'); p.set(6, 6, '#ffffff'); put('lens', p);
  p = new Pix(16, 16); p.disc(8, 9, 3.5, '#a9764a'); p.rect(5, 5, 7, 2, '#5d3d24'); p.rect(6, 4, 5, 1, '#7a5232'); p.set(8, 3, '#5d3d24'); p.set(7, 8, '#c4905e'); put('acorn', p);
  p = new Pix(16, 16); p.rect(7, 9, 2, 5, '#e8dcc8'); p.rect(4, 6, 8, 3, '#c8463c'); p.rect(5, 5, 6, 1, '#c8463c'); p.rect(6, 4, 4, 1, '#c8463c'); p.set(6, 6, '#fff'); p.set(9, 5, '#fff'); p.rect(4, 8, 8, 1, '#963028'); put('mushroom', p);
  const bottle = (fill) => { const b = new Pix(16, 16); b.rect(7, 3, 2, 3, 'rgba(200,235,245,0.7)'); b.disc(8, 10, 3.6, 'rgba(200,235,245,0.55)'); if (fill) { for (let y = 9; y < 14; y++) for (let x = 4; x < 12; x++) if (b.get(x, y)) b.set(x, y, y === 9 ? shade(fill, 1.3) : fill); } b.rect(7, 2, 2, 1, '#8a5e38'); b.set(6, 8, '#ffffff'); return b; };
  put('bottle', bottle(null)); put('healing_potion', bottle('#e03c50')); put('mana_potion', bottle('#4a7cf0'));
  p = new Pix(16, 16); p.disc(5.5, 6.5, 3, '#e03c50'); p.disc(10.5, 6.5, 3, '#e03c50'); for (let y = 8; y < 14; y++) p.rect(3 + (y - 8), y, 11 - 2 * (y - 8), 1, y > 10 ? '#a82238' : '#e03c50'); p.set(5, 5, '#ffb0bc'); p.set(4, 6, '#ffb0bc'); put('heart_crystal', p);
  p = new Pix(16, 16); for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); if (d <= 5.5) p.set(x, y, d < 2 ? '#d0e4ff' : (x + y < 15 ? '#6a9cff' : '#3a66c8')); } put('mana_crystal', p);
  p = new Pix(16, 16); p.line(3, 14, 7, 10, '#8a5e38', 2); p.disc(10, 6, 4.2, '#ece8e0'); p.disc(11, 5, 2.2, '#c83c3c'); p.set(11, 5, '#0c0a12'); p.set(8, 4, '#ffffff'); p.set(7, 8, '#c83c3c'); put('gazer_lure', p);
  SPR.coin = ['#d6803e', '#c8ced8', '#f0c83c'].map(c => { const q = new Pix(9, 9); q.disc(4, 4, 3.2, c); q.set(3, 2, shade(c, 1.5)); q.set(2, 3, shade(c, 1.5)); q.rect(4, 3, 1, 3, shade(c, 0.7)); q.set(5, 6, shade(c, 0.7)); q.set(6, 5, shade(c, 0.7)); q.outline(OL); return q.canvas(); });
}
// ---- creatures ----
function buildCreatures() {
  const slime = col => {
    const p = new Pix(16, 12), hw = [4, 6, 7, 7, 8, 8, 8, 8, 8, 8, 8, 7], lt = shade(col, 1.4), dk = shade(col, 0.72);
    for (let y = 1; y < 12; y++) for (let x = 8 - hw[y] + 1; x < 8 + hw[y] - 1; x++) p.set(x, y, y > 9 ? dk : (x > 11 && y > 6) ? dk : col);
    p.rect(4, 3, 3, 1, lt); p.rect(3, 4, 2, 2, lt); p.set(5, 4, '#ffffff');
    p.rect(5, 6, 1, 2, '#1a1420'); p.rect(9, 6, 1, 2, '#1a1420'); p.outline(shade(col, 0.4)); return p.canvas();
  };
  SPR.makeSlime = c => SPR.slime[c] || (SPR.slime[c] = slime(c));
  SPR.bat = [0, 1].map(f => {
    const p = new Pix(18, 12), B = '#4a3a5a', Wc = '#6a5078';
    for (let k = 1; k <= 6; k++) { const y = f ? 6 + (k >> 1) : 5 - Math.round(k * 0.6); p.rect(7 - k, y, 1, k > 4 ? 2 : 3, Wc); p.rect(10 + k, y, 1, k > 4 ? 2 : 3, Wc); }
    p.disc(8.5, 6, 2.4, B); p.set(7, 3, B); p.set(10, 3, B); p.set(8, 6, '#ff5050'); p.set(9, 6, '#ff5050'); p.outline('#1a1420'); return p.canvas();
  });
  { const p = new Pix(14, 14); p.disc(6.5, 6.5, 5.3, '#ece8e0'); p.disc(8.5, 6.5, 2.6, '#c83c3c'); p.disc(9.5, 6.5, 1.2, '#0c0a12'); p.set(2, 5, '#c85050'); p.set(3, 6, '#c85050'); p.set(2, 8, '#c85050'); p.set(4, 9, '#c85050'); p.set(5, 3, '#ffffff'); p.outline('#5a1420'); SPR.eyeling = p.canvas(); }
  SPR.boss = [0, 1].map(ph => {
    const p = new Pix(52, 52), r = mulberry32(999);
    for (let y = 0; y < 52; y++) for (let x = 0; x < 52; x++) { const dx = x - 26, dy = y - 26, dd = dx * dx + dy * dy; if (dd <= 23 * 23) p.set(x, y, (dx * -0.4 + dy) > 12 + hash2(x, y, 5) * 4 ? '#c4b8b4' : (dx + dy < -18) ? '#ffffff' : '#ece8e0'); }
    for (let i = 0; i < 9; i++) { let x = 4 + r() * 4, y = 12 + r() * 28; for (let k = 0; k < 14 + r() * 8; k++) { if (p.get(x, y)) p.set(x, y, ph ? '#e03030' : '#c85a5a'); x += 0.8 + r() * 0.4; y += (r() - 0.5) * 2; } }
    p.disc(36, 26, 11, ph ? '#a01818' : '#2c5ab8'); p.disc(37, 26, 9, ph ? '#e03c30' : '#4a8cf0'); p.disc(39, 26, 5, '#0c0a12'); p.disc(35, 21, 1.6, '#ffffff'); p.set(41, 29, ph ? '#ff9a80' : '#a8d0ff');
    p.outline('#4a0c18'); return p.canvas();
  });
}
// Layered pixel-art humanoid used by the player, NPCs, zombies and skeletons.
// The body is authored at the same resolution as the terrain (16 px per tile),
// so a character is drawn 1:1 and never stretched: chunky head, shirt with a
// collar and belt, trousers with a dark gap between the legs, boots, hands,
// hair styles, hats, hoods, helmets and gear in hand all keep crisp pixels,
// with a one-pixel dark outline around every part.
// L: look {skin,hair,hairStyle,shirt,pants,shoes,eye,helmet,body,legs,hat,hatKind,beard,zombie,skeleton}
// P: pose {walk: 0..1 or -1, air, arm: angle|null, item: canvas|null, flash, short, k: draw scale}
const HumanRaster = { cv: null, g: null };
const HUMAN_RASTER = 80, HUMAN_OX = 40, HUMAN_OY = 66;
function drawHumanoid(g, x, y, dir, L, P) {
  if (!HumanRaster.cv) [HumanRaster.cv, HumanRaster.g] = mkCanvas(HUMAN_RASTER, HUMAN_RASTER);
  const r = HumanRaster.g;
  r.clearRect(0, 0, HUMAN_RASTER, HUMAN_RASTER);
  paintHumanoid(r, HUMAN_OX, HUMAN_OY, dir, L, P);
  // Rotated limbs are rasterized at native resolution first, so every edge sits
  // on the same pixel grid as the terrain.
  const k = P.k || 1;
  if (k === 1) g.drawImage(HumanRaster.cv, Math.round(x) - HUMAN_OX, Math.round(y) - HUMAN_OY);
  else g.drawImage(HumanRaster.cv, 0, 0, HUMAN_RASTER, HUMAN_RASTER, Math.round(x - HUMAN_OX * k), Math.round(y - HUMAN_OY * k), HUMAN_RASTER * k, HUMAN_RASTER * k);
}
function paintHumanoid(g, x, y, dir, L, P) {
  g.save(); g.translate(snap(x), snap(y)); g.scale(dir, 1);
  const fl = P.flash, C = c => (fl ? '#ffffff' : c), O = fl ? '#ffffff' : '#141018';
  const sh = (c, f) => (fl ? '#ffffff' : shade(c || '#808080', f));
  const frame = P.walk >= 0 ? Math.floor(P.walk * 12) % 12 : 0;
  const stride = [0, 1, 2, 3, 2, 1, 0, -1, -2, -3, -2, -1];
  const sw = P.swim ? Math.sin(P.time * 0.13) * 2 : P.air ? (P.vy < 0 ? 2 : 1) : (P.walk >= 0 ? stride[frame] : 0);
  const bob = P.walk >= 0 && !P.air && (frame === 2 || frame === 3 || frame === 8 || frame === 9) ? -1 : 0;
  const skel = !!L.skeleton, zomb = !!L.zombie;
  // proportions: short actors (cave walkers with a small hitbox) get stubbier legs
  const legsH = P.short ? 10 : 15, torsoH = P.short ? 10 : 12;
  const hipY = -legsH, chestY = hipY - torsoH;
  const skin = C(L.skin || '#e8b890'), skinD = sh(L.skin || '#e8b890', 0.84), skinL = sh(L.skin || '#e8b890', 1.12);
  const shirt = C(L.body || L.shirt || '#8a8a9a'), shirtD = sh(L.body || L.shirt || '#8a8a9a', 0.76), shirtL = sh(L.body || L.shirt || '#8a8a9a', 1.22);
  const pants = C(L.legs || L.pants || '#4a4a5a'), pantsD = sh(L.legs || L.pants || '#4a4a5a', 0.78), pantsL = sh(L.legs || L.pants || '#4a4a5a', 1.15);
  const shoes = C(L.shoes || '#3a2a1a'), shoesD = sh(L.shoes || '#3a2a1a', 0.8), shoesL = sh(L.shoes || '#3a2a1a', 1.35);
  const hair = L.hair ? C(L.hair) : null, hairD = L.hair ? sh(L.hair, 0.8) : null, hairL = L.hair ? sh(L.hair, 1.3) : null;
  const eyeC = C(L.eye || '#2a1c14');
  const bone = C('#ece6d8'), boneD = sh('#ece6d8', 0.8);

  // ---- legs: four pixels of trouser each, a dark gap between them ----
  const leg = (x0, lift, back) => {
    const top = hipY + 1, pl = back ? pantsD : pants;
    R(g, O, x0 - 1, top - 1 - lift, 6, legsH - 1);
    R(g, pl, x0, top - lift, 4, legsH - 6);
    if (!back) R(g, pantsL, x0, top - lift, 1, legsH - 6);         // lit front seam
    else R(g, pantsD, x0 + 2, top - lift, 2, legsH - 6);
    if (skel) { R(g, O, x0 + 1, top - lift + 3, 2, 1); R(g, O, x0 + 1, top - lift + 6, 2, 1); }
    R(g, back ? shoesD : shoes, x0 - 1, -5 - lift, 6, 4);          // boot
    R(g, O, x0 - 1, -lift, 6, 1);
    R(g, back ? shoes : shoesL, x0 - 1, -5 - lift, 5, 1);            // boot top
  };
  // ---- arms: sleeve, bare forearm, fist. The pose angle swings the whole arm ----
  const arm = (a, back) => {
    g.save(); g.translate(back ? -4 : 4, chestY + 3 + bob); g.rotate(-a);
    R(g, O, -1, -2, 5, 12);
    R(g, back ? shirtD : shirt, 0, -1, 3, skel ? 3 : 5);
    if (!back) R(g, shirtL, 0, -1, 2, 1);
    R(g, back ? sh(L.skin || '#e8b890', 0.78) : skin, 0, 4, 3, 6);
    if (!back) R(g, skinL, 0, 4, 1, 4);
    if (skel) { R(g, O, 1, 0, 1, 9); R(g, O, 0, 8, 3, 1); }
    if (!back && P.item) { g.translate(0.5, 8); g.rotate(2.356); g.drawImage(P.item, -3, -13); }
    g.restore();
  };

  const shoeY = P.air ? 3 : 0;
  arm(L.zombie ? 1.65 : P.climb ? 2.4 - Math.sin(P.time * 0.18) * 0.6 : P.swim ? 1.6 - sw * 0.5 : P.air ? (P.vy < 0 ? 2.7 : -0.5) : sw * 0.22, true);
  leg(-5 - sw, P.air ? shoeY : sw < -1 ? 2 : 0, true);
  leg(1 + sw, P.air ? 1 : sw > 1 ? 2 : 0, false);

  // ---- torso: ten pixels of shirt between broad shoulders ----
  R(g, O, -5, chestY - 1 + bob, 10, torsoH + 3);
  R(g, shirt, -4, chestY + bob, 8, torsoH);
  R(g, shirtD, -4, chestY + bob, 2, torsoH);                       // shaded back
  R(g, shirtL, -1, chestY + bob, 5, 1);                            // shoulder light
  if (skel) {                                                      // rib cage over a dark chest
    R(g, C('#2a2430'), -4, chestY + bob, 8, torsoH);
    R(g, bone, -1, chestY + bob, 3, torsoH);
    for (let i = 1; i < torsoH - 1; i += 2) { R(g, bone, -4, chestY + i + bob, 3, 1); R(g, bone, 1, chestY + i + bob, 4, 1); }
  } else {
    if (zomb) { R(g, skinD, -3, chestY + 3 + bob, 2, 2); R(g, skinD, 2, chestY + 6 + bob, 2, 1); } // torn cloth
    R(g, shirtD, -4, hipY - 2 + bob, 8, 2);                        // hem
    R(g, C('#4a3524'), -4, hipY - 1 + bob, 8, 1);                  // belt
    R(g, C('#e0c060'), -1, hipY - 1 + bob, 2, 1);                  // buckle
    R(g, shirtD, -1, chestY + bob, 4, 2);                          // collar
    R(g, skinD, 0, chestY + 1 + bob, 2, 1);                        // neck in the collar
  }

  // ---- head: ten pixels wide, ten tall, one-pixel outline, face on the front ----
  const hx = -5, hy = chestY - 9 + bob, hw = 10, hh = 10;
  R(g, O, hx, hy, hw, hh);
  R(g, skin, hx + 1, hy + 1, hw - 2, hh - 2);
  R(g, skinD, hx + 1, hy + 1, 2, hh - 3);                           // back of the head in shade
  R(g, skinL, hx + 2, hy + 1, hw - 4, 1);                           // forehead light
  if (skel) {
    R(g, O, hx + 2, hy + 3, 2, 2); R(g, O, hx + 5, hy + 3, 2, 2);   // sockets
    R(g, O, hx + 4, hy + 5, 1, 1);                                  // nose
    R(g, O, hx + 2, hy + 7, 5, 1); R(g, boneD, hx + 3, hy + 8, 1, 1); R(g, boneD, hx + 5, hy + 8, 1, 1);
  } else {
    R(g, skinD, hx + 3, hy + 3, 3, 1);                              // brow
    R(g, '#ffffff', hx + 4, hy + 4, 3, 2); R(g, eyeC, hx + 6, hy + 4, 1, 2);   // eye
    R(g, skinD, hx + 3, hy + 6, 1, 1);                              // nose
    R(g, sh(L.skin || '#e8b890', 0.66), hx + 4, hy + 7, 3, 1);      // mouth
    R(g, skinL, hx + 7, hy + 5, 1, 2);                              // cheek light
  }

  // ---- hair: a cap of two rows, a back of the head and a style on top ----
  const hatKind = L.hatKind || 'cap';
  const hidden = L.helmet || hatKind === 'hood' || hatKind === 'wizard';
  if (hair && !skel) {
    const s = ((L.hairStyle | 0) % 5 + 5) % 5;
    R(g, O, hx, hy - 2, hw, 3);                                     // top outline
    R(g, hair, hx + 1, hy - 1, hw - 2, 3);                          // cap
    R(g, hairL, hx + 4, hy - 1, 4, 1);
    R(g, hair, hx + 1, hy + 1, 2, 4);                               // back of the head
    R(g, hairD, hx + 1, hy + 5, 2, 2);
    R(g, hairD, hx + 1, hy + 2, 1, 3);                              // shading line
    if (s === 1) { R(g, hair, hx + 1, hy + 1, 3, 5); R(g, hairD, hx + 2, hy + 6, 2, 2); }          // long
    else if (s === 2) { for (const dx of [2, 5, 8]) { R(g, O, hx + dx - 1, hy - 4, 3, 3); R(g, hair, hx + dx, hy - 3, 2, 2); } } // spiky
    else if (s === 3) { R(g, hair, hx + 1, hy - 1, hw - 2, 4); R(g, hairD, hx + 2, hy + 3, 6, 1); }  // bowl cut
    else if (s === 4) { R(g, hair, hx + 1, hy + 1, 3, 5); R(g, O, hx - 1, hy + 2, 3, 6); R(g, hair, hx, hy + 3, 2, 4); R(g, hairD, hx, hy + 6, 2, 1); } // ponytail
    else { R(g, hair, hx + 3, hy + 1, 5, 2); R(g, hairD, hx + 4, hy + 2, 4, 1); R(g, hair, hx + 6, hy + 1, 2, 3); }  // fringe
    if (!hidden && L.beard) { R(g, C(L.beard), hx + 2, hy + 6, 7, 3); R(g, sh(L.beard, 0.82), hx + 2, hy + 8, 7, 1); }
  }
  // ---- helmet, hood, wizard hat, nurse cap or flat cap ----
  if (L.helmet) {
    const m = C(L.helmet), mMid = sh(L.helmet, 0.82), mLit = sh(L.helmet, 1.35);
    R(g, O, hx - 1, hy - 3, hw + 2, 7); R(g, m, hx, hy - 2, hw, 5);
    R(g, mLit, hx + 3, hy - 2, 5, 1); R(g, mMid, hx, hy + 2, hw, 1);
    R(g, m, hx, hy + 3, 2, 5); R(g, O, hx + 1, hy + 2, 4, 1);       // cheek guard over the face
    R(g, O, hx + 6, hy - 1, 2, 2); R(g, mLit, hx + 7, hy - 1, 1, 1);
  } else if (L.hat) {
    const hc = C(L.hat), hl = sh(L.hat, 1.3), hd = sh(L.hat, 0.78);
    if (hatKind === 'hood') {
      R(g, O, hx - 1, hy - 2, hw + 2, hh + 2);
      R(g, hc, hx, hy - 1, hw, hh + 1);
      R(g, hl, hx + 1, hy - 1, hw - 2, 1);
      R(g, hd, hx, hy + 2, hw - 1, hh - 4);                         // shadow inside the hood
      R(g, skin, hx + 2, hy + 4, hw - 3, hh - 6);
      R(g, '#ffffff', hx + 5, hy + 4, 2, 2); R(g, eyeC, hx + 6, hy + 4, 1, 2);
      R(g, skinD, hx + 5, hy + 7, 1, 1);
      R(g, hd, hx, hy + hh, 4, 3);                                  // cloth on the shoulder
    } else if (hatKind === 'wizard') {
      R(g, O, hx - 1, hy - 1, hw + 3, 4); R(g, hc, hx, hy, hw + 1, 2);        // brim
      R(g, O, hx + 2, hy - 7, hw - 4, 7); R(g, hc, hx + 3, hy - 6, hw - 6, 6);
      R(g, hl, hx + 4, hy - 6, 2, 5);
      R(g, O, hx + 6, hy - 10, 4, 4); R(g, hc, hx + 7, hy - 9, 2, 3);
      R(g, '#f0c83c', hx + 2, hy - 1, hw - 3, 1);
    } else if (hatKind === 'nurse') {
      if (hair) { R(g, hair, hx + 1, hy - 1, hw - 2, 3); R(g, hairL, hx + 2, hy - 1, 5, 1); R(g, hair, hx, hy + 1, 2, 4); }
      R(g, O, hx + 2, hy - 5, hw - 3, 5); R(g, hc, hx + 3, hy - 4, hw - 5, 3);
      R(g, '#e03c50', hx + 5, hy - 3, 3, 1); R(g, '#e03c50', hx + 6, hy - 4, 1, 3);
      R(g, hc, hx + 3, hy - 1, hw - 5, 1);
    } else { // flat cap with a brim to the front (merchants, travellers)
      if (hair) { R(g, hair, hx + 1, hy + 1, 1, 3); R(g, hairD, hx + 1, hy + 3, 1, 1); }
      R(g, O, hx - 1, hy - 5, hw + 2, 6); R(g, hc, hx, hy - 4, hw, 4);
      R(g, hl, hx + 3, hy - 4, 5, 1); R(g, hd, hx, hy - 1, hw, 1);
      R(g, O, hx - 2, hy, hw + 5, 2); R(g, hd, hx - 1, hy, hw + 3, 1);
    }
  }

  // ---- front arm last so the tool sits over the body ----
  const frontA = P.arm != null ? P.arm : L.zombie ? 1.45 : P.climb ? 2.4 + Math.sin(P.time * 0.18) * 0.6 : P.swim ? 1.6 + sw * 0.5 : (P.air ? (P.vy < 0 ? 2.5 : 0.65) : -sw * 0.22);
  arm(frontA, false);
  g.restore();
}
// ---- parallax mountain layers: SPR.mtn[biome][layer] (512 wide, tileable) ----
function buildMountains() {
  const defs = [
    [['#7f97c8', '#96afd6', '#6e87ba', null], ['#6e91ae', '#83a6be', '#5e7e9e', null], ['#628c91', '#7ba2a2', '#52777e', null]],   // forest
    [['#cfa67a', '#e2be96', '#b58c62', null], ['#c58f58', '#dbab72', '#a87645', null], ['#b87f45', '#d29c5e', '#98652f', null]],       // desert
    [['#8fa8cf', '#b0c4e4', '#7690bb', '#eef4fc'], ['#96aed4', '#bccfe8', '#7c95bc', '#f4f8fd'], ['#9fb6d6', '#c6d8ee', '#839cc2', '#ffffff']] // snow
  ];
  const W = 512, H = 180;
  for (let b = 0; b < 3; b++) {
    SPR.mtn[b] = [];
    for (let l = 0; l < 3; l++) {
      const [c, g] = mkCanvas(W, H), img = g.createImageData(W, H), d = img.data, col = defs[b][l].map(h => h ? hex2rgb(h) : null), sd = 1000 + b * 31 + l * 7;
      const freq = [110, 80, 52][l], amp = [155, 115, 60][l], ridged = (b !== 1 && l < 2);
      const hf = x => {
        const u = ((x % W) + W) % W, f = xx => { let n = fbm(xx / freq, 0.5, sd, 4); if (ridged) n = 1 - Math.abs(2 * n - 1); else n = n * 0.9 + 0.05; return n; };
        return lerp(f(u), f(u - W), u / W);
      };
      const top = new Float32Array(W + 64);
      for (let x = 0; x < W + 64; x++) top[x] = H - 30 - hf(x) * amp - (l === 2 && b === 0 ? Math.abs(Math.sin(x * 0.9)) * 3 + hash2(x, 0, sd) * 2 : 0);
      for (let x = 0; x < W; x++) for (let y = Math.max(0, Math.floor(top[x])); y < H; y++) {
        const dep = y - top[x], sk = x + Math.floor(dep * 0.45), lit = top[(sk + 3) % (W + 60)] > top[(sk + W - 3) % W] ? 0 : 1;
        // Slope facets continue over the whole face: switching to a flat base
        // colour below a depth threshold drew a visible scalloped contour
        // across valleys where nearer ridges did not cover the far layer.
        let cc = (top[(sk + 2) % (W + 60)] < top[sk % (W + 60)]) ? col[1] : col[2];
        if (col[3] && dep < (H - 60 - top[x]) * 0.35 - 6 + hash2(x >> 1, 0, sd) * 5) cc = col[3];
        if (l === 2 && b === 0 && hash2(x >> 2, y >> 2, sd + 1) < 0.08) cc = col[2];
        if (dep < 1.2) cc = col[1];
        const i = (y * W + x) * 4; d[i] = cc[0]; d[i + 1] = cc[1]; d[i + 2] = cc[2]; d[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      c.baseColor = defs[b][l][0];
      SPR.mtn[b][l] = c;
    }
  }
}
// Tileable mid-distance forest, kept separate from the rock silhouettes.
function buildForest() {
  SPR.forest = [];
  for (let layer = 0; layer < 2; layer++) {
    const p = new Pix(512, 220), r = mulberry32(915 + layer);
    const bark = layer ? '#477969' : '#759b9b';
    const leaves = layer ? ['#427c68', '#548e73', '#69a080', null] : ['#6b9696', '#7ba5a0', '#8eb3a9', null];
    for (let n = 0; n < 14; n++) {
      const x = n * 38 + 8 + (r() * 16 | 0), height = 65 + (r() * 115 | 0), top = 220 - height;
      p.line(x, 219, x - 3, top + 15, bark, 3);
      for (let side = -1; side <= 1; side += 2) {
        p.line(x, top + 65, x + side * 18, top + 38, bark, 2);
        const clump = leafBlob(42, 28, leaves, r, 8, { rmin: 5, rvar: 6 });
        for (let y = 0; y < clump.h; y++) for (let xx = 0; xx < clump.w; xx++) {
          const c = clump.get(xx, y); if (c) p.set((x + side * 18 - 21 + xx + 512) % 512, top + 20 + y, c);
        }
      }
      const crown = leafBlob(56, 40, leaves, r, 12, { rmin: 6, rvar: 7 });
      for (let y = 0; y < crown.h; y++) for (let xx = 0; xx < crown.w; xx++) {
        const c = crown.get(xx, y); if (c) p.set((x - 28 + xx + 512) % 512, top - 8 + y, c);
      }
    }
    // Root every trunk in a continuous, irregular forest floor. The bottom
    // strip also tiles downwards when the camera descends below this layer.
    for (let x = 0; x < p.w; x++) {
      const ground = 177 + Math.round(Math.sin(x * Math.PI / 128) * 5 + Math.sin(x * Math.PI / 32) * 2);
      for (let y = ground; y < p.h; y++) {
        const h = hash2(x >> 1, (y - 188) & 31, layer + 601);
        p.set(x, y, y < ground + 2 ? leaves[2] : h < 0.22 ? leaves[0] : leaves[1]);
      }
    }
    SPR.forest.push(p.canvas());
  }
}
// ---- title logo: chunky letters built out of little dirt-and-grass cells ----
function buildLogo() {
  const word = 'EXPLORRARIA', CS = 4, cells = [];
  let cw = 0;
  for (const ch of word) {
    const gl = Font.glyphs[ch];
    // glyph rows are 7 tall for capitals; lowercase letters sit on the same
    // baseline and some (p, g, y, q) drop 2 more rows below it
    for (let j = 0; j < gl.rows.length; j++) for (let i = 0; i < gl.w; i++) if ((gl.rows[j] || '')[i] === '#') { cells.push([cw + i, j]); cells.push([cw + i + 1, j]); }
    cw += gl.w + 2;
  }
  // one empty row of padding above the letters, plus room for descenders
  const gw = cw, CH = 10, on = new Uint8Array(gw * CH);
  for (const [x, y] of cells) if (y + 1 < CH) on[(y + 1) * gw + x] = 1;
  const p = new Pix(gw * CS + 6, CH * CS + 6), dp = TD[T.DIRT].pal, gp = TD[T.GRASS].grass;
  for (let y = 0; y < CH; y++) for (let x = 0; x < gw; x++) if (on[y * gw + x]) {
    const up = y > 0 && on[(y - 1) * gw + x];
    for (let j = 0; j < CS; j++) for (let i = 0; i < CS; i++) {
      const px = 3 + x * CS + i, py = 3 + y * CS + j, h = hash2(px, py, 12);
      let c = h < 0.16 ? dp[0] : h < 0.3 ? dp[2] : dp[1];
      if (!up) { if (j === 0) c = gp[2]; else if (j === 1 || (j === 2 && h < 0.5)) c = gp[1]; else if (j === 2) c = gp[0]; }
      p.set(px, py, c);
    }
  }
  p.outline('#1a120c'); p.outline('#f4e8c8'); p.outline('#1a120c');
  SPR.logo = p.canvas(); SPR.logoWord = word;
}
