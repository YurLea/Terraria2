import {
  Biome,
  DEFAULT_SEED,
  isInsideWorld,
  TILE_SIZE,
  TileId,
  tileIndex,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  WorldData,
} from './types';

function integerHash(x: number, y: number, seed: number): number {
  let value = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function smooth(value: number): number {
  return value * value * (3 - 2 * value);
}

function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  const top = integerHash(x0, y0, seed) * (1 - tx) + integerHash(x0 + 1, y0, seed) * tx;
  const bottom = integerHash(x0, y0 + 1, seed) * (1 - tx) + integerHash(x0 + 1, y0 + 1, seed) * tx;
  return top * (1 - ty) + bottom * ty;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function biomeAt(x: number): Biome {
  const normalized = x / WORLD_WIDTH;
  if (normalized < 0.34) return Biome.Verdant;
  if (normalized < 0.68) return Biome.Sunscorch;
  return Biome.Frostveil;
}

function surfaceHeight(x: number, biome: Biome, seed: number): number {
  const broad = valueNoise(x * 0.035, 11.4, seed + 11);
  const detail = valueNoise(x * 0.11, 4.2, seed + 23);
  const wave = Math.sin(x * 0.075 + seed * 0.0009) * 3;

  let base = 76;
  let amplitude = 19;
  if (biome === Biome.Sunscorch) {
    base = 73;
    amplitude = 14;
  } else if (biome === Biome.Frostveil) {
    base = 78;
    amplitude = 16;
  }

  const height = base + (broad - 0.5) * amplitude + (detail - 0.5) * 8 + wave;
  return Math.round(clamp(height, 48, 98));
}

function isCave(x: number, y: number, surface: number, seed: number): boolean {
  const depth = y - surface;
  if (depth < 8 || y > WORLD_HEIGHT - 10) return false;

  const largePockets = valueNoise(x * 0.075, y * 0.075, seed + 101);
  const finePockets = valueNoise(x * 0.17, y * 0.17, seed + 202);
  const winding = Math.sin(x * 0.105 + Math.sin(y * 0.07 + seed) * 2.5) * 0.08 + 0.5;
  const density = depth > 48 ? 0.58 : 0.69;
  return largePockets * 0.68 + finePockets * 0.22 + winding * 0.1 > density;
}

function baseTileFor(biome: Biome, depth: number): TileId {
  if (biome === Biome.Verdant) {
    if (depth === 0) return TileId.MeadowGrass;
    if (depth < 6) return TileId.Soil;
    return TileId.Stone;
  }

  if (biome === Biome.Sunscorch) {
    if (depth < 8) return TileId.Sand;
    if (depth < 18) return TileId.Sandstone;
    return TileId.Stone;
  }

  if (depth === 0) return TileId.Snow;
  if (depth < 5) return TileId.Snow;
  if (depth < 12) return TileId.Ice;
  return TileId.Stone;
}

export function generateWorld(seed: number = DEFAULT_SEED): WorldData {
  const tiles = new Uint8Array(WORLD_WIDTH * WORLD_HEIGHT);
  const surface: number[] = new Array(WORLD_WIDTH);
  const biomes: Biome[] = new Array(WORLD_WIDTH);

  for (let x = 0; x < WORLD_WIDTH; x += 1) {
    const biome = biomeAt(x);
    const ground = surfaceHeight(x, biome, seed);
    surface[x] = ground;
    biomes[x] = biome;

    for (let y = 0; y < WORLD_HEIGHT; y += 1) {
      const index = tileIndex(x, y);
      if (y < ground) {
        tiles[index] = TileId.Air;
        continue;
      }

      if (y === WORLD_HEIGHT - 1) {
        tiles[index] = TileId.Bedrock;
        continue;
      }

      const depth = y - ground;
      let tile = baseTileFor(biome, depth);
      if (isCave(x, y, ground, seed)) tile = TileId.Air;

      if (
        tile === TileId.Stone &&
        biome === Biome.Frostveil &&
        depth > 13 &&
        integerHash(x, y, seed + 801) > 0.91
      ) {
        tile = TileId.Crystal;
      }

      if (
        tile === TileId.Stone &&
        biome === Biome.Verdant &&
        depth > 24 &&
        integerHash(x, y, seed + 802) > 0.95
      ) {
        tile = TileId.Crystal;
      }

      tiles[index] = tile;
    }
  }

  // The first playable pocket is guaranteed to be clear, even when a seed creates a tall hill.
  const spawnX = Math.floor(WORLD_WIDTH * 0.17);
  const spawnGround = surface[spawnX];
  for (let y = Math.max(1, spawnGround - 7); y < spawnGround; y += 1) {
    tiles[tileIndex(spawnX, y)] = TileId.Air;
    if (isInsideWorld(spawnX - 1, y)) tiles[tileIndex(spawnX - 1, y)] = TileId.Air;
    if (isInsideWorld(spawnX + 1, y)) tiles[tileIndex(spawnX + 1, y)] = TileId.Air;
  }

  return { seed, tiles, surface, biomes };
}

export function findSpawn(world: WorldData): { x: number; y: number } {
  const x = Math.floor(WORLD_WIDTH * 0.17);
  return {
    x: x * TILE_SIZE + TILE_SIZE / 2,
    y: world.surface[x] * TILE_SIZE,
  };
}

export function countSolidTiles(world: WorldData): number {
  let count = 0;
  for (const tile of world.tiles) {
    if (tile !== TileId.Air) count += 1;
  }
  return count;
}
