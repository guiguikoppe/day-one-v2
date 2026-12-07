import { TERRAIN as T } from '../utils/constants';
import { ell, line, rect } from './draw';
import type { Ctx } from './draw';
import { PAL } from './tiles';

/** Pequenos detalhes pintados sobre o chão (posição por hash), para quebrar a repetição dos tiles. */
type Decal = (x: Ctx, px: number, py: number, h: number) => void;

const pick = <A,>(h: number, arr: A[]): A => arr[Math.floor(h * 997) % arr.length];

const flowers: Decal = (x, px, py, h) => {
  const cols = ['#fff6d8', '#ffd84a', '#ff8fb0', '#b9a2ff', '#ff9a5a'];
  const c = pick(h, cols);
  for (let i = 0; i < 3; i++) {
    const fx = px + i * 3 - 3 + ((h * 7 * (i + 1)) % 2 | 0);
    const fy = py + ((i * 5 + Math.floor(h * 10)) % 4);
    rect(x, PAL.grass[0], fx, fy + 2, 1, 3);
    rect(x, PAL.grass[3], fx + 1, fy + 3, 1, 1);
    rect(x, c, fx - 1, fy, 3, 1);
    rect(x, c, fx, fy - 1, 1, 3);
    rect(x, '#e8a020', fx, fy, 1, 1);
  }
};

const clover: Decal = (x, px, py) => {
  for (const [dx, dy] of [[0, 0], [3, 1], [1, 3]]) {
    rect(x, PAL.grass[4], px + dx, py + dy, 2, 1);
    rect(x, PAL.grass[3], px + dx + 1, py + dy - 1, 1, 3);
    rect(x, PAL.grass[1], px + dx, py + dy + 1, 2, 1);
  }
};

const tallGrass: Decal = (x, px, py) => {
  for (let i = 0; i < 5; i++) {
    rect(x, i % 2 ? PAL.grass[3] : PAL.grass[1], px + i * 2, py + (i % 3), 1, 5 - (i % 3));
    rect(x, PAL.grass[4], px + i * 2, py + (i % 3), 1, 1);
  }
  rect(x, PAL.grass[0], px - 1, py + 5, 11, 1);
};

const pebbles: Decal = (x, px, py, h) => {
  const n = 1 + Math.floor(h * 3);
  for (let i = 0; i < n; i++) {
    const sx = px + i * 4;
    const sy = py + (i % 2) * 2;
    rect(x, '#4a4440', sx, sy + 1, 3, 2);
    rect(x, '#8a8176', sx, sy, 3, 2);
    rect(x, '#b9b0a2', sx, sy, 1, 1);
  }
};

const mushroom: Decal = (x, px, py, h) => {
  const cap = h < 0.5 ? '#c8382c' : '#d9a441';
  rect(x, '#e8dcc0', px + 1, py + 3, 2, 3);
  ell(x, cap, px + 2, py + 2, 3, 2);
  rect(x, '#fff3dc', px + 1, py + 1, 1, 1);
  rect(x, '#fff3dc', px + 3, py + 2, 1, 1);
  rect(x, 'rgba(0,0,0,0.25)', px, py + 6, 5, 1);
};

const leafLitter: Decal = (x, px, py, h) => {
  const cols = ['#b88a3a', '#9a6e30', '#c9a04a', '#7a5a2c', '#6b8a35'];
  for (let i = 0; i < 7; i++) {
    const a = (h * 13 + i * 2.3) % 6.28;
    const hz = i % 2 === 0;
    rect(x, cols[i % cols.length], Math.round(px + Math.cos(a) * 5), Math.round(py + Math.sin(a) * 3), hz ? 2 : 1, hz ? 1 : 2);
  }
};

const twig: Decal = (x, px, py) => {
  line(x, '#4a3520', px, py + 2, px + 9, py);
  line(x, '#7a5a38', px, py + 1, px + 9, py - 1);
  line(x, '#4a3520', px + 4, py + 1, px + 6, py + 4);
};

const mossPatch: Decal = (x, px, py) => {
  ell(x, '#3f7a3c', px + 3, py + 2, 4, 2);
  ell(x, '#5c9a4a', px + 2, py + 1, 2, 1);
  rect(x, '#86b86a', px + 1, py + 1, 1, 1);
};

const shell: Decal = (x, px, py, h) => {
  const c = h < 0.5 ? '#f6e7d4' : '#efc9b8';
  ell(x, c, px + 2, py + 2, 2, 2);
  rect(x, '#c99a82', px + 1, py + 2, 3, 1);
  rect(x, '#fffaf0', px + 1, py + 1, 1, 1);
  rect(x, 'rgba(120,90,50,0.35)', px, py + 4, 5, 1);
};

const starfish: Decal = (x, px, py) => {
  for (const [dx, dy] of [[2, 0], [0, 2], [4, 2], [1, 4], [3, 4], [2, 2]]) rect(x, '#e8764a', px + dx, py + dy, 2, 1);
  rect(x, '#f6b080', px + 2, py + 2, 1, 1);
};

const dryTuft: Decal = (x, px, py) => {
  for (let i = 0; i < 4; i++) line(x, i % 2 ? '#a89a52' : '#c9b86a', px + 2, py + 5, px + i * 2 - 1, py + 1 - (i % 2));
  rect(x, '#7d7038', px + 1, py + 5, 3, 1);
};

const prints: Decal = (x, px, py) => {
  for (const [dx, dy] of [[0, 0], [5, 4]]) {
    ell(x, PAL.path[1], px + dx + 1, py + dy + 2, 2, 2);
    for (let t = 0; t < 3; t++) rect(x, PAL.path[1], px + dx + t, py + dy - 1, 1, 1);
  }
};

const crack: Decal = (x, px, py, h) => {
  let cx = px;
  let cy = py;
  for (let i = 0; i < 8; i++) {
    const nx = cx + 1 + (i % 2);
    const ny = cy + (((h * 100 + i * 7) % 3) | 0) - 1;
    line(x, PAL.rock[0], cx, cy, nx, ny);
    rect(x, PAL.rock[4], cx, cy - 1, 1, 1);
    cx = nx;
    cy = ny;
  }
};

const emberCrack: Decal = (x, px, py, h) => {
  let cx = px;
  let cy = py;
  for (let i = 0; i < 9; i++) {
    const nx = cx + 1 + (i % 2);
    const ny = cy + (((h * 100 + i * 5) % 3) | 0) - 1;
    line(x, '#140f18', cx, cy - 1, nx, ny - 1, 3);
    line(x, '#e0561b', cx, cy, nx, ny);
    if (i % 3 === 0) rect(x, '#ffc15a', cx, cy, 1, 1);
    cx = nx;
    cy = ny;
  }
};

const boneShard: Decal = (x, px, py) => {
  line(x, '#d8ccb0', px, py + 3, px + 7, py);
  rect(x, '#efe6cc', px + 6, py - 1, 2, 2);
  rect(x, '#9a8e72', px, py + 4, 6, 1);
};

const ashDrift: Decal = (x, px, py) => {
  for (let k = 0; k < 10; k++) rect(x, PAL.ash[4], px + k, py + Math.round(Math.sin(k * 0.6) * 1.5), 1, 1);
  for (let k = 0; k < 8; k++) rect(x, PAL.ash[1], px + 1 + k, py + 1 + Math.round(Math.sin(k * 0.6) * 1.5), 1, 1);
};

const lily: Decal = (x, px, py, h) => {
  ell(x, '#2f8a48', px + 3, py + 2, 4, 2);
  rect(x, '#4cab5c', px + 2, py + 1, 3, 1);
  rect(x, PAL.shallow[2], px + 3, py + 2, 4, 1);
  if (h > 0.5) {
    rect(x, '#ffd6e4', px + 3, py, 2, 1);
    rect(x, '#ff8fb0', px + 3, py + 1, 1, 1);
  }
};

const puddle: Decal = (x, px, py, h) => {
  ell(x, PAL.mud[0], px + 4, py + 2, 5, 2);
  ell(x, '#4a7a68', px + 4, py + 2, 4, 1);
  if (h > 0.5) rect(x, '#9ccbb4', px + 2, py + 1, 2, 1);
};

const lavaGlint: Decal = (x, px, py, h) => {
  rect(x, '#ffd070', px, py, 2, 1);
  rect(x, '#ff8a2a', px + 2, py, 1, 1);
  if (h > 0.5) rect(x, '#ffd070', px + 1, py + 2, 1, 1);
};

interface Rule { chance: number; fn: Decal; margin?: number }
const RULES: Record<number, Rule[]> = {
  [T.GRASS]: [{ chance: 0.05, fn: flowers }, { chance: 0.2, fn: tallGrass }, { chance: 0.03, fn: clover }, { chance: 0.025, fn: pebbles }, { chance: 0.006, fn: mushroom }],
  [T.FOREST]: [{ chance: 0.28, fn: leafLitter }, { chance: 0.02, fn: mushroom }, { chance: 0.05, fn: twig }, { chance: 0.06, fn: mossPatch }],
  [T.SAND]: [{ chance: 0.015, fn: shell }, { chance: 0.04, fn: pebbles }, { chance: 0.003, fn: starfish }, { chance: 0.04, fn: dryTuft }],
  [T.PATH]: [{ chance: 0.09, fn: pebbles }, { chance: 0.03, fn: prints }],
  [T.ROCK]: [{ chance: 0.12, fn: pebbles }, { chance: 0.06, fn: crack }, { chance: 0.008, fn: mossPatch }],
  [T.SNOW]: [{ chance: 0.04, fn: emberCrack }, { chance: 0.012, fn: boneShard }, { chance: 0.07, fn: ashDrift }, { chance: 0.04, fn: pebbles }],
  [T.SHALLOW]: [{ chance: 0.035, fn: lily }],
  [T.MUD]: [{ chance: 0.08, fn: puddle }, { chance: 0.03, fn: mushroom }, { chance: 0.06, fn: twig }, { chance: 0.05, fn: leafLitter }],
  [T.DRY]: [{ chance: 0.1, fn: crack }, { chance: 0.05, fn: boneShard }, { chance: 0.08, fn: pebbles }, { chance: 0.05, fn: dryTuft }],
  [T.LAVA]: [{ chance: 0.12, fn: lavaGlint }]
};

/** Desenha os detalhes de um tile. `hf(i)` devolve números pseudoaleatórios determinísticos 0..1 do tile. */
export function paintDecals(x: Ctx, terrain: number, ox: number, oy: number, hf: (i: number) => number): void {
  const rules = RULES[terrain];
  if (!rules) return;
  for (let i = 0; i < rules.length; i++) {
    if (hf(i * 3) >= rules[i].chance) continue;
    const px = ox + 5 + Math.floor(hf(i * 3 + 1) * 16);
    const py = oy + 5 + Math.floor(hf(i * 3 + 2) * 16);
    rules[i].fn(x, px, py, hf(i * 3 + 20));
  }
}
