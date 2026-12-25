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
    skyTop: '#5a5fc7',
    skyMid: '#a08bc1',
    skyBottom: '#f0bca8',
    mountainFar: '#a9b0d5',
    mountainNear: '#777d9e',
    mountainShadow: '#596582',
    mountainLight: '#c3c9df',
    mountainSnow: '#eef3e6',
    haze: 'rgba(210, 221, 226, 0.22)',
    forest: '#405663',
    forestLight: '#587377',
    undergroundTop: '#302d3b',
    underground: '#1f202e',
    undergroundDeep: '#10121c',
  },
  sunscorch: {
    skyTop: '#7659a6',
    skyMid: '#d58c92',
    skyBottom: '#f0c27e',
    mountainFar: '#b77b79',
    mountainNear: '#80555e',
    mountainShadow: '#67434f',
    mountainLight: '#d6a1a0',
    mountainSnow: '#f1ddc2',
    haze: 'rgba(242, 211, 167, 0.18)',
    forest: '#6d5a4d',
    forestLight: '#957257',
    undergroundTop: '#3b2a2e',
    underground: '#281d27',
    undergroundDeep: '#15121c',
  },
  frostveil: {
    skyTop: '#536cba',
    skyMid: '#91a1cf',
    skyBottom: '#cbdedb',
    mountainFar: '#a5b8de',
    mountainNear: '#657b9f',
    mountainShadow: '#506487',
    mountainLight: '#c4d9e8',
    mountainSnow: '#eff7ef',
    haze: 'rgba(213, 237, 240, 0.2)',
    forest: '#3e596e',
    forestLight: '#66869a',
    undergroundTop: '#28334d',
    underground: '#17243a',
    undergroundDeep: '#0d1628',
  },
};

type PixelContext = CanvasRenderingContext2D;

const BACKGROUND_SCALE = 4;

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

function blendHex(first: string, second: string, amount: number): string {
  const parse = (value: string): [number, number, number] => [
    Number.parseInt(value.slice(1, 3), 16),
    Number.parseInt(value.slice(3, 5), 16),
    Number.parseInt(value.slice(5, 7), 16),
  ];
  const a = parse(first);
  const b = parse(second);
  const mix = (index: number): number => Math.round(a[index] + (b[index] - a[index]) * amount);
  return `rgb(${mix(0)}, ${mix(1)}, ${mix(2)})`;
}

function drawSkyGradient(context: PixelContext, x: number, width: number, horizon: number, colors: BackgroundPalette): void {
  const gradient = context.createLinearGradient(0, 0, 0, Math.max(1, horizon));
  gradient.addColorStop(0, colors.skyTop);
  gradient.addColorStop(0.52, colors.skyMid);
  gradient.addColorStop(1, colors.skyBottom);
  context.fillStyle = gradient;
  context.fillRect(x, 0, width, WORLD_HEIGHT * BACKGROUND_SCALE);

  // A few broad pixel bands keep the gradient from feeling like a flat web-game backdrop.
  const glowStart = Math.round(horizon * 0.62);
  for (let row = glowStart; row < horizon; row += 8) {
    const amount = (row - glowStart) / Math.max(1, horizon - glowStart);
    context.fillStyle = blendHex(colors.skyMid, colors.skyBottom, amount * 0.55);
    context.fillRect(x, row, width, 4);
  }
}

function drawCloud(context: PixelContext, x: number, y: number, color: string, scale: number): void {
  const shadow = color.replace(/rgba\(([^)]+),\s*([0-9.]+)\)/, 'rgba($1, 0.18)');
  pixel(context, shadow, x, y + 7 * scale, 31 * scale, 4 * scale);
  pixel(context, color, x + 3 * scale, y + 3 * scale, 10 * scale, 7 * scale);
  pixel(context, color, x + 10 * scale, y, 13 * scale, 10 * scale);
  pixel(context, color, x + 20 * scale, y + 4 * scale, 12 * scale, 7 * scale);
  pixel(context, color, x + 27 * scale, y + 7 * scale, 9 * scale, 4 * scale);
  pixel(context, color, x + 6 * scale, y + 2 * scale, 5 * scale, 3 * scale);
}

function drawPixelMountain(
  context: PixelContext,
  x: number,
  baseY: number,
  width: number,
  height: number,
  bodyColor: string,
  shadowColor: string,
  lightColor: string,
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

  context.fillStyle = shadowColor;
  context.beginPath();
  context.moveTo(x, baseY);
  context.lineTo(leftShoulder, baseY - Math.round(height * 0.42));
  context.lineTo(peakX, peakY);
  context.lineTo(peakX - Math.round(width * 0.07), baseY);
  context.closePath();
  context.fill();

  context.fillStyle = lightColor;
  context.beginPath();
  context.moveTo(peakX, peakY);
  context.lineTo(rightShoulder, baseY - Math.round(height * 0.5));
  context.lineTo(x + width, baseY);
  context.lineTo(peakX + Math.round(width * 0.08), baseY);
  context.closePath();
  context.fill();

  if (snowColor) {
    const capWidth = Math.max(16, Math.round(width * 0.3));
    const capLeft = peakX - Math.round(capWidth * 0.46);
    context.fillStyle = snowColor;
    context.beginPath();
    context.moveTo(capLeft, peakY + Math.round(height * 0.18));
    context.lineTo(peakX, peakY);
    context.lineTo(peakX + Math.round(capWidth * 0.48), peakY + Math.round(height * 0.21));
    context.lineTo(peakX + Math.round(capWidth * 0.25), peakY + Math.round(height * 0.17));
    context.lineTo(peakX + Math.round(capWidth * 0.1), peakY + Math.round(height * 0.37));
    context.lineTo(capLeft + Math.round(capWidth * 0.2), peakY + Math.round(height * 0.29));
    context.closePath();
    context.fill();

    context.fillStyle = shadowColor;
    context.beginPath();
    context.moveTo(peakX, peakY);
    context.lineTo(peakX + Math.round(capWidth * 0.48), peakY + Math.round(height * 0.21));
    context.lineTo(peakX + Math.round(capWidth * 0.25), peakY + Math.round(height * 0.17));
    context.lineTo(peakX + Math.round(capWidth * 0.1), peakY + Math.round(height * 0.37));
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
  lightColor: string,
  snowColor: string | undefined,
  seed: number,
  scale = 1,
): void {
  const step = Math.max(78, Math.round(170 * scale));
  for (let x = startX - step; x < startX + width + step; x += step) {
    const mountainWidth = Math.round((175 + hash(x, baseY, seed + 1) * 150) * scale);
    const mountainHeight = Math.round((78 + hash(x, baseY, seed + 2) * 130) * scale);
    drawPixelMountain(
      context,
      x,
      baseY + Math.round(hash(x, baseY, seed + 3) * 12),
      mountainWidth,
      mountainHeight,
      bodyColor,
      shadowColor,
      lightColor,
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

function drawForestLine(
  context: PixelContext,
  startX: number,
  width: number,
  groundY: number,
  colors: BackgroundPalette,
  seed: number,
  scaleMultiplier: number,
  foreground: boolean,
): void {
  const baseColor = foreground ? colors.forest : colors.forestLight;
  const highlight = foreground ? colors.forestLight : colors.mountainLight;
  for (let index = 0, x = startX; x < startX + width; index += 1) {
    const scale = (0.7 + hash(index, startX, seed) * 0.75) * scaleMultiplier;
    const spacing = Math.max(10, Math.round((13 + hash(index, startX, seed + 1) * 18) * scaleMultiplier));
    const y = groundY + Math.round(hash(index, startX, seed + 2) * 12);
    drawPixelPine(context, x, y, scale, baseColor, highlight);
    x += spacing;
  }
}

function drawDistantArchitecture(context: PixelContext, startX: number, width: number, groundY: number, colors: BackgroundPalette, seed: number): void {
  for (let index = 0; index < 5; index += 1) {
    const x = startX + Math.round(hash(index, startX, seed) * Math.max(1, width - 18));
    const towerWidth = 4 + Math.floor(hash(index, startX, seed + 1) * 6);
    const towerHeight = 26 + Math.floor(hash(index, startX, seed + 2) * 52);
    const y = groundY - towerHeight;
    pixel(context, colors.mountainShadow, x, y, towerWidth, towerHeight);
    pixel(context, colors.mountainLight, x + 1, y + 3, 1, towerHeight - 6);
    pixel(context, colors.mountainShadow, x - 2, y + 6, towerWidth + 4, 3);
    pixel(context, colors.mountainShadow, x + 1, y - 5, Math.max(2, towerWidth - 2), 5);
    if (index % 2 === 0) {
      pixel(context, '#ffe3a2', x + 1, y + 12, 2, 2);
      pixel(context, '#ffe3a2', x + towerWidth - 3, y + 25, 2, 2);
    }
  }
}

function drawDesertShrubs(context: PixelContext, startX: number, width: number, groundY: number, colors: BackgroundPalette, seed: number): void {
  for (let index = 0, x = startX; x < startX + width; index += 1) {
    const shrubWidth = 5 + Math.floor(hash(index, startX, seed) * 8);
    pixel(context, colors.forest, x, groundY - 3, shrubWidth, 3);
    pixel(context, colors.forestLight, x + 2, groundY - 7, Math.max(1, shrubWidth - 4), 4);
    x += 18 + Math.floor(hash(index, startX, seed + 1) * 24);
  }
}

export function drawBackground(context: PixelContext, world: WorldData): void {
  const width = WORLD_WIDTH * BACKGROUND_SCALE;
  const height = WORLD_HEIGHT * BACKGROUND_SCALE;
  context.clearRect(0, 0, width, height);

  const segments: Array<{ start: number; end: number; biome: Biome }> = [
    { start: 0, end: Math.floor(WORLD_WIDTH * 0.34), biome: Biome.Verdant },
    { start: Math.floor(WORLD_WIDTH * 0.34), end: Math.floor(WORLD_WIDTH * 0.68), biome: Biome.Sunscorch },
    { start: Math.floor(WORLD_WIDTH * 0.68), end: WORLD_WIDTH, biome: Biome.Frostveil },
  ];

  for (const segment of segments) {
    const colors = palette[segment.biome];
    const segmentX = segment.start * BACKGROUND_SCALE;
    const segmentWidth = (segment.end - segment.start) * BACKGROUND_SCALE;
    const averageSurface = world.surface.slice(segment.start, segment.end).reduce((sum, value) => sum + value, 0) /
      Math.max(1, segment.end - segment.start);
    const averageSurfaceY = Math.round(averageSurface * BACKGROUND_SCALE);
    drawSkyGradient(context, segmentX, segmentWidth, averageSurfaceY, colors);
  }

  // The lower half belongs to the world beneath the surface. It is painted after the
  // gradient so caves reveal depth rather than the same sky colour.
  for (let x = 0; x < WORLD_WIDTH; x += 1) {
    const colors = palette[biomeAt(x)];
    const columnX = x * BACKGROUND_SCALE;
    const surfaceY = world.surface[x] * BACKGROUND_SCALE;
    for (let y = surfaceY; y < height; y += 4) {
      const depth = y - surfaceY;
      const color = depth < 24 ? colors.undergroundTop : depth < 150 ? colors.underground : colors.undergroundDeep;
      context.fillStyle = color;
      context.fillRect(columnX, y, BACKGROUND_SCALE, 4);
    }
    if (hash(x, 2, world.seed + 901) > 0.78) {
      pixel(context, colors.undergroundTop, columnX, surfaceY + 12 + Math.floor(hash(x, 3, world.seed) * 50), 2, 2);
    }
  }

  for (const segment of segments) {
    const colors = palette[segment.biome];
    const segmentX = segment.start * BACKGROUND_SCALE;
    const segmentWidth = (segment.end - segment.start) * BACKGROUND_SCALE;
    const averageSurface = world.surface.slice(segment.start, segment.end).reduce((sum, value) => sum + value, 0) /
      Math.max(1, segment.end - segment.start);
    const mountainBase = Math.round(averageSurface * BACKGROUND_SCALE - 45);

    drawMountainRange(
      context,
      segmentX - 35,
      segmentWidth + 70,
      mountainBase,
      colors.mountainFar,
      colors.mountainShadow,
      colors.mountainLight,
      segment.biome === Biome.Sunscorch ? undefined : colors.mountainSnow,
      world.seed + segment.start,
      1,
    );
    drawMountainRange(
      context,
      segmentX - 28,
      segmentWidth + 56,
      mountainBase + 52,
      colors.mountainNear,
      colors.mountainShadow,
      colors.mountainLight,
      segment.biome === Biome.Frostveil ? colors.mountainSnow : undefined,
      world.seed + segment.start + 77,
      0.7,
    );

    const hazeY = mountainBase + 58;
    context.fillStyle = colors.haze;
    context.fillRect(segmentX, hazeY, segmentWidth, 22);

    const architectureY = mountainBase + 102;
    if (segment.biome !== Biome.Sunscorch) {
      drawDistantArchitecture(context, segmentX + 30, segmentWidth - 60, architectureY, colors, world.seed + segment.start + 500);
    }

    const farForestY = mountainBase + 82;
    const nearForestY = mountainBase + 116;
    if (segment.biome === Biome.Sunscorch) {
      drawDesertShrubs(context, segmentX, segmentWidth, nearForestY, colors, world.seed + segment.start + 400);
    } else {
      drawForestLine(context, segmentX - 8, segmentWidth + 16, farForestY, colors, world.seed + segment.start + 300, 0.8, false);
      drawForestLine(context, segmentX - 8, segmentWidth + 16, nearForestY, colors, world.seed + segment.start + 350, 1.35, true);
    }

    const cloudColor = segment.biome === Biome.Sunscorch ? 'rgba(255, 237, 190, 0.34)' : 'rgba(246, 253, 244, 0.38)';
    const cloudY = mountainBase - 26;
    drawCloud(context, segmentX + 60, cloudY, cloudColor, 2);
    drawCloud(context, segmentX + segmentWidth - 128, cloudY + 30, cloudColor, 1);
    drawCloud(context, segmentX + segmentWidth * 0.46, Math.max(35, mountainBase - 118), cloudColor, 1);
  }

  // Small high-altitude glints break the flat gradient while leaving the scene readable.
  for (let index = 0; index < 36; index += 1) {
    const x = Math.floor(hash(index * 13, 5, world.seed + 44) * width);
    const y = Math.floor(hash(index * 29, 7, world.seed + 45) * 180) + 24;
    const color = index % 2 === 0 ? 'rgba(255, 245, 231, 0.24)' : 'rgba(122, 231, 211, 0.16)';
    pixel(context, color, x, y, index % 3 === 0 ? 4 : 2, 1);
  }
}

export function createBackgroundTexture(scene: Phaser.Scene, world: WorldData): CanvasTextureBundle {
  return createCanvasTexture(scene, 'background', WORLD_WIDTH * BACKGROUND_SCALE, WORLD_HEIGHT * BACKGROUND_SCALE, (context) => {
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
