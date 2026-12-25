import Phaser from 'phaser';
import {
  biomeAccent,
  createBackgroundTexture,
  createWorldTexture,
  drawTile,
} from './art';
import {
  BIOME_LABELS,
  Biome,
  DecorationType,
  isInsideWorld,
  isSolid,
  TILE_LABELS,
  TILE_SIZE,
  TileId,
  tileIndex,
  WORLD_HEIGHT,
  WORLD_PIXEL_HEIGHT,
  WORLD_PIXEL_WIDTH,
  WORLD_WIDTH,
  WorldData,
} from './types';
import { biomeAt, countSolidTiles, findSpawn, generateWorld } from './world';

const PLAYER_WIDTH = 10;
const PLAYER_HEIGHT = 22;
const PLAYER_SPEED = 122;
const JUMP_SPEED = 285;
const GRAVITY = 720;
const REACH_TILES = 6;
const ACTION_NOTE_DURATION = 1000;

type MovementKeys = {
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
  jump: Phaser.Input.Keyboard.Key;
  up: Phaser.Input.Keyboard.Key;
  leftArrow: Phaser.Input.Keyboard.Key;
  rightArrow: Phaser.Input.Keyboard.Key;
  slotOne: Phaser.Input.Keyboard.Key;
  slotTwo: Phaser.Input.Keyboard.Key;
  slotThree: Phaser.Input.Keyboard.Key;
};

const BUILDABLE_TILES: TileId[] = [TileId.Soil, TileId.Sand, TileId.Snow];

export class WorldScene extends Phaser.Scene {
  private world!: WorldData;
  private worldTexture!: Phaser.Textures.CanvasTexture;
  private worldContext!: CanvasRenderingContext2D;
  private player!: Phaser.GameObjects.Image;
  private targetGraphics!: Phaser.GameObjects.Graphics;
  private shadowGraphics!: Phaser.GameObjects.Graphics;
  private keys!: MovementKeys;
  private velocityY = 0;
  private onGround = false;
  private previousJumpDown = false;
  private selectedBuildIndex = 0;
  private hoveredTile = { x: -1, y: -1 };
  private actionNoteTimer?: number;
  private actionNoteElement?: HTMLElement;
  private tileCountElement?: HTMLElement;
  private biomeElement?: HTMLElement;
  private coordinateElement?: HTMLElement;
  private depthElement?: HTMLElement;
  private selectedBlockElement?: HTMLElement;

  constructor() {
    super('world');
  }

  preload(): void {
    this.load.image('player', '/assets/sprites/player.png');
    this.load.image('deco-meadow-tree', '/assets/sprites/tree-meadow.png');
    this.load.image('deco-frost-tree', '/assets/sprites/tree-frost.png');
    this.load.image('deco-sunscorch-cactus', '/assets/sprites/cactus.png');
    this.load.image('deco-meadow-grass', '/assets/sprites/grass-meadow.png');
    this.load.image('deco-sunscorch-grass', '/assets/sprites/grass-sunscorch.png');
    this.load.image('deco-frost-grass', '/assets/sprites/grass-frost.png');
    this.load.image('deco-crystal-cluster', '/assets/sprites/crystal-cluster.png');
  }

  create(): void {
    this.world = generateWorld();
    this.actionNoteElement = document.getElementById('action-note') ?? undefined;
    this.tileCountElement = document.getElementById('tile-count') ?? undefined;
    this.biomeElement = document.getElementById('biome-name') ?? undefined;
    this.coordinateElement = document.getElementById('coordinates') ?? undefined;
    this.depthElement = document.getElementById('depth-readout') ?? undefined;
    this.selectedBlockElement = document.getElementById('selected-block') ?? undefined;

    const background = createBackgroundTexture(this, this.world);
    this.add
      .image(0, 0, background.texture.key)
      .setOrigin(0, 0)
      .setDisplaySize(WORLD_PIXEL_WIDTH, WORLD_PIXEL_HEIGHT)
      .setDepth(-10);

    const worldTexture = createWorldTexture(this, this.world);
    this.worldTexture = worldTexture.texture;
    this.worldContext = worldTexture.context;
    this.add.image(0, 0, this.worldTexture.key).setOrigin(0, 0).setDepth(0);
    this.createDecorations();

    const spawn = findSpawn(this.world);
    this.player = this.add
      .image(spawn.x, spawn.y, 'player')
      .setOrigin(0.5, 1)
      .setDepth(10);

    this.shadowGraphics = this.add.graphics().setDepth(9);
    this.targetGraphics = this.add.graphics().setDepth(12);
    this.drawShadow();

    this.cameras.main.setBounds(0, 0, WORLD_PIXEL_WIDTH, WORLD_PIXEL_HEIGHT);
    this.cameras.main.setZoom(2);
    this.cameras.main.roundPixels = true;
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);

    this.keys = {
      left: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      jump: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      up: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      leftArrow: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      rightArrow: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      slotOne: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      slotTwo: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      slotThree: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
    };

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => this.updateHoveredTile(pointer));
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.handlePointerAction(pointer));
    this.input.mouse?.disableContextMenu();
    this.game.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    document.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((slot) => {
      slot.addEventListener('click', () => {
        const value = Number(slot.dataset.slot) - 1;
        this.selectBuildSlot(value);
      });
    });

    this.tileCountElement && (this.tileCountElement.textContent = String(countSolidTiles(this.world)));
    this.updateSelectedBlockLabel();
    this.updateHud();
  }

  private createDecorations(): void {
    const textureKeys: Record<DecorationType, string> = {
      'meadow-tree': 'deco-meadow-tree',
      'frost-tree': 'deco-frost-tree',
      'sunscorch-cactus': 'deco-sunscorch-cactus',
      'meadow-grass': 'deco-meadow-grass',
      'sunscorch-grass': 'deco-sunscorch-grass',
      'frost-grass': 'deco-frost-grass',
      'crystal-cluster': 'deco-crystal-cluster',
    };

    for (const decoration of this.world.decorations) {
      const image = this.add
        .image(
          decoration.tileX * TILE_SIZE + TILE_SIZE / 2,
          decoration.bottomTileY * TILE_SIZE,
          textureKeys[decoration.type],
        )
        .setOrigin(0.5, 1)
        .setDepth(decoration.type === 'crystal-cluster' ? 2 : 4);

      if (decoration.flipX) image.setFlipX(true);
    }
  }

  update(_time: number, delta: number): void {
    const seconds = Math.min(delta / 1000, 0.033);
    this.handleSlotKeys();
    this.movePlayer(seconds);
    this.updateHoveredTile();
    this.updateHud();
    this.drawShadow();
  }

  private handleSlotKeys(): void {
    if (Phaser.Input.Keyboard.JustDown(this.keys.slotOne)) this.selectBuildSlot(0);
    if (Phaser.Input.Keyboard.JustDown(this.keys.slotTwo)) this.selectBuildSlot(1);
    if (Phaser.Input.Keyboard.JustDown(this.keys.slotThree)) this.selectBuildSlot(2);
  }

  private movePlayer(seconds: number): void {
    const left = this.keys.left.isDown || this.keys.leftArrow.isDown;
    const right = this.keys.right.isDown || this.keys.rightArrow.isDown;
    const direction = Number(right) - Number(left);
    const horizontalDistance = direction * PLAYER_SPEED * seconds;

    if (horizontalDistance !== 0) this.moveHorizontal(horizontalDistance);

    const jumpDown = this.keys.jump.isDown || this.keys.up.isDown;
    if (jumpDown && !this.previousJumpDown && this.onGround) {
      this.velocityY = -JUMP_SPEED;
      this.onGround = false;
    }
    this.previousJumpDown = jumpDown;

    this.velocityY = Math.min(this.velocityY + GRAVITY * seconds, 500);
    this.onGround = false;
    this.moveVertical(this.velocityY * seconds);
  }

  private moveHorizontal(distance: number): void {
    const direction = Math.sign(distance);
    let remaining = Math.abs(distance);
    while (remaining > 0) {
      const step = Math.min(1.5, remaining) * direction;
      if (this.collidesAt(this.player.x + step, this.player.y)) break;
      this.player.x += step;
      remaining -= Math.abs(step);
    }
  }

  private moveVertical(distance: number): void {
    const direction = Math.sign(distance);
    let remaining = Math.abs(distance);
    while (remaining > 0) {
      const step = Math.min(1.5, remaining) * direction;
      if (this.collidesAt(this.player.x, this.player.y + step)) {
        if (direction > 0) this.onGround = true;
        this.velocityY = 0;
        break;
      }
      this.player.y += step;
      remaining -= Math.abs(step);
    }
  }

  private collidesAt(centerX: number, bottomY: number): boolean {
    const left = Math.floor((centerX - PLAYER_WIDTH / 2) / TILE_SIZE);
    const right = Math.floor((centerX + PLAYER_WIDTH / 2 - 0.001) / TILE_SIZE);
    const top = Math.floor((bottomY - PLAYER_HEIGHT + 0.001) / TILE_SIZE);
    const bottom = Math.floor((bottomY - 0.001) / TILE_SIZE);

    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        if (this.isSolidAt(x, y)) return true;
      }
    }
    return false;
  }

  private isSolidAt(x: number, y: number): boolean {
    if (x < 0 || x >= WORLD_WIDTH || y >= WORLD_HEIGHT) return true;
    if (y < 0) return false;
    return isSolid(this.world.tiles[tileIndex(x, y)] as TileId);
  }

  private updateHoveredTile(pointer?: Phaser.Input.Pointer): void {
    const activePointer = pointer ?? this.input.activePointer;
    const worldPoint = this.cameras.main.getWorldPoint(activePointer.x, activePointer.y);
    const tileX = Math.floor(worldPoint.x / TILE_SIZE);
    const tileY = Math.floor(worldPoint.y / TILE_SIZE);
    this.hoveredTile = { x: tileX, y: tileY };

    this.targetGraphics.clear();
    if (!isInsideWorld(tileX, tileY)) return;

    const canReach = this.distanceToTile(tileX, tileY) <= REACH_TILES * TILE_SIZE;
    const color = canReach ? biomeAccent(biomeAt(tileX)) : 0x758199;
    this.targetGraphics.lineStyle(1, color, canReach ? 0.9 : 0.38);
    this.targetGraphics.strokeRect(tileX * TILE_SIZE + 0.5, tileY * TILE_SIZE + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
  }

  private handlePointerAction(pointer: Phaser.Input.Pointer): void {
    if (pointer.button !== 0 && pointer.button !== 2) return;
    const { x, y } = this.hoveredTile;
    if (!isInsideWorld(x, y) || this.distanceToTile(x, y) > REACH_TILES * TILE_SIZE) {
      this.showActionNote('слишком далеко');
      return;
    }

    if (pointer.button === 0) this.mineTile(x, y);
    if (pointer.button === 2) this.placeTile(x, y);
  }

  private distanceToTile(tileX: number, tileY: number): number {
    const centerX = tileX * TILE_SIZE + TILE_SIZE / 2;
    const centerY = tileY * TILE_SIZE + TILE_SIZE / 2;
    return Phaser.Math.Distance.Between(this.player.x, this.player.y - PLAYER_HEIGHT / 2, centerX, centerY);
  }

  private mineTile(x: number, y: number): void {
    const index = tileIndex(x, y);
    const currentTile = this.world.tiles[index] as TileId;
    if (currentTile === TileId.Air || currentTile === TileId.Bedrock) {
      this.showActionNote(currentTile === TileId.Bedrock ? 'это коренная порода' : 'здесь пусто');
      return;
    }

    this.world.tiles[index] = TileId.Air;
    this.redrawTile(x, y);
    this.showActionNote(`добыто: ${TILE_LABELS[currentTile] ?? 'материал'}`);
  }

  private placeTile(x: number, y: number): void {
    const index = tileIndex(x, y);
    if (this.world.tiles[index] !== TileId.Air) {
      this.showActionNote('место занято');
      return;
    }

    const adjacentSolid = [
      this.isSolidAt(x - 1, y),
      this.isSolidAt(x + 1, y),
      this.isSolidAt(x, y - 1),
      this.isSolidAt(x, y + 1),
    ].some(Boolean);
    if (!adjacentSolid) {
      this.showActionNote('нужна опора');
      return;
    }

    const wouldOverlapPlayer = this.collidesAt(x * TILE_SIZE + TILE_SIZE / 2, (y + 1) * TILE_SIZE);
    if (wouldOverlapPlayer) {
      this.showActionNote('здесь стоит игрок');
      return;
    }

    const tile = BUILDABLE_TILES[this.selectedBuildIndex];
    this.world.tiles[index] = tile;
    this.redrawTile(x, y);
    this.showActionNote(`поставлено: ${TILE_LABELS[tile] ?? 'блок'}`);
  }

  private redrawTile(x: number, y: number): void {
    this.worldContext.clearRect(x * TILE_SIZE, y * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    const tile = this.world.tiles[tileIndex(x, y)] as TileId;
    if (tile !== TileId.Air) drawTile(this.worldContext, tile, x, y, this.world.seed);
    this.worldTexture.refresh();
    if (this.tileCountElement) this.tileCountElement.textContent = String(countSolidTiles(this.world));
  }

  private selectBuildSlot(index: number): void {
    this.selectedBuildIndex = Math.max(0, Math.min(BUILDABLE_TILES.length - 1, index));
    document.querySelectorAll<HTMLElement>('[data-slot]').forEach((slot) => {
      slot.classList.toggle('active', Number(slot.dataset.slot) - 1 === this.selectedBuildIndex);
    });
    this.updateSelectedBlockLabel();
  }

  private updateSelectedBlockLabel(): void {
    const tile = BUILDABLE_TILES[this.selectedBuildIndex];
    if (this.selectedBlockElement) {
      this.selectedBlockElement.textContent = `выбрано: ${TILE_LABELS[tile] ?? 'блок'}`;
    }
  }

  private updateHud(): void {
    const tileX = Math.floor(this.player.x / TILE_SIZE);
    const tileY = Math.floor(this.player.y / TILE_SIZE);
    const biome = biomeAt(Math.max(0, Math.min(WORLD_WIDTH - 1, tileX)));
    if (this.biomeElement) this.biomeElement.textContent = BIOME_LABELS[biome];
    if (this.coordinateElement) {
      this.coordinateElement.textContent = `x ${String(tileX).padStart(3, '0')} · y ${String(tileY).padStart(3, '0')}`;
    }
    if (this.depthElement) {
      const ground = this.world.surface[Math.max(0, Math.min(WORLD_WIDTH - 1, tileX))];
      this.depthElement.textContent = String(Math.max(0, tileY - ground));
    }
  }

  private drawShadow(): void {
    const groundY = this.findGroundBelowPlayer();
    const distance = Math.max(0, Math.min(12, (groundY - this.player.y) / TILE_SIZE));
    this.shadowGraphics.clear();
    this.shadowGraphics.fillStyle(0x0b1220, 0.24 - distance * 0.012);
    this.shadowGraphics.fillEllipse(this.player.x, groundY - 1, Math.max(7, 15 - distance), 3);
  }

  private findGroundBelowPlayer(): number {
    const tileX = Math.floor(this.player.x / TILE_SIZE);
    const startY = Math.floor(this.player.y / TILE_SIZE);
    for (let y = startY; y < WORLD_HEIGHT; y += 1) {
      if (this.isSolidAt(tileX, y)) return y * TILE_SIZE;
    }
    return this.player.y + PLAYER_HEIGHT;
  }

  private showActionNote(message: string): void {
    if (!this.actionNoteElement) return;
    window.clearTimeout(this.actionNoteTimer);
    this.actionNoteElement.textContent = message;
    this.actionNoteElement.classList.add('visible');
    this.actionNoteTimer = window.setTimeout(() => {
      this.actionNoteElement?.classList.remove('visible');
    }, ACTION_NOTE_DURATION);
  }
}

export default WorldScene;
