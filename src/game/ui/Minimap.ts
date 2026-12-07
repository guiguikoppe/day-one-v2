import { TERRAIN_COLORS } from '../utils/constants';
import type { WorldData } from '../systems/WorldGen';
import { hexToRgb } from '../art/draw';

export interface MapDot {
  x: number; // em tiles
  y: number;
  color: string;
}

const VIEW = 64; // tiles visíveis no minimapa

/** Minimapa: o mundo inteiro é pintado uma vez (1px por tile) e recortado ao redor do jogador. */
export class Minimap {
  private baked: HTMLCanvasElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private world: WorldData;

  constructor(parent: HTMLElement, world: WorldData) {
    this.world = world;
    this.baked = document.createElement('canvas');
    this.baked.width = world.width;
    this.baked.height = world.height;
    const bctx = this.baked.getContext('2d') as CanvasRenderingContext2D;
    const img = bctx.createImageData(world.width, world.height);
    const rgb = TERRAIN_COLORS.map(hexToRgb);
    for (let i = 0; i < world.ground.length; i++) {
      const c = rgb[world.ground[i]] ?? rgb[0];
      img.data[i * 4] = c[0];
      img.data[i * 4 + 1] = c[1];
      img.data[i * 4 + 2] = c[2];
      img.data[i * 4 + 3] = 255;
    }
    bctx.putImageData(img, 0, 0);

    this.canvas = document.createElement('canvas');
    this.canvas.width = 180;
    this.canvas.height = 180;
    this.ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;
    this.ctx.imageSmoothingEnabled = false;
    parent.prepend(this.canvas);
  }

  draw(ptx: number, pty: number, dots: MapDot[]): void {
    const ctx = this.ctx;
    const half = VIEW / 2;
    const sx = Math.min(Math.max(ptx - half, 0), this.world.width - VIEW);
    const sy = Math.min(Math.max(pty - half, 0), this.world.height - VIEW);
    const k = this.canvas.width / VIEW;
    ctx.fillStyle = '#0b0f1a';
    ctx.fillRect(0, 0, 180, 180);
    ctx.drawImage(this.baked, sx, sy, VIEW, VIEW, 0, 0, 180, 180);
    for (const d of dots) {
      const x = (d.x - sx) * k;
      const y = (d.y - sy) * k;
      if (x < 2 || y < 2 || x > 178 || y > 178) continue;
      ctx.fillStyle = '#120c18';
      ctx.fillRect(x - 3, y - 3, 6, 6);
      ctx.fillStyle = d.color;
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
    const px = (ptx - sx) * k;
    const py = (pty - sy) * k;
    ctx.fillStyle = '#120c18';
    ctx.fillRect(px - 4, py - 4, 8, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 3, py - 3, 6, 6);
    ctx.fillStyle = '#e0434f';
    ctx.fillRect(px - 1, py - 1, 2, 2);
  }

  destroy(): void {
    this.canvas.remove();
  }
}
