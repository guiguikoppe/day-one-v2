import { mulberry32 } from '../utils/helpers';
import { ell, line, mk, outlineSoft, poly, rect, shade } from './draw';
import type { Ctx } from './draw';
import { PAL } from './tiles';

type Canvas = HTMLCanvasElement;

const BONE = '#efe6cc';
const BONE_D = '#c9bd9c';
const WD = PAL.wood;
const SHADOW = 'rgba(8,14,24,0.30)';
const rnd = (r: () => number, n: number): number => Math.floor(r() * n);

/** Um tronco vertical com ponta afiada. */
function stake(x: Ctx, cx: number, base: number, h: number, w: number, col: string): void {
  rect(x, col, cx - w / 2, base - h, w, h);
  poly(x, col, [[cx - w / 2, base - h], [cx, base - h - 6], [cx + w / 2, base - h]]);
  rect(x, shade(col, -0.3), cx + w / 2 - 2, base - h, 2, h);
  rect(x, shade(col, 0.25), cx - w / 2, base - h, 1, h);
  poly(x, shade(col, 0.2), [[cx - w / 2, base - h], [cx, base - h - 6], [cx, base - h]]);
}

function skull(x: Ctx, cx: number, cy: number): void {
  ell(x, BONE, cx, cy, 3, 3);
  rect(x, BONE, cx - 2, cy + 1, 4, 3);
  rect(x, '#2a1f14', cx - 2, cy - 1, 1, 2);
  rect(x, '#2a1f14', cx + 1, cy - 1, 1, 2);
  rect(x, '#2a1f14', cx - 1, cy + 3, 1, 1);
  rect(x, '#2a1f14', cx + 1, cy + 3, 1, 1);
}

/** Paliçada: 3 níveis (troncos, amarrados, com crânios e presas). */
function palisade(v: number): Canvas {
  const { c, x } = mk(32, 48);
  ell(x, SHADOW, 16, 44, 15, 3);
  const col = v === 0 ? WD[3] : v === 1 ? WD[2] : shade(WD[2], -0.1);
  const hs = v === 2 ? [32, 38, 34] : [26, 32, 28];
  [6, 16, 26].forEach((cx, i) => stake(x, cx, 44, hs[i], 10, i === 1 ? shade(col, 0.08) : col));
  if (v >= 1) {
    for (const by of [26, 34]) {
      rect(x, '#d8c8a0', 1, by, 30, 2);
      rect(x, '#8a7a58', 1, by + 2, 30, 1);
    }
  }
  if (v === 2) {
    skull(x, 16, 4 + 6);
    line(x, BONE, 6, 20, 2, 12, 2);
    line(x, BONE, 26, 20, 30, 12, 2);
  }
  outlineSoft(x, 0, 0, 32, 48);
  return c;
}

/** Torre de vigia: pernas de tronco, plataforma, teto de couro. Níveis 2-3 ganham ossos, estandarte e braseiro. */
function tower(v: number): Canvas {
  const { c, x } = mk(48, 100);
  ell(x, SHADOW, 24, 96, 18, 4);
  const log = WD[2];
  // pernas e travessas
  for (const lx of [10, 36]) {
    rect(x, log, lx, 40, 5, 56);
    rect(x, shade(log, -0.3), lx + 3, 40, 2, 56);
    rect(x, shade(log, 0.25), lx, 40, 1, 56);
  }
  line(x, WD[1], 12, 90, 36, 50, 2);
  line(x, WD[1], 36, 90, 12, 50, 2);
  rect(x, WD[1], 10, 70, 31, 3);
  // plataforma e parapeito
  rect(x, WD[3], 4, 34, 40, 6);
  rect(x, WD[1], 4, 39, 40, 2);
  for (let px = 6; px < 44; px += 6) rect(x, WD[2], px, 22, 3, 13);
  rect(x, WD[3], 4, 22, 40, 3);
  rect(x, WD[1], 4, 24, 40, 1);
  // teto
  poly(x, '#a8703c', [[24, 2], [44, 20], [4, 20]]);
  poly(x, '#85552c', [[24, 2], [44, 20], [28, 20]]);
  for (let yy = 8; yy < 20; yy += 4) line(x, '#6a4526', 24 - (yy - 2) * 1.05, yy, 24 + (yy - 2) * 1.05, yy, 1);
  rect(x, WD[1], 22, 0, 4, 4);
  // vigia
  ell(x, '#e0a878', 24, 29, 3, 3);
  rect(x, '#7a5230', 21, 32, 6, 3);
  line(x, '#8a5a30', 31, 34, 33, 12, 2);
  poly(x, '#d8e0e8', [[31, 11], [35, 11], [33, 6]]);
  if (v >= 1) {
    rect(x, '#c0392b', 40, 6, 6, 10);
    poly(x, '#c0392b', [[40, 16], [46, 16], [43, 20]]);
    line(x, BONE, 6, 26, 2, 20, 2);
    line(x, BONE, 42, 26, 46, 20, 2);
  }
  if (v >= 2) {
    skull(x, 24, 15);
    rect(x, '#3a3036', 2, 12, 6, 6);
    ell(x, '#ff9a2a', 5, 11, 3, 2);
    ell(x, '#ffd84a', 5, 11, 2, 1);
  }
  outlineSoft(x, 0, 0, 48, 100);
  return c;
}

/** Forja de pedra: fornalha com chaminé e boca incandescente, bigorna e ferramentas. */
function forge(v: number): Canvas {
  const { c, x } = mk(80, 80);
  const r = mulberry32(31 + v);
  ell(x, SHADOW, 40, 76, 34, 4);
  const stone = PAL.rock;
  // corpo de pedra
  rect(x, stone[2], 8, 32, 52, 42);
  rect(x, stone[3], 8, 32, 52, 4);
  rect(x, stone[1], 8, 72, 52, 3);
  for (let i = 0; i < 22; i++) rect(x, r() < 0.5 ? stone[1] : stone[4], 10 + rnd(r, 48), 36 + rnd(r, 36), 3 + rnd(r, 3), 2);
  for (let yy = 42; yy < 72; yy += 10) rect(x, stone[1], 8, yy, 52, 1);
  // chaminé
  rect(x, stone[2], 26, 6, 14, 28);
  rect(x, stone[3], 24, 4, 18, 4);
  rect(x, stone[1], 36, 8, 4, 26);
  if (v >= 1) {
    rect(x, stone[2], 46, 14, 9, 20);
    rect(x, stone[3], 44, 12, 13, 3);
  }
  // boca da fornalha
  ell(x, '#140c08', 34, 56, 11, 11);
  rect(x, '#140c08', 23, 56, 22, 18);
  ell(x, '#e8531c', 34, 62, 8, 7);
  ell(x, '#ffb040', 34, 64, 5, 4);
  ell(x, '#fff0a0', 34, 65, 2, 2);
  // bigorna
  rect(x, '#2c2830', 60, 58, 14, 5);
  rect(x, '#4a4450', 58, 56, 18, 3);
  rect(x, '#2c2830', 64, 63, 6, 10);
  rect(x, '#8a8494', 58, 56, 18, 1);
  // ferramentas
  line(x, WD[2], 12, 50, 16, 36, 2);
  poly(x, '#8d939c', [[13, 36], [20, 34], [20, 41], [16, 40]]);
  if (v >= 2) {
    skull(x, 62, 40);
    line(x, BONE, 52, 30, 68, 26, 2);
  }
  rect(x, '#6b4423', 62, 72, 10, 2);
  outlineSoft(x, 0, 0, 80, 80);
  return c;
}

/** Cabana dos Guardas: casa comprida com rack de lanças, escudos e estandartes. */
function barracks(v: number): Canvas {
  const { c, x } = mk(112, 88);
  ell(x, SHADOW, 56, 84, 50, 4);
  // parede e telhado de couro
  rect(x, '#7a5a3a', 10, 46, 92, 36);
  rect(x, '#5e4228', 10, 78, 92, 4);
  for (let px = 12; px < 100; px += 8) rect(x, '#6a4a2c', px, 46, 1, 36);
  for (let yy = 14; yy < 50; yy++) {
    const t = (yy - 14) / 36;
    const half = 30 + t * 28;
    const band = Math.floor((yy - 14) / 6) % 2 === 0;
    rect(x, band ? '#a8703c' : '#955f31', 56 - half, yy, half * 2, 1);
    rect(x, '#c98a52', 56 - half, yy, 2, 1);
    rect(x, '#6a4526', 56 + half - 3, yy, 3, 1);
  }
  rect(x, '#6a4526', 8, 48, 96, 3);
  // porta
  rect(x, '#1a0f08', 48, 56, 16, 26);
  ell(x, '#1a0f08', 56, 56, 8, 5);
  // racks de lanças
  for (const base of [18, 82]) {
    rect(x, WD[1], base, 64, 12, 3);
    for (let i = 0; i < 4; i++) {
      line(x, WD[3], base + 1 + i * 3, 64, base + 1 + i * 3, 50, 1);
      poly(x, '#d8e0e8', [[base + i * 3, 50], [base + 2 + i * 3, 50], [base + 1 + i * 3, 46]]);
    }
  }
  // escudos
  for (const sx of [34, 74]) {
    ell(x, WD[3], sx, 68, 5, 6);
    ell(x, WD[2], sx, 68, 3, 4);
    rect(x, '#c0392b', sx - 1, 64, 2, 8);
  }
  if (v >= 1) {
    line(x, BONE, 52, 18, 44, 6, 3);
    line(x, BONE, 60, 18, 68, 6, 3);
    rect(x, '#c0392b', 8, 22, 6, 18);
    rect(x, '#c0392b', 98, 22, 6, 18);
  }
  if (v >= 2) {
    skull(x, 56, 38);
    for (const bx of [24, 88]) skull(x, bx, 44);
  }
  outlineSoft(x, 0, 0, 112, 88);
  return c;
}

/** Curtume: armações de madeira com couros esticados e uma tina. */
function tannery(v: number): Canvas {
  const { c, x } = mk(80, 76);
  const r = mulberry32(51 + v);
  ell(x, SHADOW, 40, 72, 34, 4);
  // dois cavaletes com peles
  for (const bx of [10, 46]) {
    rect(x, WD[2], bx, 24, 4, 46);
    rect(x, WD[2], bx + 20, 24, 4, 46);
    rect(x, WD[3], bx - 2, 22, 28, 4);
    const hide = r() < 0.5 ? '#a8703c' : '#c98a52';
    poly(x, hide, [[bx + 3, 28], [bx + 21, 28], [bx + 24, 40], [bx + 19, 52], [bx + 22, 62], [bx + 3, 62], [bx, 50], [bx + 4, 40]]);
    poly(x, shade(hide, -0.2), [[bx + 14, 28], [bx + 21, 28], [bx + 24, 40], [bx + 19, 52], [bx + 22, 62], [bx + 14, 62]]);
    for (let i = 0; i < 3; i++) rect(x, shade(hide, 0.25), bx + 5, 34 + i * 10, 8, 1);
  }
  // tina
  ell(x, WD[1], 40, 68, 12, 4);
  rect(x, WD[2], 28, 56, 24, 12);
  rect(x, WD[3], 28, 56, 24, 2);
  ell(x, '#5a3a22', 40, 56, 12, 3);
  ell(x, '#8a6a3a', 40, 56, 9, 2);
  if (v >= 1) {
    for (const bx of [4, 70]) {
      line(x, BONE, bx, 20, bx, 8, 2);
      rect(x, '#c0392b', bx - 1, 8, 6, 4);
    }
  }
  if (v >= 2) skull(x, 40, 16);
  outlineSoft(x, 0, 0, 80, 76);
  return c;
}

/** Altar da Brasa: pedra sagrada com braseiro e totens. */
function altar(v: number): Canvas {
  const { c, x } = mk(48, 72);
  ell(x, SHADOW, 24, 68, 20, 4);
  const st = PAL.rock;
  rect(x, st[2], 6, 44, 36, 22);
  rect(x, st[3], 6, 44, 36, 3);
  rect(x, st[1], 6, 63, 36, 3);
  rect(x, st[3], 10, 36, 28, 10);
  rect(x, st[4], 10, 36, 28, 2);
  // braseiro
  ell(x, '#2a2630', 24, 34, 10, 4);
  ell(x, '#e8531c', 24, 32, 8, 3);
  ell(x, '#ffb040', 24, 31, 5, 2);
  poly(x, '#ff9a2a', [[24, 12 - v * 3], [30, 28], [18, 28]]);
  poly(x, '#ffd84a', [[24, 20 - v * 2], [27, 28], [21, 28]]);
  // runas
  for (let i = 0; i < 4; i++) rect(x, '#e8a64c', 12 + i * 8, 52, 3, 5);
  line(x, '#e8a64c', 12, 58, 36, 58, 1);
  // totens laterais
  for (const tx of [3, 45]) {
    rect(x, '#7a5230', tx - 2, 30, 5, 36);
    rect(x, BONE, tx - 1, 34, 3, 3);
    rect(x, '#c0392b', tx - 2, 28, 5, 3);
  }
  if (v >= 1) {
    line(x, BONE, 8, 40, 4, 26, 2);
    line(x, BONE, 40, 40, 44, 26, 2);
    skull(x, 24, 48);
  }
  outlineSoft(x, 0, 0, 48, 72);
  return c;
}

/** Depósito da Tribo: celeiro de troncos com palha, cestos e sacos de couro. Níveis maiores ganham anexos e enfeites. */
function depot(v: number): Canvas {
  const w = 80 + v * 8;
  const { c, x } = mk(w, 76);
  const r = mulberry32(61 + v);
  const cx = w / 2;
  ell(x, SHADOW, cx, 72, w / 2 - 4, 4);
  const log = WD[2];
  // paredes de troncos empilhados
  for (let i = 0; i < 6; i++) {
    const yy = 32 + i * 7;
    rect(x, i % 2 ? WD[2] : WD[3], 8, yy, w - 16, 6);
    rect(x, WD[1], 8, yy + 5, w - 16, 1);
    for (let k = 0; k < 6; k++) rect(x, WD[1], 10 + rnd(r, w - 20), yy + 1 + rnd(r, 3), 3, 1);
  }
  rect(x, WD[1], 6, 32, 5, 42);
  rect(x, WD[1], w - 11, 32, 5, 42);
  // telhado de palha
  for (let yy = 8; yy < 34; yy++) {
    const t = (yy - 8) / 26;
    const half = (w / 2 - 6) * (0.28 + t * 0.72);
    rect(x, Math.floor((yy - 8) / 3) % 2 === 0 ? '#c9a24a' : '#b58d3a', cx - half, yy, half * 2, 1);
    rect(x, '#e0c070', cx - half, yy, 2, 1);
    rect(x, '#8a6a28', cx + half - 3, yy, 3, 1);
  }
  rect(x, '#8a6a28', 3, 33, w - 6, 2);
  // porta aberta e cestos
  rect(x, '#1a0f08', cx - 11, 44, 22, 30);
  rect(x, '#2c1c10', cx - 9, 46, 18, 28);
  ell(x, '#8a6a3a', cx - 6, 70, 5, 4);
  ell(x, '#a8844a', cx - 6, 68, 4, 2);
  ell(x, '#a8703c', cx + 6, 70, 5, 5);
  rect(x, '#6a4526', cx + 3, 64, 6, 2);
  ell(x, '#efe2c0', cx + 6, 63, 3, 1);
  // sacos e potes na frente
  ell(x, '#a8703c', 16, 69, 6, 5);
  rect(x, '#6a4526', 13, 63, 6, 2);
  ell(x, '#8a5a38', w - 16, 69, 5, 5);
  rect(x, '#c0392b', w - 19, 60, 7, 2);
  if (v >= 1) {
    for (const s of [-1, 1]) line(x, BONE, cx + s * 6, 10, cx + s * 14, 0, 3);
    rect(x, '#c0392b', 10, 38, 5, 14);
    rect(x, '#c0392b', w - 15, 38, 5, 14);
  }
  if (v >= 2) {
    skull(x, cx, 38);
    for (const bx of [16, w - 16]) skull(x, bx, 46);
  }
  void log;
  outlineSoft(x, 0, 0, w, 76);
  return c;
}

/** Costelas gigantes de dinossauro (decoração do Ossuário dos Gigantes). */
function giantRibs(v: number): Canvas {
  const { c, x } = mk(96, 60);
  ell(x, SHADOW, 48, 56, 44, 4);
  rect(x, BONE_D, 6, 52, 84, 4);
  rect(x, BONE, 6, 52, 84, 1);
  const n = v === 0 ? 5 : 4;
  for (let i = 0; i < n; i++) {
    const bx = 10 + i * (76 / (n - 1));
    const lean = (i - (n - 1) / 2) * 2;
    let px = bx;
    let py = 52;
    for (let k = 1; k <= 12; k++) {
      const t = (k / 12) * (Math.PI / 2);
      const nx = bx + lean + Math.sin(t) * 7 * (i % 2 ? 1 : -1) * 0.8;
      const ny = 52 - Math.sin(t) * (34 + (i % 2) * 6) + (1 - Math.cos(t)) * 0;
      const w = Math.max(2, 5 - Math.floor(k / 4));
      line(x, BONE, px, py, nx, ny, w);
      line(x, BONE_D, px + 2, py, nx + 2, ny, 1);
      px = nx;
      py = ny;
    }
  }
  if (v === 1) skull(x, 82, 46);
  outlineSoft(x, 0, 0, 96, 60);
  return c;
}

/** Cristais de obsidiana com veios incandescentes (Caldeira). */
function obsidian(v: number): Canvas {
  const { c, x } = mk(40, 56);
  ell(x, SHADOW, 20, 52, 14, 3);
  const shards: [number, number, number, number][] = v === 0
    ? [[20, 50, 8, 40], [11, 50, 6, 26], [29, 50, 6, 22]]
    : [[18, 50, 7, 34], [28, 50, 7, 42], [9, 50, 5, 20]];
  for (const [cx, by, w, h] of shards) {
    poly(x, '#1c1824', [[cx - w, by], [cx - w * 0.6, by - h * 0.7], [cx, by - h], [cx + w * 0.7, by - h * 0.6], [cx + w, by]]);
    poly(x, '#3a3446', [[cx - w, by], [cx - w * 0.6, by - h * 0.7], [cx, by - h], [cx - 1, by]]);
    poly(x, '#0e0b14', [[cx + 2, by], [cx + w * 0.7, by - h * 0.6], [cx + w, by]]);
    line(x, '#e8531c', cx - 1, by - 3, cx + 1, by - h * 0.55, 1);
    rect(x, '#ffb040', cx, Math.round(by - h * 0.4), 1, 2);
  }
  outlineSoft(x, 0, 0, 40, 56);
  return c;
}

export function buildVillageObjectVariants(): Record<string, Canvas[]> {
  const many = (n: number, fn: (v: number) => Canvas): Canvas[] => Array.from({ length: n }, (_, i) => fn(i));
  return {
    obj_palisade: many(3, palisade),
    obj_tower: many(3, tower),
    obj_forge: many(3, forge),
    obj_barracks: many(3, barracks),
    obj_tannery: many(3, tannery),
    obj_depot: many(3, depot),
    obj_altar: many(2, altar),
    obj_giant_ribs: many(2, giantRibs),
    obj_obsidian: many(2, obsidian)
  };
}
