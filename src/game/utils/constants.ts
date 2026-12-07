export const TILE = 32;
export const GAME_W = 960;
export const GAME_H = 540;
export const WORLD_ZOOM = 2;

export const SAVE_KEY = 'day-one:save';
export const SETTINGS_KEY = 'day-one:settings';
export const SAVE_VERSION = 3;

// Tipos de terreno (índices usados na grade do mundo)
export const TERRAIN = {
  DEEP: 0,
  SHALLOW: 1,
  SAND: 2,
  GRASS: 3,
  FOREST: 4,
  PATH: 5,
  ROCK: 6,
  CLIFF: 7,
  SNOW: 8,
  BRIDGE: 9,
  MUD: 10,
  LAVA: 11,
  DRY: 12
} as const;
export const TERRAIN_COUNT = 13;

// Multiplicador de velocidade por terreno
export const TERRAIN_SPEED: number[] = [0, 0.6, 0.9, 1, 0.95, 1.05, 0.95, 0, 0.85, 1, 0.68, 0, 1];

// Cores do minimapa por terreno
export const TERRAIN_COLORS: string[] = [
  '#1d437c', '#4997c4', '#dcc68c', '#52a03d', '#2a6636', '#9f815a', '#756d65', '#38333f', '#44404b', '#855b31', '#3f4a2a', '#e8531c', '#b06f3e'
];

export interface ObjectDef {
  tex: string;
  w: number; // largura da base em tiles
  h: number; // altura da base em tiles
  solid: boolean;
  fire?: boolean;
  /** nº de variações de arte (escolhidas por hash da posição) */
  variants?: number;
  /** amplitude do balanço ao vento em px no topo (0/ausente = estático) */
  sway?: number;
  /** brilho aditivo animado (monólitos, fissuras de lava...) */
  glow?: { color: number; dy: number; scale: number; alpha: number };
}

// Objetos colocados no mundo. A âncora do sprite é o centro-base da área ocupada.
export const OBJECT_DEFS: Record<string, ObjectDef> = {
  tree_oak: { tex: 'obj_tree_oak', w: 1, h: 1, solid: true, variants: 3, sway: 2 },
  tree_palm: { tex: 'obj_tree_palm', w: 1, h: 1, solid: true, variants: 2, sway: 2 },
  tree_pine: { tex: 'obj_tree_pine', w: 1, h: 1, solid: true, variants: 3, sway: 1 },
  fern: { tex: 'obj_fern', w: 1, h: 1, solid: false, variants: 2, sway: 1 },
  rock: { tex: 'obj_rock', w: 1, h: 1, solid: true, variants: 3 },
  bones: { tex: 'obj_bones', w: 1, h: 1, solid: false, variants: 2 },
  bush: { tex: 'obj_bush', w: 1, h: 1, solid: false, variants: 3, sway: 1 },
  reeds: { tex: 'obj_reeds', w: 1, h: 1, solid: false, variants: 2, sway: 2 },
  mushrooms: { tex: 'obj_mushrooms', w: 1, h: 1, solid: false, variants: 2 },
  stump: { tex: 'obj_stump', w: 1, h: 1, solid: false, variants: 2 },
  log: { tex: 'obj_log', w: 1, h: 1, solid: false, variants: 2 },
  dead_tree: { tex: 'obj_dead_tree', w: 1, h: 1, solid: true, variants: 2 },
  vent: { tex: 'obj_vent', w: 1, h: 1, solid: false, variants: 1, glow: { color: 0xff6a22, dy: -6, scale: 0.5, alpha: 0.5 } },
  big_hut: { tex: 'obj_big_hut', w: 3, h: 3, solid: true },
  small_hut: { tex: 'obj_small_hut', w: 2, h: 2, solid: true },
  stone_basin: { tex: 'obj_stone_basin', w: 1, h: 1, solid: true },
  campfire: { tex: 'obj_campfire', w: 1, h: 1, solid: true, fire: true },
  totem: { tex: 'obj_totem', w: 1, h: 1, solid: false },
  hide_tent: { tex: 'obj_hide_tent', w: 2, h: 2, solid: true },
  monolith: { tex: 'obj_monolith', w: 1, h: 1, solid: true, glow: { color: 0x5fe0d0, dy: -26, scale: 0.55, alpha: 0.4 } },
  bone_arch: { tex: 'obj_bone_arch', w: 2, h: 1, solid: true },
  cave: { tex: 'obj_cave', w: 3, h: 2, solid: true, glow: { color: 0xff8a30, dy: -12, scale: 0.9, alpha: 0.35 } },
  // bioma ossário e caldeira
  giant_ribs: { tex: 'obj_giant_ribs', w: 3, h: 1, solid: true, variants: 2 },
  obsidian: { tex: 'obj_obsidian', w: 1, h: 1, solid: true, variants: 2, glow: { color: 0xff6a22, dy: -10, scale: 0.4, alpha: 0.3 } },
  // construções da aldeia (colocadas dinamicamente pelo VillageSystem; variantes = nível)
  palisade: { tex: 'obj_palisade', w: 1, h: 1, solid: true, variants: 3 },
  tower: { tex: 'obj_tower', w: 1, h: 1, solid: true, variants: 3 },
  forge: { tex: 'obj_forge', w: 2, h: 2, solid: true, variants: 3, fire: true },
  barracks: { tex: 'obj_barracks', w: 3, h: 2, solid: true, variants: 3 },
  tannery: { tex: 'obj_tannery', w: 2, h: 2, solid: true, variants: 3 },
  depot: { tex: 'obj_depot', w: 2, h: 2, solid: true, variants: 3 },
  altar: { tex: 'obj_altar', w: 1, h: 1, solid: true, variants: 2, glow: { color: 0xffa040, dy: -16, scale: 0.7, alpha: 0.45 } }
};
export const DEPTH = {
  GROUND: 0,
  FX: 50000,
  LABEL: 60000
};
