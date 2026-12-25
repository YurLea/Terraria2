export const TILE_SIZE = 16;
export const WORLD_WIDTH = 360;
export const WORLD_HEIGHT = 180;
export const WORLD_PIXEL_WIDTH = WORLD_WIDTH * TILE_SIZE;
export const WORLD_PIXEL_HEIGHT = WORLD_HEIGHT * TILE_SIZE;

export const DEFAULT_SEED = 941203;

export enum TileId {
  Air = 0,
  MeadowGrass = 1,
  Soil = 2,
  Stone = 3,
  Sand = 4,
  Sandstone = 5,
  Snow = 6,
  Ice = 7,
  Crystal = 8,
  Bedrock = 9,
}

export enum Biome {
  Verdant = 'verdant',
  Sunscorch = 'sunscorch',
  Frostveil = 'frostveil',
}

export type DecorationType =
  | 'meadow-tree'
  | 'frost-tree'
  | 'sunscorch-cactus'
  | 'meadow-grass'
  | 'sunscorch-grass'
  | 'frost-grass'
  | 'crystal-cluster';

export interface Decoration {
  type: DecorationType;
  tileX: number;
  bottomTileY: number;
  flipX?: boolean;
}

export interface WorldData {
  seed: number;
  tiles: Uint8Array;
  surface: number[];
  biomes: Biome[];
  decorations: Decoration[];
}

export const BIOME_LABELS: Record<Biome, string> = {
  [Biome.Verdant]: 'Луга',
  [Biome.Sunscorch]: 'Янтарные дюны',
  [Biome.Frostveil]: 'Морозная кромка',
};

export const TILE_LABELS: Partial<Record<TileId, string>> = {
  [TileId.Soil]: 'земля',
  [TileId.Sand]: 'песок',
  [TileId.Snow]: 'снег',
};

export function tileIndex(x: number, y: number): number {
  return y * WORLD_WIDTH + x;
}

export function isInsideWorld(x: number, y: number): boolean {
  return x >= 0 && x < WORLD_WIDTH && y >= 0 && y < WORLD_HEIGHT;
}

export function isSolid(tile: TileId): boolean {
  return tile !== TileId.Air;
}
