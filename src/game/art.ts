import {
  Biome,
  TILE_SIZE,
  TileId,
  WORLD_HEIGHT,
  WORLD_PIXEL_HEIGHT,
  WORLD_PIXEL_WIDTH,
  WORLD_WIDTH,
  WorldData,
} from './types';
import { biomeAt } from './world';

export interface CanvasTextureBundle {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  texture: Phaser.Textures.CanvasTexture;
}

const palette = {
  verdant: {
    skyTop: '#8fc4d0',
    skyMid: '#a9d5d0',
    skyBottom: '#d6ddb7',
    far: '#7899a1',
    near: '#507578',
    underground: '#1d2835',
  },
  sunscorch: {
    skyTop: '#df9e65',
    skyMid: '#e8bd76',
    skyBottom: '#f0d28f',
    far: '#b77657',
    near: '#874d4b',
    underground: '#2b2028',
  },
  frostveil: {
    skyTop: '#6e83b2',
    skyMid: '#9fb8d1',
    skyBottom: '#d9e2df',
    far: '#7189a7',
    near: '#506787',
    underground: '#17243b',
  },
};

type PixelContext = CanvasRenderingContext2D;

function pixel(context: PixelContext, color: string, x: number, y: number, width = 1, height = 1): void {
  context.fillStyle = color;
  context.fillRect(Math.round(x), Math.round(y), width, height);
}

function hash(x: number, y: number, seed: number): number {
  let value = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function tileNoise(context: PixelContext, x: number, y: number, colors: string[], seed: number, amount: number): void {
  for (let index = 0; index < amount; index += 1) {
    const px = Math.floor(hash(x + index * 7, y - index * 3, seed + 8) * 14) + 1;
    const py = Math.floor(hash(x - index * 5, y + index * 11, seed + 19) * 14) + 1;
    const color = colors[index % colors.length];
    pixel(context, color, x * TILE_SIZE + px, y * TILE_SIZE + py, index % 3 === 0 ? 2 : 1, 1);
  }
}

export function createCanvasTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (context: PixelContext, canvas: HTMLCanvasElement) => void,
): CanvasTextureBundle {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(`Could not create a 2D canvas for ${key}`);
  context.imageSmoothingEnabled = false;
  draw(context, canvas);
  const texture = scene.textures.addCanvas(key, canvas);
  if (!texture) throw new Error(`Could not register canvas texture ${key}`);
  texture.refresh();
  return { canvas, context, texture };
}

export function drawTile(context: PixelContext, tile: TileId, tileX: number, tileY: number, seed: number): void {
  const x = tileX * TILE_SIZE;
  const y = tileY * TILE_SIZE;

  if (tile === TileId.MeadowGrass) {
    pixel(context, '#496943', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#78a65a', x, y, TILE_SIZE, 4);
    pixel(context, '#a2c968', x + 2, y + 1, 4, 1);
    pixel(context, '#5c884b', x + 10, y + 3, 4, 1);
    tileNoise(context, tileX, tileY, ['#3d5a3f', '#86ae5a', '#b4ce72'], seed, 4);
    return;
  }

  if (tile === TileId.Soil) {
    pixel(context, '#73553f', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#846448', x, y, TILE_SIZE, 2);
    tileNoise(context, tileX, tileY, ['#5a4237', '#997252', '#674936'], seed, 5);
    return;
  }

  if (tile === TileId.Stone) {
    pixel(context, '#465365', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#566579', x + 1, y + 1, 6, 2);
    pixel(context, '#344152', x + 9, y + 10, 5, 2);
    tileNoise(context, tileX, tileY, ['#293646', '#6c7a89', '#3b495a'], seed, 5);
    return;
  }

  if (tile === TileId.Sand) {
    pixel(context, '#d2a85f', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#efd184', x, y, TILE_SIZE, 3);
    pixel(context, '#bb8748', x + 3, y + 11, 5, 1);
    tileNoise(context, tileX, tileY, ['#e5bd70', '#b98245', '#f3d994'], seed, 4);
    return;
  }

  if (tile === TileId.Sandstone) {
    pixel(context, '#a9714b', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#c08a56', x + 1, y + 1, 14, 2);
    pixel(context, '#82543f', x + 2, y + 10, 12, 2);
    pixel(context, '#d29a5c', x + 5, y + 5, 4, 1);
    tileNoise(context, tileX, tileY, ['#8f6045', '#d39b5b'], seed, 3);
    return;
  }

  if (tile === TileId.Snow) {
    pixel(context, '#9dcbd2', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#e3f5eb', x, y, TILE_SIZE, 4);
    pixel(context, '#c3e4e4', x + 1, y + 5, 13, 2);
    pixel(context, '#759fab', x + 9, y + 12, 5, 2);
    tileNoise(context, tileX, tileY, ['#effff4', '#83b8c1', '#b5dce0'], seed, 3);
    return;
  }

  if (tile === TileId.Ice) {
    pixel(context, '#6093ab', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#8fc9d0', x + 1, y + 1, 4, 13);
    pixel(context, '#b7e4dd', x + 5, y + 3, 2, 8);
    pixel(context, '#3d718f', x + 11, y + 1, 2, 14);
    pixel(context, '#d5f5e8', x + 8, y + 10, 4, 1);
    return;
  }

  if (tile === TileId.Crystal) {
    pixel(context, '#30495f', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#4a687d', x + 1, y + 1, 14, 14);
    pixel(context, '#55d8c3', x + 4, y + 5, 3, 8);
    pixel(context, '#a2fff0', x + 7, y + 2, 2, 10);
    pixel(context, '#307f91', x + 10, y + 7, 3, 6);
    pixel(context, '#d2fff3', x + 7, y + 2, 1, 3);
    return;
  }

  if (tile === TileId.Bedrock) {
    pixel(context, '#20283b', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#343e55', x + 1, y + 1, 5, 3);
    pixel(context, '#151b2a', x + 8, y + 8, 6, 4);
    tileNoise(context, tileX, tileY, ['#101725', '#46506a'], seed, 3);
  }
}

export function drawWorld(context: PixelContext, world: WorldData): void {
  context.clearRect(0, 0, WORLD_PIXEL_WIDTH, WORLD_PIXEL_HEIGHT);
  for (let y = 0; y < WORLD_HEIGHT; y += 1) {
    for (let x = 0; x < WORLD_WIDTH; x += 1) {
      const tile = world.tiles[y * WORLD_WIDTH + x] as TileId;
      if (tile !== TileId.Air) drawTile(context, tile, x, y, world.seed);
    }
  }
}

function skyColor(colors: string[], row: number, totalRows: number): string {
  const amount = row / Math.max(1, totalRows - 1);
  if (amount < 0.5) return colors[0];
  if (amount < 0.82) return colors[1];
  return colors[2];
}

function mountainLine(x: number, seed: number, offset: number): number {
  const slow = Math.sin(x * 0.026 + seed * 0.0002 + offset) * 10;
  const quick = Math.sin(x * 0.09 + offset * 4) * 4;
  return slow + quick;
}

function drawCloud(context: PixelContext, x: number, y: number, color: string, scale: number): void {
  pixel(context, color, x, y + scale, 12 * scale, 2 * scale);
  pixel(context, color, x + 3 * scale, y, 7 * scale, 5 * scale);
  pixel(context, color, x + 8 * scale, y + 2 * scale, 9 * scale, 3 * scale);
  pixel(context, color, x + 15 * scale, y + scale, 8 * scale, 4 * scale);
}

function drawMountainRange(
  context: PixelContext,
  startX: number,
  width: number,
  horizon: number,
  color: string,
  seed: number,
  offset: number,
): void {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(startX, horizon + 20);
  for (let x = startX; x <= startX + width; x += 2) {
    const y = horizon + mountainLine(x, seed, offset);
    context.lineTo(x, y);
  }
  context.lineTo(startX + width, horizon + 60);
  context.lineTo(startX, horizon + 60);
  context.closePath();
  context.fill();
}

export function drawBackground(context: PixelContext, world: WorldData): void {
  const width = WORLD_WIDTH * 2;
  const height = WORLD_HEIGHT * 2;
  context.clearRect(0, 0, width, height);

  for (let x = 0; x < WORLD_WIDTH; x += 1) {
    const biome = biomeAt(x);
    const colors = palette[biome];
    const columnX = x * 2;
    for (let y = 0; y < WORLD_HEIGHT * 2; y += 4) {
      context.fillStyle = skyColor([colors.skyTop, colors.skyMid, colors.skyBottom], y, WORLD_HEIGHT * 2);
      context.fillRect(columnX, y, 2, 4);
    }

    const undergroundColor = colors.underground;
    context.fillStyle = undergroundColor;
    context.fillRect(columnX, world.surface[x] * 2 + 5, 2, height - world.surface[x] * 2 - 5);
  }

  const segments: Array<{ start: number; end: number; biome: Biome }> = [
    { start: 0, end: Math.floor(WORLD_WIDTH * 0.34), biome: Biome.Verdant },
    { start: Math.floor(WORLD_WIDTH * 0.34), end: Math.floor(WORLD_WIDTH * 0.68), biome: Biome.Sunscorch },
    { start: Math.floor(WORLD_WIDTH * 0.68), end: WORLD_WIDTH, biome: Biome.Frostveil },
  ];

  for (const segment of segments) {
    const colors = palette[segment.biome];
    const segmentX = segment.start * 2;
    const segmentWidth = (segment.end - segment.start) * 2;
    const averageSurface = world.surface.slice(segment.start, segment.end).reduce((sum, value) => sum + value, 0) /
      Math.max(1, segment.end - segment.start);
    const horizon = averageSurface * 2 - 26;
    drawMountainRange(context, segmentX - 12, segmentWidth + 30, horizon, colors.far, world.seed, segment.start * 0.7);
    drawMountainRange(context, segmentX - 18, segmentWidth + 40, horizon + 19, colors.near, world.seed + 9, segment.start * 0.31);

    const cloudColor = segment.biome === Biome.Sunscorch ? 'rgba(255, 233, 177, 0.38)' : 'rgba(239, 255, 244, 0.42)';
    const cloudY = segment.biome === Biome.Frostveil ? 25 : 18;
    drawCloud(context, segmentX + 26, cloudY, cloudColor, 1);
    if (segment.biome !== Biome.Sunscorch) {
      drawCloud(context, segmentX + segmentWidth - 60, cloudY + 28, cloudColor, 1);
    }
  }

  // A few low-resolution sky pixels add a modern, signal-like accent without becoming UI noise.
  for (let index = 0; index < 26; index += 1) {
    const x = Math.floor(hash(index * 13, 5, world.seed + 44) * width);
    const y = Math.floor(hash(index * 29, 7, world.seed + 45) * 80) + 22;
    const color = index % 2 === 0 ? 'rgba(222, 255, 235, 0.32)' : 'rgba(89, 226, 201, 0.2)';
    pixel(context, color, x, y, index % 3 === 0 ? 3 : 2, 1);
  }
}

export function drawPlayer(context: PixelContext): void {
  context.clearRect(0, 0, 16, 24);

  // Original explorer silhouette: auburn hair, teal utility scarf and a graphite suit.
  pixel(context, '#1a2232', 4, 7, 8, 13);
  pixel(context, '#111927', 5, 19, 3, 5);
  pixel(context, '#111927', 9, 19, 3, 5);
  pixel(context, '#d89468', 5, 3, 7, 7);
  pixel(context, '#f1b17d', 6, 5, 6, 5);
  pixel(context, '#5d2e35', 4, 2, 8, 3);
  pixel(context, '#7e3b3a', 3, 4, 3, 4);
  pixel(context, '#2b2030', 10, 5, 2, 3);
  pixel(context, '#162235', 5, 10, 7, 3);
  pixel(context, '#51c1ae', 4, 11, 8, 3);
  pixel(context, '#8de7c4', 5, 11, 5, 1);
  pixel(context, '#293b50', 3, 14, 3, 5);
  pixel(context, '#293b50', 10, 14, 3, 5);
  pixel(context, '#6c8290', 3, 16, 2, 4);
  pixel(context, '#6c8290', 11, 16, 2, 4);
  pixel(context, '#111827', 3, 20, 4, 4);
  pixel(context, '#111827', 9, 20, 4, 4);
  pixel(context, '#91e8cc', 12, 13, 1, 3);
}

export function createPlayerTexture(scene: Phaser.Scene): CanvasTextureBundle {
  return createCanvasTexture(scene, 'player', 16, 24, (context) => drawPlayer(context));
}

export function createBackgroundTexture(scene: Phaser.Scene, world: WorldData): CanvasTextureBundle {
  return createCanvasTexture(scene, 'background', WORLD_WIDTH * 2, WORLD_HEIGHT * 2, (context) => {
    drawBackground(context, world);
  });
}

export function createWorldTexture(scene: Phaser.Scene, world: WorldData): CanvasTextureBundle {
  return createCanvasTexture(scene, 'world', WORLD_PIXEL_WIDTH, WORLD_PIXEL_HEIGHT, (context) => {
    drawWorld(context, world);
  });
}

export function biomeAccent(biome: Biome): number {
  if (biome === Biome.Sunscorch) return 0xe4b866;
  if (biome === Biome.Frostveil) return 0x8dded2;
  return 0x91e5ba;
}
