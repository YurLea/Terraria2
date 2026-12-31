'use strict';
/* =============================== DATA: TILES =============================== */
const T = {
  AIR: 0, DIRT: 1, GRASS: 2, STONE: 3, SAND: 4, SANDSTONE: 5, SNOW: 6, ICE: 7, COPPER: 8, IRON: 9, GOLD: 10, COAL: 11, LUMITE: 12,
  OBSIDIAN: 13, BEDROCK: 14, LOG: 15, PLANKS: 16, STONE_BRICK: 17, SAND_BRICK: 18, SNOW_BRICK: 19, GLASS: 20, ASH: 21,
  TREE: 30, CACTUS: 31, TALLGRASS: 32, MUSHROOM: 33, VINE: 34, SAPLING: 35, HEART: 36,
  TORCH: 40, PLATFORM: 41, ROPE: 42, LADDER: 43, WORKBENCH: 44, FURNACE: 45, ANVIL: 46, CHEST: 47, DOOR: 48, DOOR_OPEN: 49, BED: 50, TABLE: 51, CHAIR: 52
};
const TD = []; // tile definitions, indexed by id
function tdef(id, name, o) {
  TD[id] = Object.assign({ id, name, solid: false, opaque: false, hp: 40, pick: 0, tool: 'pick', drop: null, light: 0, map: '#888888', kind: 'none', w: 1, h: 1, snd: 'dig' }, o);
}
// block(id,name,hp,minPick,drop,[dark,mid,light,edge],extra)
function block(id, name, hp, pk, drop, pal, o) {
  tdef(id, name, Object.assign({ solid: true, opaque: true, kind: 'block', hp, pick: pk, drop, pal, map: pal[1], art: 'dirt', round: true }, o));
}
const PAL_STONE = ['#666a75', '#80858f', '#9da2ab', '#2f3138'];
tdef(T.AIR, 'Air', { kind: 'none' });
block(T.DIRT, 'Dirt', 40, 0, 'dirt', ['#65452f', '#805a3e', '#956e4e', '#352319'], { art: 'dirt' });
block(T.GRASS, 'Grass', 40, 0, 'dirt', ['#65452f', '#805a3e', '#956e4e', '#352319'], { art: 'dirt', grass: ['#247332', '#43ad39', '#83d74b', '#184524'], map: '#43ad39' });
block(T.STONE, 'Stone', 80, 0, 'stone', PAL_STONE, { art: 'stone', blend: true, snd: 'stone' });
block(T.SAND, 'Sand', 35, 0, 'sand', ['#cdb872', '#e2cf8e', '#f2e4ae', '#7d6a3a'], { art: 'sand' });
block(T.SANDSTONE, 'Sandstone', 70, 0, 'sandstone', ['#b08d52', '#c9a567', '#dcbd84', '#5e4726'], { art: 'strata', snd: 'stone' });
block(T.SNOW, 'Snow', 35, 0, 'snow', ['#c3d6e6', '#eaf2f8', '#ffffff', '#7a93ab'], { art: 'snow' });
block(T.ICE, 'Ice', 60, 0, 'ice', ['#7bbfe0', '#9fd8f0', '#cdf0fb', '#3f7fa6'], { art: 'ice', snd: 'stone' });
block(T.COPPER, 'Copper Ore', 100, 30, 'copper_ore', PAL_STONE, { art: 'ore', ore: ['#a85a28', '#d07a3c', '#f4a868'], blend: true, snd: 'stone', map: '#d07a3c' });
block(T.IRON, 'Iron Ore', 120, 35, 'iron_ore', PAL_STONE, { art: 'ore', ore: ['#8a6f5c', '#b79f8a', '#e6d8cb'], blend: true, snd: 'stone', map: '#b79f8a' });
block(T.GOLD, 'Gold Ore', 140, 40, 'gold_ore', PAL_STONE, { art: 'ore', ore: ['#b98a1c', '#f0c83c', '#fff3a0'], blend: true, snd: 'stone', map: '#f0c83c' });
block(T.COAL, 'Coal Ore', 90, 0, 'coal', PAL_STONE, { art: 'ore', ore: ['#15151a', '#2b2b33', '#4a4a56'], blend: true, snd: 'stone', map: '#2b2b33' });
block(T.LUMITE, 'Lumite Ore', 160, 50, 'lumite', PAL_STONE, { art: 'ore', ore: ['#1fae96', '#5af0d0', '#d6fff5'], blend: true, snd: 'stone', light: 14, map: '#5af0d0' });
block(T.OBSIDIAN, 'Obsidian', 220, 55, 'obsidian', ['#1c1630', '#2c2440', '#51437a', '#0c0a16'], { art: 'obsidian', snd: 'stone' });
block(T.BEDROCK, 'Bedrock', 1e9, 999, null, ['#1e1e24', '#34343c', '#4c4c58', '#0a0a0e'], { art: 'stone', snd: 'stone', round: false });
block(T.LOG, 'Wood', 50, 0, 'wood', ['#5d3d24', '#7a5232', '#946a44', '#2c1c10'], { art: 'log', snd: 'wood', round: false });
block(T.PLANKS, 'Planks', 50, 0, 'planks', ['#8a5e38', '#a9764a', '#c4905e', '#44290f'], { art: 'planks', snd: 'wood', round: false });
block(T.STONE_BRICK, 'Stone Brick', 90, 0, 'stone_brick', ['#5d6068', '#8d9098', '#a9acb4', '#2e3036'], { art: 'brick', snd: 'stone', round: false });
block(T.SAND_BRICK, 'Sandstone Brick', 90, 0, 'sand_brick', ['#9c7a40', '#d0ae6e', '#e6c98e', '#5e4726'], { art: 'brick', snd: 'stone', round: false });
block(T.SNOW_BRICK, 'Snow Brick', 60, 0, 'snow_brick', ['#9db6cc', '#dfeaf3', '#ffffff', '#6f88a0'], { art: 'brick', round: false });
block(T.GLASS, 'Glass', 30, 0, 'glass', ['#9fd0e6', '#cfeaf5', '#ffffff', '#5b8ea8'], { art: 'glass', opaque: false, snd: 'tink', round: false });
block(T.ASH, 'Ash', 50, 0, 'ash', ['#3a3438', '#4e464c', '#655c62', '#1c181b'], { art: 'dirt' });
tdef(T.TREE, 'Tree', { kind: 'tree', tool: 'axe', hp: 70, drop: 'wood', map: '#6a4a2c', snd: 'wood' });
tdef(T.CACTUS, 'Cactus', { kind: 'tree', tool: 'axe', hp: 40, drop: 'fiber', map: '#57a34a', snd: 'wood' });
tdef(T.TALLGRASS, 'Tall Grass', { kind: 'plant', hp: 1, map: '#4fbf4a', plant: true });
tdef(T.MUSHROOM, 'Mushroom', { kind: 'plant', hp: 1, drop: 'mushroom', map: '#c8463c', plant: true });
tdef(T.VINE, 'Vine', { kind: 'plant', hp: 1, map: '#2f8f3a', plant: true });
tdef(T.SAPLING, 'Sapling', { kind: 'plant', hp: 1, drop: 'acorn', map: '#4fbf4a' });
tdef(T.HEART, 'Heart Crystal', { kind: 'furn', hp: 60, pick: 30, drop: 'heart_crystal', light: 12, map: '#e03c50', floor: true, snd: 'tink' });
tdef(T.TORCH, 'Torch', { kind: 'torch', hp: 1, drop: 'torch', light: 30, map: '#ffd040', snd: 'wood' });
tdef(T.PLATFORM, 'Wood Platform', { kind: 'platform', hp: 20, drop: 'platform', platform: true, map: '#a9764a', snd: 'wood' });
tdef(T.ROPE, 'Rope', { kind: 'climb', hp: 10, drop: 'rope', climb: true, map: '#b89a5e' });
tdef(T.LADDER, 'Ladder', { kind: 'climb', hp: 20, drop: 'ladder', climb: true, map: '#a9764a', snd: 'wood' });
tdef(T.WORKBENCH, 'Workbench', { kind: 'furn', w: 2, h: 1, drop: 'workbench', floor: true, map: '#a9764a', snd: 'wood' });
tdef(T.FURNACE, 'Furnace', { kind: 'furn', w: 2, h: 2, hp: 70, drop: 'furnace', floor: true, light: 20, map: '#80858f', snd: 'stone' });
tdef(T.ANVIL, 'Anvil', { kind: 'furn', w: 2, h: 1, hp: 70, drop: 'anvil', floor: true, map: '#5b6270', snd: 'tink' });
tdef(T.CHEST, 'Chest', { kind: 'furn', w: 2, h: 2, drop: 'chest', floor: true, map: '#c4905e', snd: 'wood' });
tdef(T.DOOR, 'Door', { kind: 'furn', w: 1, h: 3, drop: 'door', solid: true, door: true, map: '#8a5e38', snd: 'wood' });
tdef(T.DOOR_OPEN, 'Door', { kind: 'furn', w: 1, h: 3, drop: 'door', door: true, map: '#8a5e38', snd: 'wood' });
tdef(T.BED, 'Bed', { kind: 'furn', w: 3, h: 2, drop: 'bed', floor: true, map: '#c84a4a', snd: 'wood' });
tdef(T.TABLE, 'Table', { kind: 'furn', w: 3, h: 2, drop: 'table', floor: true, map: '#a9764a', snd: 'wood' });
tdef(T.CHAIR, 'Chair', { kind: 'furn', w: 1, h: 2, drop: 'chair', floor: true, map: '#a9764a', snd: 'wood' });
const isBlock = new Uint8Array(256), isSolidT = new Uint8Array(256), isOpaqueT = new Uint8Array(256), tileLight = new Uint8Array(256);
for (const d of TD) if (d) { isBlock[d.id] = d.kind === 'block' ? 1 : 0; isSolidT[d.id] = d.solid ? 1 : 0; isOpaqueT[d.id] = d.opaque ? 1 : 0; tileLight[d.id] = d.light; }

/* --- Walls (background layer) --- */
const WD = [null,
  { id: 1, name: 'Dirt Wall', pal: ['#49301f', '#5a3f2b', '#684b35', '#2a1a10'], art: 'dirt', natural: true },
  { id: 2, name: 'Stone Wall', pal: ['#3a3d45', '#494d57', '#575b66', '#202228'], art: 'stone', natural: true },
  { id: 3, name: 'Sandstone Wall', pal: ['#6c542f', '#82673d', '#94794b', '#3e2f18'], art: 'strata', natural: true },
  { id: 4, name: 'Snow Wall', pal: ['#7890a6', '#90a7bc', '#a8bdce', '#52677c'], art: 'snow', natural: true },
  { id: 5, name: 'Wood Wall', pal: ['#5a3c22', '#73502f', '#86603d', '#2c1c10'], art: 'vplanks', drop: 'wood_wall' },
  { id: 6, name: 'Stone Brick Wall', pal: ['#3f424a', '#585b64', '#696c75', '#24262b'], art: 'brick', drop: 'stone_wall' },
  { id: 7, name: 'Glass Wall', pal: ['#7fb2c8', '#a8d4e6', '#d8f0fa', '#4a7a92'], art: 'pane', drop: 'glass_wall' },
  { id: 8, name: 'Sandstone Brick Wall', pal: ['#70562c', '#90713d', '#a5854f', '#3e2f18'], art: 'brick', drop: 'sand_wall' }
];

/* =============================== DATA: ITEMS =============================== */
const ITEMS = {};
function item(id, name, o) { ITEMS[id] = Object.assign({ id, name, stack: 999, type: 'material', desc: '', value: 0, rar: 0 }, o); }
const MAT = { // material palettes [dark, mid, light]
  wood: ['#6b4a2b', '#9a6c3f', '#c08a58'], stone: ['#5b5f6a', '#868b96', '#b4b9c3'], copper: ['#a85a28', '#d6803e', '#f6b074'],
  iron: ['#77808c', '#aeb7c4', '#e8eef6'], gold: ['#b98a1c', '#f0c83c', '#fff3a0']
};
// placeable blocks
[['dirt', 'Dirt Block', T.DIRT, 2], ['stone', 'Stone Block', T.STONE, 4], ['sand', 'Sand Block', T.SAND, 3], ['sandstone', 'Sandstone Block', T.SANDSTONE, 4],
 ['snow', 'Snow Block', T.SNOW, 3], ['ice', 'Ice Block', T.ICE, 4], ['wood', 'Wood', T.LOG, 6], ['planks', 'Planks', T.PLANKS, 3],
 ['stone_brick', 'Stone Brick', T.STONE_BRICK, 8], ['sand_brick', 'Sandstone Brick', T.SAND_BRICK, 8], ['snow_brick', 'Snow Brick', T.SNOW_BRICK, 6],
 ['glass', 'Glass', T.GLASS, 8], ['obsidian', 'Obsidian', T.OBSIDIAN, 60], ['ash', 'Ash Block', T.ASH, 2],
 ['copper_ore', 'Copper Ore', T.COPPER, 50], ['iron_ore', 'Iron Ore', T.IRON, 90], ['gold_ore', 'Gold Ore', T.GOLD, 180]
].forEach(([id, name, tile, value]) => item(id, name, { type: 'block', tile, value, desc: 'Can be placed' }));
ITEMS.wood.desc = 'A sturdy log. Can be placed or cut into planks';
// walls
[['wood_wall', 'Wood Wall', 5], ['stone_wall', 'Stone Brick Wall', 6], ['glass_wall', 'Glass Wall', 7], ['sand_wall', 'Sandstone Brick Wall', 8]
].forEach(([id, name, wall]) => item(id, name, { type: 'wall', wall, value: 1, desc: 'Background wall. Right-click to place' }));
// furniture
[['torch', 'Torch', T.TORCH, 20, 'Lights up the dark'], ['platform', 'Wood Platform', T.PLATFORM, 2, 'Jump up through it, hold S to drop down'],
 ['rope', 'Rope', T.ROPE, 6, 'Hold W or S to climb'], ['ladder', 'Ladder', T.LADDER, 6, 'Hold W or S to climb'],
 ['workbench', 'Workbench', T.WORKBENCH, 60, 'Crafting station for basic tools and furniture'], ['furnace', 'Furnace', T.FURNACE, 120, 'Smelts ore into bars'],
 ['anvil', 'Anvil', T.ANVIL, 800, 'Crafting station for metal gear'], ['chest', 'Chest', T.CHEST, 100, 'Stores 40 stacks of items'],
 ['door', 'Door', T.DOOR, 40, 'Right-click to open and close'], ['bed', 'Bed', T.BED, 200, 'Right-click to set your spawn point'],
 ['table', 'Table', T.TABLE, 60, 'A house needs one'], ['chair', 'Chair', T.CHAIR, 30, 'A house needs one']
].forEach(([id, name, tile, value, desc]) => item(id, name, { type: 'block', tile, value, desc }));
// materials
item('coal', 'Coal', { value: 30, desc: 'Burns well' });
item('lumite', 'Lumite Crystal', { value: 400, rar: 2, desc: 'It hums with a faint light' });
item('copper_bar', 'Copper Bar', { value: 180 }); item('iron_bar', 'Iron Bar', { value: 320 }); item('gold_bar', 'Gold Bar', { value: 800, rar: 1 });
item('gel', 'Gel', { value: 5, desc: 'Sticky and flammable' }); item('bone', 'Bone', { value: 12 }); item('fiber', 'Plant Fiber', { value: 3 });
item('lens', 'Glassy Lens', { value: 80, rar: 1, desc: 'It still seems to be watching' });
item('acorn', 'Acorn', { type: 'seed', value: 10, desc: 'Right-click on grass or snow to plant a tree' });
// consumables
item('mushroom', 'Mushroom', { type: 'use', heal: 15, value: 20, desc: 'Restores 15 life' });
item('bottle', 'Bottle', { value: 10 });
item('healing_potion', 'Healing Potion', { type: 'use', heal: 60, potion: true, stack: 30, value: 300, rar: 1, desc: 'Restores 60 life' });
item('mana_potion', 'Mana Potion', { type: 'use', mana: 80, stack: 30, value: 250, rar: 1, desc: 'Restores 80 mana' });
item('heart_crystal', 'Heart Crystal', { type: 'use', maxHp: 20, stack: 99, value: 1500, rar: 2, desc: 'Permanently increases maximum life by 20' });
item('mana_crystal', 'Mana Crystal', { type: 'use', maxMana: 20, stack: 99, value: 1500, rar: 2, desc: 'Permanently increases maximum mana by 20' });
item('gazer_lure', 'Watchful Lure', { type: 'use', summon: 'gazer', stack: 20, value: 600, rar: 2, desc: 'Use at night to call The Gazer' });
// tools + weapons, 5 tiers
const TIERS = [['wood', 'Wooden', 0], ['stone', 'Stone', 1], ['copper', 'Copper', 2], ['iron', 'Iron', 3], ['gold', 'Gold', 4]];
const TV = [20, 40, 400, 900, 2400];
TIERS.forEach(([m, nm, i]) => {
  item(m + '_pickaxe', nm + ' Pickaxe', { type: 'tool', stack: 1, icon: 'pick', mat: m, pick: [30, 35, 40, 55, 75][i], dmg: [3, 4, 5, 7, 9][i], useTime: [18, 17, 16, 14, 12][i], kb: 2, value: TV[i], rar: i > 3 ? 1 : 0 });
  item(m + '_axe', nm + ' Axe', { type: 'tool', stack: 1, icon: 'axe', mat: m, axe: [30, 38, 45, 60, 80][i], dmg: [4, 5, 6, 8, 11][i], useTime: [22, 21, 20, 18, 16][i], kb: 3, value: TV[i], rar: i > 3 ? 1 : 0 });
  item(m + '_hammer', nm + ' Hammer', { type: 'tool', stack: 1, icon: 'hammer', mat: m, hammer: [30, 36, 42, 55, 70][i], dmg: [5, 6, 7, 9, 12][i], useTime: [24, 23, 22, 20, 18][i], kb: 5, value: TV[i], rar: i > 3 ? 1 : 0 });
  item(m + '_sword', nm + ' Sword', { type: 'melee', stack: 1, icon: 'sword', mat: m, dmg: [7, 9, 11, 15, 21][i], useTime: [21, 20, 19, 18, 16][i], kb: [4, 4, 5, 5, 6][i], reach: 30 + i * 2, value: TV[i], rar: i > 3 ? 1 : 0 });
});
item('wood_bow', 'Wooden Bow', { type: 'bow', stack: 1, icon: 'bow', mat: 'wood', dmg: 5, useTime: 28, speed: 8, value: 40 });
item('iron_bow', 'Iron Bow', { type: 'bow', stack: 1, icon: 'bow', mat: 'iron', dmg: 9, useTime: 24, speed: 9.5, value: 900 });
item('gold_bow', 'Gold Bow', { type: 'bow', stack: 1, icon: 'bow', mat: 'gold', dmg: 13, useTime: 20, speed: 11, value: 2400, rar: 1 });
item('arrow', 'Wooden Arrow', { type: 'ammo', icon: 'arrow', mat: 'wood', dmg: 4, value: 2, proj: 'arrow' });
item('flaming_arrow', 'Flaming Arrow', { type: 'ammo', icon: 'fire_arrow', mat: 'wood', dmg: 7, value: 5, proj: 'fire_arrow', desc: 'Lights the way as it flies' });
item('iron_arrow', 'Iron Arrow', { type: 'ammo', icon: 'arrow', mat: 'iron', dmg: 9, value: 8, proj: 'iron_arrow' });
item('spark_wand', 'Spark Wand', { type: 'staff', stack: 1, icon: 'staff', mat: 'copper', glow: '#ffb040', dmg: 11, mana: 5, useTime: 22, speed: 7, proj: 'spark', value: 1200, rar: 1, desc: 'Flings a sizzling spark' });
item('ember_staff', 'Ember Staff', { type: 'staff', stack: 1, icon: 'staff', mat: 'gold', glow: '#5af0d0', dmg: 22, mana: 8, useTime: 19, speed: 9, proj: 'ember', value: 4000, rar: 2, desc: 'Fires a piercing lumite bolt' });
item('gazer_staff', 'Gazer Staff', { type: 'staff', stack: 1, icon: 'staff', mat: 'iron', glow: '#ff5078', dmg: 34, mana: 9, useTime: 15, speed: 10, proj: 'gaze', value: 12000, rar: 3, desc: 'The eye never blinks' });
item('dusk_cleaver', 'Dusk Cleaver', { type: 'melee', stack: 1, icon: 'sword', mat: 'dusk', dmg: 32, useTime: 17, kb: 7, reach: 40, value: 12000, rar: 3, desc: 'Forged from a long night' });
MAT.dusk = ['#3a2a78', '#7a58e0', '#d0b8ff'];
// armor: slot 0 head, 1 body, 2 legs
[['copper', 'Copper', [1, 2, 1], 400], ['iron', 'Iron', [2, 3, 2], 900], ['gold', 'Gold', [4, 5, 4], 2400]].forEach(([m, nm, d, v], tier) => {
  item(m + '_helmet', nm + ' Helmet', { type: 'armor', stack: 1, slot: 0, def: d[0], icon: 'helmet', mat: m, tier, value: v });
  item(m + '_chestplate', nm + ' Chestplate', { type: 'armor', stack: 1, slot: 1, def: d[1], icon: 'chest', mat: m, tier, value: v * 1.5 });
  item(m + '_greaves', nm + ' Greaves', { type: 'armor', stack: 1, slot: 2, def: d[2], icon: 'legs', mat: m, tier, value: v });
});
const RARITY = ['#ffffff', '#8fb4ff', '#8fe88f', '#ffb060'];

/* =============================== DATA: RECIPES =============================== */
// {out, n, in:[[item,count]...], st: station tile id or 0 for by-hand}
const RECIPES = [];
function recipe(out, n, ins, st = 0) { RECIPES.push({ out, n, in: ins, st }); }
const WB = T.WORKBENCH, FU = T.FURNACE, AN = T.ANVIL;
recipe('planks', 4, [['wood', 1]]);
recipe('workbench', 1, [['wood', 8]]);
recipe('torch', 3, [['wood', 1], ['gel', 1]]);
recipe('torch', 4, [['wood', 1], ['coal', 1]]);
recipe('platform', 2, [['planks', 1]]);
recipe('rope', 3, [['fiber', 2]]);
recipe('wood_wall', 4, [['planks', 1]]);
recipe('wood_pickaxe', 1, [['wood', 8]], WB); recipe('wood_axe', 1, [['wood', 7]], WB);
recipe('wood_hammer', 1, [['wood', 8]], WB); recipe('wood_sword', 1, [['wood', 7]], WB);
recipe('wood_bow', 1, [['wood', 8], ['fiber', 3]], WB);
recipe('arrow', 10, [['wood', 1], ['stone', 1]], WB);
recipe('flaming_arrow', 5, [['arrow', 5], ['torch', 1]], WB);
recipe('stone_pickaxe', 1, [['wood', 4], ['stone', 10]], WB); recipe('stone_axe', 1, [['wood', 4], ['stone', 8]], WB);
recipe('stone_hammer', 1, [['wood', 4], ['stone', 10]], WB); recipe('stone_sword', 1, [['wood', 3], ['stone', 9]], WB);
recipe('furnace', 1, [['stone', 20], ['wood', 4], ['torch', 3]], WB);
recipe('chest', 1, [['planks', 12]], WB); recipe('door', 1, [['planks', 6]], WB);
recipe('table', 1, [['planks', 8]], WB); recipe('chair', 1, [['planks', 4]], WB);
recipe('bed', 1, [['planks', 12], ['fiber', 10]], WB);
recipe('ladder', 3, [['planks', 2]], WB);
recipe('snow_brick', 1, [['snow', 2]], WB);
recipe('stone_wall', 4, [['stone_brick', 1]], WB); recipe('glass_wall', 4, [['glass', 1]], WB); recipe('sand_wall', 4, [['sand_brick', 1]], WB);
recipe('anvil', 1, [['iron_bar', 5]], WB);
recipe('healing_potion', 1, [['bottle', 1], ['mushroom', 2]], WB);
recipe('mana_potion', 1, [['bottle', 1], ['gel', 2], ['fiber', 2]], WB);
recipe('gazer_lure', 1, [['lens', 4], ['gel', 6]], WB);
recipe('glass', 1, [['sand', 2]], FU); recipe('stone_brick', 1, [['stone', 2]], FU); recipe('sand_brick', 1, [['sandstone', 2]], FU);
recipe('bottle', 2, [['glass', 1]], FU);
recipe('copper_bar', 1, [['copper_ore', 3]], FU); recipe('iron_bar', 1, [['iron_ore', 3]], FU); recipe('gold_bar', 1, [['gold_ore', 4]], FU);
['copper', 'iron', 'gold'].forEach(m => {
  const b = m + '_bar';
  recipe(m + '_pickaxe', 1, [[b, 8], ['wood', 4]], AN); recipe(m + '_axe', 1, [[b, 7], ['wood', 3]], AN);
  recipe(m + '_hammer', 1, [[b, 8], ['wood', 3]], AN); recipe(m + '_sword', 1, [[b, 7]], AN);
  recipe(m + '_helmet', 1, [[b, 8]], AN); recipe(m + '_chestplate', 1, [[b, 14]], AN); recipe(m + '_greaves', 1, [[b, 10]], AN);
});
recipe('iron_bow', 1, [['iron_bar', 7]], AN); recipe('gold_bow', 1, [['gold_bar', 7]], AN);
recipe('iron_arrow', 15, [['arrow', 15], ['iron_bar', 1]], AN);
recipe('spark_wand', 1, [['wood', 6], ['copper_bar', 3], ['torch', 4]], AN);
recipe('ember_staff', 1, [['gold_bar', 6], ['lumite', 5]], AN);
recipe('mana_crystal', 1, [['lumite', 5]], AN);
const STATION_NAME = { [WB]: 'Workbench', [FU]: 'Furnace', [AN]: 'Anvil' };
