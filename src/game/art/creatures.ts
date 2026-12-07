import { cool, ell, line, litEll, mk, outlineSoft, poly, rect, warm, curvePoints, taperedCurve } from './draw';
import type { Ctx } from './draw';

export interface CreatureArt {
  w: number;
  h: number;
  frames: number;
  feetY: number; // linha dos pés dentro da moldura
  fps?: number; // velocidade da animação de movimento
  draw: (x: Ctx, ox: number, frame: number) => void;
}

const TOOTH = '#f4efe0';
const EYE = '#ffd23a';
const INK = '#1b1b22';
const TAU = Math.PI * 2;

/** Rampa [escuro, médio, claro, barriga] */
type Skin = [string, string, string, string];
const skinOf = (mid: string, belly: string): Skin => [cool(mid, 0.4), mid, warm(mid, 0.25), belly];

interface Theropod {
  skin: Skin;
  stripe?: string;
  feetY: number;
  hip: [number, number];
  body: [number, number, number, number]; // cx, cy, rx, ry (relativos ao início da moldura)
  thigh: number; leg: number; stride: number; lift: number; thick: number;
  tail: [number, number]; // ponta da cauda (x, y) quando parada
  tailThick: number;
  neck: [number, number]; // base do pescoço -> posição da cabeça
  head: (x: Ctx, ox: number, f: number, hx: number, hy: number) => void;
  arms?: { len: number; claws: boolean };
}

/** Bípede terópode genérico: ciclo de 4 quadros com pernas em fases opostas. */
function theropod(x: Ctx, ox: number, f: number, c: Theropod): void {
  const ph = (f / 4) * TAU;
  const bob = [0, -1, 0, -1][f];
  const sway = [0, 1, 0, -1][f];
  const [hx, hy0] = c.hip;
  const hy = hy0 + bob;
  const [S0, S1, S2, S3] = c.skin;

  const leg = (phase: number, far: boolean): void => {
    const swing = Math.sin(phase) * c.stride;
    const lift = Math.max(0, Math.cos(phase)) * c.lift;
    const fx = hx + swing;
    const fy = c.feetY - lift;
    const kx = hx + c.thigh * 0.35 + swing * 0.2;
    const ky = hy + c.thigh * 0.75;
    const ax = fx - 1;
    const ay = fy - 3;
    const main = far ? S0 : S1;
    line(x, far ? cool(S0, 0.2) : S0, ox + hx, hy + 1, ox + kx, ky + 1, c.thick + 1);
    line(x, main, ox + hx, hy, ox + kx, ky, c.thick);
    line(x, main, ox + kx, ky, ox + ax, ay, Math.max(2, c.thick - 1));
    if (!far) line(x, S2, ox + hx - 1, hy - 1, ox + kx - 1, ky - 1, 1);
    rect(x, main, ox + ax, ay, 2, 3);
    rect(x, far ? S0 : TOOTH, ox + fx - 2, fy, 5, 1);
    rect(x, far ? cool(S0, 0.3) : '#c9bd9c', ox + fx - 2, fy + 0, 1, 1);
  };
  leg(ph + Math.PI, true);

  // cauda (balança)
  const [tx, ty] = c.tail;
  const tp = curvePoints(ox + c.body[0] - c.body[2] + 2, c.body[1] + bob, ox + (tx + c.body[0]) / 2, c.body[1] + 3 + sway, ox + tx, ty + sway, 10);
  taperedCurve(x, S0, tp.map(([a, b]) => [a, b + 1]), c.tailThick + 1, 1);
  taperedCurve(x, S1, tp, c.tailThick, 1);
  line(x, S2, tp[1][0], tp[1][1] - 1, tp[5][0], tp[5][1] - 1, 1);
  if (c.stripe) for (let i = 2; i < 9; i += 2) rect(x, c.stripe, Math.round(tp[i][0]), Math.round(tp[i][1]) - 1, 1, 3);

  // corpo
  const [bx, by, brx, bry] = c.body;
  litEll(x, ox + bx, by + bob, brx, bry, [S0, S1, S2, warm(S2, 0.3)]);
  ell(x, S3, ox + bx + 1, by + bob + bry * 0.55, brx * 0.7, bry * 0.5);
  if (c.stripe) for (let i = 0; i < 5; i++) rect(x, c.stripe, ox + bx - brx * 0.6 + i * (brx * 0.32), by + bob - bry + 1 + (i % 2), 2, Math.round(bry * 0.9));

  leg(ph, false);

  // pescoço e cabeça
  const [nx, ny] = c.neck;
  const hxp = nx + [0, 0, 0, 0][f];
  const hyp = ny + bob;
  const nk = curvePoints(ox + bx + brx * 0.55, by + bob - bry * 0.2, ox + bx + brx * 0.9, by + bob - bry * 1.3, ox + hxp, hyp + 2, 8);
  taperedCurve(x, S0, nk.map(([a, b]) => [a, b + 1]), c.thick + 2, c.thick);
  taperedCurve(x, S1, nk, c.thick + 2, c.thick);
  line(x, S2, nk[1][0], nk[1][1] - 1, nk[5][0], nk[5][1] - 1, 1);
  c.head(x, ox, f, hxp, hyp);

  if (c.arms) {
    const ax = ox + bx + brx * 0.6;
    const ay = by + bob + 2;
    line(x, S0, ax, ay, ax + c.arms.len, ay + 3 + (f % 2), 2);
    if (c.arms.claws) { rect(x, TOOTH, ax + c.arms.len, ay + 3 + (f % 2), 2, 1); rect(x, TOOTH, ax + c.arms.len - 1, ay + 4 + (f % 2), 2, 1); }
  }
}

/** Compsognathus: pequeno bípede verde, listrado, de olhar sorrateiro. */
const compy: CreatureArt = {
  w: 32, h: 32, frames: 4, feetY: 29, fps: 9,
  draw(x, ox, f) {
    theropod(x, ox, f, {
      skin: skinOf('#7fb840', '#e4f0b0'), stripe: '#3f7a2a', feetY: 29, hip: [14, 21],
      body: [15, 20, 7, 4], thigh: 5, leg: 7, stride: 3, lift: 3, thick: 2,
      tail: [1, 21], tailThick: 3, neck: [26, 11],
      head: (g, o, ff, hx, hy) => {
        ell(g, '#8fc84a', o + hx, hy, 3, 2.4);
        poly(g, '#8fc84a', [[o + hx + 1, hy - 2], [o + hx + 5, hy], [o + hx + 4, hy + 2], [o + hx, hy + 2]]);
        rect(g, '#dcebb0', o + hx + 1, hy + 2, 4, 1);
        rect(g, EYE, o + hx - 1, hy - 2, 2, 2);
        rect(g, INK, o + hx, hy - 2, 1, 1);
        rect(g, TOOTH, o + hx + 3, hy + 2, 1, 1);
        rect(g, INK, o + hx + 5, hy, 1, 1);
        // crista de penas
        rect(g, '#d84a3a', o + hx - 2, hy - 3, 1, 2);
        rect(g, '#e8803a', o + hx - 3, hy - 2, 1, 2);
        rect(g, '#d84a3a', o + hx - 1, hy - 4, 1, 2);
      },
      arms: { len: 3, claws: false }
    });
    outlineSoft(x, ox, 0, 32, 32, '#12201a');
  }
};

/** Velociraptor: ágil, penugem laranja listrada, garra em foice. */
const raptor: CreatureArt = {
  w: 40, h: 32, frames: 4, feetY: 30, fps: 10,
  draw(x, ox, f) {
    theropod(x, ox, f, {
      skin: skinOf('#c0582f', '#f0cfa0'), stripe: '#5a2216', feetY: 30, hip: [17, 21],
      body: [19, 19, 9, 5], thigh: 6, leg: 8, stride: 4, lift: 3, thick: 3,
      tail: [1, 13], tailThick: 3, neck: [31, 9],
      head: (g, o, ff, hx, hy) => {
        ell(g, '#d06838', o + hx, hy, 4, 3);
        poly(g, '#d06838', [[o + hx + 1, hy - 3], [o + hx + 8, hy], [o + hx + 7, hy + 2], [o + hx, hy + 3]]);
        poly(g, '#f0cfa0', [[o + hx + 1, hy + 2], [o + hx + 7, hy + 2], [o + hx + 6, hy + 3], [o + hx + 1, hy + 3]]);
        rect(g, EYE, o + hx, hy - 2, 2, 2);
        rect(g, INK, o + hx + 1, hy - 2, 1, 2);
        rect(g, '#5a2216', o + hx - 1, hy - 3, 5, 1);
        for (let i = 0; i < 3; i++) rect(g, TOOTH, o + hx + 3 + i * 2, hy + 2, 1, 2);
        rect(g, INK, o + hx + 8, hy, 1, 1);
        // penas da nuca
        for (let i = 0; i < 3; i++) rect(g, '#7a2a18', o + hx - 4 - i, hy - 2 + i, 2, 1);
      },
      arms: { len: 5, claws: true }
    });
    // garra em foice no pé
    rect(x, '#f4efe0', ox + 20 + [3, 0, -3, 0][f], 28, 1, 2);
    // penas nos braços
    rect(x, '#e8803a', ox + 24, 20, 3, 1);
    rect(x, '#7a2a18', ox + 24, 21, 3, 1);
    outlineSoft(x, ox, 0, 40, 32, '#2a0f08');
  }
};

/** Tiranossauro: massivo, cicatrizes, bocarra com dentes e braços minúsculos. */
const trex: CreatureArt = {
  w: 56, h: 48, frames: 4, feetY: 46, fps: 6,
  draw(x, ox, f) {
    theropod(x, ox, f, {
      skin: skinOf('#6f8f3e', '#d8d6a0'), stripe: '#3d5a24', feetY: 46, hip: [24, 30],
      body: [27, 28, 15, 10], thigh: 9, leg: 13, stride: 5, lift: 4, thick: 5,
      tail: [1, 24], tailThick: 6, neck: [41, 13],
      head: (g, o, ff, hx, hy) => {
        const open = [1, 2, 1, 0][ff];
        poly(g, '#4d6a2c', [[o + hx - 4, hy - 4], [o + hx + 8, hy - 5], [o + hx + 12, hy], [o + hx + 12, hy + 2], [o + hx - 4, hy + 4]]);
        poly(g, '#7a9a48', [[o + hx - 4, hy - 4], [o + hx + 8, hy - 5], [o + hx + 12, hy - 1], [o + hx, hy - 1]]);
        // mandíbula
        poly(g, '#4d6a2c', [[o + hx - 2, hy + 2 + open], [o + hx + 12, hy + 2 + open], [o + hx + 10, hy + 5 + open], [o + hx - 2, hy + 5 + open]]);
        rect(g, '#7a1e1e', o + hx, hy + 2, 12, 1 + open);
        for (let i = 0; i < 6; i++) { rect(g, TOOTH, o + hx + 1 + i * 2, hy + 1, 1, 2); rect(g, TOOTH, o + hx + 2 + i * 2, hy + 2 + open, 1, 2); }
        rect(g, EYE, o + hx + 2, hy - 3, 3, 2);
        rect(g, INK, o + hx + 3, hy - 3, 1, 2);
        rect(g, '#2d4018', o + hx + 1, hy - 5, 5, 1);
        rect(g, INK, o + hx + 10, hy - 2, 1, 1);
        rect(g, '#c8d890', o + hx + 4, hy - 2, 1, 5);
        rect(g, '#a8c070', o + hx + 7, hy - 4, 1, 2);
      },
      arms: { len: 5, claws: true }
    });
    // placas/escamas no dorso e cicatriz
    for (let i = 0; i < 6; i++) rect(x, '#3d5a24', ox + 16 + i * 3, 19 + (i < 3 ? 2 - i : i - 3) + [0, -1, 0, -1][f], 2, 2);
    line(x, '#d8d6a0', ox + 28, 24, ox + 32, 30, 1);
    outlineSoft(x, ox, 0, 56, 48, '#18200c');
  }
};

/** Pteranodonte: asas batendo em 4 posições (membrana + osso do braço + dedos), crista longa e bico afiado. */
const ptero: CreatureArt = {
  w: 40, h: 32, frames: 4, feetY: 26, fps: 9,
  draw(x, ox, f) {
    const wy = [-14, -6, 8, 0][f]; // altura da ponta da asa em relação ao corpo
    const bob = [0, 1, 0, -1][f];
    const by = 16 + bob;
    const wing = (tipX: number, tipY: number, root: [number, number], back: [number, number], col: string, colL: string, boneC: string): void => {
      poly(x, col, [[root[0], root[1]], [tipX, tipY], [back[0], back[1]], [back[0] + 6, root[1] + 3]]);
      poly(x, colL, [[root[0], root[1]], [tipX, tipY], [(root[0] + tipX) / 2 + 1, (root[1] + tipY) / 2 + 4]]);
      line(x, boneC, root[0], root[1], tipX, tipY, 2);
      line(x, boneC, root[0] - 1, root[1] + 1, back[0], back[1], 1);
      line(x, boneC, root[0] - 3, root[1] + 2, (tipX + back[0]) / 2, (tipY + back[1]) / 2, 1);
    };
    // asa de longe (mais escura e menor)
    wing(ox + 14, by + wy * 0.55 - 3, [ox + 19, by - 2], [ox + 9, by + 4 + wy * 0.2], '#5a3428', '#7a4a3a', '#4a2a20');
    // cauda curta
    poly(x, '#9a6a52', [[ox + 11, by + 1], [ox + 4, by + 5], [ox + 11, by + 4]]);
    // corpo
    litEll(x, ox + 19, by + 1, 7, 4, ['#6a4236', '#8a5a4a', '#b07a62', '#d8a888']);
    ell(x, '#e8c8a8', ox + 20, by + 3, 4, 2);
    // asa de perto
    wing(ox + 9, by + wy, [ox + 22, by - 1], [ox + 7, by + 5 + wy * 0.25], '#8a5a4a', '#b07a62', '#6a3a2a');
    for (let i = 0; i < 3; i++) rect(x, '#5a2e22', ox + 9 + i * 3, by + 4 + Math.round(wy * 0.25) + (i % 2), 2, 1);
    // pescoço e cabeça com bico e crista
    line(x, '#8a5a4a', ox + 24, by - 1, ox + 29, by - 5, 3);
    ell(x, '#9a6a52', ox + 30, by - 6, 3, 2);
    poly(x, '#c8a070', [[ox + 31, by - 8], [ox + 39, by - 5], [ox + 31, by - 4]]);
    poly(x, '#e8c898', [[ox + 31, by - 7], [ox + 38, by - 5], [ox + 31, by - 5]]);
    poly(x, '#d84a3a', [[ox + 29, by - 8], [ox + 21, by - 13], [ox + 27, by - 5]]);
    poly(x, '#f07a5a', [[ox + 29, by - 8], [ox + 23, by - 12], [ox + 27, by - 7]]);
    rect(x, EYE, ox + 30, by - 7, 2, 2);
    rect(x, INK, ox + 31, by - 7, 1, 1);
    line(x, '#6a4236', ox + 17, by + 4, ox + 15, by + 8, 1);
    line(x, '#6a4236', ox + 20, by + 4, ox + 19, by + 8, 1);
    outlineSoft(x, ox, 0, 40, 32, '#1c0e0a');
  }
};

/** Quadrúpede: perna com ciclo (fase), usada pelo smilodon e pelo tricerátops. */
function qleg(x: Ctx, ox: number, hx: number, hy: number, footY: number, ph: number, stride: number, lift: number, thick: number, col: string, dark: string, hi: string): void {
  const sw = Math.sin(ph) * stride;
  const lf = Math.max(0, Math.cos(ph)) * lift;
  const fx = hx + sw;
  const fy = footY - lf;
  const kx = hx + sw * 0.5 + 1;
  const ky = (hy + fy) / 2;
  line(x, dark, ox + hx, hy + 1, ox + kx, ky + 1, thick + 1);
  line(x, col, ox + hx, hy, ox + kx, ky, thick + 1);
  line(x, col, ox + kx, ky, ox + fx, fy - 1, thick);
  line(x, hi, ox + hx - 1, hy, ox + kx - 1, ky, 1);
  rect(x, dark, ox + fx - 2, fy - 1, thick + 3, 2);
  rect(x, TOOTH, ox + fx + 1, fy, 1, 1);
}

/** Smilodon: felino musculoso, listras escuras e presas de sabre. */
const smilodon: CreatureArt = {
  w: 40, h: 32, frames: 4, feetY: 30, fps: 8,
  draw(x, ox, f) {
    const ph = (f / 4) * TAU;
    const bob = [0, -1, 0, -1][f];
    const S = skinOf('#c89a58', '#f0dcb0');
    const dk = '#5a3a1e';
    qleg(x, ox, 25, 21 + bob, 30, ph + Math.PI, 4, 3, 2, S[0], '#2a1a0c', S[0]);
    qleg(x, ox, 9, 21 + bob, 30, ph, 4, 3, 2, S[0], '#2a1a0c', S[0]);
    // cauda curta
    const tl = [0, 1, 0, -1][f];
    taperedCurve(x, S[1], curvePoints(ox + 8, 17 + bob, ox + 3, 18 + tl, ox + 3, 24 + tl, 6), 3, 2);
    rect(x, dk, ox + 2, 23 + tl, 2, 2);
    // tronco
    litEll(x, ox + 18, 18 + bob, 12, 6, [S[0], S[1], S[2], warm(S[2], 0.3)]);
    ell(x, S[3], ox + 18, 21 + bob, 8, 2);
    for (let i = 0; i < 6; i++) rect(x, dk, ox + 9 + i * 3, 13 + bob + (i % 2), 1, 5);
    qleg(x, ox, 26, 21 + bob, 30, ph, 4, 3, 3, S[1], '#2a1a0c', S[2]);
    qleg(x, ox, 10, 21 + bob, 30, ph + Math.PI, 4, 3, 3, S[1], '#2a1a0c', S[2]);
    // ombros e pescoço
    ell(x, S[1], ox + 26, 15 + bob, 5, 5);
    for (let i = 0; i < 3; i++) rect(x, dk, ox + 23 + i * 2, 11 + bob, 1, 4);
    // cabeça
    ell(x, S[1], ox + 31, 14 + bob, 5, 4);
    poly(x, S[1], [[ox + 32, 12 + bob], [ox + 38, 15 + bob], [ox + 37, 18 + bob], [ox + 30, 18 + bob]]);
    poly(x, S[3], [[ox + 31, 17 + bob], [ox + 37, 17 + bob], [ox + 36, 19 + bob], [ox + 31, 19 + bob]]);
    poly(x, S[1], [[ox + 29, 10 + bob], [ox + 31, 7 + bob], [ox + 33, 10 + bob]]);
    rect(x, '#e89a9a', ox + 30, 9 + bob, 1, 1);
    rect(x, EYE, ox + 33, 12 + bob, 2, 2);
    rect(x, INK, ox + 34, 12 + bob, 1, 2);
    rect(x, '#3a2a2a', ox + 38, 15 + bob, 2, 2);
    // presas de sabre
    poly(x, TOOTH, [[ox + 33, 18 + bob], [ox + 35, 18 + bob], [ox + 34, 25 + bob]]);
    rect(x, '#c9bd9c', ox + 35, 18 + bob, 1, 4);
    poly(x, TOOTH, [[ox + 36, 18 + bob], [ox + 37, 18 + bob], [ox + 37, 22 + bob]]);
    outlineSoft(x, ox, 0, 40, 32, '#1a0e06');
  }
};

/** Tricerátops: corpanzil blindado, gola decorada e três chifres. */
const trike: CreatureArt = {
  w: 48, h: 32, frames: 4, feetY: 30, fps: 6,
  draw(x, ox, f) {
    const ph = (f / 4) * TAU;
    const bob = [0, -1, 0, -1][f];
    const S = skinOf('#8a8f6a', '#d0cfa0');
    qleg(x, ox, 33, 20 + bob, 30, ph + Math.PI, 3, 2, 4, S[0], '#2a2c1a', S[0]);
    qleg(x, ox, 12, 20 + bob, 30, ph, 3, 2, 4, S[0], '#2a2c1a', S[0]);
    // cauda
    const tl = [0, 1, 0, -1][f];
    taperedCurve(x, S[1], curvePoints(ox + 10, 17 + bob, ox + 4, 18 + tl, ox + 2, 23 + tl, 6), 4, 2);
    // corpo
    litEll(x, ox + 22, 17 + bob, 15, 9, [S[0], S[1], S[2], warm(S[2], 0.3)]);
    ell(x, S[3], ox + 22, 22 + bob, 11, 3);
    for (let i = 0; i < 8; i++) { rect(x, '#5a6040', ox + 10 + i * 3, 11 + bob + (i % 3), 2, 2); rect(x, S[2], ox + 10 + i * 3, 11 + bob + (i % 3), 1, 1); }
    qleg(x, ox, 34, 21 + bob, 30, ph, 3, 2, 4, S[1], '#2a2c1a', S[2]);
    qleg(x, ox, 13, 21 + bob, 30, ph + Math.PI, 3, 2, 4, S[1], '#2a2c1a', S[2]);
    // gola
    poly(x, '#a84a3a', [[ox + 31, 12 + bob], [ox + 36, 3 + bob], [ox + 44, 6 + bob], [ox + 44, 18 + bob], [ox + 36, 22 + bob]]);
    poly(x, '#d86a50', [[ox + 33, 12 + bob], [ox + 36, 5 + bob], [ox + 42, 8 + bob], [ox + 36, 14 + bob]]);
    for (let i = 0; i < 6; i++) { const a = -0.5 + i * 0.5; rect(x, '#f0d890', ox + Math.round(37 + Math.cos(a) * 6), Math.round(13 + bob + Math.sin(a) * 6), 2, 2); }
    line(x, '#5a2a22', ox + 33, 12 + bob, ox + 37, 4 + bob, 1);
    // cabeça
    ell(x, S[1], ox + 39, 18 + bob, 6, 5);
    poly(x, S[1], [[ox + 40, 15 + bob], [ox + 47, 19 + bob], [ox + 46, 23 + bob], [ox + 38, 23 + bob]]);
    poly(x, '#d8c890', [[ox + 43, 21 + bob], [ox + 47, 21 + bob], [ox + 46, 24 + bob], [ox + 42, 24 + bob]]);
    rect(x, EYE, ox + 40, 16 + bob, 2, 2);
    rect(x, INK, ox + 41, 16 + bob, 1, 2);
    // chifres
    poly(x, TOOTH, [[ox + 37, 13 + bob], [ox + 39, 13 + bob], [ox + 46, 5 + bob]]);
    rect(x, '#c9bd9c', ox + 39, 12 + bob, 1, 2);
    poly(x, TOOTH, [[ox + 41, 14 + bob], [ox + 43, 14 + bob], [ox + 47, 9 + bob]]);
    poly(x, TOOTH, [[ox + 45, 18 + bob], [ox + 47, 19 + bob], [ox + 47, 14 + bob]]);
    outlineSoft(x, ox, 0, 48, 32, '#14160c');
  }
};

/** Dilofossauro: crista dupla, gola de pele aberta e veneno nas presas. */
const dilo: CreatureArt = {
  w: 40, h: 32, frames: 4, feetY: 30, fps: 9,
  draw(x, ox, f) {
    theropod(x, ox, f, {
      skin: skinOf('#5f9a46', '#dde8b0'), stripe: '#2a5a22', feetY: 30, hip: [17, 21],
      body: [19, 19, 9, 5], thigh: 6, leg: 8, stride: 4, lift: 3, thick: 3,
      tail: [1, 14], tailThick: 3, neck: [31, 9],
      head: (g, o, ff, hx, hy) => {
        // gola de pele (atrás da cabeça)
        const fl = [0, 1, 0, 1][ff];
        poly(g, '#d8782a', [[o + hx - 1, hy - 1], [o + hx - 7, hy - 7 - fl], [o + hx - 9, hy - 1], [o + hx - 7, hy + 5 + fl], [o + hx, hy + 3]]);
        poly(g, '#f0c040', [[o + hx - 2, hy - 1], [o + hx - 6, hy - 5 - fl], [o + hx - 7, hy], [o + hx - 2, hy + 2]]);
        ell(g, '#6fae50', o + hx, hy, 4, 3);
        poly(g, '#6fae50', [[o + hx + 1, hy - 3], [o + hx + 8, hy - 1], [o + hx + 7, hy + 2], [o + hx, hy + 3]]);
        // crista dupla
        poly(g, '#d83a2a', [[o + hx - 1, hy - 3], [o + hx + 1, hy - 8], [o + hx + 6, hy - 7], [o + hx + 7, hy - 2]]);
        rect(g, '#f08a6a', o + hx + 1, hy - 7, 5, 1);
        rect(g, EYE, o + hx, hy - 2, 2, 2);
        rect(g, INK, o + hx + 1, hy - 2, 1, 2);
        for (let i = 0; i < 3; i++) rect(g, TOOTH, o + hx + 3 + i * 2, hy + 2, 1, 2);
        rect(g, '#8fd65a', o + hx + 8, hy + 2, 1, 2 + ff % 2); // veneno pingando
        rect(g, INK, o + hx + 8, hy, 1, 1);
      },
      arms: { len: 5, claws: true }
    });
    outlineSoft(x, ox, 0, 40, 32, '#0f2210');
  }
};

/** Espinossauro: vela colorida nas costas e focinho de crocodilo. */
const spino: CreatureArt = {
  w: 64, h: 48, frames: 4, feetY: 46, fps: 6,
  draw(x, ox, f) {
    const bob = [0, -1, 0, -1][f];
    // vela (atrás do corpo)
    poly(x, '#a8381e', [[ox + 14, 24 + bob], [ox + 17, 7 + bob], [ox + 23, 2 + bob], [ox + 30, 4 + bob], [ox + 37, 2 + bob], [ox + 43, 9 + bob], [ox + 42, 24 + bob]]);
    poly(x, '#e0643a', [[ox + 17, 22 + bob], [ox + 19, 9 + bob], [ox + 24, 5 + bob], [ox + 30, 8 + bob], [ox + 36, 6 + bob], [ox + 40, 12 + bob], [ox + 39, 22 + bob]]);
    for (let i = 0; i < 6; i++) line(x, '#6a1a10', ox + 18 + i * 4, 24 + bob, ox + 20 + i * 3.4, 6 + bob + (i % 2) * 2, 1);
    for (let i = 0; i < 4; i++) rect(x, '#f0b060', ox + 20 + i * 5, 11 + bob + (i % 2) * 3, 2, 2);
    theropod(x, ox, f, {
      skin: skinOf('#4f8a86', '#d8e0b8'), stripe: '#27504e', feetY: 46, hip: [27, 31],
      body: [29, 30, 16, 10], thigh: 9, leg: 13, stride: 5, lift: 4, thick: 5,
      tail: [1, 26], tailThick: 6, neck: [48, 16],
      head: (g, o, ff, hx, hy) => {
        const open = [1, 2, 1, 0][ff];
        poly(g, '#3f7470', [[o + hx - 3, hy - 3], [o + hx + 14, hy - 1], [o + hx + 17, hy + 1], [o + hx + 17, hy + 2], [o + hx - 3, hy + 4]]);
        poly(g, '#6ca8a2', [[o + hx - 3, hy - 3], [o + hx + 14, hy - 1], [o + hx + 5, hy]]);
        poly(g, '#3f7470', [[o + hx - 1, hy + 3 + open], [o + hx + 16, hy + 3 + open], [o + hx + 14, hy + 5 + open], [o + hx - 1, hy + 6 + open]]);
        rect(g, '#7a1e1e', o + hx + 1, hy + 3, 14, 1 + open);
        for (let i = 0; i < 7; i++) { rect(g, TOOTH, o + hx + 2 + i * 2, hy + 2, 1, 2); rect(g, TOOTH, o + hx + 3 + i * 2, hy + 3 + open, 1, 2); }
        rect(g, EYE, o + hx, hy - 2, 3, 2);
        rect(g, INK, o + hx + 1, hy - 2, 1, 2);
        poly(g, '#c8483a', [[o + hx - 2, hy - 3], [o + hx, hy - 7], [o + hx + 4, hy - 3]]);
        rect(g, INK, o + hx + 15, hy, 1, 1);
      },
      arms: { len: 6, claws: true }
    });
    outlineSoft(x, ox, 0, 64, 48, '#0c1c1a');
  }
};

/** Anquilossauro: couraça de placas, espinhos laterais e a temida cauda de maça. */
const ankylo: CreatureArt = {
  w: 56, h: 32, frames: 4, feetY: 30, fps: 5,
  draw(x, ox, f) {
    const ph = (f / 4) * TAU;
    const bob = [0, -1, 0, -1][f];
    const S = skinOf('#8f7d5a', '#cdbb8a');
    qleg(x, ox, 38, 20 + bob, 30, ph + Math.PI, 3, 2, 4, S[0], '#2a2216', S[0]);
    qleg(x, ox, 16, 20 + bob, 30, ph, 3, 2, 4, S[0], '#2a2216', S[0]);
    // cauda com maça
    const tl = [0, 1, 0, -1][f];
    taperedCurve(x, S[1], curvePoints(ox + 12, 19 + bob, ox + 6, 20 + tl, ox + 4, 22 + tl, 6), 5, 3);
    litEll(x, ox + 5, 22 + tl, 6, 5, [S[0], '#a89868', '#cdbb8a', '#e8d8a8']);
    poly(x, TOOTH, [[ox + 1, 22 + tl], [ox - 2 < 0 ? 0 : ox - 2, 20 + tl], [ox + 1, 18 + tl]]);
    poly(x, TOOTH, [[ox + 9, 20 + tl], [ox + 11, 16 + tl], [ox + 11, 21 + tl]]);
    // couraça
    litEll(x, ox + 27, 18 + bob, 18, 10, [S[0], S[1], S[2], warm(S[2], 0.3)]);
    ell(x, S[3], ox + 28, 24 + bob, 13, 3);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 8; i++) {
        const px = ox + 12 + i * 4 + (row % 2) * 2;
        const py = 10 + bob + row * 4 + Math.abs(i - 3.5) * 0.6;
        rect(x, '#5e5036', px, py, 4, 3);
        rect(x, '#b8a678', px, py, 3, 1);
      }
    }
    // espinhos laterais
    for (let i = 0; i < 6; i++) poly(x, TOOTH, [[ox + 14 + i * 5, 15 + bob], [ox + 16 + i * 5, 15 + bob], [ox + 15 + i * 5, 11 + bob]]);
    qleg(x, ox, 40, 21 + bob, 30, ph, 3, 2, 4, S[1], '#2a2216', S[2]);
    qleg(x, ox, 17, 21 + bob, 30, ph + Math.PI, 3, 2, 4, S[1], '#2a2216', S[2]);
    // cabeça
    ell(x, S[1], ox + 46, 21 + bob, 6, 4);
    poly(x, S[1], [[ox + 47, 18 + bob], [ox + 54, 22 + bob], [ox + 53, 25 + bob], [ox + 45, 25 + bob]]);
    poly(x, '#a89868', [[ox + 43, 17 + bob], [ox + 46, 14 + bob], [ox + 49, 18 + bob]]);
    poly(x, TOOTH, [[ox + 42, 17 + bob], [ox + 41, 13 + bob], [ox + 45, 17 + bob]]);
    rect(x, EYE, ox + 47, 19 + bob, 2, 2);
    rect(x, INK, ox + 48, 19 + bob, 1, 2);
    rect(x, INK, ox + 53, 23 + bob, 1, 1);
    outlineSoft(x, ox, 0, 56, 32, '#1a1408');
  }
};

/** Gallimimus: pernalta e veloz, bico sem dentes e crista vermelha. */
const galli: CreatureArt = {
  w: 44, h: 32, frames: 4, feetY: 30, fps: 11,
  draw(x, ox, f) {
    theropod(x, ox, f, {
      skin: skinOf('#d0a864', '#f4e6c0'), stripe: '#8a6232', feetY: 30, hip: [19, 19],
      body: [20, 17, 8, 4], thigh: 6, leg: 11, stride: 6, lift: 5, thick: 2,
      tail: [2, 13], tailThick: 2, neck: [32, 6],
      head: (g, o, _ff, hx, hy) => {
        ell(g, '#d8b070', o + hx, hy, 3, 2);
        poly(g, '#e8c888', [[o + hx + 1, hy - 1], [o + hx + 6, hy], [o + hx + 1, hy + 2]]);
        rect(g, EYE, o + hx, hy - 1, 2, 1);
        rect(g, INK, o + hx + 1, hy - 1, 1, 1);
        rect(g, '#c0392b', o + hx - 2, hy - 3, 2, 2);
      },
      arms: { len: 4, claws: false }
    });
    outlineSoft(x, ox, 0, 44, 32, '#2a1a08');
  }
};

/** Carnotauro: predador de chifres sobre os olhos e braços minúsculos. */
const carno: CreatureArt = {
  w: 52, h: 40, frames: 4, feetY: 38, fps: 7,
  draw(x, ox, f) {
    theropod(x, ox, f, {
      skin: skinOf('#a8553a', '#e0b890'), stripe: '#5a2418', feetY: 38, hip: [22, 26],
      body: [24, 25, 12, 8], thigh: 8, leg: 10, stride: 5, lift: 4, thick: 4,
      tail: [2, 21], tailThick: 5, neck: [39, 14],
      head: (g, o, ff, hx, hy) => {
        const open = [0, 1, 1, 0][ff];
        ell(g, '#b8603f', o + hx, hy, 5, 4);
        poly(g, '#b8603f', [[o + hx + 1, hy - 3], [o + hx + 9, hy - 1], [o + hx + 9, hy + 2], [o + hx, hy + 3]]);
        poly(g, '#7a3a24', [[o + hx, hy + 3 + open], [o + hx + 9, hy + 2 + open], [o + hx + 7, hy + 5 + open], [o + hx, hy + 5 + open]]);
        for (let i = 0; i < 4; i++) rect(g, TOOTH, o + hx + 2 + i * 2, hy + 2, 1, 2);
        poly(g, TOOTH, [[o + hx - 1, hy - 3], [o + hx - 2, hy - 8], [o + hx + 2, hy - 3]]);
        poly(g, TOOTH, [[o + hx + 3, hy - 3], [o + hx + 3, hy - 8], [o + hx + 6, hy - 2]]);
        rect(g, EYE, o + hx + 1, hy - 2, 2, 2);
        rect(g, INK, o + hx + 2, hy - 2, 1, 2);
      },
      arms: { len: 3, claws: true }
    });
    outlineSoft(x, ox, 0, 52, 40, '#2a0e08');
  }
};

/** Parassaurolofo: crista oca em tubo, bico de pato e andar tranquilo. */
const para: CreatureArt = {
  w: 52, h: 40, frames: 4, feetY: 38, fps: 5,
  draw(x, ox, f) {
    const ph = (f / 4) * TAU;
    const bob = [0, -1, 0, -1][f];
    const S = skinOf('#6aa0b8', '#d8e8d0');
    qleg(x, ox, 33, 27 + bob, 38, ph + Math.PI, 4, 2, 5, S[0], '#14242c', S[0]);
    qleg(x, ox, 17, 27 + bob, 38, ph, 4, 2, 5, S[0], '#14242c', S[0]);
    const tl = [0, 1, 0, -1][f];
    taperedCurve(x, S[1], curvePoints(ox + 12, 24 + bob, ox + 6, 27 + tl, ox + 2, 31 + tl, 6), 6, 2);
    litEll(x, ox + 25, 24 + bob, 15, 8, [S[0], S[1], S[2], warm(S[2], 0.3)]);
    ell(x, S[3], ox + 26, 29 + bob, 11, 3);
    qleg(x, ox, 36, 28 + bob, 38, ph, 4, 2, 5, S[1], '#14242c', S[2]);
    qleg(x, ox, 20, 28 + bob, 38, ph + Math.PI, 4, 2, 5, S[1], '#14242c', S[2]);
    taperedCurve(x, S[1], curvePoints(ox + 37, 22 + bob, ox + 42, 15 + bob, ox + 44, 10 + bob, 6), 6, 4);
    litEll(x, ox + 45, 9 + bob, 5, 4, [S[0], S[1], S[2], warm(S[2], 0.3)]);
    poly(x, '#e0c06a', [[ox + 47, 8 + bob], [ox + 51, 10 + bob], [ox + 51, 13 + bob], [ox + 46, 13 + bob]]);
    taperedCurve(x, '#3f7a98', curvePoints(ox + 44, 5 + bob, ox + 38, -1 + bob, ox + 31, 3 + bob, 7), 3, 2);
    rect(x, '#9ad0e8', ox + 38, 1 + bob, 3, 1);
    rect(x, EYE, ox + 45, 8 + bob, 2, 2);
    rect(x, INK, ox + 46, 8 + bob, 1, 2);
    for (let i = 0; i < 5; i++) rect(x, '#2a5a74', ox + 14 + i * 4, 17 + bob + (i % 2), 3, 2);
    outlineSoft(x, ox, 0, 52, 40, '#0c1a22');
  }
};

/** Dimetrodonte: réptil de pernas abertas e grande vela dorsal. */
const dimetro: CreatureArt = {
  w: 48, h: 32, frames: 4, feetY: 30, fps: 5,
  draw(x, ox, f) {
    const ph = (f / 4) * TAU;
    const bob = [0, -1, 0, -1][f];
    const S = skinOf('#9a7a4a', '#d8c490');
    poly(x, '#a8381e', [[ox + 12, 18 + bob], [ox + 14, 6 + bob], [ox + 20, 2 + bob], [ox + 27, 4 + bob], [ox + 34, 2 + bob], [ox + 38, 8 + bob], [ox + 37, 18 + bob]]);
    poly(x, '#e0643a', [[ox + 15, 17 + bob], [ox + 17, 8 + bob], [ox + 22, 5 + bob], [ox + 28, 7 + bob], [ox + 34, 5 + bob], [ox + 36, 10 + bob], [ox + 35, 17 + bob]]);
    for (let i = 0; i < 6; i++) line(x, '#6a1a10', ox + 15 + i * 4, 18 + bob, ox + 17 + i * 3.4, 6 + bob + (i % 2) * 2, 1);
    qleg(x, ox, 34, 21 + bob, 30, ph + Math.PI, 3, 3, 4, S[0], '#241a0c', S[0]);
    qleg(x, ox, 16, 21 + bob, 30, ph, 3, 3, 4, S[0], '#241a0c', S[0]);
    const tl = [0, 1, 0, -1][f];
    taperedCurve(x, S[1], curvePoints(ox + 10, 21 + bob, ox + 4, 23 + tl, ox + 1, 27 + tl, 6), 5, 2);
    litEll(x, ox + 25, 21 + bob, 15, 6, [S[0], S[1], S[2], warm(S[2], 0.3)]);
    ell(x, S[3], ox + 26, 25 + bob, 11, 2);
    qleg(x, ox, 36, 22 + bob, 30, ph, 3, 3, 4, S[1], '#241a0c', S[2]);
    qleg(x, ox, 18, 22 + bob, 30, ph + Math.PI, 3, 3, 4, S[1], '#241a0c', S[2]);
    ell(x, S[1], ox + 41, 22 + bob, 5, 4);
    poly(x, S[1], [[ox + 42, 20 + bob], [ox + 47, 22 + bob], [ox + 46, 25 + bob], [ox + 41, 25 + bob]]);
    for (let i = 0; i < 3; i++) rect(x, TOOTH, ox + 42 + i * 2, 24 + bob, 1, 2);
    rect(x, EYE, ox + 41, 19 + bob, 2, 2);
    rect(x, INK, ox + 42, 19 + bob, 1, 2);
    outlineSoft(x, ox, 0, 48, 32, '#1a1008');
  }
};

/** Escorpião gigante: pinças à frente, cauda arqueada com ferrão. */
const scorpion: CreatureArt = {
  w: 40, h: 28, frames: 4, feetY: 26, fps: 9,
  draw(x, ox, f) {
    const sw = [0, 1, 0, -1][f];
    const col = '#7a4a8a';
    for (let i = 0; i < 4; i++) {
      const off = (i % 2 ? sw : -sw);
      line(x, '#3a2244', ox + 13 + i * 4, 18, ox + 10 + i * 4 + off, 25, 1);
      line(x, '#3a2244', ox + 13 + i * 4, 18, ox + 17 + i * 4 + off, 25, 1);
    }
    // cauda arqueada
    const tail: [number, number][] = [[10, 16], [7, 11], [8, 6], [12, 3], [17, 3], [21, 6]];
    tail.forEach((p, i) => ell(x, i % 2 ? '#8a5a9a' : col, ox + p[0], p[1] + (f % 2), 3, 3));
    poly(x, '#e8e0c0', [[ox + 21, 5 + (f % 2)], [ox + 25, 8], [ox + 22, 8 + (f % 2)]]);
    rect(x, '#8fd65a', ox + 24, 9 + (f % 2), 1, 2);
    litEll(x, ox + 18, 17, 10, 5, [col, '#8a5a9a', '#a878b8', '#c8a0d8']);
    for (let i = 0; i < 4; i++) rect(x, '#3a2244', ox + 12 + i * 3, 13, 1, 8);
    ell(x, '#8a5a9a', ox + 29, 17, 5, 4);
    rect(x, EYE, ox + 31, 15, 2, 2);
    rect(x, INK, ox + 32, 15, 1, 2);
    // pinças
    const pl = [0, 1, 0, 1][f];
    line(x, col, ox + 32, 19, ox + 36, 16 + pl, 2);
    poly(x, '#a878b8', [[ox + 35, 14 + pl], [ox + 39, 15 + pl], [ox + 37, 18 + pl], [ox + 35, 17 + pl]]);
    line(x, col, ox + 32, 21, ox + 36, 23 - pl, 2);
    poly(x, '#a878b8', [[ox + 35, 22 - pl], [ox + 39, 23 - pl], [ox + 37, 26 - pl], [ox + 35, 25 - pl]]);
    outlineSoft(x, ox, 0, 40, 28, '#1a0e22');
  }
};

export const CREATURE_ART: Record<string, CreatureArt> = { compy, raptor, ptero, smilodon, trike, trex, dilo, spino, ankylo, galli, para, dimetro, carno, scorpion };

/** Folha de sprites horizontal com todos os quadros da criatura. */
export function buildCreatureSheet(art: CreatureArt): HTMLCanvasElement {
  const { c, x } = mk(art.w * art.frames, art.h);
  for (let f = 0; f < art.frames; f++) art.draw(x, f * art.w, f);
  return c;
}
