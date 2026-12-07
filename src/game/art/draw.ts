import { hash2 } from '../utils/helpers';
// Primitivas de desenho em pixel art (sem suavização).
export type Ctx = CanvasRenderingContext2D;
export interface Cv {
  c: HTMLCanvasElement;
  x: Ctx;
}

export function mk(w: number, h: number): Cv {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d') as Ctx;
  x.imageSmoothingEnabled = false;
  return { c, x };
}

export function rect(x: Ctx, col: string, px: number, py: number, w: number, h: number): void {
  x.fillStyle = col;
  x.fillRect(px, py, w, h);
}

/** Elipse preenchida desenhada pixel a pixel (sem anti-aliasing). */
export function ell(x: Ctx, col: string, cx: number, cy: number, rx: number, ry: number): void {
  x.fillStyle = col;
  const ryy = Math.max(ry, 0.5);
  for (let yy = -Math.floor(ry); yy <= Math.floor(ry); yy++) {
    const k = Math.sqrt(Math.max(0, 1 - (yy * yy) / (ryy * ryy)));
    const half = Math.round(rx * k);
    x.fillRect(Math.round(cx) - half, Math.round(cy) + yy, half * 2, 1);
  }
}

/** Linha de Bresenham com espessura `t`. */
export function line(x: Ctx, col: string, x0: number, y0: number, x1: number, y1: number, t = 1): void {
  x.fillStyle = col;
  let ax = Math.round(x0);
  let ay = Math.round(y0);
  const bx = Math.round(x1);
  const by = Math.round(y1);
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (let n = 0; n < 4096; n++) {
    x.fillRect(ax, ay, t, t);
    if (ax === bx && ay === by) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; ax += sx; }
    if (e2 <= dx) { err += dx; ay += sy; }
  }
}

/** Polígono preenchido por varredura. */
export function poly(x: Ctx, col: string, pts: [number, number][]): void {
  x.fillStyle = col;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= y + 0.5 && b[1] > y + 0.5) || (b[1] <= y + 0.5 && a[1] > y + 0.5)) {
        xs.push(a[0] + ((y + 0.5 - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      x.fillRect(Math.round(xs[i]), y, Math.max(1, Math.round(xs[i + 1]) - Math.round(xs[i])), 1);
    }
  }
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Clareia (amt > 0) ou escurece (amt < 0) uma cor #rrggbb. */
export function shade(hex: string, amt: number): string {
  const [r0, g0, b0] = hexToRgb(hex);
  const t = amt < 0 ? 0 : 255;
  const k = Math.abs(amt);
  const f = (v: number): number => Math.round(v + (t - v) * k);
  return '#' + ((1 << 24) | (f(r0) << 16) | (f(g0) << 8) | f(b0)).toString(16).slice(1);
}

/** Contorno de 1px ao redor dos pixels opacos, dentro da região indicada. */
export function outline(x: Ctx, ox: number, oy: number, w: number, h: number, color: string): void {
  const img = x.getImageData(ox, oy, w, h);
  const d = img.data;
  const src = new Uint8ClampedArray(d);
  const [r, g, b] = hexToRgb(color);
  const A = (xx: number, yy: number): number => (xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : src[(yy * w + xx) * 4 + 3]);
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      if (A(xx, yy) < 10 && (A(xx - 1, yy) > 200 || A(xx + 1, yy) > 200 || A(xx, yy - 1) > 200 || A(xx, yy + 1) > 200)) {
        const i = (yy * w + xx) * 4;
        d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
      }
    }
  }
  x.putImageData(img, ox, oy);
}

/** Pontos aleatórios coloridos (textura). */
export function speckle(x: Ctx, r: () => number, cols: string[], n: number, w: number, h: number, size = 1): void {
  for (let i = 0; i < n; i++) {
    x.fillStyle = cols[Math.floor(r() * cols.length)];
    x.fillRect(Math.floor((r() * w) / size) * size, Math.floor((r() * h) / size) * size, size, size);
  }
}

/** Como `speckle`, mas só pinta onde já existe pixel opaco (não vaza para fora da silhueta). */
export function speckleOn(x: Ctx, r: () => number, cols: string[], n: number, w: number, h: number): void {
  for (let i = 0; i < n; i++) {
    const px = Math.floor(r() * w);
    const py = Math.floor(r() * h);
    if (x.getImageData(px, py, 1, 1).data[3] < 250) continue;
    x.fillStyle = cols[Math.floor(r() * cols.length)];
    x.fillRect(px, py, 1, 1);
  }
}

// ======================================================================
// Primitivas avançadas (v2): ruído, iluminação por faixas, contornos suaves
// Só usam fillRect/getImageData/putImageData/drawImage (compatível com tools/fake-canvas.mjs).
// ======================================================================

/** Ruído de valor suave 0..1. `period` > 0 o torna periódico (tile que emenda com ele mesmo). */
export function vnoise(x: number, y: number, seed = 0, period = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = (i: number): number => (period > 0 ? ((i % period) + period) % period : i);
  const a = hash2(w(xi), w(yi), seed);
  const b = hash2(w(xi + 1), w(yi), seed);
  const c = hash2(w(xi), w(yi + 1), seed);
  const d = hash2(w(xi + 1), w(yi + 1), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Soma de oitavas de `vnoise` (0..1). Com `period`, cada oitava dobra o período (continua tileável). */
export function fbm2(x: number, y: number, seed: number, octaves = 2, period = 0): number {
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += vnoise(x * freq, y * freq, seed + i * 53, period > 0 ? period * freq : 0) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Limiar de dithering ordenado 4x4 em 0..1. */
export const bayer = (px: number, py: number): number => (BAYER4[(py & 3) * 4 + (px & 3)] + 0.5) / 16;

export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
}

/** Mistura duas cores #rrggbb (t = 0 -> a, t = 1 -> b). */
export function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/** 'rgba(...)' a partir de #rrggbb e opacidade. */
export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Sombra com viés frio e luz com viés quente (dá "cor de pixel art" em vez de só escurecer). */
export function cool(hex: string, amt: number): string {
  return mixHex(hex, '#1c2244', amt);
}
export function warm(hex: string, amt: number): string {
  return mixHex(hex, '#fff0a8', amt);
}

/** Cria uma rampa de `n` tons (escuro -> claro) a partir de uma cor base, com deslocamento de matiz. */
export function makeRamp(base: string, n = 5, spread = 0.5): string[] {
  const out: string[] = [];
  const mid = (n - 1) / 2;
  for (let i = 0; i < n; i++) {
    const k = (i - mid) / mid; // -1..1
    out.push(k < 0 ? cool(base, -k * spread) : warm(base, k * spread * 0.7));
  }
  return out;
}

/** Percorre os pixels de uma região; `fn` devolve [r,g,b,a] para substituir ou null para manter. */
export function pixelPass(
  x: Ctx, ox: number, oy: number, w: number, h: number,
  fn: (px: number, py: number, r: number, g: number, b: number, a: number) => [number, number, number, number] | null
): void {
  const img = x.getImageData(ox, oy, w, h);
  const d = img.data;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4;
      const v = fn(px, py, d[i], d[i + 1], d[i + 2], d[i + 3]);
      if (v) { d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = v[3]; }
    }
  }
  x.putImageData(img, ox, oy);
}

/** Preenche uma região com uma rampa de cores a partir de um campo 0..1 (com dithering ordenado). */
export function fillRamp(
  x: Ctx, ox: number, oy: number, w: number, h: number, ramp: string[],
  field: (px: number, py: number) => number, dither = 0.1
): void {
  const rgb = ramp.map(hexToRgb);
  const n = rgb.length;
  const img = x.getImageData(ox, oy, w, h);
  const d = img.data;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const t = field(px, py) + (bayer(px, py) - 0.5) * dither;
      const c = rgb[Math.max(0, Math.min(n - 1, Math.floor(t * n)))];
      const i = (py * w + px) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
  }
  x.putImageData(img, ox, oy);
}

/** Cópia espelhada/invertida de um canvas (sem usar transformações). */
export function flipCanvas(src: HTMLCanvasElement, fx: boolean, fy: boolean): HTMLCanvasElement {
  const { c, x } = mk(src.width, src.height);
  const sx = (src.getContext('2d') as Ctx).getImageData(0, 0, src.width, src.height);
  const out = x.getImageData(0, 0, src.width, src.height);
  const w = src.width;
  const h = src.height;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const qx = fx ? w - 1 - px : px;
      const qy = fy ? h - 1 - py : py;
      const si = (py * w + px) * 4;
      const di = (qy * w + qx) * 4;
      out.data[di] = sx.data[si]; out.data[di + 1] = sx.data[si + 1]; out.data[di + 2] = sx.data[si + 2]; out.data[di + 3] = sx.data[si + 3];
    }
  }
  x.putImageData(out, 0, 0);
  return c;
}

/**
 * Contorno "seletivo": a borda assume a cor escurecida do pixel vizinho (em vez de preto chapado),
 * o que dá um acabamento muito mais refinado. `mix` = quanto escurecer em direção a `ink`.
 */
export function outlineSoft(x: Ctx, ox: number, oy: number, w: number, h: number, ink = '#150f1c', mix = 0.68): void {
  const img = x.getImageData(ox, oy, w, h);
  const d = img.data;
  const src = new Uint8ClampedArray(d);
  const [ir, ig, ib] = hexToRgb(ink);
  const A = (xx: number, yy: number): number => (xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : src[(yy * w + xx) * 4 + 3]);
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      if (A(xx, yy) >= 10) continue;
      let r = 0; let g = 0; let b = 0; let n = 0;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (A(xx + dx, yy + dy) > 200) {
          const j = ((yy + dy) * w + (xx + dx)) * 4;
          r += src[j]; g += src[j + 1]; b += src[j + 2]; n++;
        }
      }
      if (!n) continue;
      const i = (yy * w + xx) * 4;
      d[i] = Math.round((r / n) * (1 - mix) + ir * mix);
      d[i + 1] = Math.round((g / n) * (1 - mix) + ig * mix);
      d[i + 2] = Math.round((b / n) * (1 - mix) + ib * mix);
      d[i + 3] = 255;
    }
  }
  x.putImageData(img, ox, oy);
}

/** Elipse com 4 tons (luz vinda de cima à esquerda). `ramp` vai do escuro ao claro. */
export function litEll(x: Ctx, cx: number, cy: number, rx: number, ry: number, ramp: string[]): void {
  const n = ramp.length;
  ell(x, ramp[0], cx, cy, rx, ry);
  if (n > 1) ell(x, ramp[1], cx - rx * 0.1, cy - ry * 0.14, rx * 0.88, ry * 0.86);
  if (n > 2) ell(x, ramp[2], cx - rx * 0.24, cy - ry * 0.3, rx * 0.6, ry * 0.58);
  if (n > 3) ell(x, ramp[3], cx - rx * 0.36, cy - ry * 0.44, rx * 0.28, ry * 0.26);
}

/** Linha com traço grosso e "brilho" de 1px no lado da luz. */
export function litLine(x: Ctx, dark: string, light: string, x0: number, y0: number, x1: number, y1: number, t = 2): void {
  line(x, dark, x0, y0, x1, y1, t);
  line(x, light, x0, y0 - 1, x1, y1 - 1, Math.max(1, t - 1));
}

/** Curva quadrática amostrada (para frondes, caudas, pescoços). */
export function curvePoints(
  x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, steps = 12
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]);
  }
  return pts;
}

/** Desenha uma curva espessa que afina até a ponta. */
export function taperedCurve(x: Ctx, col: string, pts: [number, number][], t0: number, t1: number): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const t = t0 + (t1 - t0) * (i / (pts.length - 1));
    const th = Math.max(1, Math.round(t));
    line(x, col, pts[i][0] - (th > 1 ? 0 : 0), pts[i][1], pts[i + 1][0], pts[i + 1][1], th);
  }
}

/** Gera 3 quadros de balanço (esquerda, centro, direita) deslocando linhas conforme a altura. */
export function swayFrames(src: HTMLCanvasElement, amp: number, pivotFromBottom = 14): HTMLCanvasElement[] {
  const w = src.width;
  const h = src.height;
  const sctx = src.getContext('2d') as Ctx;
  const data = sctx.getImageData(0, 0, w, h);
  const out: HTMLCanvasElement[] = [];
  for (const dir of [-1, 0, 1]) {
    const { c, x } = mk(w, h);
    const img = x.getImageData(0, 0, w, h);
    for (let py = 0; py < h; py++) {
      const f = Math.max(0, (h - pivotFromBottom - py) / (h - pivotFromBottom));
      const sh = Math.round(dir * amp * Math.pow(f, 1.4));
      for (let px = 0; px < w; px++) {
        const qx = px + sh;
        if (qx < 0 || qx >= w) continue;
        const si = (py * w + px) * 4;
        const di = (py * w + qx) * 4;
        img.data[di] = data.data[si]; img.data[di + 1] = data.data[si + 1]; img.data[di + 2] = data.data[si + 2]; img.data[di + 3] = data.data[si + 3];
      }
    }
    x.putImageData(img, 0, 0);
    out.push(c);
  }
  return out;
}
