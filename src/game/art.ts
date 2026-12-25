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
    mountainShadow: '#70758f',
    mountainSnow: '#d8dced',
    haze: 'rgba(210, 221, 226, 0.22)',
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
    mountainShadow: '#70484e',
    mountainSnow: '#e4c2ae',
    haze: 'rgba(242, 211, 167, 0.18)',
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
    mountainShadow: '#516584',
    mountainSnow: '#e6f1f1',
    haze: 'rgba(213, 237, 240, 0.2)',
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

type MaterialGroup = 'earth' | 'stone' | 'sand' | 'snow' | 'ice' | 'crystal' | 'bedrock' | 'none';

type TileDrawOptions = {
  topExposed?: boolean;
};

function materialGroup(tile: TileId): MaterialGroup {
  if (tile === TileId.MeadowGrass || tile === TileId.Soil) return 'earth';
  if (tile === TileId.Stone) return 'stone';
  if (tile === TileId.Sand || tile === TileId.Sandstone) return 'sand';
  if (tile === TileId.Snow) return 'snow';
  if (tile === TileId.Ice) return 'ice';
  if (tile === TileId.Crystal) return 'crystal';
  if (tile === TileId.Bedrock) return 'bedrock';
  return 'none';
}

function materialBase(group: MaterialGroup): string {
  if (group === 'earth') return '#684838';
  if (group === 'stone') return '#505963';
  if (group === 'sand') return '#d0a05a';
  if (group === 'snow') return '#8ebcc7';
  if (group === 'ice') return '#568aa6';
  if (group === 'crystal') return '#30475e';
  return '#20283a';
}

function materialShade(group: MaterialGroup): string {
  if (group === 'earth') return '#543a32';
  if (group === 'stone') return '#3b4651';
  if (group === 'sand') return '#b98245';
  if (group === 'snow') return '#6f9eac';
  if (group === 'ice') return '#3c6f8d';
  if (group === 'crystal') return '#25394f';
  return '#151b2a';
}

function materialLight(group: MaterialGroup): string {
  if (group === 'earth') return '#8c6045';
  if (group === 'stone') return '#707a82';
  if (group === 'sand') return '#e5b96b';
  if (group === 'snow') return '#d8f0e9';
  if (group === 'ice') return '#8fcbd0';
  if (group === 'crystal') return '#5b8490';
  return '#46506a';
}

function drawTerrainMass(context: PixelContext, world: WorldData): void {
  // Paint long material runs first. The run is the visual unit, not an individual tile;
  // this is what keeps the ground reading as a continuous Minecraft-like mass.
  for (let y = 0; y < WORLD_HEIGHT; y += 1) {
    let x = 0;
    while (x < WORLD_WIDTH) {
      const first = world.tiles[y * WORLD_WIDTH + x] as TileId;
      const group = materialGroup(first);
      if (group === 'none') {
        x += 1;
        continue;
      }

      const start = x;
      while (x < WORLD_WIDTH && materialGroup(world.tiles[y * WORLD_WIDTH + x] as TileId) === group) x += 1;
      const end = x;
      const pixelX = start * TILE_SIZE;
      const pixelY = y * TILE_SIZE;
      const runWidth = (end - start) * TILE_SIZE;
      pixel(context, materialBase(group), pixelX, pixelY, runWidth, TILE_SIZE);

      const textureRoll = hash(start, y, world.seed + 1710);
      if (textureRoll > 0.16) {
        const bandY = pixelY + 4 + Math.floor(hash(start, y, world.seed + 1711) * 9);
        const bandOffset = Math.floor(hash(start, y, world.seed + 1712) * 7);
        const bandWidth = Math.min(runWidth - bandOffset, 8 + Math.floor(hash(start, y, world.seed + 1713) * 30));
        pixel(context, materialShade(group), pixelX + bandOffset, bandY, Math.max(4, bandWidth), 1);
      }
      if (textureRoll > 0.5 && runWidth > 24) {
        const patchX = pixelX + 8 + Math.floor(hash(start, y, world.seed + 1714) * Math.max(1, runWidth - 16));
        const patchY = pixelY + 9 + Math.floor(hash(start, y, world.seed + 1715) * 5);
        pixel(context, materialLight(group), patchX, patchY, 3 + Math.floor(hash(start, y, world.seed + 1716) * 5), 1);
      }
    }
  }
}

export function drawTile(
  context: PixelContext,
  tile: TileId,
  tileX: number,
  tileY: number,
  seed: number,
  options: TileDrawOptions = {},
): void {
  const x = tileX * TILE_SIZE;
  const y = tileY * TILE_SIZE;
  const topExposed = options.topExposed ?? true;

  // drawTerrainMass owns the large fill. These marks are only material-specific details,
  // so they can cross a tile boundary without producing a square outline.
  if (tile === TileId.MeadowGrass) {
    if (topExposed) {
      pixel(context, '#2f6044', x + 1, y, 5, 1);
      pixel(context, '#79b75b', x + 3, y, 1, 2);
      pixel(context, '#3d7847', x + 10, y + 1, 3, 1);
    }
    tileNoise(context, tileX, tileY, ['#553a31', '#8b5e43', '#704938'], seed, 4);
    return;
  }

  if (tile === TileId.Soil) {
    tileNoise(context, tileX, tileY, ['#503731', '#8b5c42', '#704836'], seed, 5);
    pixel(context, '#9b6948', x + 2, y + 4, 3, 1);
    return;
  }

  if (tile === TileId.Stone) {
    tileNoise(context, tileX, tileY, ['#3a4550', '#727c83', '#46515a'], seed, 4);
    pixel(context, '#7d878b', x + 3, y + 3, 4, 1);
    pixel(context, '#2f3944', x + 7, y + 4, 2, 1);
    pixel(context, '#2f3944', x + 8, y + 5, 1, 2);
    pixel(context, '#747e82', x + 10, y + 11, 3, 1);
    return;
  }

  if (tile === TileId.Sand) {
    tileNoise(context, tileX, tileY, ['#e0b364', '#bd8748', '#f1d080'], seed, 4);
    pixel(context, '#f0cc7a', x + 2, y + 3, 5, 1);
    pixel(context, '#ad7741', x + 10, y + 11, 3, 1);
    return;
  }

  if (tile === TileId.Sandstone) {
    tileNoise(context, tileX, tileY, ['#8d5b42', '#cb8950', '#a66b45'], seed, 4);
    pixel(context, '#d29759', x + 2, y + 2, 7, 1);
    pixel(context, '#75483b', x + 5, y + 8, 5, 1);
    return;
  }

  if (tile === TileId.Snow) {
    tileNoise(context, tileX, tileY, ['#effff4', '#75a9b7', '#b5dadd'], seed, 4);
    pixel(context, '#e9fff2', x + 2, y + 3, 5, 1);
    pixel(context, '#628e9f', x + 10, y + 11, 3, 1);
    return;
  }

  if (tile === TileId.Ice) {
    tileNoise(context, tileX, tileY, ['#82c1cb', '#3d718e', '#b3e1da'], seed, 4);
    pixel(context, '#d5f6e8', x + 5, y + 3, 2, 7);
    pixel(context, '#315f80', x + 12, y + 7, 2, 5);
    return;
  }

  if (tile === TileId.Crystal) {
    pixel(context, '#55d3c0', x + 4, y + 5, 3, 8);
    pixel(context, '#aafff0', x + 7, y + 2, 2, 10);
    pixel(context, '#327e93', x + 10, y + 7, 3, 6);
    pixel(context, '#ddfff5', x + 7, y + 2, 1, 3);
    return;
  }

  if (tile === TileId.Bedrock) {
    tileNoise(context, tileX, tileY, ['#111725', '#46506a', '#29344a'], seed, 5);
    pixel(context, '#596278', x + 2, y + 2, 4, 2);
  }
}

function drawSurfaceRibbons(context: PixelContext, world: WorldData): void {
  for (let y = 0; y < WORLD_HEIGHT; y += 1) {
    for (let x = 0; x < WORLD_WIDTH; x += 1) {
      const tile = world.tiles[y * WORLD_WIDTH + x] as TileId;
      if (tile === TileId.Air) continue;
      const above = y > 0 ? world.tiles[(y - 1) * WORLD_WIDTH + x] as TileId : TileId.Air;
      if (above !== TileId.Air) continue;

      const pixelX = x * TILE_SIZE;
      const pixelY = y * TILE_SIZE;
      if (tile === TileId.MeadowGrass) {
        pixel(context, '#2d5d42', pixelX, pixelY, TILE_SIZE, 1);
        pixel(context, '#4d8f4b', pixelX, pixelY + 1, TILE_SIZE, 2);
        for (let localX = 0; localX < TILE_SIZE; localX += 1) {
          const globalX = pixelX + localX;
          const tuft = hash(globalX, y, world.seed + 1810) > 0.76;
          if (tuft) pixel(context, '#8bc865', globalX, pixelY, 1, 1);
        }
      } else if (tile === TileId.Sand || tile === TileId.Sandstone) {
        pixel(context, '#e9bf70', pixelX, pixelY, TILE_SIZE, 2);
        pixel(context, '#bc8445', pixelX + 1, pixelY + 2, TILE_SIZE - 2, 1);
      } else if (tile === TileId.Snow) {
        pixel(context, '#effff4', pixelX, pixelY, TILE_SIZE, 2);
        pixel(context, '#c3e4e1', pixelX, pixelY + 2, TILE_SIZE, 1);
      } else if (tile === TileId.Ice) {
        pixel(context, '#a7dcd7', pixelX, pixelY, TILE_SIZE, 1);
      } else if (tile !== TileId.Bedrock) {
        pixel(context, materialLight(materialGroup(tile)), pixelX + 1, pixelY, TILE_SIZE - 2, 1);
      }
    }
  }
}

function drawConnectedTerrainTexture(context: PixelContext, world: WorldData): void {
  for (let y = 0; y < WORLD_HEIGHT; y += 1) {
    for (let x = 0; x < WORLD_WIDTH; x += 1) {
      const current = world.tiles[y * WORLD_WIDTH + x] as TileId;
      const currentGroup = materialGroup(current);
      if (currentGroup === 'none') continue;

      const right = x + 1 < WORLD_WIDTH ? world.tiles[y * WORLD_WIDTH + x + 1] as TileId : TileId.Air;
      if (materialGroup(right) === currentGroup && hash(x, y, world.seed + 1750) > 0.52) {
        const detail = materialShade(currentGroup);
        const detailY = y * TILE_SIZE + 4 + Math.floor(hash(x, y, world.seed + 1751) * 10);
        pixel(context, detail, (x + 1) * TILE_SIZE - 2, detailY, 4, 1);
      }

      const below = y + 1 < WORLD_HEIGHT ? world.tiles[(y + 1) * WORLD_WIDTH + x] as TileId : TileId.Air;
      if (materialGroup(below) === currentGroup && hash(x, y, world.seed + 1752) > 0.62) {
        const detail = materialShade(currentGroup);
        const detailX = x * TILE_SIZE + 3 + Math.floor(hash(x, y, world.seed + 1753) * 9);
        pixel(context, detail, detailX, (y + 1) * TILE_SIZE - 2, 3, 3);
      }
    }
  }
}

function contourHighlight(tile: TileId): string {
  if (tile === TileId.Sand || tile === TileId.Sandstone) return '#edc273';
  if (tile === TileId.Snow) return '#f1fff5';
  if (tile === TileId.Ice) return '#9edbd7';
  if (tile === TileId.Stone) return '#74808a';
  return '#96664a';
}

function contourShadow(tile: TileId): string {
  if (tile === TileId.Sand || tile === TileId.Sandstone) return '#92633f';
  if (tile === TileId.Snow || tile === TileId.Ice) return '#3b6680';
  if (tile === TileId.Stone) return '#2b3541';
  return '#3c2d30';
}

function drawTerrainContours(context: PixelContext, world: WorldData): void {
  for (let y = 0; y < WORLD_HEIGHT; y += 1) {
    for (let x = 0; x < WORLD_WIDTH; x += 1) {
      const tile = world.tiles[y * WORLD_WIDTH + x] as TileId;
      if (tile === TileId.Air) continue;
      const above = y > 0 ? world.tiles[(y - 1) * WORLD_WIDTH + x] as TileId : TileId.Air;
      const below = y + 1 < WORLD_HEIGHT ? world.tiles[(y + 1) * WORLD_WIDTH + x] as TileId : TileId.Bedrock;
      const left = x > 0 ? world.tiles[y * WORLD_WIDTH + x - 1] as TileId : TileId.Bedrock;
      const right = x + 1 < WORLD_WIDTH ? world.tiles[y * WORLD_WIDTH + x + 1] as TileId : TileId.Bedrock;
      const pixelX = x * TILE_SIZE;
      const pixelY = y * TILE_SIZE;

      if (above === TileId.Air && tile !== TileId.MeadowGrass) {
        pixel(context, contourHighlight(tile), pixelX + 1, pixelY, TILE_SIZE - 2, 1);
      }
      if (below === TileId.Air) {
        pixel(context, contourShadow(tile), pixelX + 2, pixelY + TILE_SIZE - 1, TILE_SIZE - 4, 1);
      }
      if (left === TileId.Air) pixel(context, contourShadow(tile), pixelX, pixelY + 3, 1, TILE_SIZE - 6);
      if (right === TileId.Air) pixel(context, contourShadow(tile), pixelX + TILE_SIZE - 1, pixelY + 3, 1, TILE_SIZE - 6);
    }
  }
}

export function drawWorld(context: PixelContext, world: WorldData): void {
  context.clearRect(0, 0, WORLD_PIXEL_WIDTH, WORLD_PIXEL_HEIGHT);
  drawTerrainMass(context, world);
  for (let y = 0; y < WORLD_HEIGHT; y += 1) {
    for (let x = 0; x < WORLD_WIDTH; x += 1) {
      const tile = world.tiles[y * WORLD_WIDTH + x] as TileId;
      if (tile === TileId.Air) continue;
      const above = y > 0 ? world.tiles[(y - 1) * WORLD_WIDTH + x] as TileId : TileId.Air;
      drawTile(context, tile, x, y, world.seed, { topExposed: above === TileId.Air });
    }
  }
  drawSurfaceRibbons(context, world);
  drawConnectedTerrainTexture(context, world);
  drawTerrainContours(context, world);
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
  shadowColor: string,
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

  // Two broad facets give the distant silhouettes the hand-painted pixel depth seen
  // in classic exploration backgrounds instead of a single flat polygon.
  context.fillStyle = shadowColor;
  context.beginPath();
  context.moveTo(x, baseY);
  context.lineTo(leftShoulder, baseY - Math.round(height * 0.42));
  context.lineTo(peakX, peakY);
  context.lineTo(peakX - Math.round(width * 0.07), baseY);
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
  shadowColor: string,
  snowColor: string | undefined,
  seed: number,
  scale = 1,
): void {
  const step = Math.max(34, Math.round(82 * scale));
  for (let x = startX - step; x < startX + width + step; x += step) {
    const mountainWidth = Math.round((90 + hash(x, baseY, seed + 1) * 80) * scale);
    const mountainHeight = Math.round((34 + hash(x, baseY, seed + 2) * 58) * scale);
    drawPixelMountain(
      context,
      x,
      baseY + Math.round(hash(x, baseY, seed + 3) * 10),
      mountainWidth,
      mountainHeight,
      bodyColor,
      shadowColor,
      snowColor,
      seed,
    );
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
      colors.mountainShadow,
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
      colors.mountainShadow,
      segment.biome === Biome.Frostveil ? colors.mountainSnow : undefined,
      world.seed + segment.start + 77,
      0.9,
    );

    const forestY = mountainBase + 43;
    context.fillStyle = colors.haze;
    context.fillRect(segmentX, mountainBase + 25, segmentWidth, 8);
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
