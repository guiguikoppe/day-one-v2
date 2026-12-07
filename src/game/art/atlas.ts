import { mk } from './draw';

export interface AtlasFrame { name: string; x: number; y: number; w: number; h: number }

/** Empacota vários canvases numa única textura (prateleiras), com 2px de folga para evitar vazamento de pixels. */
export function packAtlas(items: { name: string; canvas: HTMLCanvasElement }[], width = 1024): { canvas: HTMLCanvasElement; frames: AtlasFrame[] } {
  const pad = 2;
  const sorted = items.slice().sort((a, b) => b.canvas.height - a.canvas.height);
  const frames: AtlasFrame[] = [];
  let x = pad;
  let y = pad;
  let rowH = 0;
  for (const it of sorted) {
    const w = it.canvas.width;
    const h = it.canvas.height;
    if (x + w + pad > width) {
      x = pad;
      y += rowH + pad;
      rowH = 0;
    }
    frames.push({ name: it.name, x, y, w, h });
    x += w + pad;
    rowH = Math.max(rowH, h);
  }
  const height = y + rowH + pad;
  const { c, x: ctx } = mk(width, height);
  const byName = new Map(items.map((i) => [i.name, i.canvas]));
  for (const f of frames) ctx.drawImage(byName.get(f.name) as HTMLCanvasElement, f.x, f.y);
  return { canvas: c, frames };
}
