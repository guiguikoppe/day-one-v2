import type { NpcLook } from '../data/types';
import { bayer, cool, ell, line, mk, outlineSoft, poly, rect, shade, warm } from './draw';
import type { Ctx } from './draw';
import { ITEMS } from '../data';

export const CHAR_W = 32;
export const CHAR_H = 40;
export type Dir = 'down' | 'up' | 'side';
export type Kind = 'idle' | 'walk' | 'attack';
export const DIRS: Dir[] = ['down', 'up', 'side'];
export const FRAMES: { kind: Kind; count: number }[] = [
  { kind: 'idle', count: 4 },
  { kind: 'walk', count: 6 },
  { kind: 'attack', count: 4 }
];
export const CHAR_COLS = 14;
/** frames por segundo de cada tipo de animação */
export const CHAR_FPS: Record<Kind, number> = { idle: 3, walk: 11, attack: 14 };

export const PLAYER_LOOK: NpcLook = {
  skin: '#e0a878', hair: '#3a2418', shirt: '#a8703c', pants: '#7a5230', style: 'short', paint: '#c0392b'
};

/** Itens visíveis no sprite (equipamento do jogador ou acessórios do NPC). */
export interface Outfit {
  weapon?: 'club' | 'axe' | 'spear' | 'staff' | 'dagger' | 'maul' | 'sling';
  /** tier da armadura: 1 couro, 2 ossos, 3 escamas, 4 manto de rex (0/undefined = nenhuma) */
  vest?: number;
  /** tier do elmo: 1 crânio, 2 chifres, 3 crânio de rex */
  helm?: number;
  /** tier do escudo: 1 madeira, 2 tricerátops */
  shield?: number;
  /** tier das botas: 1 couro, 2 raptor */
  boots?: number;
  amulet?: boolean;
  cloak?: string;
  beard?: boolean;
  bag?: boolean;
  bones?: boolean;
  antlers?: boolean;
}

export function outfitFromLook(look: NpcLook): Outfit {
  return { weapon: look.weapon, cloak: look.cloak, beard: look.beard, bag: look.bag, bones: look.bones, antlers: look.antlers };
}

export interface EquipSnapshot {
  weapon?: string | null;
  head?: string | null;
  body?: string | null;
  boots?: string | null;
  shield?: string | null;
  accessory?: string | null;
}

const tierOf = (id?: string | null): number => (id ? parseInt(ITEMS[id]?.visual ?? '0', 10) || 0 : 0);

/** Converte o equipamento do inventário em Outfit visual (o campo `visual` de cada item define a aparência). */
export function playerOutfit(eq: EquipSnapshot): Outfit {
  return {
    weapon: eq.weapon ? (ITEMS[eq.weapon]?.visual as Outfit['weapon']) : undefined,
    vest: tierOf(eq.body),
    helm: tierOf(eq.head),
    shield: tierOf(eq.shield),
    boots: tierOf(eq.boots),
    amulet: !!eq.accessory
  };
}
export function outfitKey(o: Outfit): string {
  return [o.weapon ?? '-', `v${o.vest ?? 0}`, `h${o.helm ?? 0}`, `s${o.shield ?? 0}`, `b${o.boots ?? 0}`, o.amulet ? 'a' : '-', o.cloak ?? '-', o.beard ? 'b' : '-', o.bag ? 'g' : '-', o.bones ? 'o' : '-', o.antlers ? 't' : '-'].join('');
}

const INK = '#150f1c';
const FUR = '#efe2c0';
const FUR_D = '#c9b98e';
const BONE = '#efe6cc';
const LEATHER = ['#2a1a10', '#4a2e1a', '#6a4528', '#8a5c36'];

interface Pal { sk: string[]; hair: string[]; shirt: string[]; pants: string[]; paint?: string }
function palette(look: NpcLook): Pal {
  const ramp = (c: string): string[] => [cool(c, 0.42), cool(c, 0.2), c, warm(c, 0.22)];
  return { sk: ramp(look.skin), hair: ramp(look.hair), shirt: ramp(look.shirt), pants: ramp(look.pants), paint: look.paint };
}

// ----------------------------------------------------------------------------- poses
interface Pose {
  bob: number;
  /** pé: [deslocamento horizontal, elevação] para o pé de perto (A) e de longe (B) */
  legA: [number, number];
  legB: [number, number];
  /** deslocamento da mão (x, y) do braço de perto (A) e de longe (B) */
  armA: [number, number];
  armB: [number, number];
  /** ataque: posição da mão e ângulo da arma (null = fora de ataque) */
  atk: { hx: number; hy: number; ang: number } | null;
}

function poseFor(kind: Kind, i: number, dir: Dir): Pose {
  const P: Pose = { bob: 0, legA: [0, 0], legB: [0, 0], armA: [0, 0], armB: [0, 0], atk: null };
  if (kind === 'idle') {
    P.bob = [0, 0, -1, 0][i];
    P.armA = [0, [0, 0, 1, 0][i]];
    P.armB = [0, [0, 0, 1, 0][i]];
  } else if (kind === 'walk') {
    const ph = (i / 6) * Math.PI * 2;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    P.bob = Math.abs(s) > 0.8 ? -1 : 0;
    if (dir === 'side') {
      P.legA = [Math.round(s * 4), Math.max(0, Math.round(c * 2))];
      P.legB = [Math.round(-s * 4), Math.max(0, Math.round(-c * 2))];
      P.armA = [Math.round(-s * 3), 0];
      P.armB = [Math.round(s * 3), 0];
    } else {
      P.legA = [0, Math.max(0, Math.round(s * 3))];
      P.legB = [0, Math.max(0, Math.round(-s * 3))];
      P.armA = [0, Math.round(-s * 2)];
      P.armB = [0, Math.round(s * 2)];
    }
  } else {
    const tbl: Record<Dir, { hx: number; hy: number; ang: number }[]> = {
      down: [{ hx: 22, hy: 12, ang: -1.9 }, { hx: 23, hy: 16, ang: -0.5 }, { hx: 20, hy: 25, ang: 1.15 }, { hx: 22, hy: 25, ang: 0.6 }],
      up: [{ hx: 10, hy: 23, ang: 1.1 }, { hx: 9, hy: 18, ang: -0.4 }, { hx: 11, hy: 9, ang: -1.35 }, { hx: 10, hy: 15, ang: -0.9 }],
      side: [{ hx: 14, hy: 12, ang: -2.4 }, { hx: 20, hy: 13, ang: -1.0 }, { hx: 25, hy: 22, ang: 0.15 }, { hx: 23, hy: 24, ang: 0.8 }]
    };
    P.atk = tbl[dir][i];
    P.bob = i === 2 ? 1 : 0;
    P.legA = dir === 'side' ? [i === 2 ? 3 : 0, 0] : [0, 0];
    P.legB = dir === 'side' ? [i === 2 ? -3 : 0, 0] : [0, 0];
  }
  return P;
}

// ----------------------------------------------------------------------------- armas
const WLEN: Record<NonNullable<Outfit['weapon']>, number> = { club: 13, axe: 14, spear: 24, staff: 26, dagger: 8, maul: 17, sling: 10 };

function drawWeapon(x: Ctx, kind: NonNullable<Outfit['weapon']>, hx: number, hy: number, ang: number): void {
  const L = WLEN[kind];
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const tx = hx + ca * L;
  const ty = hy + sa * L;
  const nx = -sa;
  const ny = ca;
  const back = 3;
  const bx = hx - ca * back;
  const by = hy - sa * back;
  if (kind === 'club') {
    line(x, '#4a2e1a', bx, by + 1, tx, ty + 1, 2);
    line(x, '#8a5c36', bx, by, tx, ty, 2);
    // cabeça grossa e nodosa
    const hx0 = hx + ca * (L - 5);
    const hy0 = hy + sa * (L - 5);
    line(x, '#4a2e1a', hx0, hy0 + 1, tx, ty + 1, 5);
    line(x, '#9a6a3c', hx0, hy0, tx, ty, 4);
    line(x, '#c48a52', hx0 - nx, hy0 - ny, tx - nx, ty - ny, 1);
    x.fillStyle = BONE;
    x.fillRect(Math.round(tx - nx * 2), Math.round(ty - ny * 2), 1, 1);
    x.fillRect(Math.round(tx + nx * 2), Math.round(ty + ny * 2), 1, 1);
  } else if (kind === 'axe') {
    line(x, '#4a2e1a', bx, by + 1, tx, ty + 1, 2);
    line(x, '#9a6a3c', bx, by, tx, ty, 2);
    const ax = hx + ca * (L - 3);
    const ay = hy + sa * (L - 3);
    poly(x, '#59606a', [[ax + nx * 5 + ca * 3, ay + ny * 5 + sa * 3], [tx + ca * 2, ty + sa * 2], [ax - nx * 4, ay - ny * 4], [ax - ca * 3, ay - sa * 3]]);
    poly(x, '#9aa2ac', [[ax + nx * 4 + ca * 2, ay + ny * 4 + sa * 2], [tx + ca, ty + sa], [ax + 1, ay + 1]]);
    line(x, '#c0392b', ax - ca * 1, ay - sa * 1 - 1, ax + ca * 1 + nx * 3, ay + sa * 1 + ny * 3, 1);
    line(x, '#e8e8f0', ax + nx * 5 + ca * 3, ay + ny * 5 + sa * 3, tx + ca * 2, ty + sa * 2, 1);
  } else if (kind === 'dagger') {
    line(x, '#3a2416', bx, by + 1, hx + ca * 3, hy + sa * 3 + 1, 2);
    line(x, BONE, bx, by, hx + ca * 3, hy + sa * 3, 2);
    poly(x, '#9aa2ac', [[tx + ca * 3, ty + sa * 3], [hx + ca * 3 + nx * 2, hy + sa * 3 + ny * 2], [hx + ca * 3 - nx * 2, hy + sa * 3 - ny * 2]]);
    poly(x, '#e8e8f0', [[tx + ca * 3, ty + sa * 3], [hx + ca * 3 + nx * 2, hy + sa * 3 + ny * 2], [hx + ca * 3, hy + sa * 3]]);
    line(x, '#c0392b', hx + ca * 3 + nx * 2, hy + sa * 3 + ny * 2, hx + ca * 3 - nx * 2, hy + sa * 3 - ny * 2, 1);
  } else if (kind === 'maul') {
    line(x, '#4a2e1a', bx, by + 1, tx, ty + 1, 3);
    line(x, '#8a5c36', bx, by, tx, ty, 2);
    const mx = hx + ca * (L - 4);
    const my = hy + sa * (L - 4);
    poly(x, '#59606a', [[mx + nx * 5 + ca * 5, my + ny * 5 + sa * 5], [mx - nx * 5 + ca * 5, my - ny * 5 + sa * 5], [mx - nx * 5 - ca * 4, my - ny * 5 - sa * 4], [mx + nx * 5 - ca * 4, my + ny * 5 - sa * 4]]);
    poly(x, '#9aa2ac', [[mx + nx * 4 + ca * 4, my + ny * 4 + sa * 4], [mx + ca * 4, my + sa * 4], [mx + nx * 4 - ca * 3, my + ny * 4 - sa * 3]]);
    line(x, '#c9a066', mx - ca * 5 + nx * 5, my - sa * 5 + ny * 5, mx - ca * 5 - nx * 5, my - sa * 5 - ny * 5, 1);
    x.fillStyle = BONE;
    x.fillRect(Math.round(mx + nx * 6), Math.round(my + ny * 6), 2, 2);
  } else if (kind === 'sling') {
    line(x, '#6a4528', bx, by, tx, ty, 1);
    line(x, '#8a5c36', hx, hy - 1, tx, ty - 3, 1);
    line(x, '#8a5c36', tx, ty - 3, tx + nx * 3, ty + ny * 3 - 1, 1);
    ell(x, '#8d939c', tx + ca, ty + sa - 1, 2, 2);
    rect(x, '#c0392b', Math.round(hx - ca), Math.round(hy - sa), 2, 2);
  } else if (kind === 'spear') {
    line(x, '#5a3a20', bx, by + 1, tx, ty + 1, 2);
    line(x, '#b08650', bx, by, tx, ty, 2);
    const px = tx + ca * 6;
    const py = ty + sa * 6;
    poly(x, '#c9bd9c', [[px, py], [tx + nx * 2.5, ty + ny * 2.5], [tx - nx * 2.5, ty - ny * 2.5]]);
    poly(x, BONE, [[px, py], [tx + nx * 2.5, ty + ny * 2.5], [tx - nx * 0.5, ty - ny * 0.5]]);
    line(x, '#c0392b', tx - ca * 3, ty - sa * 3, tx - ca * 5 + nx * 2, ty - sa * 5 + ny * 2, 1);
    line(x, '#e8a64c', tx - ca * 4, ty - sa * 4, tx - ca * 6 - nx * 2, ty - sa * 6 - ny * 2, 1);
  } else {
    line(x, '#3a2416', bx, by + 1, tx, ty + 1, 2);
    line(x, '#7a5230', bx, by, tx, ty, 2);
    ell(x, '#5a3a22', tx, ty, 2, 2);
    line(x, '#8a5c36', tx - 2, ty, tx + 2, ty - 2, 1);
    line(x, '#c0392b', tx - ca * 2, ty - sa * 2, tx - ca * 5 + nx * 2, ty - sa * 5 + ny * 2, 1);
    rect(x, BONE, Math.round(tx - ca * 4 - nx * 2), Math.round(ty - sa * 4 - ny * 2), 2, 2);
  }
}

// ----------------------------------------------------------------------------- partes do corpo
function drawLegs(x: Ctx, P: Pal, pose: Pose, dir: Dir, by: number, boots = 0): void {
  const shoe = '#5a3d22';
  const wrap = '#8a6a44';
  const leg = (lx: number, off: [number, number], far: boolean): void => {
    const top = 27 + by;
    const bottom = 36 - off[1];
    const col = far ? P.sk[0] : P.sk[1];
    const x0 = lx + off[0];
    rect(x, col, x0, top, 4, bottom - top);
    rect(x, far ? P.sk[0] : P.sk[2], x0, top, 1, bottom - top);
    rect(x, far ? '#3a2616' : wrap, x0 - 1, bottom - 4, 5, 2);
    rect(x, far ? '#2a1c10' : shoe, x0 - (dir === 'side' ? 0 : 1), bottom - 2, dir === 'side' ? 6 : 5, 3);
    rect(x, far ? '#3a2616' : '#7a5a36', x0 - (dir === 'side' ? 0 : 1), bottom - 2, dir === 'side' ? 6 : 5, 1);
    if (boots > 0) {
      const bc = boots === 1 ? '#6a4528' : '#c0582f';
      const bh = boots === 1 ? '#8a5c36' : '#e8803a';
      const bw = dir === 'side' ? 6 : 5;
      rect(x, far ? shade(bc, -0.3) : bc, x0 - 1, bottom - 7, bw, 7);
      rect(x, far ? shade(bh, -0.3) : bh, x0 - 1, bottom - 7, 1, 7);
      rect(x, FUR, x0 - 1, bottom - 8, bw, 1);
      if (boots === 2) { rect(x, '#f4efe0', x0 + bw - 2, bottom - 1, 2, 1); rect(x, '#7a2a18', x0 - 1, bottom - 4, bw, 1); }
    }
  };
  if (dir === 'side') {
    leg(14, pose.legB, true);
    leg(14, pose.legA, false);
  } else {
    leg(12, pose.legB, false);
    leg(17, pose.legA, false);
  }
}

function drawSkirt(x: Ctx, P: Pal, by: number, w: number, cx: number): void {
  const top = 24 + by;
  for (let yy = 0; yy < 6; yy++) {
    const half = w / 2 + (yy > 3 ? 1 : 0);
    rect(x, P.pants[2], cx - half, top + yy, half * 2, 1);
    rect(x, P.pants[3], cx - half, top + yy, 2, 1);
    rect(x, P.pants[0], cx + half - 3, top + yy, 3, 1);
  }
  for (let k = -w / 2; k < w / 2; k += 2) {
    rect(x, P.pants[1], cx + k, top + 6 - (k % 4 === 0 ? 0 : 1), 2, 1 + (k % 4 === 0 ? 1 : 0));
    rect(x, P.pants[0], cx + k, top + 7 - (k % 4 === 0 ? 0 : 1), 1, 1);
  }
}

function drawTorso(x: Ctx, P: Pal, o: Outfit, dir: Dir, by: number, cx: number): void {
  const top = 16 + by;
  const w = dir === 'side' ? 9 : 12;
  const x0 = cx - w / 2;
  for (let yy = 0; yy < 10; yy++) {
    const taper = yy > 6 ? 1 : 0;
    rect(x, P.shirt[2], x0 + taper, top + yy, w - taper * 2, 1);
    rect(x, P.shirt[3], x0 + taper, top + yy, 3, 1);
    rect(x, P.shirt[0], x0 + w - taper - 3, top + yy, 3, 1);
    if (bayer(yy, yy * 3) > 0.6) rect(x, P.shirt[1], x0 + 3 + (yy % 3), top + yy, 2, 1);
  }
  // cinto de couro com fivela de osso
  rect(x, LEATHER[1], x0, top + 8, w, 2);
  rect(x, LEATHER[3], x0, top + 8, w, 1);
  if (dir === 'down') rect(x, BONE, cx - 1, top + 8, 2, 2);
  // gola de pelo
  for (let k = 0; k < w; k++) {
    rect(x, k % 2 ? FUR_D : FUR, x0 + k, top - 1 + (k % 3 === 0 ? 1 : 0), 1, 2 + (k % 2));
  }
  if (o.vest) {
    const t = o.vest;
    const vx = dir === 'side' ? x0 + 1 : x0;
    const vw = w - (dir === 'side' ? 2 : 0);
    const base = t === 1 ? '#5a3822' : t === 2 ? '#6a5236' : t === 3 ? '#3f6a3a' : '#4a2e1c';
    const hi = t === 1 ? '#7a4c32' : t === 2 ? '#8a6e48' : t === 3 ? '#5f9a52' : '#6a4026';
    rect(x, base, vx, top + 1, vw, 8);
    rect(x, hi, vx, top + 1, 2, 8);
    rect(x, '#2a1a12', vx + vw - 3, top + 1, 2, 8);
    if (t === 1 && dir === 'down') for (let k = 0; k < 4; k++) rect(x, '#d8c8a0', cx, top + 2 + k * 2, 1, 1);
    if (t === 2) for (let k = 0; k < 4; k++) { rect(x, BONE, vx + 1, top + 2 + k * 2, vw - 2, 1); rect(x, '#c9bd9c', vx + 1, top + 3 + k * 2, vw - 2, 1); }
    if (t === 3) for (let k = 0; k < 4; k++) for (let j = 0; j < Math.floor(vw / 3); j++) { rect(x, '#8fd08a', vx + 1 + j * 3 + (k % 2), top + 2 + k * 2, 2, 1); rect(x, '#2a4a28', vx + 1 + j * 3 + (k % 2), top + 3 + k * 2, 2, 1); }
    if (t === 4) {
      for (let k = 0; k < 3; k++) rect(x, '#c8483a', vx + 1, top + 2 + k * 3, vw - 2, 1);
      poly(x, BONE, [[x0 - 1, top + 1], [x0 - 4, top - 3], [x0 + 2, top]]);
      poly(x, BONE, [[x0 + w + 1, top + 1], [x0 + w + 4, top - 3], [x0 + w - 2, top]]);
    }
    rect(x, FUR, x0 - 1, top, 3, 2);
    rect(x, FUR, x0 + w - 2, top, 3, 2);
  }
  if (o.bones && !o.vest) {
    // ombreiras de osso
    rect(x, BONE, x0 - 1, top, 3, 2);
    rect(x, '#c9bd9c', x0 - 1, top + 1, 3, 1);
    if (dir !== 'side') { rect(x, BONE, x0 + w - 2, top, 3, 2); rect(x, '#c9bd9c', x0 + w - 2, top + 1, 3, 1); }
  }
  if (o.amulet && dir !== 'up') {
    const ax = dir === 'side' ? cx + 1 : cx;
    line(x, '#3a2418', ax - 3, top, ax, top + 5, 1);
    if (dir === 'down') line(x, '#3a2418', ax + 3, top, ax, top + 5, 1);
    poly(x, '#f4efe0', [[ax - 1, top + 5], [ax + 1, top + 5], [ax, top + 9]]);
    rect(x, '#b8a888', ax, top + 6, 1, 2);
  }
  if (o.bag && dir !== 'up') {
    line(x, LEATHER[1], x0, top + 1, x0 + w, top + 9, 1);
    rect(x, LEATHER[2], x0 + w - 4, top + 7, 5, 5);
    rect(x, LEATHER[3], x0 + w - 4, top + 7, 5, 1);
    rect(x, LEATHER[0], x0 + w - 4, top + 11, 5, 1);
    rect(x, BONE, x0 + w - 2, top + 9, 1, 1);
  }
}

function drawArm(x: Ctx, P: Pal, sx: number, sy: number, hx: number, hy: number, far: boolean): void {
  const c = far ? P.sk[0] : P.sk[1];
  line(x, c, sx, sy, hx, hy, 3);
  line(x, far ? P.sk[0] : P.sk[2], sx, sy - 1, hx, hy - 1, 1);
  rect(x, LEATHER[2], hx - 1, hy - 2, 3, 1);
  ell(x, far ? P.sk[0] : P.sk[1], hx, hy + 1, 1.6, 1.6);
}

function drawHead(x: Ctx, P: Pal, look: NpcLook, o: Outfit, dir: Dir, by: number, cx: number): void {
  const hy = 4 + by;
  const st = look.style;
  const hair = P.hair;
  const hoodC = [cool(look.shirt, 0.5), cool(look.shirt, 0.25), look.shirt, warm(look.shirt, 0.2)];
  const side = dir === 'side';
  // cabeça (pele)
  rect(x, P.sk[1], cx - 5, hy + 2, 10, 9);
  rect(x, P.sk[1], cx - 4, hy + 1, 8, 1);
  rect(x, P.sk[1], cx - 4, hy + 11, 8, 1);
  rect(x, P.sk[2], cx - 5, hy + 3, 2, 4);
  rect(x, P.sk[0], cx + 3, hy + 4, 2, 7);
  rect(x, P.sk[0], cx - 3, hy + 11, 7, 1);

  if (dir === 'down') {
    rect(x, '#ffffff', cx - 3, hy + 6, 2, 2);
    rect(x, '#ffffff', cx + 1, hy + 6, 2, 2);
    rect(x, INK, cx - 3, hy + 6, 1, 2);
    rect(x, INK, cx + 1, hy + 6, 1, 2);
    rect(x, hair[0], cx - 4, hy + 5, 3, 1);
    rect(x, hair[0], cx + 1, hy + 5, 3, 1);
    rect(x, P.sk[0], cx, hy + 8, 1, 1);
    rect(x, '#8a3a30', cx - 1, hy + 10, 3, 1);
    if (look.paint) {
      rect(x, look.paint, cx - 5, hy + 8, 3, 1);
      rect(x, look.paint, cx + 2, hy + 8, 3, 1);
      rect(x, look.paint, cx - 4, hy + 9, 1, 1);
    }
  } else if (side) {
    rect(x, '#ffffff', cx + 1, hy + 6, 2, 2);
    rect(x, INK, cx + 2, hy + 6, 1, 2);
    rect(x, hair[0], cx, hy + 5, 3, 1);
    rect(x, P.sk[1], cx + 5, hy + 7, 1, 2);
    rect(x, P.sk[0], cx + 5, hy + 8, 1, 1);
    rect(x, '#8a3a30', cx + 3, hy + 10, 2, 1);
    rect(x, P.sk[0], cx - 2, hy + 6, 2, 3);
    if (look.paint) { rect(x, look.paint, cx + 1, hy + 8, 4, 1); rect(x, look.paint, cx + 3, hy + 9, 1, 1); }
  }

  // cabelo / chapéu
  if (st === 'short' || st === 'long') {
    if (dir === 'down') {
      rect(x, hair[2], cx - 5, hy, 10, 4);
      rect(x, hair[3], cx - 4, hy, 5, 2);
      rect(x, hair[1], cx + 2, hy + 1, 3, 3);
      rect(x, hair[2], cx - 6, hy + 2, 2, st === 'long' ? 14 : 6);
      rect(x, hair[1], cx + 4, hy + 2, 2, st === 'long' ? 14 : 6);
      for (let k = 0; k < 4; k++) rect(x, hair[1], cx - 4 + k * 2 + (k % 2), hy + 3, 1, 1 + (k % 2));
    } else if (dir === 'up') {
      rect(x, hair[2], cx - 6, hy, 12, 11);
      rect(x, hair[3], cx - 5, hy, 5, 3);
      rect(x, hair[1], cx + 2, hy + 3, 4, 8);
      if (st === 'long') { rect(x, hair[2], cx - 6, hy + 11, 12, 7); rect(x, hair[1], cx + 2, hy + 11, 4, 7); rect(x, hair[3], cx - 5, hy + 11, 2, 6); }
    } else {
      rect(x, hair[2], cx - 6, hy, 10, 5);
      rect(x, hair[3], cx - 4, hy, 5, 2);
      rect(x, hair[2], cx - 6, hy + 3, 4, st === 'long' ? 15 : 7);
      rect(x, hair[1], cx - 6, hy + 6, 2, st === 'long' ? 12 : 4);
      rect(x, hair[1], cx + 1, hy + 2, 3, 2);
    }
  } else if (st === 'bald') {
    rect(x, P.sk[2], cx - 3, hy + 1, 4, 1);
    if (dir === 'up') { rect(x, P.sk[1], cx - 5, hy + 1, 10, 6); rect(x, hair[1], cx - 5, hy + 8, 10, 2); }
    else { rect(x, hair[1], cx - 6, hy + 5, 2, 3); rect(x, hair[1], cx + 4, hy + 5, 2, 3); }
  } else if (st === 'hood') {
    rect(x, hoodC[2], cx - 6, hy - 1, 12, 5);
    rect(x, hoodC[3], cx - 5, hy - 1, 5, 2);
    if (dir === 'up') { rect(x, hoodC[2], cx - 6, hy - 1, 12, 14); rect(x, hoodC[0], cx + 2, hy + 3, 4, 10); rect(x, hoodC[3], cx - 5, hy, 4, 3); }
    else {
      rect(x, hoodC[1], cx - 6, hy + 3, 2, 9);
      rect(x, hoodC[0], cx + 4, hy + 3, 2, 9);
      rect(x, hoodC[0], cx - 4, hy + 3, 8, 1);
    }
  } else if (st === 'cap') {
    rect(x, FUR, cx - 6, hy - 1, 12, 4);
    rect(x, '#ffffff', cx - 5, hy - 1, 4, 1);
    rect(x, FUR_D, cx + 2, hy + 1, 4, 2);
    rect(x, '#8a6a4a', cx - 6, hy + 3, 12, 1);
    rect(x, '#6a3a1a', cx + 4, hy + 3, 3, 5);
    if (dir === 'up') { rect(x, FUR, cx - 6, hy - 1, 12, 9); rect(x, FUR_D, cx + 2, hy + 3, 4, 5); }
  }

  if (o.beard && dir !== 'up') {
    const bc = look.hair;
    const bx = dir === 'side' ? cx + 1 : cx - 4;
    const bw = dir === 'side' ? 5 : 8;
    rect(x, bc, bx, hy + 9, bw, 4);
    rect(x, warm(bc, 0.2), bx, hy + 9, 2, 3);
    rect(x, cool(bc, 0.3), bx + bw - 2, hy + 10, 2, 3);
    rect(x, cool(bc, 0.3), bx + 1, hy + 13, bw - 2, 1);
  }
  if (o.helm) {
    const t = o.helm;
    // crânio apoiado no alto da cabeça (o rosto continua visível)
    const top = dir === 'up' ? hy - 1 : hy - 2;
    const skullCol = t === 3 ? '#d8cfb0' : BONE;
    rect(x, skullCol, cx - 6, top, 12, dir === 'up' ? 7 : 4);
    rect(x, '#c9bd9c', cx + 2, top + 1, 4, dir === 'up' ? 6 : 3);
    rect(x, '#fff8e6', cx - 5, top, 4, 1);
    if (dir !== 'up') {
      rect(x, INK, cx - 4, top + 1, 2, 2);
      rect(x, INK, cx + 1, top + 1, 2, 2);
      if (t === 3) { rect(x, '#ff8a2a', cx - 4, top + 1, 1, 1); rect(x, '#ff8a2a', cx + 1, top + 1, 1, 1); }
      rect(x, '#9a8e72', cx - 6, top + 4, 12, 1);
      for (let k = 0; k < (t === 3 ? 6 : 4); k++) rect(x, BONE, cx - 5 + k * (t === 3 ? 2 : 3), top + 5, 2, t === 3 ? 2 : 1);
    }
    if (t === 2) {
      for (const sgn of [-1, 1]) {
        poly(x, BONE, [[cx + sgn * 5, top + 1], [cx + sgn * 10, top - 7], [cx + sgn * 7, top + 2]]);
        poly(x, '#c9bd9c', [[cx + sgn * 6, top + 1], [cx + sgn * 10, top - 7], [cx + sgn * 8, top + 2]]);
      }
    } else if (t === 3) {
      for (const sgn of [-1, 1]) poly(x, '#a8381e', [[cx + sgn * 5, top], [cx + sgn * 9, top - 5], [cx + sgn * 6, top + 3]]);
      rect(x, '#c0392b', cx - 1, top - 4, 2, 5);
    } else {
      rect(x, '#c0392b', cx - 1, top - 3, 2, 4);
      rect(x, '#e86a50', cx - 1, top - 3, 1, 3);
    }
  }
  if (o.antlers) {
    const a = '#a08a60';
    for (const s of [-1, 1]) {
      line(x, a, cx + s * 4, hy, cx + s * 7, hy - 6, 2);
      line(x, BONE, cx + s * 4, hy - 1, cx + s * 7, hy - 7, 1);
      line(x, a, cx + s * 6, hy - 3, cx + s * 9, hy - 4, 1);
    }
  }
}

function drawShield(x: Ctx, tier: number, sx: number, sy: number, small = false): void {
  const rx = small ? 4 : 5;
  const ry = small ? 5 : 6;
  if (tier >= 2) {
    ell(x, '#6a3a2a', sx, sy, rx + 1, ry + 1);
    ell(x, '#c98a62', sx, sy, rx, ry);
    for (let k = 0; k < 6; k++) {
      const a = -1.2 + k * 0.5;
      rect(x, '#f0d890', Math.round(sx + Math.cos(a) * (rx - 1)), Math.round(sy + Math.sin(a) * (ry - 1)), 2, 2);
    }
    poly(x, BONE, [[sx - 1, sy - ry], [sx + 1, sy - ry], [sx, sy - ry - 4]]);
    rect(x, '#e8c89a', sx - 1, sy - 1, 3, 3);
  } else {
    ell(x, '#3a2416', sx, sy, rx + 1, ry + 1);
    ell(x, '#8a5c36', sx, sy, rx, ry);
    ell(x, '#a8723a', sx - 1, sy - 1, rx - 2, ry - 2);
    rect(x, '#c0392b', sx - 1, sy - ry + 1, 2, ry * 2 - 2);
    rect(x, BONE, sx - 1, sy - 1, 2, 2);
  }
}

function drawCloak(x: Ctx, o: Outfit, dir: Dir, by: number, cx: number): void {
  if (!o.cloak) return;
  const c = [cool(o.cloak, 0.45), cool(o.cloak, 0.2), o.cloak, warm(o.cloak, 0.2)];
  if (dir === 'up') {
    for (let yy = 0; yy < 19; yy++) {
      const w = 12 + Math.floor(yy / 4);
      rect(x, c[2], cx - w / 2, 15 + by + yy, w, 1);
      rect(x, c[3], cx - w / 2, 15 + by + yy, 3, 1);
      rect(x, c[0], cx + w / 2 - 3, 15 + by + yy, 3, 1);
    }
    for (let k = -7; k < 7; k += 2) rect(x, c[1], cx + k, 33 + by, 2, 1 + (k % 4 === 0 ? 1 : 0));
  } else if (dir === 'down') {
    rect(x, c[2], cx - 8, 16 + by, 3, 14);
    rect(x, c[0], cx + 5, 16 + by, 3, 14);
    rect(x, c[3], cx - 8, 16 + by, 1, 14);
    rect(x, c[1], cx - 7, 30 + by, 2, 2);
  } else {
    for (let yy = 0; yy < 18; yy++) { rect(x, c[1], cx - 6 - Math.floor(yy / 6), 16 + by + yy, 4, 1); }
    rect(x, c[3], cx - 6, 16 + by, 1, 14);
  }
}

// ----------------------------------------------------------------------------- quadro
function drawFrame(x: Ctx, ox: number, oy: number, look: NpcLook, o: Outfit, dir: Dir, kind: Kind, i: number): void {
  const { c: layer, x: g } = mk(CHAR_W, CHAR_H);
  const P = palette(look);
  const pose = poseFor(kind, i, dir);
  const by = pose.bob;
  const cx = 16;
  const wp = o.weapon;
  const atk = pose.atk;
  const holdAng = dir === 'side' ? -1.0 : dir === 'down' ? -1.35 : -1.45;

  drawCloak(g, o, dir, by, cx);

  if (dir === 'down') {
    drawLegs(g, P, pose, dir, by, o.boots ?? 0);
    drawSkirt(g, P, by, 12, cx);
    drawTorso(g, P, o, dir, by, cx);
    // braço esquerdo (da tela) = livre
    drawArm(g, P, cx - 6, 18 + by, cx - 8 + pose.armB[0], 26 + by + pose.armB[1], false);
    if (o.shield) drawShield(g, o.shield, cx - 9 + pose.armB[0], 25 + by + pose.armB[1]);
    // braço da arma (direita da tela)
    const hand = atk ? { x: atk.hx, y: atk.hy + by } : { x: cx + 8 + pose.armA[0], y: 26 + by + pose.armA[1] };
    if (wp && (atk || kind !== 'attack')) {
      if (atk && atk.ang > -0.8) {
        drawHead(g, P, look, o, dir, by, cx);
        drawArm(g, P, cx + 6, 18 + by, hand.x, hand.y, false);
        drawWeapon(g, wp, hand.x, hand.y, atk.ang);
      } else {
        drawWeapon(g, wp, hand.x, hand.y, atk ? atk.ang : holdAng);
        drawArm(g, P, cx + 6, 18 + by, hand.x, hand.y, false);
        drawHead(g, P, look, o, dir, by, cx);
      }
    } else {
      drawArm(g, P, cx + 6, 18 + by, hand.x, hand.y, false);
      drawHead(g, P, look, o, dir, by, cx);
    }
  } else if (dir === 'up') {
    const hand = atk ? { x: atk.hx, y: atk.hy + by } : { x: cx - 8 + pose.armA[0], y: 26 + by + pose.armA[1] };
    if (wp) drawWeapon(g, wp, hand.x, hand.y, atk ? atk.ang : holdAng);
    drawLegs(g, P, pose, dir, by, o.boots ?? 0);
    drawSkirt(g, P, by, 12, cx);
    drawTorso(g, P, o, dir, by, cx);
    if (o.shield) drawShield(g, o.shield, cx, 23 + by, true);
    drawArm(g, P, cx + 6, 18 + by, cx + 8 + pose.armB[0], 26 + by + pose.armB[1], false);
    drawArm(g, P, cx - 6, 18 + by, hand.x, hand.y, false);
    drawHead(g, P, look, o, dir, by, cx);
  } else {
    // de lado (olhando para a direita): braço de longe, pernas, tronco, cabeça, braço de perto + arma
    drawArm(g, P, cx, 18 + by, cx + 1 + pose.armB[0], 26 + by, true);
    if (o.shield) drawShield(g, o.shield, cx - 3, 25 + by);
    drawLegs(g, P, pose, dir, by, o.boots ?? 0);
    drawSkirt(g, P, by, 9, cx);
    drawTorso(g, P, o, dir, by, cx);
    drawHead(g, P, look, o, dir, by, cx);
    const hand = atk ? { x: atk.hx, y: atk.hy + by } : { x: cx + 4 + pose.armA[0], y: 25 + by };
    drawArm(g, P, cx, 18 + by, hand.x, hand.y, false);
    if (wp) drawWeapon(g, wp, hand.x, hand.y, atk ? atk.ang : holdAng);
  }
  outlineSoft(g, 0, 0, CHAR_W, CHAR_H, INK, 0.72);
  x.drawImage(layer, ox, oy);
}

/** Gera a folha de sprites: 14 colunas (idle 4, walk 6, attack 4) x 3 linhas (baixo, cima, lado). */
export function buildCharacterSheet(look: NpcLook, outfit: Outfit = outfitFromLook(look)): { canvas: HTMLCanvasElement; frames: { name: string; x: number; y: number }[] } {
  const { c, x } = mk(CHAR_W * CHAR_COLS, CHAR_H * DIRS.length);
  const frames: { name: string; x: number; y: number }[] = [];
  DIRS.forEach((dir, row) => {
    let col = 0;
    for (const f of FRAMES) {
      for (let i = 0; i < f.count; i++) {
        drawFrame(x, col * CHAR_W, row * CHAR_H, look, outfit, dir, f.kind, i);
        frames.push({ name: `${f.kind}_${dir}_${i}`, x: col * CHAR_W, y: row * CHAR_H });
        col++;
      }
    }
  });
  return { canvas: c, frames };
}
