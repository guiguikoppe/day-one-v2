import { TERRAIN as T, TILE } from '../utils/constants';
import { mulberry32 } from '../utils/helpers';
import { ell, fbm2, fillRamp, flipCanvas, line, mk, poly, rect, rgba } from './draw';
import type { Ctx } from './draw';

// Paletas: cada rampa vai do tom mais escuro ao mais claro (sombras frias, luzes quentes).
export const PAL = {
  grass: ['#2d6636', '#3d8139', '#52a03d', '#6fb94a', '#96d163'],
  forest: ['#163b27', '#1f5030', '#2a6636', '#387c3e', '#4e944a'],
  sand: ['#b39660', '#cbaf74', '#dcc68c', '#e9d8a6', '#f5eac8'],
  path: ['#664d33', '#836747', '#9f815a', '#b89a6d', '#d0b387'],
  rock: ['#47423e', '#5d5650', '#756d65', '#8f8578', '#aca092'],
  cliff: ['#1b1822', '#292530', '#38333f', '#4b4557', '#665e72'],
  ash: ['#23202a', '#322e38', '#44404b', '#58535e', '#716b78'],
  deep: ['#12295a', '#17366a', '#1d437c', '#27528f', '#3463a3'],
  shallow: ['#28699a', '#3480b0', '#4997c4', '#69b4d6', '#9cd5e8'],
  wood: ['#45301a', '#654424', '#855b31', '#a67647', '#c4935f'],
  mud: ['#1f2a1a', '#2c3a22', '#3c4c2c', '#52633a', '#6c7e4a'],
  dry: ['#6a3a22', '#865030', '#a46a3c', '#c28a52', '#dcaa70'],
  lava: ['#2a0a06', '#6a1608', '#b82a10', '#ee5a18', '#ffb040']
};

/** Cor média de cada terreno (minimapa e fallback). */
export const FRINGE_COLOR: string[] = [
  PAL.deep[2], PAL.shallow[2], PAL.sand[2], PAL.grass[2], PAL.forest[2], PAL.path[2], PAL.rock[2], PAL.cliff[2], PAL.ash[2], PAL.wood[2], PAL.mud[2], PAL.lava[3], PAL.dry[2]
];

/** Rampa e contraste da base contínua (pintada em coordenadas do mundo pelo terrainPainter). */
export const BASE_RAMP: Record<number, string[]> = {
  [T.DEEP]: PAL.deep, [T.SHALLOW]: PAL.shallow, [T.SAND]: PAL.sand, [T.GRASS]: PAL.grass,
  [T.FOREST]: PAL.forest, [T.PATH]: PAL.path, [T.ROCK]: PAL.rock, [T.SNOW]: PAL.ash,
  [T.MUD]: PAL.mud, [T.LAVA]: PAL.lava, [T.DRY]: PAL.dry
};
export const BASE_AMP: Record<number, number> = {
  [T.DEEP]: 1.0, [T.SHALLOW]: 0.9, [T.SAND]: 0.8, [T.GRASS]: 1.05, [T.FOREST]: 1.1, [T.PATH]: 0.95, [T.ROCK]: 1.2, [T.SNOW]: 1.0,
  [T.MUD]: 1.0, [T.LAVA]: 1.35, [T.DRY]: 1.0
};

/** Prioridade das bordas: maior rank invade o menor. A grama "cobre" terra e areia. -1 = nunca. */
export const TERRAIN_RANK: number[] = [0, 1, 2, 4, 5, 3, 6, 8, 7, -1, 2.5, 0.5, 3.5];

/** Tipos de tile de penhasco (escolhidos pelos vizinhos). */
export const CLIFF_KIND = { TOP: 0, MID: 1, BASE: 2, SINGLE: 3 } as const;

const BASE_VARIANTS: number[] = [3, 3, 4, 5, 4, 4, 4, 2, 4, 2, 4, 4, 4];
/** Contagens finais por terreno (preenchidas por buildTiles). */
export const TILE_VARIANTS: number[] = BASE_VARIANTS.slice();

type Drawer = (x: Ctx, r: () => number, v: number, phase: number) => void;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const rnd = (r: () => number, n: number): number => Math.floor(r() * n);

function hdash(x: Ctx, col: string, px: number, py: number, w: number): void {
  const sx = ((px % TILE) + TILE) % TILE;
  const y = ((py % TILE) + TILE) % TILE;
  const first = Math.min(w, TILE - sx);
  rect(x, col, sx, y, first, 1);
  if (first < w) rect(x, col, 0, y, w - first, 1);
}

const grass: Drawer = (x, r, v) => {
  const p = PAL.grass;
  for (let i = 0; i < 26; i++) rect(x, r() < 0.5 ? p[1] : p[3], rnd(r, 32), rnd(r, 32), 1 + rnd(r, 2), 1);
  for (let i = 0; i < 2; i++) ell(x, p[1], 3 + rnd(r, 26), 3 + rnd(r, 26), 2 + rnd(r, 2), 1 + rnd(r, 2));
  for (let i = 0; i < 1; i++) ell(x, p[3], 3 + rnd(r, 26), 3 + rnd(r, 26), 2 + rnd(r, 2), 1 + rnd(r, 2));
  const n = 8 + rnd(r, 5);
  for (let i = 0; i < n; i++) {
    const px = 2 + rnd(r, 27);
    const py = 3 + rnd(r, 25);
    const light = r() < 0.55;
    const c1 = light ? p[3] : p[1];
    const c2 = light ? p[4] : p[2];
    rect(x, c1, px, py + 1, 1, 2);
    rect(x, c1, px + 2, py + 1, 1, 2);
    rect(x, c2, px + 1, py, 1, 3);
  }
  for (let i = 0; i < 5; i++) rect(x, p[0], 1 + rnd(r, 29), 2 + rnd(r, 28), 2, 1);
};

const forest: Drawer = (x, r, v) => {
  const p = PAL.forest;
  for (let i = 0; i < 24; i++) rect(x, r() < 0.5 ? p[1] : p[3], rnd(r, 32), rnd(r, 32), 1 + rnd(r, 2), 1);
  const litter = ['#7a5a2c', '#9a6e30', '#6b4a24', '#b88a3a', '#5f7d31'];
  for (let c = 0; c < 3; c++) {
    const cx = 5 + rnd(r, 22);
    const cy = 5 + rnd(r, 22);
    const k = 4 + rnd(r, 4);
    for (let i = 0; i < k; i++) {
      const horizontal = r() < 0.5;
      rect(x, litter[rnd(r, litter.length)], cx + rnd(r, 9) - 4, cy + rnd(r, 7) - 3, horizontal ? 2 : 1, horizontal ? 1 : 2);
    }
  }
  for (let i = 0; i < 2; i++) ell(x, p[3], 4 + rnd(r, 24), 4 + rnd(r, 24), 3, 2);
  for (let i = 0; i < 2; i++) {
    const lx = 4 + rnd(r, 22);
    const ly = 4 + rnd(r, 22);
    ell(x, p[4], lx, ly, 2, 1);
    rect(x, '#8fb86a', lx - 1, ly, 1, 1);
  }
  if (v % 2 === 0) {
    const rx = 4 + rnd(r, 12);
    const ry = 6 + rnd(r, 18);
    line(x, '#3f2f1a', rx, ry, rx + 8, ry + 3);
    line(x, '#5a4426', rx, ry - 1, rx + 8, ry + 2);
  }
  for (let i = 0; i < 6; i++) rect(x, p[0], 1 + rnd(r, 29), 1 + rnd(r, 29), 2, 1);
};

const sand: Drawer = (x, r, v) => {
  const p = PAL.sand;
  for (let i = 0; i < 3; i++) {
    const px = 2 + rnd(r, 16);
    const py = 4 + rnd(r, 24);
    const len = 6 + rnd(r, 6);
    for (let k = 0; k < len; k++) {
      const yy = py + Math.round(Math.sin(k * 0.55 + i) * 1.2);
      rect(x, p[1], px + k, yy, 1, 1);
      rect(x, p[4], px + k, yy - 1, 1, 1);
    }
  }
  for (let i = 0; i < 3; i++) {
    const px = 2 + rnd(r, 27);
    const py = 2 + rnd(r, 27);
    rect(x, p[0], px, py + 1, 2, 1);
    rect(x, p[4], px, py, 2, 1);
  }
  for (let i = 0; i < 10; i++) rect(x, r() < 0.5 ? p[1] : p[3], rnd(r, 32), rnd(r, 32), 1, 1);
};

const deep: Drawer = (x, _r, v, phase) => {
  const p = PAL.deep;
  const rr = mulberry32(900 + v * 31);
  for (let i = 0; i < 8; i++) {
    const px = rnd(rr, 32) + phase * 7;
    const py = 2 + rnd(rr, 28) + (phase ? (i % 2 ? 1 : -1) : 0);
    const w = 5 + rnd(rr, 6);
    hdash(x, p[3], px, py, w);
    if (i % 3 === 0) hdash(x, p[4], px + 1, py - 1, Math.max(2, w - 4));
  }
  for (let i = 0; i < 5; i++) hdash(x, p[0], rnd(rr, 32) + phase * 5, 2 + rnd(rr, 28), 6 + rnd(rr, 5));
};

const shallow: Drawer = (x, _r, v, phase) => {
  const p = PAL.shallow;
  const rr = mulberry32(950 + v * 29);
  for (let i = 0; i < 7; i++) {
    const px = rnd(rr, 32) + phase * 6;
    const py = 2 + rnd(rr, 28) + (phase ? (i % 2 ? 1 : -1) : 0);
    hdash(x, p[4], px, py, 3 + rnd(rr, 5));
  }
  for (let i = 0; i < 4; i++) hdash(x, p[1], rnd(rr, 32) + phase * 4, 3 + rnd(rr, 26), 5 + rnd(rr, 4));
  const sp = mulberry32(1300 + v * 3 + phase * 71);
  for (let i = 0; i < 4; i++) rect(x, '#e8fbff', rnd(sp, 32), rnd(sp, 32), 1, 1);
};

const path: Drawer = (x, r, v) => {
  const p = PAL.path;
  for (let i = 0; i < 3; i++) {
    const px = 2 + rnd(r, 22);
    const py = 3 + rnd(r, 26);
    rect(x, p[1], px, py, 4 + rnd(r, 4), 1);
    rect(x, p[4], px + 1, py - 1, 3, 1);
  }
  for (let i = 0; i < 4; i++) {
    const px = 2 + rnd(r, 27);
    const py = 2 + rnd(r, 27);
    rect(x, p[0], px, py + 1, 2, 1);
    rect(x, p[4], px, py, 2, 1);
    rect(x, p[3], px, py, 1, 1);
  }
  for (let i = 0; i < 10; i++) rect(x, r() < 0.5 ? p[1] : p[3], rnd(r, 32), rnd(r, 32), 1, 1);
};

const rock: Drawer = (x, r, v) => {
  const p = PAL.rock;
  for (let i = 0; i < 3; i++) {
    const px = 3 + rnd(r, 22);
    const py = 3 + rnd(r, 22);
    poly(x, p[3], [[px, py + 3], [px + 2, py], [px + 7, py + 1], [px + 8, py + 4], [px + 3, py + 5]]);
    line(x, p[1], px, py + 4, px + 8, py + 5);
  }
  for (let i = 0; i < 2; i++) {
    let px = 3 + rnd(r, 22);
    let py = 3 + rnd(r, 22);
    for (let k = 0; k < 7; k++) {
      const nx = px + 1 + rnd(r, 2);
      const ny = py + rnd(r, 3) - 1;
      line(x, p[0], px, py, nx, ny);
      rect(x, p[4], px, py - 1, 1, 1);
      px = nx;
      py = ny;
    }
  }
  if (v === 2) {
    ell(x, '#4f7a3a', 4 + rnd(r, 24), 4 + rnd(r, 24), 3, 2);
  }
  for (let i = 0; i < 10; i++) rect(x, r() < 0.5 ? p[1] : p[4], rnd(r, 32), rnd(r, 32), 1, 1);
};

const ash: Drawer = (x, r, v) => {
  const p = PAL.ash;
  for (let i = 0; i < 3; i++) {
    const px = rnd(r, 16);
    const py = 4 + rnd(r, 24);
    const len = 8 + rnd(r, 8);
    for (let k = 0; k < len; k++) {
      const yy = py + Math.round(Math.sin(k * 0.45 + i * 2) * 1.5);
      rect(x, p[3], px + k, yy, 1, 1);
      rect(x, p[0], px + k, yy + 1, 1, 1);
    }
  }
  for (let i = 0; i < 2; i++) {
    const px = 3 + rnd(r, 24);
    const py = 3 + rnd(r, 24);
    poly(x, '#15121b', [[px, py + 3], [px + 2, py], [px + 5, py + 2], [px + 4, py + 4]]);
    rect(x, '#8a86a0', px + 2, py + 1, 1, 1);
  }
  if (v % 2 === 1) {
    let px = 4 + rnd(r, 14);
    let py = 6 + rnd(r, 18);
    for (let k = 0; k < 9; k++) {
      const nx = px + 1 + rnd(r, 2);
      const ny = py + rnd(r, 3) - 1;
      line(x, '#141018', px, py - 1, nx, ny - 1, 3);
      line(x, '#d9511a', px, py, nx, ny);
      if (k % 3 === 0) rect(x, '#ffb347', px, py, 1, 1);
      px = nx;
      py = ny;
    }
  }
  for (let i = 0; i < 8; i++) rect(x, r() < 0.5 ? p[1] : p[4], rnd(r, 32), rnd(r, 32), 1, 1);
  for (let i = 0; i < 3; i++) rect(x, '#ff7a28', rnd(r, 32), rnd(r, 32), 1, 1);
};

type CliffKind = 0 | 1 | 2 | 3;
function cliffTile(kind: CliffKind, v: number): HTMLCanvasElement {
  const { c, x } = mk(TILE, TILE);
  const p = PAL.cliff;
  const r = mulberry32(5000 + kind * 100 + v * 17);
  const hasLip = kind === 0 || kind === 3;
  const hasBase = kind === 2 || kind === 3;
  const lip = hasLip ? 9 : 0;
  const per = TILE / 8;

  fillRamp(x, 0, 0, TILE, TILE, p, (px, py) => {
    const wob = fbm2(px / 7, py / 4, 41 + v, 2, per);
    const band = Math.floor((py + wob * 4) / 8);
    const tone = 0.36 + (band % 3 === 0 ? 0.16 : band % 3 === 1 ? 0.04 : 0.1) + (wob - 0.5) * 0.38;
    return clamp01(tone - ((py % 8) / 8) * 0.12);
  }, 0.1);
  for (let yy = 7; yy < TILE; yy += 8) {
    rect(x, p[0], 0, yy, TILE, 1);
    for (let i = 0; i < 4; i++) rect(x, p[4], rnd(r, 28), yy + 1, 2 + rnd(r, 5), 1);
  }
  for (let i = 0; i < 5; i++) {
    const px = 1 + rnd(r, 30);
    const py = rnd(r, 18);
    const len = 4 + rnd(r, 9);
    rect(x, p[0], px, py, 1, len);
    rect(x, p[3], px + 1, py, 1, Math.max(1, len - 2));
  }
  for (let i = 0; i < 4; i++) {
    const px = 1 + rnd(r, 26);
    const py = 2 + rnd(r, 24);
    rect(x, p[4], px, py, 3, 1);
    rect(x, p[3], px, py + 1, 3, 1);
    rect(x, p[0], px, py + 2, 3, 1);
  }
  if (v === 1 && kind !== 3 && r() < 0.5) {
    let px = 3 + rnd(r, 20);
    let py = lip + 2 + rnd(r, 6);
    for (let k = 0; k < 8; k++) {
      const nx = px + rnd(r, 4) - 1;
      const ny = py + 1 + rnd(r, 3);
      line(x, rgba('#ff5a1e', 0.35), px - 1, py, nx - 1, ny, 3);
      line(x, '#e8531c', px, py, nx, ny);
      if (k % 2 === 0) rect(x, '#ffc15a', px, py, 1, 1);
      px = nx;
      py = Math.min(TILE - 8, ny);
    }
  }
  if (hasLip) {
    fillRamp(x, 0, 0, TILE, lip - 1, PAL.ash, (px, py) => clamp01(0.5 + (fbm2(px / 8, py / 8, 77, 2, per) - 0.5) * 1.4 + 0.12), 0.12);
    rect(x, p[4], 0, lip - 2, TILE, 1);
    rect(x, '#8a859a', 0, lip - 3, TILE, 1);
    rect(x, p[0], 0, lip - 1, TILE, 1);
    rect(x, rgba('#0a0612', 0.4), 0, lip, TILE, 2);
    rect(x, rgba('#0a0612', 0.22), 0, lip + 2, TILE, 2);
    for (let i = 0; i < 5; i++) rect(x, p[1], rnd(r, 30), rnd(r, 6), 2, 1);
  }
  if (hasBase) {
    rect(x, rgba('#0a0612', 0.25), 0, TILE - 8, TILE, 2);
    rect(x, rgba('#0a0612', 0.4), 0, TILE - 6, TILE, 3);
    rect(x, p[0], 0, TILE - 3, TILE, 3);
    for (let i = 0; i < 6; i++) {
      const px = rnd(r, 28);
      rect(x, p[2], px, TILE - 6, 3, 2);
      rect(x, p[4], px, TILE - 6, 2, 1);
      rect(x, p[0], px + 1, TILE - 4, 3, 1);
    }
  }
  return c;
}

function bridgeTile(horizontal: boolean, v: number): HTMLCanvasElement {
  const { c, x } = mk(TILE, TILE);
  const p = PAL.wood;
  const r = mulberry32(6000 + v * 13 + (horizontal ? 7 : 0));
  rect(x, p[0], 0, 0, TILE, TILE);
  for (let k = 0; k < 4; k++) {
    const o = k * 8;
    const tone = [p[2], p[3], p[2], p[1]][(k + v) % 4];
    const grain = [p[1], p[2], p[1], p[0]][(k + v) % 4];
    if (horizontal) {
      rect(x, tone, o, 0, 7, TILE);
      rect(x, p[4], o, 0, 1, TILE);
      rect(x, grain, o + 3, 0, 1, TILE);
      for (let i = 0; i < 3; i++) rect(x, grain, o + 1 + rnd(r, 5), rnd(r, 28), 1, 3 + rnd(r, 4));
      rect(x, p[0], o + 2, 3, 2, 2);
      rect(x, p[0], o + 2, 27, 2, 2);
    } else {
      rect(x, tone, 0, o, TILE, 7);
      rect(x, p[4], 0, o, TILE, 1);
      rect(x, grain, 0, o + 3, TILE, 1);
      for (let i = 0; i < 3; i++) rect(x, grain, rnd(r, 28), o + 1 + rnd(r, 5), 3 + rnd(r, 4), 1);
      rect(x, p[0], 3, o + 2, 2, 2);
      rect(x, p[0], 27, o + 2, 2, 2);
    }
  }
  return c;
}

/** Pântano: lama escura com poças esverdeadas e bolhas. */
const mud: Drawer = (x, r) => {
  const p = PAL.mud;
  for (let i = 0; i < 22; i++) rect(x, r() < 0.5 ? p[1] : p[3], rnd(r, 32), rnd(r, 32), 1 + rnd(r, 3), 1);
  for (let i = 0; i < 2; i++) {
    const px = 5 + rnd(r, 22);
    const py = 5 + rnd(r, 22);
    ell(x, p[0], px, py, 4 + rnd(r, 3), 2);
    ell(x, '#44705e', px, py, 3 + rnd(r, 2), 1);
    rect(x, '#8fb8a0', px - 1, py - 1, 2, 1);
  }
  for (let i = 0; i < 3; i++) {
    const px = 3 + rnd(r, 26);
    const py = 3 + rnd(r, 26);
    rect(x, p[4], px, py, 2, 1);
    rect(x, p[4], px - 1, py + 1, 1, 1);
    rect(x, p[4], px + 2, py + 1, 1, 1);
  }
};

/** Terra seca rachada (planície ossária). */
const dry: Drawer = (x, r) => {
  const p = PAL.dry;
  for (let i = 0; i < 3; i++) {
    let cx = 3 + rnd(r, 26);
    let cy = 3 + rnd(r, 26);
    for (let k = 0; k < 7; k++) {
      const nx = cx + rnd(r, 5) - 2;
      const ny = cy + rnd(r, 3);
      line(x, p[0], cx, cy, nx, ny);
      cx = nx;
      cy = ny;
    }
  }
  for (let i = 0; i < 18; i++) rect(x, r() < 0.5 ? p[3] : p[1], rnd(r, 32), rnd(r, 32), 1 + rnd(r, 2), 1);
};

/** Lava: crostas escuras flutuando sobre veios incandescentes. */
const lava: Drawer = (x, r) => {
  const p = PAL.lava;
  for (let i = 0; i < 10; i++) rect(x, r() < 0.5 ? p[4] : p[3], rnd(r, 32), rnd(r, 32), 1 + rnd(r, 3), 1);
  for (let i = 0; i < 4; i++) {
    const px = 3 + rnd(r, 24);
    const py = 3 + rnd(r, 24);
    ell(x, p[0], px, py, 3 + rnd(r, 3), 2 + rnd(r, 2));
    ell(x, p[1], px, py - 1, 2 + rnd(r, 2), 1);
  }
};

const NOOP: Drawer = () => undefined;
const DRAWERS: Drawer[] = [deep, shallow, sand, grass, forest, path, rock, NOOP, ash, NOOP, mud, lava, dry];

function orient(src: HTMLCanvasElement): HTMLCanvasElement[] {
  return [src, flipCanvas(src, true, false), flipCanvas(src, false, true), flipCanvas(src, true, true)];
}

function drawVariant(t: number, v: number, phase: number): HTMLCanvasElement {
  const { c, x } = mk(TILE, TILE);
  DRAWERS[t](x, mulberry32(t * 1000 + v * 77 + 13), v, phase);
  return c;
}

/** Tiles 32x32: tiles[terreno][variação]; cada variação base vem em 4 orientações.
 *  PENHASCO: [TOPO0,TOPO1,MEIO0,MEIO1,BASE0,BASE1,ÚNICO0,ÚNICO1] + 8 espelhados. PONTE: [h0,h1,v0,v1]. */
export function buildTiles(): HTMLCanvasElement[][] {
  const out: HTMLCanvasElement[][] = [];
  for (let t = 0; t < DRAWERS.length; t++) {
    let row: HTMLCanvasElement[] = [];
    if (t === T.CLIFF) {
      const kinds: CliffKind[] = [0, 1, 2, 3];
      for (const k of kinds) for (let v = 0; v < 2; v++) row.push(cliffTile(k, v));
      row = row.concat(row.map((cv) => flipCanvas(cv, true, false)));
    } else if (t === T.BRIDGE) {
      row = [bridgeTile(true, 0), bridgeTile(true, 1), bridgeTile(false, 0), bridgeTile(false, 1)];
    } else {
      for (let v = 0; v < BASE_VARIANTS[t]; v++) row.push(...orient(drawVariant(t, v, 0)));
    }
    TILE_VARIANTS[t] = row.length;
    out.push(row);
  }
  return out;
}

/** Quadro alternativo (ondulação deslocada) dos tiles de água, mesma ordem de buildTiles. */
export function buildWaterFrames(): HTMLCanvasElement[][] {
  const out: HTMLCanvasElement[][] = [];
  for (let t = 0; t < DRAWERS.length; t++) {
    const row: HTMLCanvasElement[] = [];
    if (t === T.DEEP || t === T.SHALLOW) for (let v = 0; v < BASE_VARIANTS[t]; v++) row.push(...orient(drawVariant(t, v, 1)));
    out.push(row);
  }
  return out;
}
