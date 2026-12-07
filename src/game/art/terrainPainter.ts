import { TERRAIN as T, TILE } from '../utils/constants';
import { hash2 } from '../utils/helpers';
import { paintDecals } from './decals';
import { bayer, fbm2, hexToRgb, rect, rgba, vnoise } from './draw';
import type { Ctx } from './draw';
import { BASE_AMP, BASE_RAMP, CLIFF_KIND, PAL, TERRAIN_RANK } from './tiles';

/** Tudo que o pintor precisa saber do mundo (independe do Phaser; as prévias no Node usam o mesmo código). */
export interface PaintEnv {
  terrain: (tx: number, ty: number) => number;
  seed: number;
  /** tiles[terreno][variação]: camada de detalhes (transparente) ou tile opaco (penhasco/ponte). */
  tiles: HTMLCanvasElement[][];
  /** quadro B da água. */
  water: HTMLCanvasElement[][];
  chunkSize: number;
}
/** base = chão estático; waterA/waterB = camadas translúcidas da água animada (alternam por crossfade). */
export type PaintMode = 'base' | 'waterA' | 'waterB';

const isWater = (t: number): boolean => t === T.DEEP || t === T.SHALLOW;
const isLand = (t: number): boolean => !isWater(t) && t !== T.BRIDGE;
const hasBase = (t: number): boolean => BASE_RAMP[t] !== undefined;

/** Cor da base contínua do terreno `t` no pixel de mundo (wx, wy): blocos de 2px, ruído multiescala + dithering. */
function baseAt(seed: number, t: number, wx: number, wy: number): string {
  const ramp = BASE_RAMP[t];
  const bx = wx >> 1;
  const by = wy >> 1;
  const n = fbm2((bx * 2) / 54, (by * 2) / 54, seed + t * 11, 3);
  const f = 0.5 + (n - 0.5) * BASE_AMP[t] + (bayer(bx, by) - 0.5) * 0.08;
  return ramp[f < 0 ? 0 : Math.min(ramp.length - 1, Math.floor(f * ramp.length))];
}

/** Pinta um retângulo da base contínua (coordenadas de mundo wx/wy, destino dx/dy no canvas). */
function fillBase(ctx: Ctx, seed: number, t: number, wx0: number, wy0: number, w: number, h: number, dx: number, dy: number): void {
  for (let py = 0; py < h;) {
    const wy = wy0 + py;
    const rowH = Math.min(h - py, 2 - (wy & 1));
    for (let px = 0; px < w;) {
      const wx = wx0 + px;
      const colW = Math.min(w - px, 2 - (wx & 1));
      ctx.fillStyle = baseAt(seed, t, wx, wy);
      ctx.fillRect(dx + px, dy + py, colW, rowH);
      px += colW;
    }
    py += rowH;
  }
}

const RAMP32: Record<number, number[]> = {};
function ramp32(t: number): number[] {
  let r = RAMP32[t];
  if (!r) {
    r = BASE_RAMP[t].map((h) => { const [R, G, B] = hexToRgb(h); return ((255 << 24) | (B << 16) | (G << 8) | R) >>> 0; });
    RAMP32[t] = r;
  }
  return r;
}

/**
 * Base contínua de todo o chunk num único putImageData (muito mais rápido que milhares de fillRect).
 * Os tiles sem base (penhasco, ponte) ficam transparentes e são desenhados por cima.
 */
function fillBaseChunk(ctx: Ctx, env: PaintEnv, cx: number, cy: number): void {
  const cs = env.chunkSize;
  const S = cs * TILE;
  const img = ctx.getImageData(0, 0, S, S);
  const px32 = new Uint32Array(img.data.buffer, img.data.byteOffset, S * S);
  px32.fill(0);
  for (let ly = 0; ly < cs; ly++) {
    for (let lx = 0; lx < cs; lx++) {
      const t = env.terrain(cx * cs + lx, cy * cs + ly);
      if (!hasBase(t)) continue;
      const ramp = ramp32(t);
      const n = ramp.length;
      const amp = BASE_AMP[t];
      const wx0 = (cx * cs + lx) * TILE;
      const wy0 = (cy * cs + ly) * TILE;
      for (let by = 0; by < TILE; by += 2) {
        for (let bx = 0; bx < TILE; bx += 2) {
          const gx = (wx0 + bx) >> 1;
          const gy = (wy0 + by) >> 1;
          const nz = fbm2((gx * 2) / 54, (gy * 2) / 54, env.seed + t * 11, 3);
          const f = 0.5 + (nz - 0.5) * amp + (bayer(gx, gy) - 0.5) * 0.08;
          const col = ramp[f < 0 ? 0 : Math.min(n - 1, Math.floor(f * n))];
          const o = (ly * TILE + by) * S + lx * TILE + bx;
          px32[o] = col; px32[o + 1] = col; px32[o + S] = col; px32[o + S + 1] = col;
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function variantIndex(env: PaintEnv, t: number, tx: number, ty: number): number {
  const n = env.tiles[t].length;
  if (t === T.CLIFF) {
    const above = env.terrain(tx, ty - 1) === T.CLIFF;
    const below = env.terrain(tx, ty + 1) === T.CLIFF;
    const kind = !above ? (below ? CLIFF_KIND.TOP : CLIFF_KIND.SINGLE) : below ? CLIFF_KIND.MID : CLIFF_KIND.BASE;
    return kind * 2 + (hash2(tx, ty, env.seed + 41) < 0.5 ? 0 : 1) + (hash2(tx, ty, env.seed + 42) < 0.5 ? 0 : 8);
  }
  if (t === T.BRIDGE) {
    const hz = env.terrain(tx - 1, ty) === T.BRIDGE || env.terrain(tx + 1, ty) === T.BRIDGE ? 1 : 0;
    const vt = env.terrain(tx, ty - 1) === T.BRIDGE || env.terrain(tx, ty + 1) === T.BRIDGE ? 1 : 0;
    return (hz >= vt ? 0 : 2) + (hash2(tx, ty, env.seed + 43) < 0.5 ? 0 : 1);
  }
  return Math.floor(hash2(tx, ty, env.seed + 31) * n);
}

/** Pinta o terreno de um chunk (ver PaintMode). */
export function paintChunk(ctx: Ctx, env: PaintEnv, cx: number, cy: number, mode: PaintMode = 'base'): void {
  const cs = env.chunkSize;
  if (mode === 'base') fillBaseChunk(ctx, env, cx, cy);
  for (let ly = 0; ly < cs; ly++) {
    for (let lx = 0; lx < cs; lx++) {
      const tx = cx * cs + lx;
      const ty = cy * cs + ly;
      const t = env.terrain(tx, ty);
      const ox = lx * TILE;
      const oy = ly * TILE;
      if (mode !== 'base') {
        if (!isWater(t)) continue;
        const v = variantIndex(env, t, tx, ty);
        const src = mode === 'waterA' ? env.tiles[t][v] : env.water[t][v];
        if (src) ctx.drawImage(src, ox, oy);
        paintFringe(ctx, env, tx, ty, t, ox, oy, mode);
        continue;
      }
      if (!isWater(t)) {
        const src = env.tiles[t][variantIndex(env, t, tx, ty)];
        if (src) ctx.drawImage(src, ox, oy);
      }
      paintFringe(ctx, env, tx, ty, t, ox, oy, 'base');
      paintDecals(ctx, t, ox, oy, (i) => hash2(tx * 31 + i, ty * 17 - i, env.seed + 50));
      if (t !== T.CLIFF && env.terrain(tx, ty - 1) === T.CLIFF) cliffShadow(ctx, ox, oy);
      if (t === T.BRIDGE) bridgeRails(ctx, env, tx, ty, ox, oy);
    }
  }
}

function cliffShadow(ctx: Ctx, ox: number, oy: number): void {
  const a = [0.34, 0.26, 0.18, 0.1, 0.05];
  for (let i = 0; i < a.length; i++) {
    ctx.fillStyle = rgba('#0a0618', a[i]);
    ctx.fillRect(ox, oy + i * 2, TILE, 2);
  }
}

function bridgeRails(ctx: Ctx, env: PaintEnv, tx: number, ty: number, ox: number, oy: number): void {
  const open = (dx: number, dy: number): boolean => isWater(env.terrain(tx + dx, ty + dy));
  const wd = PAL.wood;
  const rail = (x0: number, y0: number, w: number, h: number, horiz: boolean): void => {
    rect(ctx, rgba('#050a1a', 0.35), horiz ? x0 : x0 + (x0 > ox ? 3 : -2), horiz ? y0 + (y0 > oy ? 3 : -2) : y0, w, h);
    rect(ctx, wd[1], x0, y0, w, h);
    rect(ctx, wd[4], x0, y0, horiz ? w : 1, horiz ? 1 : h);
  };
  if (open(0, -1)) { rail(ox, oy, TILE, 3, true); for (let i = 2; i < TILE; i += 12) rect(ctx, wd[0], ox + i, oy, 3, 5); }
  if (open(0, 1)) { rail(ox, oy + TILE - 3, TILE, 3, true); for (let i = 2; i < TILE; i += 12) rect(ctx, wd[0], ox + i, oy + TILE - 5, 3, 5); }
  if (open(-1, 0)) { rail(ox, oy, 3, TILE, false); for (let i = 2; i < TILE; i += 12) rect(ctx, wd[0], ox, oy + i, 5, 3); }
  if (open(1, 0)) { rail(ox + TILE - 3, oy, 3, TILE, false); for (let i = 2; i < TILE; i += 12) rect(ctx, wd[0], ox + TILE - 5, oy + i, 5, 3); }
}

// ----------------------------------------------------------------------------- bordas
const SIDES: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function depthAt(along: number, side: number, seed: number, water: boolean): number {
  const n1 = vnoise(along / 8 + side * 17, 0.5, seed + 3);
  const n2 = vnoise(along / 2.6 + 9, 1.5, seed + 4);
  return (water ? 3 : 2) + n1 * (water ? 6 : 5) + n2 * 2;
}

/**
 * Bordas orgânicas: o vizinho de maior prioridade "invade" o tile com a MESMA base contínua e detalhes dele
 * (modo base). Na água, a espuma da costa é desenhada nas camadas animadas.
 */
function paintFringe(ctx: Ctx, env: PaintEnv, tx: number, ty: number, t: number, ox: number, oy: number, mode: PaintMode): void {
  const rank = TERRAIN_RANK[t];
  if (rank < 0 || t === T.CLIFF) return;
  const water = isWater(t);
  const base = mode === 'base';
  if (!base && !water) return;
  const phase = mode === 'waterB' ? 1 : 0;
  const dark = rgba('#0a0e1a', 0.32);

  for (let side = 0; side < 4; side++) {
    const [dx, dy] = SIDES[side];
    const u = env.terrain(tx + dx, ty + dy);
    if (u === t || u === T.CLIFF || TERRAIN_RANK[u] <= rank || !hasBase(u)) continue;
    const shore = water && isLand(u);
    if (!base && !shore) continue;
    const nsrc = base ? env.tiles[u][variantIndex(env, u, tx + dx, ty + dy)] : null;
    const wx0 = tx * TILE;
    const wy0 = ty * TILE;
    for (let i = 0; i < TILE; i++) {
      const along = side % 2 === 0 ? wx0 + i : wy0 + i;
      const d = Math.min(14, Math.floor(depthAt(along, side, env.seed, water)));
      // retângulo do "dente" (x, y, w, h) dentro do tile e o ponto logo após a borda (para espuma)
      let rx: number; let ry: number; let rw: number; let rh: number; let sx: number; let sy: number; let ex: number; let ey: number;
      if (side === 0) { rx = i; ry = 0; rw = 1; rh = d; sx = i; sy = TILE - d; ex = i; ey = d; }
      else if (side === 2) { rx = i; ry = TILE - d; rw = 1; rh = d; sx = i; sy = 0; ex = i; ey = TILE - d - 1; }
      else if (side === 1) { rx = TILE - d; ry = i; rw = d; rh = 1; sx = 0; sy = i; ex = TILE - d - 1; ey = i; }
      else { rx = 0; ry = i; rw = d; rh = 1; sx = TILE - d; sy = i; ex = d; ey = i; }
      if (base) {
        fillBase(ctx, env.seed, u, wx0 + rx, wy0 + ry, rw, rh, ox + rx, oy + ry);
        if (nsrc) ctx.drawImage(nsrc, sx, sy, rw, rh, ox + rx, oy + ry, rw, rh);
        // contorno escuro na borda e, na costa, faixa molhada
        const lx = side === 1 ? rx : side === 3 ? rx + rw - 1 : rx;
        const ly = side === 2 ? ry : side === 0 ? ry + rh - 1 : ry;
        rect(ctx, dark, ox + lx, oy + ly, 1, 1);
        if (shore) {
          ctx.fillStyle = rgba(u === T.SAND ? PAL.sand[0] : PAL.path[0], 0.55);
          ctx.fillRect(ox + ex, oy + ey, 1, 1);
        }
        // lâminas de grama que passam por cima da borda
        if ((u === T.GRASS || u === T.FOREST) && !water && hash2(along, side + ty * 3, env.seed + 60) < 0.22) {
          const col = u === T.GRASS ? PAL.grass[4] : PAL.forest[4];
          if (side === 0) rect(ctx, col, ox + i, oy + d, 1, 2);
          else if (side === 2) rect(ctx, col, ox + i, oy + TILE - d - 2, 1, 2);
          else if (side === 1) rect(ctx, col, ox + TILE - d - 2, oy + i, 2, 1);
          else rect(ctx, col, ox + d, oy + i, 2, 1);
        }
      } else {
        foam(ctx, ox + ex, oy + ey, dx, dy, along, env.seed, phase);
      }
    }
  }

  if (!base) return;
  // cantos internos: o vizinho diagonal "morde" o canto quando os dois ortogonais não cobrem
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const u = env.terrain(tx + dx, ty + dy);
    if (u === t || u === T.CLIFF || TERRAIN_RANK[u] <= rank || !hasBase(u)) continue;
    if (TERRAIN_RANK[env.terrain(tx + dx, ty)] > rank || TERRAIN_RANK[env.terrain(tx, ty + dy)] > rank) continue;
    const nsrc = env.tiles[u][variantIndex(env, u, tx + dx, ty + dy)];
    const r = 4 + Math.floor(hash2(tx, ty, env.seed + 70 + dx * 3 + dy) * 4);
    for (let k = 0; k < r; k++) {
      const w = Math.round(Math.sqrt(r * r - k * k));
      if (w <= 0) continue;
      const sy = dy < 0 ? k : TILE - 1 - k;
      const sx = dx < 0 ? 0 : TILE - w;
      fillBase(ctx, env.seed, u, tx * TILE + sx, ty * TILE + sy, w, 1, ox + sx, oy + sy);
      if (nsrc) ctx.drawImage(nsrc, sx, sy, w, 1, ox + sx, oy + sy, w, 1);
      rect(ctx, dark, dx < 0 ? ox + w - 1 : ox + TILE - w, oy + sy, 1, 1);
    }
  }
}

/** Espuma da costa: muda de posição entre os quadros A e B (ondas chegando e voltando). */
function foam(ctx: Ctx, px: number, py: number, dx: number, dy: number, along: number, seed: number, phase: number): void {
  const n = vnoise(along / 2.4 + phase * 3.1, phase * 1.7, seed + 5);
  const n2 = vnoise(along / 3.5 - phase * 2.3, 4.2 + phase, seed + 6);
  // (dx,dy) aponta de volta para a terra; a espuma fica do lado da água
  if (n > 0.46) {
    ctx.fillStyle = rgba('#f4fdff', Math.min(0.85, (n - 0.4) * 1.9));
    ctx.fillRect(px - dx, py - dy, 1, 1);
  }
  if (n2 > 0.55) {
    ctx.fillStyle = rgba('#ffffff', 0.5);
    ctx.fillRect(px - dx * 2, py - dy * 2, 1, 1);
  }
}
