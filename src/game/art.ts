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

// The art direction keeps the readable, chunky pixel language of classic sandbox games,
// while using its own palettes, silhouettes and signal-teal accent.
const palette = {
  verdant: {
    skyTop: '#505bd3',
    skyMid: '#7f8cda',
    skyBottom: '#bbcbd0',
    mountainFar: '#a7add2',
    mountainNear: '#7d819c',
    mountainSnow: '#d8dced',
    forest: '#405663',
    forestLight: '#587377',
    undergroundTop: '#302d3b',
    underground: '#1f202e',
    undergroundDeep: '#10121c',
  },
  sunscorch: {
    skyTop: '#d06d5e',
    skyMid: '#e09b6d',
    skyBottom: '#e9c486',
    mountainFar: '#b37970',
    mountainNear: '#80565a',
    mountainSnow: '#e4c2ae',
    forest: '#6d5a4d',
    forestLight: '#957257',
    undergroundTop: '#3b2a2e',
    underground: '#281d27',
    undergroundDeep: '#15121c',
  },
  frostveil: {
    skyTop: '#465db3',
    skyMid: '#7187c2',
    skyBottom: '#b4cbd2',
    mountainFar: '#a5b4dc',
    mountainNear: '#667a9e',
    mountainSnow: '#e6f1f1',
    forest: '#3e596e',
    forestLight: '#66869a',
    undergroundTop: '#28334d',
    underground: '#17243a',
    undergroundDeep: '#0d1628',
  },
};

type PixelContext = CanvasRenderingContext2D;

type BackgroundPalette = (typeof palette)[keyof typeof palette];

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
    const py = Math.floor(hash(x - index * 5, y + index * 11, seed + 19) * 13) + 3;
    const color = colors[index % colors.length];
    pixel(context, color, x * TILE_SIZE + px, y * TILE_SIZE + py, index % 3 === 0 ? 2 : 1, 1);
  }
}

function tileEdge(context: PixelContext, x: number, y: number, bottom: string, side: string): void {
  pixel(context, side, x + TILE_SIZE - 1, y + 1, 1, TILE_SIZE - 2);
  pixel(context, bottom, x + 1, y + TILE_SIZE - 1, TILE_SIZE - 2, 1);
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
    // A bright, irregular turf cap over warm soil.
    pixel(context, '#684938', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#7f563e', x, y + 4, TILE_SIZE, 5);
    pixel(context, '#5a3e34', x, y + 10, TILE_SIZE, 6);
    pixel(context, '#2e5c43', x, y, TILE_SIZE, 2);
    pixel(context, '#4b8a4e', x, y + 2, TILE_SIZE, 2);
    pixel(context, '#71ad58', x + 1, y + 2, 5, 1);
    pixel(context, '#8bc863', x + 8, y + 2, 4, 1);
    pixel(context, '#3b7445', x + 14, y + 1, 2, 2);
    pixel(context, '#9bd26a', x + 3, y, 1, 2);
    pixel(context, '#9bd26a', x + 11, y, 1, 2);
    tileNoise(context, tileX, tileY, ['#543a32', '#956748', '#6d4937', '#3e6e45'], seed, 8);
    pixel(context, '#3d6d43', x + 1, y + 6, 2, 1);
    pixel(context, '#a47650', x + 10, y + 8, 3, 1);
    tileEdge(context, x, y, '#3e2d2d', '#594039');
    return;
  }

  if (tile === TileId.Soil) {
    pixel(context, '#674837', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#80573f', x + 1, y + 1, 7, 2);
    pixel(context, '#503831', x + 7, y + 5, 6, 2);
    pixel(context, '#956648', x + 2, y + 10, 3, 1);
    pixel(context, '#3f3030', x + 11, y + 12, 4, 2);
    tileNoise(context, tileX, tileY, ['#4f3732', '#936246', '#754a37', '#b2764e'], seed, 7);
    tileEdge(context, x, y, '#3d2d2e', '#533930');
    return;
  }

  if (tile === TileId.Stone) {
    pixel(context, '#4d5662', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#646d77', x + 1, y + 1, 6, 2);
    pixel(context, '#3a444f', x + 8, y + 4, 6, 3);
    pixel(context, '#68737d', x + 2, y + 8, 4, 2);
    pixel(context, '#303a47', x + 9, y + 11, 5, 2);
    tileNoise(context, tileX, tileY, ['#37424e', '#7a8389', '#424d58', '#252f3c'], seed, 6);
    pixel(context, '#89918f', x + 4, y + 5, 2, 1);
    pixel(context, '#252f3a', x + 6, y + 5, 2, 1);
    tileEdge(context, x, y, '#29323e', '#3d4752');
    return;
  }

  if (tile === TileId.Sand) {
    pixel(context, '#d3a35b', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#f0cc7a', x, y, TILE_SIZE, 3);
    pixel(context, '#bd8648', x + 1, y + 6, 5, 1);
    pixel(context, '#e8bd6c', x + 8, y + 8, 6, 1);
    pixel(context, '#a87343', x + 3, y + 12, 5, 1);
    tileNoise(context, tileX, tileY, ['#e4b96b', '#b88045', '#f4d78a', '#c9934d'], seed, 6);
    tileEdge(context, x, y, '#9e6f40', '#b78349');
    return;
  }

  if (tile === TileId.Sandstone) {
    pixel(context, '#a86f48', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#cc8d53', x + 1, y + 1, 14, 2);
    pixel(context, '#83523e', x + 1, y + 5, 14, 2);
    pixel(context, '#c5844e', x + 5, y + 8, 9, 2);
    pixel(context, '#74493c', x + 2, y + 12, 8, 2);
    tileNoise(context, tileX, tileY, ['#8e5b42', '#d69a5b', '#ad7048'], seed, 5);
    tileEdge(context, x, y, '#6b443b', '#895842');
    return;
  }

  if (tile === TileId.Snow) {
    pixel(context, '#8ebcc7', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#e4f7ee', x, y, TILE_SIZE, 3);
    pixel(context, '#c3e4e1', x + 1, y + 3, 13, 3);
    pixel(context, '#729da9', x + 2, y + 8, 5, 2);
    pixel(context, '#b5d6da', x + 9, y + 10, 5, 3);
    pixel(context, '#537f91', x + 5, y + 14, 8, 2);
    tileNoise(context, tileX, tileY, ['#f0fff4', '#75a9b7', '#b0d9da', '#6c98a8'], seed, 5);
    tileEdge(context, x, y, '#466f83', '#6d99a8');
    return;
  }

  if (tile === TileId.Ice) {
    pixel(context, '#568aa6', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#86c4cd', x + 1, y + 1, 4, 13);
    pixel(context, '#b8e7dc', x + 5, y + 2, 2, 9);
    pixel(context, '#3b6f8e', x + 10, y + 1, 3, 14);
    pixel(context, '#d9fff0', x + 7, y + 10, 4, 1);
    pixel(context, '#6aa6ba', x + 7, y + 4, 2, 2);
    pixel(context, '#294e75', x + 13, y + 8, 2, 5);
    tileEdge(context, x, y, '#274d70', '#3f7292');
    return;
  }

  if (tile === TileId.Crystal) {
    pixel(context, '#2c4058', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#486477', x + 1, y + 1, 14, 14);
    pixel(context, '#3a536b', x + 2, y + 11, 11, 3);
    pixel(context, '#4bd1ba', x + 4, y + 5, 3, 8);
    pixel(context, '#a9fff0', x + 7, y + 2, 2, 10);
    pixel(context, '#307d91', x + 10, y + 7, 3, 6);
    pixel(context, '#d8fff4', x + 7, y + 2, 1, 3);
    pixel(context, '#7cead3', x + 4, y + 5, 1, 3);
    tileEdge(context, x, y, '#1e3149', '#2a4861');
    return;
  }

  if (tile === TileId.Bedrock) {
    pixel(context, '#20283a', x, y, TILE_SIZE, TILE_SIZE);
    pixel(context, '#3c465c', x + 1, y + 1, 5, 3);
    pixel(context, '#151b2a', x + 8, y + 8, 6, 4);
    pixel(context, '#535c70', x + 2, y + 11, 4, 2);
    tileNoise(context, tileX, tileY, ['#111725', '#46506a', '#29344a'], seed, 5);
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
  if (amount < 0.38) return colors[0];
  if (amount < 0.72) return colors[1];
  return colors[2];
}

function drawCloud(context: PixelContext, x: number, y: number, color: string, scale: number): void {
  pixel(context, color, x, y + scale, 12 * scale, 2 * scale);
  pixel(context, color, x + 3 * scale, y, 7 * scale, 5 * scale);
  pixel(context, color, x + 8 * scale, y + 2 * scale, 9 * scale, 3 * scale);
  pixel(context, color, x + 15 * scale, y + scale, 8 * scale, 4 * scale);
}

function drawPixelMountain(
  context: PixelContext,
  x: number,
  baseY: number,
  width: number,
  height: number,
  bodyColor: string,
  snowColor: string | undefined,
  seed: number,
): void {
  const peakX = x + Math.round(width * (0.36 + hash(x, baseY, seed) * 0.28));
  const leftShoulder = x + Math.round(width * 0.22);
  const rightShoulder = x + Math.round(width * 0.73);
  const peakY = baseY - height;

  context.fillStyle = bodyColor;
  context.beginPath();
  context.moveTo(x, baseY);
  context.lineTo(leftShoulder, baseY - Math.round(height * 0.42));
  context.lineTo(peakX, peakY);
  context.lineTo(rightShoulder, baseY - Math.round(height * 0.5));
  context.lineTo(x + width, baseY);
  context.closePath();
  context.fill();

  if (snowColor) {
    const capWidth = Math.max(10, Math.round(width * 0.28));
    const capLeft = peakX - Math.round(capWidth * 0.46);
    context.fillStyle = snowColor;
    context.beginPath();
    context.moveTo(capLeft, peakY + Math.round(height * 0.17));
    context.lineTo(peakX, peakY);
    context.lineTo(peakX + Math.round(capWidth * 0.48), peakY + Math.round(height * 0.2));
    context.lineTo(peakX + Math.round(capWidth * 0.26), peakY + Math.round(height * 0.15));
    context.lineTo(peakX + Math.round(capWidth * 0.1), peakY + Math.round(height * 0.34));
    context.lineTo(capLeft + Math.round(capWidth * 0.2), peakY + Math.round(height * 0.27));
    context.closePath();
    context.fill();
  }
}

function drawMountainRange(
  context: PixelContext,
  startX: number,
  width: number,
  baseY: number,
  bodyColor: string,
  snowColor: string | undefined,
  seed: number,
  scale = 1,
): void {
  const step = Math.max(34, Math.round(82 * scale));
  for (let x = startX - step; x < startX + width + step; x += step) {
    const mountainWidth = Math.round((90 + hash(x, baseY, seed + 1) * 80) * scale);
    const mountainHeight = Math.round((34 + hash(x, baseY, seed + 2) * 58) * scale);
    drawPixelMountain(context, x, baseY + Math.round(hash(x, baseY, seed + 3) * 10), mountainWidth, mountainHeight, bodyColor, snowColor, seed);
  }
}

function drawPixelPine(context: PixelContext, x: number, groundY: number, scale: number, color: string, highlight: string): void {
  const trunkWidth = Math.max(1, Math.round(scale * 1.4));
  const trunkHeight = Math.max(5, Math.round(scale * 9));
  pixel(context, color, x - Math.floor(trunkWidth / 2), groundY - trunkHeight, trunkWidth, trunkHeight);

  const layerCount = Math.max(3, Math.round(scale * 4));
  for (let layer = 0; layer < layerCount; layer += 1) {
    const y = groundY - trunkHeight - Math.round((layer + 1) * scale * 4.1);
    const halfWidth = Math.round((layer + 1) * scale * 2.2);
    pixel(context, color, x - halfWidth, y, halfWidth * 2 + 1, Math.max(2, Math.round(scale * 2.2)));
    pixel(context, color, x - Math.max(1, halfWidth - 2), y - Math.max(1, Math.round(scale * 1.5)), Math.max(2, halfWidth * 2 - 3), Math.max(1, Math.round(scale * 1.2)));
    if (layer % 2 === 0) pixel(context, highlight, x - halfWidth + 1, y, Math.max(1, Math.round(scale)), 1);
  }
}

function drawForestLine(context: PixelContext, startX: number, width: number, groundY: number, colors: BackgroundPalette, seed: number): void {
  for (let index = 0, x = startX; x < startX + width; index += 1) {
    const scale = 0.65 + hash(index, startX, seed) * 0.75;
    const spacing = Math.max(8, Math.round(11 + hash(index, startX, seed + 1) * 12));
    const y = groundY + Math.round(hash(index, startX, seed + 2) * 10);
    drawPixelPine(context, x, y, scale, colors.forest, colors.forestLight);
    x += spacing;
  }
}

function drawDesertShrubs(context: PixelContext, startX: number, width: number, groundY: number, colors: BackgroundPalette, seed: number): void {
  for (let index = 0, x = startX; x < startX + width; index += 1) {
    const shrubWidth = 3 + Math.floor(hash(index, startX, seed) * 5);
    pixel(context, colors.forest, x, groundY - 2, shrubWidth, 2);
    pixel(context, colors.forestLight, x + 1, groundY - 4, Math.max(1, shrubWidth - 2), 2);
    x += 12 + Math.floor(hash(index, startX, seed + 1) * 16);
  }
}

export function drawBackground(context: PixelContext, world: WorldData): void {
  const width = WORLD_WIDTH * 2;
  const height = WORLD_HEIGHT * 2;
  context.clearRect(0, 0, width, height);

  // Sky and a layered underground gradient are painted per world column, so caves reveal
  // darkness that belongs to their biome instead of one flat global color.
  for (let x = 0; x < WORLD_WIDTH; x += 1) {
    const colors = palette[biomeAt(x)];
    const columnX = x * 2;
    const surfaceY = world.surface[x] * 2;
    for (let y = 0; y < surfaceY; y += 4) {
      context.fillStyle = skyColor([colors.skyTop, colors.skyMid, colors.skyBottom], y, Math.max(1, surfaceY));
      context.fillRect(columnX, y, 2, 4);
    }

    for (let y = surfaceY; y < height; y += 4) {
      const depth = y - surfaceY;
      const color = depth < 16 ? colors.undergroundTop : depth < 90 ? colors.underground : colors.undergroundDeep;
      context.fillStyle = color;
      context.fillRect(columnX, y, 2, 4);
    }

    if (hash(x, 2, world.seed + 901) > 0.78) {
      pixel(context, colors.undergroundTop, columnX, surfaceY + 10 + Math.floor(hash(x, 3, world.seed) * 30), 2, 2);
    }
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
    const mountainBase = averageSurface * 2 - 20;

    drawMountainRange(
      context,
      segmentX - 18,
      segmentWidth + 36,
      mountainBase,
      colors.mountainFar,
      segment.biome === Biome.Sunscorch ? undefined : colors.mountainSnow,
      world.seed + segment.start,
      1.2,
    );
    drawMountainRange(
      context,
      segmentX - 14,
      segmentWidth + 28,
      mountainBase + 24,
      colors.mountainNear,
      segment.biome === Biome.Frostveil ? colors.mountainSnow : undefined,
      world.seed + segment.start + 77,
      0.9,
    );

    const forestY = mountainBase + 43;
    if (segment.biome === Biome.Sunscorch) {
      drawDesertShrubs(context, segmentX, segmentWidth, forestY, colors, world.seed + segment.start + 400);
    } else {
      drawForestLine(context, segmentX - 4, segmentWidth + 8, forestY, colors, world.seed + segment.start + 300);
    }

    const cloudColor = segment.biome === Biome.Sunscorch ? 'rgba(255, 230, 169, 0.22)' : 'rgba(241, 250, 255, 0.28)';
    const cloudY = segment.biome === Biome.Frostveil ? 25 : 18;
    drawCloud(context, segmentX + 26, cloudY, cloudColor, 1);
    if (segment.biome !== Biome.Sunscorch) {
      drawCloud(context, segmentX + segmentWidth - 60, cloudY + 28, cloudColor, 1);
    }
  }

  // Sparse high-altitude pixels give the sky a hand-placed texture without becoming stars.
  for (let index = 0; index < 28; index += 1) {
    const x = Math.floor(hash(index * 13, 5, world.seed + 44) * width);
    const y = Math.floor(hash(index * 29, 7, world.seed + 45) * 70) + 18;
    const color = index % 2 === 0 ? 'rgba(239, 255, 251, 0.24)' : 'rgba(91, 226, 201, 0.18)';
    pixel(context, color, x, y, index % 3 === 0 ? 3 : 2, 1);
  }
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
