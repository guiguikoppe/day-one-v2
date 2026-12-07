import { ell, line, mk, outline, poly, rect, shade } from './draw';
import type { Ctx } from './draw';

type IconDrawer = (x: Ctx, col: string) => void;
const BONE = '#efe6cc';

const ICONS: Record<string, IconDrawer> = {
  club(x, col) {
    line(x, shade(col, -0.2), 3, 13, 11, 5, 3);
    line(x, col, 3, 12, 11, 4, 2);
    ell(x, shade(col, -0.1), 11, 5, 3, 3);
    ell(x, shade(col, 0.25), 10, 4, 1, 1);
    rect(x, '#e8d8b0', 3, 12, 2, 2);
  },
  axe(x, col) {
    line(x, '#8a5a30', 3, 14, 11, 4, 2);
    poly(x, col, [[8, 2], [14, 4], [14, 10], [9, 9], [10, 6]]);
    poly(x, shade(col, 0.4), [[9, 3], [13, 5], [10, 6]]);
    line(x, '#c9a066', 6, 11, 9, 8, 1);
  },
  spear(x, col) {
    line(x, '#8a5a30', 2, 14, 11, 5, 2);
    poly(x, col, [[10, 6], [14, 1], [15, 2], [11, 7], [12, 8]]);
    poly(x, shade(col, -0.2), [[11, 6], [14, 2], [12, 8]]);
    line(x, '#c0392b', 5, 11, 7, 9, 1);
  },
  vest(x, col) {
    poly(x, col, [[3, 3], [6, 2], [8, 5], [10, 2], [13, 3], [14, 8], [12, 14], [4, 14], [2, 8]]);
    rect(x, shade(col, -0.3), 7, 5, 2, 9);
    for (let i = 0; i < 4; i++) rect(x, '#ecdcb8', 3 + i * 3, 13, 2, 2);
    rect(x, shade(col, 0.3), 4, 4, 2, 2);
  },
  skullhelm(x, col) {
    ell(x, col, 8, 7, 6, 5);
    rect(x, col, 3, 7, 10, 5);
    rect(x, '#2a1f14', 4, 7, 3, 3);
    rect(x, '#2a1f14', 9, 7, 3, 3);
    rect(x, '#2a1f14', 7, 10, 2, 2);
    for (let i = 0; i < 4; i++) rect(x, '#2a1f14', 4 + i * 2 + 1, 13, 1, 2);
    rect(x, '#c0392b', 7, 0, 2, 3);
  },
  amulet(x, col) {
    line(x, '#8a5a30', 4, 2, 7, 8, 1);
    line(x, '#8a5a30', 12, 2, 9, 8, 1);
    poly(x, col, [[6, 7], [10, 7], [9, 14], [7, 14]]);
    poly(x, shade(col, -0.3), [[8, 7], [10, 7], [9, 14], [8, 14]]);
    rect(x, '#c0392b', 7, 6, 2, 2);
  },
  pot(x, col) {
    rect(x, '#8a5a30', 5, 2, 6, 2);
    ell(x, '#8a5a38', 8, 10, 6, 5);
    ell(x, '#a8704a', 8, 9, 5, 4);
    rect(x, '#8a5a38', 4, 4, 8, 2);
    ell(x, col, 8, 4, 3, 1);
    rect(x, shade('#a8704a', 0.4), 5, 8, 2, 3);
    for (let i = 0; i < 4; i++) rect(x, shade('#a8704a', -0.3), 5 + i * 2, 11, 1, 1);
  },
  meat(x, col) {
    ell(x, shade(col, -0.25), 7, 9, 6, 5);
    ell(x, col, 7, 8, 5, 4);
    ell(x, shade(col, 0.35), 5, 6, 2, 1);
    rect(x, BONE, 11, 8, 4, 2);
    ell(x, BONE, 14, 7, 1, 1);
    ell(x, BONE, 14, 10, 1, 1);
  },
  leaf(x, col) {
    poly(x, col, [[3, 13], [3, 6], [8, 2], [13, 4], [12, 10], [7, 13]]);
    line(x, shade(col, -0.4), 3, 13, 11, 5);
    rect(x, shade(col, 0.4), 6, 4, 3, 2);
  },
  log(x, col) {
    rect(x, shade(col, -0.25), 2, 6, 12, 6);
    rect(x, col, 2, 5, 12, 5);
    ell(x, shade(col, 0.35), 3, 8, 2, 3);
    rect(x, shade(col, -0.4), 7, 6, 1, 4);
    rect(x, shade(col, -0.4), 10, 7, 1, 3);
  },
  flint(x, col) {
    poly(x, col, [[2, 12], [4, 5], [8, 2], [12, 5], [14, 12]]);
    poly(x, shade(col, 0.4), [[4, 6], [8, 2], [9, 6], [6, 8]]);
    poly(x, shade(col, -0.3), [[9, 8], [14, 12], [8, 12]]);
    rect(x, '#ffd23a', 10, 4, 1, 1);
  },
  claw(x, col) {
    poly(x, col, [[3, 3], [7, 2], [12, 7], [13, 13], [10, 10], [6, 7]]);
    poly(x, shade(col, -0.3), [[7, 2], [12, 7], [13, 13], [11, 8]]);
    rect(x, '#8a5a30', 2, 2, 5, 3);
  },
  wing(x, col) {
    poly(x, col, [[2, 12], [3, 4], [7, 7], [9, 2], [12, 7], [14, 10], [8, 13]]);
    line(x, shade(col, -0.4), 2, 12, 12, 4);
    line(x, shade(col, -0.4), 5, 11, 9, 3);
  },
  horn(x, col) {
    poly(x, col, [[3, 14], [5, 8], [9, 3], [14, 1], [11, 5], [9, 9], [7, 14]]);
    poly(x, shade(col, -0.25), [[7, 14], [9, 9], [11, 5], [12, 5], [9, 11]]);
    rect(x, shade(col, -0.4), 4, 11, 3, 1);
  },
  tusk(x, col) {
    poly(x, col, [[3, 13], [4, 7], [8, 3], [13, 2], [10, 5], [8, 9], [6, 13]]);
    poly(x, shade(col, -0.25), [[6, 13], [8, 9], [10, 5], [11, 5], [8, 11]]);
  },
  tooth(x, col) {
    poly(x, col, [[4, 2], [12, 2], [11, 9], [8, 15], [5, 9]]);
    poly(x, shade(col, -0.25), [[8, 2], [12, 2], [11, 9], [8, 15]]);
    rect(x, '#c9bd9c', 5, 3, 1, 5);
    for (let i = 0; i < 3; i++) rect(x, '#c9bd9c', 5 + i * 3, 2, 1, 1);
  },
  egg(x, col) {
    ell(x, shade(col, -0.3), 8, 9, 5, 6);
    ell(x, col, 8, 8, 4, 5);
    ell(x, shade(col, 0.45), 6, 6, 1, 2);
    for (const p of [[6, 9], [9, 7], [10, 11], [7, 12]]) rect(x, '#8a6a3a', p[0], p[1], 2, 1);
  },
  feather(x, col) {
    line(x, shade(col, -0.4), 3, 14, 12, 2, 1);
    poly(x, col, [[4, 13], [3, 7], [7, 3], [13, 2], [11, 8], [7, 12]]);
    poly(x, shade(col, 0.4), [[5, 11], [5, 7], [8, 4], [11, 3]]);
    line(x, shade(col, -0.5), 4, 13, 12, 3, 1);
  },
  coin(x, col) {
    ell(x, shade(col, -0.2), 8, 9, 6, 5);
    ell(x, '#f6e0d4', 8, 8, 5, 4);
    for (let i = 0; i < 4; i++) line(x, '#c9907c', 8, 12, 4 + i * 2, 5, 1);
  },
  knife(x, col) {
    line(x, '#6a4a2a', 3, 13, 6, 10, 3);
    poly(x, col, [[6, 10], [12, 2], [14, 3], [8, 12]]);
    poly(x, shade(col, 0.4), [[7, 9], [12, 2], [13, 3], [9, 9]]);
    rect(x, '#c0392b', 5, 10, 3, 1);
  },
  sling(x, col) {
    line(x, col, 3, 13, 8, 7, 1);
    line(x, shade(col, -0.2), 8, 7, 12, 3, 1);
    ell(x, '#8d939c', 12, 4, 2, 2);
    ell(x, shade(col, -0.1), 6, 10, 3, 2);
    rect(x, '#c0392b', 2, 12, 2, 2);
  },
  maul(x, col) {
    line(x, '#8a5a30', 3, 14, 10, 6, 2);
    poly(x, col, [[8, 1], [15, 4], [13, 10], [6, 8]]);
    poly(x, shade(col, 0.4), [[9, 2], [14, 4], [11, 6], [8, 5]]);
    poly(x, shade(col, -0.3), [[11, 6], [14, 5], [13, 10], [10, 9]]);
    rect(x, BONE, 5, 10, 2, 2);
  },
  shield(x, col) {
    ell(x, shade(col, -0.3), 8, 8, 6, 7);
    ell(x, col, 8, 8, 5, 6);
    ell(x, shade(col, 0.3), 7, 6, 2, 3);
    rect(x, '#c0392b', 7, 2, 2, 12);
    rect(x, BONE, 7, 7, 2, 2);
  },
  boots(x, col) {
    poly(x, col, [[3, 3], [8, 3], [8, 10], [14, 11], [14, 14], [3, 14]]);
    rect(x, shade(col, 0.3), 3, 3, 2, 10);
    rect(x, '#efe2c0', 3, 2, 6, 2);
    rect(x, shade(col, -0.4), 3, 13, 11, 1);
  },
  lotus(x, col) {
    ell(x, '#2f8a48', 8, 12, 7, 2);
    poly(x, col, [[8, 3], [11, 9], [8, 11], [5, 9]]);
    poly(x, shade(col, 0.4), [[8, 5], [10, 9], [8, 10]]);
    poly(x, shade(col, -0.2), [[3, 7], [6, 10], [4, 11]]);
    poly(x, shade(col, -0.2), [[13, 7], [10, 10], [12, 11]]);
    rect(x, '#ffd23a', 7, 8, 2, 2);
  },
  shard(x, col) {
    poly(x, shade(col, -0.4), [[8, 1], [13, 7], [10, 15], [5, 13], [3, 6]]);
    poly(x, col, [[8, 2], [12, 7], [9, 14], [5, 12], [4, 6]]);
    poly(x, shade(col, 0.5), [[8, 3], [10, 7], [8, 8], [6, 6]]);
    line(x, '#2a1a10', 6, 9, 9, 11, 1);
  },
  crystal(x, col) {
    poly(x, shade(col, -0.2), [[3, 14], [4, 6], [7, 2], [10, 7], [9, 14]]);
    poly(x, col, [[8, 14], [9, 8], [12, 4], [14, 9], [13, 14]]);
    line(x, '#e8531c', 6, 12, 7, 5, 1);
    rect(x, '#ffb040', 12, 9, 1, 3);
    rect(x, shade(col, 0.5), 6, 4, 1, 3);
  },
  amber(x, col) {
    ell(x, shade(col, -0.3), 8, 9, 6, 5);
    ell(x, col, 8, 8, 5, 4);
    ell(x, shade(col, 0.5), 6, 6, 2, 1);
    rect(x, '#3a2418', 8, 8, 2, 1);
    rect(x, '#3a2418', 7, 9, 1, 1);
  },
  scale(x, col) {
    for (let row = 0; row < 3; row++) for (let i = 0; i < 3; i++) {
      const px = 3 + i * 4 + (row % 2) * 2;
      const py = 3 + row * 3;
      ell(x, shade(col, -0.3), px + 2, py + 2, 3, 3);
      ell(x, col, px + 2, py + 1, 2, 2);
      rect(x, shade(col, 0.5), px + 1, py, 1, 1);
    }
  },
  gland(x, col) {
    ell(x, shade(col, -0.3), 8, 9, 5, 5);
    ell(x, col, 8, 8, 4, 4);
    ell(x, shade(col, 0.5), 7, 6, 1, 1);
    rect(x, '#5a8a2a', 7, 2, 2, 3);
    rect(x, col, 7, 14, 2, 1);
  },
  bone(x, col) {
    line(x, shade(col, -0.2), 4, 12, 12, 4, 3);
    line(x, col, 4, 11, 12, 3, 2);
    ell(x, col, 3, 12, 2, 2);
    ell(x, col, 5, 14, 2, 2);
    ell(x, col, 13, 3, 2, 2);
    ell(x, col, 11, 1, 2, 2);
  },
  sail(x, col) {
    poly(x, shade(col, -0.3), [[2, 14], [4, 5], [8, 2], [12, 4], [14, 14]]);
    poly(x, col, [[3, 13], [5, 6], [8, 3], [11, 5], [13, 13]]);
    for (let i = 0; i < 4; i++) line(x, shade(col, -0.5), 4 + i * 3, 13, 5 + i * 2, 4 + (i % 2), 1);
    rect(x, '#f0b060', 7, 7, 2, 2);
  },
  heart(x, col) {
    ell(x, shade(col, -0.4), 8, 9, 6, 6);
    poly(x, col, [[3, 6], [6, 3], [8, 5], [10, 3], [13, 6], [13, 9], [8, 14], [3, 9]]);
    poly(x, '#ffd070', [[5, 6], [6, 5], [8, 7], [6, 9]]);
    rect(x, '#ff3a1a', 9, 8, 2, 2);
    line(x, '#3a1008', 6, 11, 9, 7, 1);
  }
};

/** Ícone 16x16 de um item. Ícones desconhecidos viram um cubo colorido (substituível). */
export function buildIcon(icon: string, color: string): HTMLCanvasElement {
  const { c, x } = mk(16, 16);
  const fn = ICONS[icon];
  if (fn) fn(x, color);
  else {
    rect(x, color, 3, 3, 10, 10);
    rect(x, shade(color, 0.4), 3, 3, 10, 2);
  }
  outline(x, 0, 0, 16, 16, '#1a1420');
  return c;
}
