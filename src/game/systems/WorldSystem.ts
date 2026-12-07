import Phaser from 'phaser';
import type { MapDef } from '../data/types';
import { OBJECT_DEFS, TERRAIN as T, TILE } from '../utils/constants';
import { hash2 } from '../utils/helpers';
import { paintChunk } from '../art/terrainPainter';
import type { PaintEnv } from '../art/terrainPainter';
import { objectSprite, tileCanvases, waterCanvases } from '../art/SpriteFactory';
import {
  blockedPx, findWalkable, moveWithCollision, terrainAtPx, terrainAtTile
} from './WorldGen';
import type { WorldData } from './WorldGen';

interface Swayer { img: Phaser.GameObjects.Image; frames: string[]; last: number; phase: number }
interface Glow { img: Phaser.GameObjects.Image; base: number; scale: number; phase: number; fire: boolean }
interface ChunkView {
  texKey: string;
  ground: Phaser.GameObjects.Image;
  /** camadas translúcidas da água (quadros A e B, alternados por crossfade) */
  waterA?: Phaser.GameObjects.Image;
  waterB?: Phaser.GameObjects.Image;
  objs: Phaser.GameObjects.GameObject[];
  swayers: Swayer[];
  glows: Glow[];
  fires: { x: number; y: number }[];
}

const SWAY_PATTERN = [0, 1, 0, 2];

const LOAD_RADIUS = 1; // chunks ao redor da câmera
const UNLOAD_RADIUS = 2;

/**
 * Renderiza o mundo por chunks (16x16 tiles = 512px): o terreno de cada chunk é
 * pintado uma vez numa textura e os objetos (árvores, casas...) viram sprites.
 * Chunks distantes são descartados, mantendo memória e draw calls baixos.
 */
export class WorldSystem {
  readonly data: WorldData;
  readonly map: MapDef;
  private scene: Phaser.Scene;
  private chunks = new Map<number, ChunkView>();
  private chunkPx: number;
  private env: PaintEnv;
  private night = 0;

  constructor(scene: Phaser.Scene, map: MapDef, data: WorldData) {
    this.scene = scene;
    this.map = map;
    this.data = data;
    this.chunkPx = map.chunkSize * TILE;
    this.env = {
      terrain: (tx, ty) => terrainAtTile(this.data, tx, ty),
      seed: map.seed,
      tiles: tileCanvases,
      water: waterCanvases,
      chunkSize: map.chunkSize
    };
  }

  /** 0 = dia, 1 = noite profunda: as luzes (fogueiras, runas, lava) ficam mais intensas à noite. */
  setNight(n: number): void { this.night = n; }

  /** Fogueiras dos chunks carregados a menos de `r` px do ponto. */
  firesNear(px: number, py: number, r: number): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = [];
    for (const v of this.chunks.values()) for (const f of v.fires) if (Math.hypot(f.x - px, f.y - py) < r) out.push(f);
    return out;
  }

  /** Animações do mundo: ondulação da água, balanço da vegetação e brilho das luzes. */
  animate(timeMs: number, view: Phaser.Geom.Rectangle): void {
    const wave = 0.5 + 0.5 * Math.sin((timeMs / 1000) * 1.7);
    const step = Math.floor(timeMs / 430);
    const x0 = view.x - 64;
    const y0 = view.y - 64;
    const x1 = view.right + 64;
    const y1 = view.bottom + 160;
    for (const v of this.chunks.values()) {
      if (v.waterA && v.waterB) {
        v.waterA.setAlpha(1 - wave * 0.85);
        v.waterB.setAlpha(wave);
      }
      for (const s of v.swayers) {
        const { x, y } = s.img;
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        const k = SWAY_PATTERN[(step + s.phase) & 3];
        if (k !== s.last) {
          s.last = k;
          s.img.setFrame(s.frames[k]);
        }
      }
      for (const g of v.glows) {
        const flick = g.fire ? 0.82 + 0.18 * Math.sin(timeMs / 95 + g.phase) * Math.sin(timeMs / 230 + g.phase * 2) : 0.8 + 0.2 * Math.sin(timeMs / 600 + g.phase);
        g.img.setAlpha(g.base * (0.55 + 0.9 * this.night) * flick);
        g.img.setScale(g.scale * (0.96 + 0.08 * flick) * (1 + 0.25 * this.night));
      }
    }
  }

  get widthPx(): number { return this.data.width * TILE; }
  get heightPx(): number { return this.data.height * TILE; }

  // ---------- consultas ----------
  terrainAt(px: number, py: number): number { return terrainAtPx(this.data, px, py); }
  isBlocked(px: number, py: number): boolean { return blockedPx(this.data, px, py); }
  move(x: number, y: number, dx: number, dy: number, r: number, flying = false): { x: number; y: number } {
    return moveWithCollision(this.data, x, y, dx, dy, r, flying);
  }
  randomWalkable(cx: number, cy: number, radius: number, rng: () => number): { x: number; y: number } | null {
    return findWalkable(this.data, cx, cy, radius, rng);
  }

  /** Nome da região em que o ponto (em tiles) está: a de menor raio que o contém. */
  regionAt(tx: number, ty: number): string {
    let best: string = this.map.defaultRegion;
    let bestR = Infinity;
    for (const r of this.map.regions) {
      if (Math.hypot(tx - r.x, ty - r.y) <= r.radius && r.radius < bestR) {
        best = r.name;
        bestR = r.radius;
      }
    }
    return best;
  }

  // ---------- chunks ----------
  /** Carrega os chunks próximos do ponto (px) e descarta os distantes. */
  update(px: number, py: number, maxLoads = 2): void {
    const ccx = Math.floor(px / this.chunkPx);
    const ccy = Math.floor(py / this.chunkPx);
    let loads = 0;
    for (let dy = -LOAD_RADIUS; dy <= LOAD_RADIUS; dy++) {
      for (let dx = -LOAD_RADIUS; dx <= LOAD_RADIUS; dx++) {
        const cx = ccx + dx;
        const cy = ccy + dy;
        if (cx < 0 || cy < 0 || cx >= this.data.chunksX || cy >= this.data.chunksY) continue;
        const key = cy * this.data.chunksX + cx;
        if (this.chunks.has(key)) continue;
        if (loads >= maxLoads) continue;
        this.loadChunk(cx, cy);
        loads++;
      }
    }
    for (const [key, view] of Array.from(this.chunks.entries())) {
      const cx = key % this.data.chunksX;
      const cy = Math.floor(key / this.data.chunksX);
      if (Math.abs(cx - ccx) > UNLOAD_RADIUS || Math.abs(cy - ccy) > UNLOAD_RADIUS) this.unloadChunk(key, view);
    }
  }

  /** Carrega imediatamente todos os chunks ao redor (usado na entrada no mundo). */
  forceLoad(px: number, py: number): void {
    this.update(px, py, 99);
  }

  private chunkHasWater(cx: number, cy: number): boolean {
    const cs = this.map.chunkSize;
    for (let ly = 0; ly < cs; ly++) {
      for (let lx = 0; lx < cs; lx++) {
        const t = terrainAtTile(this.data, cx * cs + lx, cy * cs + ly);
        if (t === T.DEEP || t === T.SHALLOW) return true;
      }
    }
    return false;
  }

  private loadChunk(cx: number, cy: number): void {
    const key = cy * this.data.chunksX + cx;
    const size = this.chunkPx;
    const texKey = `chunk_${cx}_${cy}`;
    const tex = this.scene.textures.createCanvas(texKey, size, size);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    paintChunk(ctx, this.env, cx, cy, 'base');
    tex.refresh();
    const ground = this.scene.add.image(cx * size, cy * size, texKey).setOrigin(0, 0).setDepth(0);
    const view: ChunkView = { texKey, ground, objs: [], swayers: [], glows: [], fires: [] };

    if (this.chunkHasWater(cx, cy)) {
      for (const mode of ['waterA', 'waterB'] as const) {
        const wk = `${texKey}_${mode}`;
        const wt = this.scene.textures.createCanvas(wk, size, size);
        if (!wt) continue;
        const wctx = wt.getContext();
        wctx.imageSmoothingEnabled = false;
        paintChunk(wctx, this.env, cx, cy, mode);
        wt.refresh();
        const img = this.scene.add.image(cx * size, cy * size, wk).setOrigin(0, 0).setDepth(mode === 'waterA' ? 0.1 : 0.2);
        if (mode === 'waterA') view.waterA = img; else view.waterB = img;
      }
    }

    const list = this.data.chunkObjects.get(key) ?? [];
    for (const o of list) {
      const def = OBJECT_DEFS[o.type];
      if (!def) continue;
      const spr = objectSprite(o.type, o.tx, o.ty, this.map.seed);
      if (!this.scene.textures.exists(spr.key)) continue;
      const px = (o.tx + def.w / 2) * TILE;
      const py = (o.ty + def.h) * TILE;
      const img = this.scene.add.image(px, py, spr.key, spr.frame).setOrigin(0.5, 1).setDepth(py);
      if (o.flip && !def.fire && !def.glow) img.setFlipX(true);
      if (o.shade < 0.99) {
        const g = Math.floor(255 * o.shade);
        img.setTint((g << 16) | (g << 8) | g);
      }
      view.objs.push(img);
      const phase = Math.floor(hash2(o.tx, o.ty, this.map.seed + 12) * 4);
      if (spr.sway) view.swayers.push({ img, frames: spr.sway, last: 0, phase });
      if (def.fire) {
        const flame = this.scene.add.sprite(px, py - 4, 'fx_fire').setOrigin(0.5, 1).setDepth(py + 1);
        flame.play({ key: 'fx_fire_anim', startFrame: phase });
        const glow = this.scene.add.image(px, py - 10, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(py + 2);
        view.objs.push(flame, glow);
        view.glows.push({ img: glow, base: 0.45, scale: 1.3, phase: phase * 1.7, fire: true });
        view.fires.push({ x: px, y: py - 8 });
      } else if (def.glow) {
        const glow = this.scene.add.image(px, py + def.glow.dy, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(def.glow.color).setDepth(py + 2);
        view.objs.push(glow);
        view.glows.push({ img: glow, base: def.glow.alpha, scale: def.glow.scale, phase: phase * 1.3, fire: o.type === 'cave' });
      }
    }
    this.chunks.set(key, view);
  }

  private unloadChunk(key: number, view: ChunkView): void {
    view.ground.destroy();
    for (const o of view.objs) o.destroy();
    if (view.waterA) { view.waterA.destroy(); this.scene.textures.remove(`${view.texKey}_waterA`); }
    if (view.waterB) { view.waterB.destroy(); this.scene.textures.remove(`${view.texKey}_waterB`); }
    this.scene.textures.remove(view.texKey);
    this.chunks.delete(key);
  }

  destroy(): void {
    for (const [key, view] of Array.from(this.chunks.entries())) this.unloadChunk(key, view);
  }
}
