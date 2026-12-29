'use strict';
/* =============================== SAVE / LOAD (IndexedDB) =============================== */
// Run-length encoding for the tile arrays: pairs of (count 1..255, value)
function rleEncode(a) {
  const n = a.length, out = new Uint8Array(n * 2); let o = 0, i = 0;
  while (i < n) { const v = a[i]; let c = 1; while (c < 255 && i + c < n && a[i + c] === v) c++; out[o++] = c; out[o++] = v; i += c; }
  return out.slice(0, o);
}
function rleDecode(d, n) {
  const out = new Uint8Array(n); let o = 0;
  for (let i = 0; i < d.length; i += 2) { out.fill(d[i + 1], o, o + d[i]); o += d[i]; }
  return out;
}
const Save = {
  db: null, persistent: false, mem: { chars: new Map(), worlds: new Map() },
  init() {
    return new Promise(res => {
      try {
        const rq = indexedDB.open('dirtlands', 1);
        rq.onupgradeneeded = () => { const db = rq.result; for (const s of ['chars', 'worlds']) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' }); };
        rq.onsuccess = () => { this.db = rq.result; this.persistent = true; res(); };
        rq.onerror = () => res(); rq.onblocked = () => res();
      } catch (e) { res(); }
    });
  },
  tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode), rq = fn(t.objectStore(store));
      t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  },
  async put(store, obj) { if (this.db) { try { await this.tx(store, 'readwrite', s => s.put(obj)); return true; } catch (e) { console.warn('save failed', e); } } this.mem[store].set(obj.id, obj); return false; },
  async all(store) { if (this.db) { try { return await this.tx(store, 'readonly', s => s.getAll()); } catch (e) { } } return [...this.mem[store].values()]; },
  async del(store, id) { if (this.db) { try { await this.tx(store, 'readwrite', s => s.delete(id)); } catch (e) { } } this.mem[store].delete(id); }
};
function packWorld() {
  const W = World;
  return {
    id: W.id, name: W.name, seedStr: W.seedStr, w: W.w, h: W.h, time: W.time, day: W.day, spawnX: W.spawnX, spawnY: W.spawnY, bed: W.bed,
    base: W.base, sea: W.sea, oceanW: W.oceanW, snowC: W.snowC, desertC: W.desertC, biomeHW: W.biomeHW, flags: W.flags,
    tiles: rleEncode(W.tiles), walls: rleEncode(W.walls), meta: rleEncode(W.meta), liq: rleEncode(W.liq), explored: rleEncode(W.explored),
    surf0: new Int16Array(W.surf0), chests: [...W.chests],
    npcs: G.npcs.filter(n => !n.dead).map(n => ({ type: n.type, name: n.name, x: n.x, y: n.y, home: n.home, homeKey: n.homeKey, hp: n.hp })),
    saved: Date.now()
  };
}
function unpackWorld(r) {
  const W = World, n = r.w * r.h;
  W.init(r.w, r.h);
  for (const k of ['id', 'name', 'seedStr', 'time', 'day', 'spawnX', 'spawnY', 'bed', 'base', 'sea', 'oceanW', 'snowC', 'desertC', 'biomeHW']) W[k] = r[k];
  W.seed = hashStr(W.seedStr); W.flags = r.flags || {};
  W.tiles = rleDecode(r.tiles, n); W.walls = rleDecode(r.walls, n); W.meta = rleDecode(r.meta, n); W.liq = rleDecode(r.liq, n); W.explored = rleDecode(r.explored, n);
  W.surf0 = new Int16Array(r.surf0); W.chests = new Map(r.chests); W.fillBiomes();
  initLiquids();
}
