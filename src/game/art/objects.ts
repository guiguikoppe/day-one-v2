import { hash2, mulberry32 } from '../utils/helpers';
import {
  bayer, cool, curvePoints, ell, litEll, line, mixHex, mk, outlineSoft, pixelPass, poly, rect, rgba, shade, swayFrames, taperedCurve, warm
} from './draw';
import type { Ctx } from './draw';
import { OBJECT_DEFS } from '../utils/constants';
import { PAL } from './tiles';
import { buildVillageObjectVariants } from './villageObjects';

const BONE = '#efe6cc';
const BONE_D = '#c9bd9c';
const BONE_S = '#8f8468';
const WD = PAL.wood;
const rnd = (r: () => number, n: number): number => Math.floor(r() * n);
const SHADOW = 'rgba(8,14,24,0.30)';

type Canvas = HTMLCanvasElement;
interface Cv { c: Canvas; x: Ctx }

/** Textura de folhas: clareia/escurece pixels isolados dentro da silhueta (sem getImageData por pixel). */
function leafTexture(x: Ctx, w: number, h: number, seed: number): void {
  pixelPass(x, 0, 0, w, h, (px, py, r, g, b, a) => {
    if (a < 200) return null;
    const k = hash2(px * 3 + seed, py * 7, 5);
    if (k < 0.1) return [Math.min(255, r * 1.2 + 6), Math.min(255, g * 1.2 + 8), Math.min(255, b * 1.15), a];
    if (k > 0.9) return [r * 0.78, g * 0.8, b * 0.82, a];
    return null;
  });
}

/** Arcos de folhas na borda iluminada (alto/esquerda) e na sombra (baixo/direita) de uma touça. */
function leafArcs(x: Ctx, r: () => number, cx: number, cy: number, rx: number, ry: number, light: string, dark: string, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const px = Math.round(cx + Math.cos(a) * rx * 0.92);
    const py = Math.round(cy + Math.sin(a) * ry * 0.92);
    const lit = Math.cos(a) * -0.6 + Math.sin(a) * -0.8 > 0.1;
    if (lit) { rect(x, light, px - 1, py, 3, 1); rect(x, light, px, py - 1, 1, 1); }
    else { rect(x, dark, px - 1, py, 3, 1); rect(x, dark, px, py + 1, 1, 1); }
  }
}

function trunk(x: Ctx, r: () => number, cx: number, y0: number, y1: number, w0: number, flare: number, wood: string[]): void {
  for (let y = y0; y <= y1; y++) {
    const half = Math.round(w0 / 2 + (y > y1 - 9 ? (y - (y1 - 9)) * flare * 0.5 : 0));
    const w = half * 2;
    const lw = Math.max(1, Math.round(w * 0.3));
    rect(x, wood[2], cx - half, y, w, 1);
    rect(x, wood[3], cx - half, y, lw, 1);
    rect(x, wood[0], cx + half - lw, y, lw, 1);
  }
  for (let i = 0; i < 7; i++) {
    const rx = cx - Math.floor(w0 / 2) + 1 + rnd(r, Math.max(1, w0 - 2));
    rect(x, wood[1], rx, y0 + rnd(r, Math.max(1, y1 - y0 - 6)), 1, 3 + rnd(r, 5));
  }
}

// ======================================================================== árvores
const OAK_HUES: string[][] = [
  ['#24602f', '#37843b', '#54a547', '#86cc68'],
  ['#3d6a2a', '#5a8c2e', '#80ad3a', '#b0cf5c'],
  ['#1f5446', '#2c7656', '#459868', '#76c18c']
];

function oak(v: number): Canvas {
  const { c, x }: Cv = mk(48, 64);
  const r = mulberry32(11 + v * 37);
  const hue = OAK_HUES[v];
  ell(x, SHADOW, 27, 60, 16, 4);
  trunk(x, r, 23, 36, 60, 7, 1.4, WD);
  line(x, WD[1], 22, 44, 14, 36, 2);
  line(x, WD[3], 22, 43, 14, 35, 1);
  line(x, WD[1], 25, 42, 33, 34, 2);
  // copa: grupos de folhagem de baixo para cima, mais claros no topo
  const clumps: [number, number, number, number][] = [];
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.5;
    const rad = 0.55 + r() * 0.35;
    clumps.push([24 + Math.cos(a) * 14 * rad, 26 + Math.sin(a) * 12 * rad, 6 + r() * 4, 5 + r() * 3.5]);
  }
  clumps.push([24, 24, 11, 9], [20, 17, 8, 6], [29, 18, 7, 6]);
  clumps.sort((p, q) => q[1] - p[1]);
  for (const [cx, cy, rx, ry] of clumps) {
    const t = Math.max(0, Math.min(1, (cy - 12) / 28));
    litEll(x, cx, cy, rx, ry, hue.map((h) => mixHex(h, '#0d2a26', t * 0.42)));
    leafArcs(x, r, cx, cy, rx, ry, hue[3], hue[0], 5);
  }
  if (v === 1) for (let i = 0; i < 9; i++) { const px = 12 + rnd(r, 24); const py = 14 + rnd(r, 22); rect(x, '#d84a3a', px, py, 2, 2); rect(x, '#ff9a80', px, py, 1, 1); }
  leafTexture(x, 48, 50, v * 9);
  outlineSoft(x, 0, 0, 48, 64, '#0c1a14');
  return x.canvas;
}

function pine(v: number): Canvas {
  const { c, x }: Cv = mk(40, 64);
  const r = mulberry32(71 + v * 13);
  ell(x, SHADOW, 23, 60, 12, 3);
  if (v === 2) {
    // araucária: tronco alto e copa em guarda-chuva
    trunk(x, r, 20, 16, 60, 5, 1.2, WD);
    const tiers: [number, number][] = [[14, 12], [22, 15], [30, 14]];
    for (const [ty, rx] of tiers.slice().reverse()) {
      litEll(x, 20, ty, rx, 4.5, ['#1f5a3a', '#2c7a4a', '#3f9a5c', '#6cc080']);
      for (let i = 0; i < 6; i++) rect(x, '#1a4a30', 20 - rx + rnd(r, rx * 2), ty + 3 + rnd(r, 3), 1, 2);
    }
    leafTexture(x, 40, 40, 3);
  } else {
    trunk(x, r, 20, 48, 60, 5, 1.2, WD);
    const tiers = v === 0 ? 4 : 5;
    for (let i = tiers - 1; i >= 0; i--) {
      const top = 3 + i * (v === 0 ? 11 : 9);
      const half = (v === 0 ? 7 : 6) + i * (v === 0 ? 3 : 2.5);
      const hgt = v === 0 ? 17 : 14;
      const base = ['#15422d', '#1f5a3a', '#2d7448', '#4a9a64'];
      poly(x, base[1], [[20, top], [20 + half, top + hgt], [20 - half, top + hgt]]);
      poly(x, base[2], [[20, top], [20 - half + 1, top + hgt - 1], [20, top + hgt - 1]]);
      poly(x, base[0], [[20, top + 2], [20 + half - 1, top + hgt], [20 + 1, top + hgt]]);
      poly(x, base[3], [[20, top + 1], [20 - half * 0.55, top + hgt * 0.62], [20 - 1, top + hgt * 0.5]]);
      for (let k = -half; k < half; k += 3) {
        rect(x, base[0], 20 + k, top + hgt - 1 + (k % 2 ? 1 : 0), 2, 2);
        rect(x, base[1], 20 + k, top + hgt - 2, 1, 1);
      }
    }
    leafTexture(x, 40, 56, 7 + v);
  }
  outlineSoft(x, 0, 0, 40, 64, '#0c1a14');
  return c;
}

/** Fronde: lâmina curva preenchida (luz em cima, sombra embaixo) com franjas que caem pela gravidade. */
function frond(x: Ctx, tx: number, ty: number, ang: number, len: number, droop: number, dark: string, mid: string, light: string, leaf = 6): void {
  const pts = curvePoints(tx, ty, tx + Math.cos(ang) * len * 0.62, ty + Math.sin(ang) * len * 0.62 - len * 0.3, tx + Math.cos(ang) * len, ty + Math.sin(ang) * len + droop, 14);
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const th = Math.max(1, Math.round((leaf * 0.55) * (1 - i / n) + 1));
    line(x, dark, pts[i][0], pts[i][1] + 1, pts[i + 1][0], pts[i + 1][1] + 1, th);
    line(x, mid, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], th);
    if (th > 1) line(x, light, pts[i][0], pts[i][1] - 1, pts[i + 1][0], pts[i + 1][1] - 1, 1);
  }
  for (let i = 2; i < n; i += 2) {
    const [px, py] = pts[i];
    const th = Math.max(1, Math.round((leaf * 0.55) * (1 - i / n) + 1));
    const fl = Math.max(2, Math.round(leaf * (1 - i / n)) + 1);
    line(x, dark, px, py + th / 2, px + (ang < -1.57 ? -1 : 1), py + th / 2 + fl, 1);
    line(x, mid, px + 1, py + th / 2, px + 1 + (ang < -1.57 ? -1 : 1), py + th / 2 + fl - 1, 1);
  }
}

function palm(v: number): Canvas {
  const { c, x }: Cv = mk(48, 64);
  const r = mulberry32(31 + v * 19);
  ell(x, SHADOW, 27, 60, 12, 3);
  if (v === 0) {
    for (let i = 0; i < 38; i++) {
      const t = i / 37;
      const cx = 22 + Math.round(Math.sin(t * 2.2) * 2);
      const ring = i % 4 === 0;
      rect(x, ring ? WD[0] : WD[2], cx, 59 - i, 6, 1);
      rect(x, WD[3], cx, 59 - i, 2, 1);
      rect(x, WD[1], cx + 4, 59 - i, 2, 1);
      if (ring) rect(x, WD[4], cx + 1, 59 - i, 1, 1);
    }
    rect(x, WD[1], 19, 57, 12, 3);
    const top = { x: 26, y: 24 };
    const angs = [-3.0, -2.55, -2.1, -1.65, -1.2, -0.75, -0.3, 0.1, -2.9, -0.2];
    for (let i = 0; i < angs.length; i++) frond(x, top.x, top.y, angs[i], 19 + (i % 3) * 2, 6 + (i % 2) * 3, '#1d5c2a', '#2f8a3a', '#6cc45a');
    ell(x, '#6b4423', 24, 27, 2, 2); ell(x, '#8a5a30', 28, 28, 2, 2);
  } else {
    // cicadácea: tronco grosso e escamado, fronde rígida e cone vermelho
    for (let i = 0; i < 26; i++) {
      const w = 12 - Math.round(i * 0.1);
      const sc = i % 3 === 0;
      rect(x, sc ? WD[0] : WD[2], 24 - w / 2, 59 - i, w, 1);
      rect(x, WD[3], 24 - w / 2, 59 - i, 3, 1);
      rect(x, WD[0], 24 + w / 2 - 3, 59 - i, 3, 1);
      if (sc) for (let k = 0; k < w; k += 3) rect(x, WD[1], 24 - w / 2 + k, 59 - i, 1, 1);
    }
    const top = { x: 24, y: 33 };
    for (let i = 0; i < 12; i++) frond(x, top.x, top.y, -Math.PI + (i / 11) * Math.PI, 17, 4, '#1d5c2a', '#2f8a3a', '#7ad45f', 5);
    ell(x, '#b8402c', 24, 33, 3, 4);
    ell(x, '#e0644a', 23, 32, 1, 2);
  }
  outlineSoft(x, 0, 0, 48, 64, '#0c1a14');
  return c;
}

function fern(v: number): Canvas {
  const { c, x }: Cv = mk(32, 24);
  ell(x, SHADOW, 18, 21, 11, 3);
  const dark = v === 0 ? '#1f6a32' : '#2f7a2c';
  const mid = v === 0 ? '#33903f' : '#58a838';
  const lt = v === 0 ? '#66c96a' : '#9bd860';
  const base = { x: 16, y: 21 };
  const angs = [-2.9, -2.5, -2.1, -1.75, -1.4, -1.05, -0.65, -0.25];
  for (let i = 0; i < angs.length; i++) frond(x, base.x, base.y, angs[i], 12 + (i % 3) * 2, 3, dark, mid, lt, 4);
  outlineSoft(x, 0, 0, 32, 24, '#0c1a14');
  return c;
}

function bush(v: number): Canvas {
  const { c, x }: Cv = mk(32, 24);
  const r = mulberry32(91 + v * 7);
  const hue = [['#24602f', '#37843b', '#54a547', '#86cc68'], ['#3d6a2a', '#5a8c2e', '#80ad3a', '#b0cf5c'], ['#2b5a3a', '#3a7a4a', '#55a060', '#86c88a']][v];
  ell(x, SHADOW, 17, 21, 12, 3);
  for (const [cx, cy, rx, ry] of [[10, 15, 7, 6], [22, 15, 7, 6], [16, 11, 8, 7]] as [number, number, number, number][]) {
    litEll(x, cx, cy, rx, ry, hue);
    leafArcs(x, r, cx, cy, rx, ry, hue[3], hue[0], 4);
  }
  const berry = [null, '#d63c4a', '#4a5ad8'][v];
  if (berry) for (let i = 0; i < 8; i++) { const px = 6 + rnd(r, 20); const py = 8 + rnd(r, 11); rect(x, berry, px, py, 2, 2); rect(x, '#ffd0d8', px, py, 1, 1); }
  leafTexture(x, 32, 24, 11 + v);
  outlineSoft(x, 0, 0, 32, 24, '#0c1a14');
  return c;
}

function reeds(v: number): Canvas {
  const { c, x }: Cv = mk(24, 32);
  const r = mulberry32(55 + v * 9);
  ell(x, 'rgba(8,14,24,0.22)', 12, 29, 9, 2);
  const n = 8 + v * 2;
  for (let i = 0; i < n; i++) {
    const bx = 4 + rnd(r, 16);
    const h = 16 + rnd(r, 12);
    const lean = (r() - 0.5) * 7;
    const pts = curvePoints(bx, 29, bx + lean * 0.3, 29 - h * 0.6, bx + lean, 29 - h, 8);
    taperedCurve(x, i % 2 ? '#3e8a3c' : '#2f6e30', pts, 2, 1);
    line(x, '#8cc462', pts[2][0], pts[2][1], pts[6][0], pts[6][1], 1);
    if (i % 3 === 0) {
      const [hx, hy] = pts[pts.length - 1];
      rect(x, '#6b4423', Math.round(hx) - 1, Math.round(hy) - 1, 2, 5);
      rect(x, '#a8743c', Math.round(hx) - 1, Math.round(hy) - 1, 1, 5);
    }
  }
  outlineSoft(x, 0, 0, 24, 32, '#0c1a14');
  return c;
}

function mushrooms(v: number): Canvas {
  const { c, x }: Cv = mk(16, 16);
  ell(x, 'rgba(8,14,24,0.25)', 8, 14, 6, 1.5);
  const caps = v === 0 ? ['#c8382c', '#d9a441', '#c8382c'] : ['#8a6aa8', '#c0a070', '#8a6aa8'];
  const cfg: [number, number, number][] = [[5, 10, 4], [11, 11, 3], [8, 7, 3]];
  cfg.forEach(([cx, cy, rr], i) => {
    rect(x, '#e8dcc0', cx - 1, cy, 2, 4);
    rect(x, '#a89878', cx, cy, 1, 4);
    litEll(x, cx, cy, rr, Math.ceil(rr * 0.7), [shade(caps[i], -0.3), caps[i], warm(caps[i], 0.25), '#ffffff']);
    rect(x, '#fff3dc', cx - 1, cy - 1, 1, 1);
  });
  outlineSoft(x, 0, 0, 16, 16, '#1a1018');
  return c;
}

function stump(v: number): Canvas {
  const { c, x }: Cv = mk(24, 24);
  const r = mulberry32(17 + v * 5);
  ell(x, SHADOW, 13, 21, 9, 2.5);
  for (let y = 10; y < 21; y++) {
    const w = 9 + (y > 16 ? y - 16 : 0);
    rect(x, WD[2], 12 - w / 2, y, w, 1);
    rect(x, WD[3], 12 - w / 2, y, 3, 1);
    rect(x, WD[0], 12 + w / 2 - 3, y, 3, 1);
  }
  for (let i = 0; i < 4; i++) rect(x, WD[1], 6 + rnd(r, 11), 12 + rnd(r, 7), 1, 3);
  ell(x, WD[1], 12, 10, 6, 3);
  ell(x, '#c9a06a', 12, 10, 5, 2);
  ell(x, '#a9824f', 12, 10, 3, 1);
  rect(x, '#8a6038', 12, 10, 1, 1);
  if (v === 1) { ell(x, '#4f8a3a', 8, 12, 3, 1); rect(x, '#79b052', 7, 11, 2, 1); }
  outlineSoft(x, 0, 0, 24, 24, '#1a1008');
  return c;
}

function log(v: number): Canvas {
  const { c, x }: Cv = mk(32, 20);
  ell(x, SHADOW, 17, 17, 13, 2.5);
  for (let px = 4; px < 28; px++) {
    rect(x, WD[2], px, 8, 1, 8);
    rect(x, WD[3], px, 8, 1, 2);
    rect(x, WD[0], px, 14, 1, 2);
    if (px % 4 === 0) rect(x, WD[1], px, 10, 1, 4);
  }
  ell(x, WD[1], 4, 12, 3, 4);
  ell(x, '#c9a06a', 4, 12, 2, 3);
  rect(x, '#a9824f', 4, 12, 1, 1);
  if (v === 1) for (let i = 0; i < 7; i++) rect(x, '#5c9a48', 8 + i * 3, 8 + (i % 2), 2, 1);
  outlineSoft(x, 0, 0, 32, 20, '#1a1008');
  return c;
}

function deadTree(v: number): Canvas {
  const { c, x }: Cv = mk(40, 64);
  const r = mulberry32(41 + v * 23);
  const wood = ['#1a1418', '#2e262a', '#463c40', '#6a5c60', '#8a7c80'];
  ell(x, SHADOW, 22, 60, 12, 3);
  trunk(x, r, 20, 26, 60, 6, 1.6, wood);
  const br: [number, number, number, number, number][] = v === 0
    ? [[20, 30, 6, 12, 2], [20, 36, 34, 22, 2], [20, 26, 22, 6, 1], [13, 22, 8, 8, 1], [28, 18, 32, 8, 1]]
    : [[20, 28, 8, 16, 2], [20, 32, 32, 26, 2], [14, 20, 10, 10, 1], [20, 40, 8, 34, 1]];
  for (const [x0, y0, x1, y1, t] of br) {
    line(x, wood[1], x0, y0, x1, y1, t + 1);
    line(x, wood[3], x0, y0 - 1, x1, y1 - 1, 1);
    line(x, wood[1], x1, y1, x1 + (x1 > x0 ? 3 : -3), y1 - 3, 1);
  }
  rect(x, '#ff7a28', 19, 40, 1, 1);
  outlineSoft(x, 0, 0, 40, 64, '#0a0608');
  return c;
}

// ======================================================================== pedras e ossos
function rockObj(v: number): Canvas {
  const { c, x }: Cv = mk(32, 28);
  const r = mulberry32(81 + v * 11);
  const P = PAL.rock;
  ell(x, SHADOW, 18, 25, 13, 3);
  const shapes: [number, number][][] = [
    [[4, 24], [5, 13], [11, 6], [21, 5], [28, 12], [28, 24]],
    [[3, 24], [4, 17], [9, 11], [17, 9], [26, 12], [29, 19], [29, 24]],
    [[8, 24], [9, 14], [13, 4], [18, 8], [23, 14], [27, 24]]
  ];
  const sh = shapes[v];
  poly(x, P[1], sh);
  const [tl, tm] = [sh[1], sh[2]];
  poly(x, P[3], [[sh[0][0] + 2, sh[0][1] - 4], tl, tm, sh[3], [sh[3][0] - 3, sh[3][1] + 5], [tl[0] + 3, tl[1] + 9]]);
  poly(x, P[4], [tl, tm, sh[3], [sh[3][0] - 5, sh[3][1] + 3], [tm[0], tm[1] + 5]]);
  poly(x, P[0], [[sh[3][0] - 2, sh[3][1] + 4], sh[4], sh[5], [sh[0][0] + 8, sh[0][1]]]);
  line(x, P[0], 12 + rnd(r, 4), 12, 15 + rnd(r, 4), 22);
  line(x, P[4], 13, 12, 16, 15);
  pixelPass(x, 0, 0, 32, 28, (px, py, rr, g, b, a) => (a > 200 && bayer(px, py) > 0.94 ? [rr * 1.2, g * 1.2, b * 1.2, a] : null));
  if (v === 1) { ell(x, '#4f7a3a', 12, 11, 5, 2); ell(x, '#79a352', 10, 10, 3, 1); rect(x, '#4f7a3a', 6, 20, 5, 2); }
  outlineSoft(x, 0, 0, 32, 28, '#16120e');
  return c;
}

function bones(v: number): Canvas {
  const { c, x }: Cv = mk(32, 24);
  ell(x, 'rgba(8,14,24,0.22)', 16, 20, 13, 2.5);
  if (v === 0) {
    // caixa torácica
    rect(x, BONE, 4, 12, 20, 2);
    rect(x, BONE_S, 4, 13, 20, 1);
    for (let i = 0; i < 5; i++) {
      const bx = 6 + i * 4;
      const pts = curvePoints(bx, 12, bx - 3 - (i % 2), 4, bx - 1, 8, 6);
      for (let k = 0; k < pts.length - 1; k++) line(x, BONE, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 2);
      line(x, BONE_D, bx, 14, bx + 2, 18, 1);
    }
    ell(x, BONE, 27, 12, 3, 3);
    rect(x, '#2a1f14', 26, 11, 1, 2);
    rect(x, BONE_D, 25, 15, 4, 1);
    line(x, BONE, 2, 14, 6, 17, 2);
  } else {
    // crânio de dinossauro de lado
    poly(x, BONE, [[3, 16], [4, 10], [12, 7], [22, 8], [29, 13], [29, 17], [20, 18], [8, 18]]);
    poly(x, BONE_D, [[8, 18], [20, 18], [29, 17], [28, 19], [10, 19]]);
    ell(x, '#2a1f14', 11, 12, 3, 3);
    rect(x, '#2a1f14', 22, 11, 2, 1);
    for (let i = 0; i < 7; i++) rect(x, '#fff8e6', 12 + i * 2, 17, 1, 2);
    rect(x, BONE_S, 4, 15, 20, 1);
  }
  outlineSoft(x, 0, 0, 32, 24, '#2a1f14');
  return c;
}

function vent(): Canvas {
  const { c, x }: Cv = mk(32, 24);
  ell(x, '#17121b', 16, 15, 13, 7);
  ell(x, PAL.ash[2], 15, 13, 12, 6);
  ell(x, '#1c0e0c', 16, 14, 9, 4);
  ell(x, '#c2400f', 16, 14, 7, 3);
  ell(x, '#ff7a22', 16, 14, 5, 2);
  ell(x, '#ffd36b', 15, 14, 2, 1);
  for (let i = 0; i < 8; i++) { const a = i * 0.8; rect(x, PAL.ash[3], Math.round(16 + Math.cos(a) * 11), Math.round(14 + Math.sin(a) * 5.5), 2, 2); }
  outlineSoft(x, 0, 0, 32, 24, '#0a0608');
  return c;
}

// ======================================================================== estruturas
/** Cabana abobadada de couro: iluminada pela esquerda, remendos, ossos, prateleira de carne e porta com aba. */
function hutDome(w: number, h: number, base: number, color: string, big: boolean): Canvas {
  const { c, x }: Cv = mk(w, h);
  const cx = w / 2;
  const half0 = w / 2 - 4;
  const top = big ? 18 : 14;
  const r = mulberry32(big ? 21 : 33);
  const ramp = [cool(color, 0.45), cool(color, 0.22), color, warm(color, 0.22), warm(color, 0.4)];
  ell(x, SHADOW, cx + 3, h - 4, half0 + 3, 4);
  for (let yy = top; yy < base; yy++) {
    const t = (yy - top) / (base - top);
    const half = Math.round(half0 * Math.sqrt(1 - Math.pow(1 - t, 2)));
    for (let xx = cx - half; xx < cx + half; xx++) {
      const u = (xx - cx) / Math.max(1, half);
      const f = 0.62 - u * 0.5 + (1 - t) * 0.12 + (bayer(xx, yy) - 0.5) * 0.18;
      rect(x, ramp[Math.max(0, Math.min(4, Math.floor(f * 5)))], xx, yy, 1, 1);
    }
  }
  // costuras curvas e remendos
  for (let s = 0; s < 3; s++) {
    const sy = top + 8 + s * Math.round((base - top - 14) / 3);
    for (let xx = cx - half0; xx < cx + half0; xx++) {
      const t = (sy - top) / (base - top);
      const half = Math.round(half0 * Math.sqrt(1 - Math.pow(1 - t, 2)));
      if (Math.abs(xx - cx) >= half - 1) continue;
      const yy = sy + Math.round(Math.sin((xx - cx) * 0.12) * 2);
      rect(x, ramp[0], xx, yy, 1, 1);
      if (xx % 3 === 0) rect(x, ramp[4], xx, yy - 1, 1, 1);
    }
  }
  for (let i = 0; i < (big ? 7 : 4); i++) {
    const px = cx + Math.round((r() - 0.5) * half0 * 1.2);
    const py = top + 12 + rnd(r, Math.max(1, base - top - 28));
    rect(x, ramp[1], px, py, 6, 5);
    rect(x, ramp[3], px, py, 6, 1);
    rect(x, ramp[0], px, py + 4, 6, 1);
    rect(x, ramp[4], px + 1, py + 2, 1, 1);
  }
  for (let px = cx - half0; px < cx + half0; px += 3) { rect(x, '#efe2c0', px, base - 3 + (px % 2), 2, 3); rect(x, '#bba978', px, base - 1, 2, 1); }
  // porta com aba de couro aberta
  const dw = big ? 18 : 12;
  const dh = big ? 26 : 18;
  rect(x, '#1a0f08', cx - dw / 2, base - dh + 2, dw, dh);
  ell(x, '#1a0f08', cx, base - dh + 2, dw / 2, 5);
  rect(x, '#3a2214', cx - dw / 2 + 1, base - dh + 8, dw - 2, dh - 6);
  rect(x, '#ffb060', cx - 1, base - 4, 3, 2);
  rect(x, '#7a4a26', cx - dw / 2 - 2, base - dh + 2, 2, dh);
  rect(x, '#a86a38', cx - dw / 2 - 2, base - dh + 2, 1, dh);
  rect(x, '#5a3418', cx + dw / 2, base - dh + 2, 2, dh);
  poly(x, ramp[1], [[cx + dw / 2, base - dh + 2], [cx + dw / 2 + 5, base - dh + 8], [cx + dw / 2 + 4, base - 2], [cx + dw / 2, base - 2]]);
  // presas cruzadas, crânio sobre a porta
  line(x, BONE, cx - 2, top + 4, cx - 10, top - 10, 3);
  line(x, BONE, cx + 2, top + 4, cx + 10, top - 10, 3);
  line(x, BONE_D, cx + 3, top + 4, cx + 11, top - 10, 1);
  ell(x, BONE, cx, base - dh - 3, 4, 3);
  rect(x, '#2a1f14', cx - 2, base - dh - 4, 1, 2);
  rect(x, '#2a1f14', cx + 1, base - dh - 4, 1, 2);
  if (big) {
    // varal de carne seca ao lado
    rect(x, WD[1], cx + 24, base - 18, 2, 18);
    rect(x, WD[1], cx + 24, base - 18, 14, 2);
    for (let i = 0; i < 3; i++) { rect(x, '#8a3a28', cx + 27 + i * 4, base - 16, 2, 8 - i); rect(x, '#b85a40', cx + 27 + i * 4, base - 16, 1, 6 - i); }
  }
  outlineSoft(x, 0, 0, w, h, '#2a1810');
  return c;
}

function stoneBasin(): Canvas {
  const { c, x }: Cv = mk(32, 40);
  ell(x, SHADOW, 18, 36, 13, 3);
  litEll(x, 16, 28, 13, 7, [PAL.rock[0], PAL.rock[1], PAL.rock[2], PAL.rock[3]]);
  ell(x, PAL.rock[0], 16, 26, 11, 5);
  ell(x, PAL.shallow[1], 16, 26, 10, 4);
  ell(x, PAL.shallow[3], 15, 25, 7, 2);
  rect(x, '#ffffff', 11, 24, 3, 1);
  rect(x, PAL.shallow[4], 19, 27, 4, 1);
  for (const [px, py] of [[4, 24], [8, 20], [24, 20], [28, 25], [16, 20]]) litEll(x, px, py, 3, 2, [PAL.rock[1], PAL.rock[2], PAL.rock[3], PAL.rock[4]]);
  rect(x, '#5c8a4a', 6, 28, 3, 2);
  outlineSoft(x, 0, 0, 32, 40, '#14100e');
  return c;
}

function campfire(): Canvas {
  const { c, x }: Cv = mk(32, 32);
  ell(x, SHADOW, 18, 28, 12, 3);
  ell(x, '#1c1410', 16, 25, 11, 4);
  ell(x, '#3a2418', 16, 25, 9, 3);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    litEll(x, 16 + Math.cos(a) * 10, 26 + Math.sin(a) * 3.6, 3, 2, [PAL.rock[0], PAL.rock[1], PAL.rock[3], PAL.rock[4]]);
  }
  line(x, WD[0], 8, 27, 24, 22, 3);
  line(x, WD[2], 8, 26, 24, 21, 1);
  line(x, WD[1], 8, 22, 24, 27, 3);
  line(x, WD[3], 8, 21, 24, 26, 1);
  rect(x, '#e8531c', 12, 24, 8, 2);
  rect(x, '#ffb347', 14, 24, 4, 1);
  outlineSoft(x, 0, 0, 32, 32, '#14100e');
  return c;
}

function totem(): Canvas {
  const { c, x }: Cv = mk(32, 48);
  ell(x, SHADOW, 18, 45, 9, 2);
  for (let y = 8; y < 46; y++) {
    rect(x, WD[2], 11, y, 10, 1);
    rect(x, WD[3], 11, y, 3, 1);
    rect(x, WD[0], 18, y, 3, 1);
  }
  const faces = ['#2a7a8a', '#c0392b', '#e8a64c'];
  for (let i = 0; i < 3; i++) {
    const y0 = 10 + i * 12;
    rect(x, faces[i], 11, y0 + 9, 10, 2);
    rect(x, WD[0], 12, y0 + 1, 8, 7);
    rect(x, BONE, 13, y0 + 2, 2, 3);
    rect(x, BONE, 17, y0 + 2, 2, 3);
    rect(x, '#1a0f08', 14, y0 + 2, 1, 2);
    rect(x, '#1a0f08', 18, y0 + 2, 1, 2);
    rect(x, '#1a0f08', 14, y0 + 6, 4, 2);
    rect(x, BONE, 15, y0 + 6, 1, 1);
    rect(x, BONE, 17, y0 + 6, 1, 1);
    rect(x, faces[i], 12, y0 + 1, 8, 1);
  }
  rect(x, WD[1], 4, 21, 24, 4);
  rect(x, WD[3], 4, 21, 24, 1);
  rect(x, '#c0392b', 3, 20, 3, 6);
  rect(x, '#c0392b', 26, 20, 3, 6);
  for (let i = 0; i < 3; i++) { rect(x, '#efe2c0', 6 + i * 8, 25, 1, 5); rect(x, '#efe2c0', 7 + i * 8, 25, 1, 3); }
  for (const [px, col] of [[10, '#c0392b'], [13, '#e8a64c'], [16, '#2a7a8a'], [19, '#e8a64c']] as [number, string][]) {
    rect(x, col, px, 1, 3, 8);
    rect(x, warm(col, 0.35), px, 1, 1, 8);
  }
  outlineSoft(x, 0, 0, 32, 48, '#24150a');
  return c;
}

function hideTent(): Canvas {
  const { c, x }: Cv = mk(64, 64);
  const H = ['#6a4526', '#8a5c34', '#b8844c', '#d6a468'];
  ell(x, SHADOW, 35, 61, 28, 3);
  poly(x, H[2], [[32, 6], [60, 58], [4, 58]]);
  poly(x, H[3], [[32, 6], [32, 58], [4, 58]]);
  poly(x, H[1], [[32, 6], [60, 58], [40, 58]]);
  for (let yy = 14; yy < 56; yy += 7) {
    const t = (yy - 6) / 52;
    line(x, H[0], 32 - 28 * t, yy, 32 + 28 * t, yy, 1);
    for (let xx = 32 - 28 * t; xx < 32 + 28 * t; xx += 4) rect(x, H[3], Math.round(xx), yy - 1, 1, 1);
  }
  poly(x, '#c0392b', [[24, 40], [32, 34], [40, 40], [40, 43], [32, 37], [24, 43]]);
  poly(x, '#1a0f08', [[32, 30], [42, 58], [22, 58]]);
  poly(x, '#3a2214', [[32, 36], [38, 58], [26, 58]]);
  rect(x, '#ffb060', 31, 54, 3, 2);
  for (const dx of [-3, 0, 3]) line(x, WD[1], 32 + dx, 8, 32 + dx * 3, 0, 2);
  ell(x, BONE, 32, 28, 3, 3);
  outlineSoft(x, 0, 0, 64, 64, '#2a1d10');
  return c;
}

function monolith(): Canvas {
  const { c, x }: Cv = mk(32, 56);
  const r = mulberry32(5);
  const P = PAL.rock;
  ell(x, SHADOW, 18, 52, 12, 3);
  poly(x, P[2], [[7, 52], [8, 14], [13, 4], [20, 6], [25, 16], [24, 52]]);
  poly(x, P[4], [[8, 14], [13, 4], [16, 6], [12, 16], [11, 50], [8, 50]]);
  poly(x, P[3], [[12, 16], [16, 6], [20, 6], [18, 18], [17, 50], [11, 50]]);
  poly(x, P[0], [[19, 10], [25, 16], [24, 52], [18, 52]]);
  const rune = '#5fe0d0';
  const runeD = '#2a5a5a';
  for (const [x0, y0, x1, y1] of [[12, 20, 18, 20], [15, 20, 15, 28], [12, 28, 18, 24], [12, 44, 18, 42], [12, 36, 18, 36]]) {
    line(x, runeD, x0, y0 + 1, x1, y1 + 1, 1);
    line(x, rune, x0, y0, x1, y1, 1);
  }
  for (let i = 0; i < 4; i++) rect(x, rune, 12 + (i % 2) * 5, 31 + Math.floor(i / 2) * 3, 1, 1);
  rect(x, '#d9fff8', 15, 14, 2, 2);
  for (let i = 0; i < 18; i++) rect(x, r() < 0.5 ? '#5c8a4a' : '#79a352', 8 + rnd(r, 16), 40 + rnd(r, 12), 2, 1);
  rect(x, '#5c8a4a', 8, 46, 7, 5);
  rect(x, '#79a352', 8, 46, 4, 1);
  outlineSoft(x, 0, 0, 32, 56, '#14110e');
  return c;
}

function boneArch(): Canvas {
  const { c, x }: Cv = mk(64, 40);
  ell(x, SHADOW, 34, 37, 28, 3);
  const rib = (cx: number, dir: number): void => {
    let px = cx; let py = 37;
    for (let i = 1; i <= 14; i++) {
      const t = (i / 14) * (Math.PI / 2);
      const nx = cx + dir * (1 - Math.cos(t)) * 28;
      const ny = 37 - Math.sin(t) * 31;
      line(x, BONE_S, px + 1, py + 1, nx + 1, ny + 1, 4);
      line(x, BONE, px, py, nx, ny, 4);
      line(x, '#fff8e6', px - 1, py, nx - 1, ny, 1);
      px = nx; py = ny;
    }
  };
  rib(4, 1);
  rib(60, -1);
  rect(x, BONE, 28, 4, 8, 4);
  rect(x, BONE_S, 28, 7, 8, 1);
  ell(x, BONE, 4, 36, 4, 2);
  ell(x, BONE, 60, 36, 4, 2);
  for (let i = 0; i < 12; i++) rect(x, '#5c8a4a', 2 + rnd(mulberry32(8 + i), 60), 30 + (i % 7), 2, 1);
  outlineSoft(x, 0, 0, 64, 40, '#3a2a1a');
  return c;
}

function cave(): Canvas {
  const { c, x }: Cv = mk(96, 64);
  const r = mulberry32(14);
  const P = PAL.rock;
  ell(x, SHADOW, 50, 60, 44, 4);
  poly(x, P[1], [[2, 60], [6, 34], [16, 14], [34, 4], [58, 3], [78, 12], [90, 30], [94, 60]]);
  poly(x, P[3], [[6, 34], [16, 14], [34, 4], [58, 3], [44, 14], [22, 24], [12, 40]]);
  poly(x, P[4], [[16, 14], [34, 4], [46, 3], [30, 10], [20, 20]]);
  poly(x, P[0], [[70, 14], [78, 12], [90, 30], [94, 60], [72, 60]]);
  pixelPass(x, 0, 0, 96, 64, (px, py, rr, g, b, a) => {
    if (a < 200) return null;
    const k = hash2(px, py, 14);
    return k < 0.12 ? [rr * 1.18, g * 1.18, b * 1.18, a] : k > 0.88 ? [rr * 0.8, g * 0.8, b * 0.82, a] : null;
  });
  // boca da caverna com luz de fogueira
  ell(x, '#0e0806', 48, 46, 17, 17);
  rect(x, '#0e0806', 31, 46, 34, 14);
  ell(x, '#3a1c0c', 48, 50, 13, 9);
  ell(x, '#e8631c', 48, 55, 9, 5);
  ell(x, '#ffb347', 48, 56, 5, 3);
  ell(x, '#fff0b0', 48, 56, 2, 1);
  for (let i = 0; i < 6; i++) {
    const ty = 34 + Math.abs(i - 2.5) * 2;
    poly(x, BONE, [[33 + i * 6, ty], [36 + i * 6, ty], [34.5 + i * 6, ty + 6 + (i % 2) * 3]]);
    rect(x, BONE_S, 36 + i * 6, ty, 1, 4);
  }
  const paint = '#b8402a';
  for (const [hx, hy] of [[10, 40], [14, 46], [80, 40], [76, 48]] as [number, number][]) {
    rect(x, paint, hx, hy, 5, 5);
    for (let f = 0; f < 4; f++) rect(x, paint, hx + f, hy - 3, 1, 3);
    rect(x, '#d8604a', hx, hy, 1, 5);
  }
  line(x, paint, 18, 26, 26, 24, 1);
  line(x, paint, 22, 24, 24, 20, 1);
  line(x, paint, 60, 22, 70, 26, 1);
  rect(x, '#5c8a4a', 4, 52, 8, 4);
  rect(x, '#5c8a4a', 82, 54, 8, 4);
  outlineSoft(x, 0, 0, 96, 64, '#14100c');
  return c;
}

// ======================================================================== registro
/** Todas as variações de arte, por chave de textura (ex.: obj_tree_oak -> [v0, v1, v2]). */
export function buildObjectVariants(): Record<string, Canvas[]> {
  const many = (n: number, fn: (v: number) => Canvas): Canvas[] => Array.from({ length: n }, (_, i) => fn(i));
  return {
    obj_tree_oak: many(3, oak),
    obj_tree_palm: many(2, palm),
    obj_tree_pine: many(3, pine),
    obj_fern: many(2, fern),
    obj_rock: many(3, rockObj),
    obj_bones: many(2, bones),
    obj_bush: many(3, bush),
    obj_reeds: many(2, reeds),
    obj_mushrooms: many(2, mushrooms),
    obj_stump: many(2, stump),
    obj_log: many(2, log),
    obj_dead_tree: many(2, deadTree),
    obj_vent: [vent()],
    obj_big_hut: [hutDome(96, 96, 90, '#a8703c', true)],
    obj_small_hut: [hutDome(64, 64, 60, '#b8844c', false)],
    obj_stone_basin: [stoneBasin()],
    obj_campfire: [campfire()],
    obj_totem: [totem()],
    obj_hide_tent: [hideTent()],
    obj_monolith: [monolith()],
    obj_bone_arch: [boneArch()],
    obj_cave: [cave()],
    ...buildVillageObjectVariants()
  };
}

/** Compatibilidade: apenas a 1ª variação de cada objeto. */
export function buildObjects(): Record<string, Canvas> {
  const out: Record<string, Canvas> = {};
  const all = buildObjectVariants();
  for (const k of Object.keys(all)) out[k] = all[k][0];
  return out;
}

/** Frames de balanço [esquerda, centro, direita] de uma variação (para objetos com `sway`). */
export function swayOf(c: Canvas, amp: number): Canvas[] {
  return swayFrames(c, amp);
}

/** Variação de arte escolhida de forma determinística pela posição. */
export function objectVariant(type: string, tx: number, ty: number, seed: number): number {
  const n = OBJECT_DEFS[type]?.variants ?? 1;
  return n <= 1 ? 0 : Math.floor(hash2(tx, ty, seed + 9) * n);
}

/** Chama de fogueira: 4 quadros 16x24 lado a lado (chama que dança, com fagulhas). */
export function buildFire(): Canvas {
  const { c, x }: Cv = mk(64, 24);
  for (let f = 0; f < 4; f++) {
    const ox = f * 16;
    const sway = [0, 1, 0, -1][f];
    const tall = [0, 2, 1, 3][f];
    poly(x, '#c8321a', [[ox + 8 + sway, 1 + (f % 2)], [ox + 14, 14], [ox + 13, 23], [ox + 3, 23], [ox + 2, 14]]);
    poly(x, '#e8531c', [[ox + 8 + sway, 3 - tall / 2], [ox + 13, 14], [ox + 12, 23], [ox + 4, 23], [ox + 3, 14]]);
    poly(x, '#ff9a2a', [[ox + 8 + sway * 1.5, 7 - tall / 2], [ox + 12, 15], [ox + 11, 23], [ox + 5, 23], [ox + 4, 15]]);
    poly(x, '#ffd84a', [[ox + 8, 11 - f % 2], [ox + 10, 17], [ox + 9, 23], [ox + 6, 23], [ox + 6, 17]]);
    rect(x, '#fff6c8', ox + 7, 17, 2, 6);
    rect(x, '#ffd84a', ox + 2 + ((f * 5) % 11), 2 + ((f * 3) % 5), 1, 1);
    rect(x, '#ff9a2a', ox + 12 - ((f * 3) % 8), 5 + ((f * 7) % 6), 1, 1);
  }
  return c;
}

void rgba;
