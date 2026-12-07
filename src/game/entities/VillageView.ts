import Phaser from 'phaser';
import { objectSpriteVariant } from '../art/SpriteFactory';
import { BUILDINGS } from '../data';
import type { BuildPlot, MapDef } from '../data/types';
import type { GameState } from '../systems/GameState';
import { palisadeTiles } from '../systems/WorldGen';
import type { WorldSystem } from '../systems/WorldSystem';
import { OBJECT_DEFS, TILE } from '../utils/constants';
import type { Enemy } from './Enemy';
import { Guard } from './Guard';
import type { ProjectileSystem } from './Projectiles';

export interface PalisadePiece {
  tx: number;
  ty: number;
  hp: number;
  alive: boolean;
  /** aguardando o tile ficar livre (ninguém em cima) para surgir */
  pending: boolean;
  img: Phaser.GameObjects.Image;
}

interface PlotView {
  plot: BuildPlot;
  level: number;
  img: Phaser.GameObjects.Image;
  extras: Phaser.GameObjects.GameObject[];
  glow?: Phaser.GameObjects.Image;
  phase: number;
}

/**
 * Parte visual e interativa da aldeia: construções por nível, paliçada (com vida),
 * torres que atiram e guardas que patrulham. Sincroniza com `VillageSystem`.
 */
export class VillageView {
  private scene: Phaser.Scene;
  private world: WorldSystem;
  private game: GameState;
  private map: MapDef;
  private projectiles: ProjectileSystem;
  private plots: PlotView[] = [];
  private pieces: PalisadePiece[] = [];
  private ring: { tx: number; ty: number }[];
  private pieceLevel = 0;
  private guards: Guard[] = [];
  private towerCd = new Map<string, number>();
  private t = 0;
  private pendT = 0;
  private decorViews: { d: { tier: number; type: string; x: number; y: number }; objs: Phaser.GameObjects.GameObject[]; fire: boolean }[] = [];
  private actors: () => { x: number; y: number }[] = () => [];

  constructor(scene: Phaser.Scene, world: WorldSystem, game: GameState, map: MapDef, projectiles: ProjectileSystem) {
    this.scene = scene;
    this.world = world;
    this.game = game;
    this.map = map;
    this.projectiles = projectiles;
    this.ring = palisadeTiles(world.data, map);
    // o chamador define os "atores" (setActors) e então chama refresh()
  }

  /** Quem pode estar "em cima" das estacas (jogador, inimigos): elas só surgem com o tile livre. */
  setActors(fn: () => { x: number; y: number }[]): void {
    this.actors = fn;
  }

  private occupied(tx: number, ty: number): boolean {
    const cx = (tx + 0.5) * TILE;
    const cy = (ty + 0.5) * TILE;
    return this.actors().some((a) => Math.abs(a.x - cx) < 24 && Math.abs(a.y - cy) < 24);
  }

  private activate(p: PalisadePiece): void {
    p.alive = true;
    p.pending = false;
    p.img.setVisible(true);
    this.setBlocked(p.tx, p.ty, 1);
  }

  private setBlocked(tx: number, ty: number, v: number): void {
    const d = this.world.data;
    if (tx >= 0 && ty >= 0 && tx < d.width && ty < d.height) d.blocked[ty * d.width + tx] = v;
  }

  /** Sincroniza tudo com o estado atual da aldeia (chamado ao iniciar e após cada construção). */
  refresh(): void {
    const v = this.game.village;

    // construções em lotes
    for (const plot of this.map.buildPlots) {
      const bdef = BUILDINGS[plot.building];
      if (!bdef) continue;
      const level = v.level(plot.building);
      const existing = this.plots.find((p) => p.plot.id === plot.id);
      if (level <= 0) continue;
      const odef = OBJECT_DEFS[bdef.kind];
      if (!odef) continue;
      const spr = objectSpriteVariant(bdef.kind, level - 1);
      if (existing) {
        if (existing.level !== level) {
          existing.img.setFrame(spr.frame ?? 0);
          existing.level = level;
          this.scene.tweens.add({ targets: existing.img, scaleY: { from: 1.08, to: 1 }, duration: 260, ease: 'Back.easeOut' });
        }
        continue;
      }
      const px = (plot.x + odef.w / 2) * TILE;
      const py = (plot.y + odef.h) * TILE;
      const img = this.scene.add.image(px, py, spr.key, spr.frame).setOrigin(0.5, 1).setDepth(py);
      img.setScale(1, 0.3);
      this.scene.tweens.add({ targets: img, scaleY: 1, duration: 420, ease: 'Back.easeOut' });
      const pv: PlotView = { plot, level, img, extras: [], phase: Math.random() * 6 };
      for (let yy = plot.y; yy < plot.y + odef.h; yy++) for (let xx = plot.x; xx < plot.x + odef.w; xx++) this.setBlocked(xx, yy, 1);
      if (bdef.kind === 'forge') {
        const flame = this.scene.add.sprite(px - 10, py - 18, 'fx_fire').setOrigin(0.5, 1).setScale(0.8).setDepth(py + 1);
        flame.play({ key: 'fx_fire_anim', startFrame: Math.floor(Math.random() * 4) });
        pv.extras.push(flame);
        pv.glow = this.scene.add.image(px - 10, py - 26, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff8a30).setScale(1.1).setAlpha(0.45).setDepth(py + 2);
      } else if (bdef.kind === 'altar') {
        pv.glow = this.scene.add.image(px, py - 34, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffa040).setScale(0.9).setAlpha(0.5).setDepth(py + 2);
      } else if (bdef.kind === 'tower' && level >= 3) {
        pv.glow = this.scene.add.image(px - 18, py - 70, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff9a2a).setScale(0.5).setAlpha(0.5).setDepth(py + 2);
      }
      if (pv.glow) pv.extras.push(pv.glow);
      pv.extras.push(img);
      this.plots.push(pv);
    }

    // paliçada
    const level = v.level('palisade');
    if (level > 0) {
      const spr = objectSpriteVariant('palisade', level - 1);
      const hp = v.wallHp();
      if (this.pieces.length === 0) {
        for (const t of this.ring) {
          const px = (t.tx + 0.5) * TILE;
          const py = (t.ty + 1) * TILE;
          const img = this.scene.add.image(px, py, spr.key, spr.frame).setOrigin(0.5, 1).setDepth(py);
          const piece: PalisadePiece = { tx: t.tx, ty: t.ty, hp, alive: false, pending: true, img };
          img.setVisible(false);
          this.pieces.push(piece);
          if (!this.occupied(t.tx, t.ty)) this.activate(piece);
        }
      } else if (level !== this.pieceLevel) {
        for (const p of this.pieces) {
          p.img.setFrame(spr.frame ?? 0);
          p.hp = hp;
        }
      }
      this.pieceLevel = level;
    }

    // enfeites e casas que surgem conforme a aldeia evolui (tier)
    const tier = v.tier();
    for (const d of this.map.village.decor ?? []) {
      if (d.tier > tier || this.decorViews.some((x) => x.d === d)) continue;
      const odef = OBJECT_DEFS[d.type];
      if (!odef) continue;
      const spr = objectSpriteVariant(d.type, 0);
      const px = (d.x + odef.w / 2) * TILE;
      const py = (d.y + odef.h) * TILE;
      const img = this.scene.add.image(px, py, spr.key, spr.frame).setOrigin(0.5, 1).setDepth(py);
      img.setScale(1, 0.3);
      this.scene.tweens.add({ targets: img, scaleY: 1, duration: 480, ease: 'Back.easeOut' });
      const objs: Phaser.GameObjects.GameObject[] = [img];
      if (odef.solid) for (let yy = d.y; yy < d.y + odef.h; yy++) for (let xx = d.x; xx < d.x + odef.w; xx++) this.setBlocked(xx, yy, 1);
      if (odef.fire) {
        const flame = this.scene.add.sprite(px, py - 6, 'fx_fire').setOrigin(0.5, 1).setDepth(py + 1);
        flame.play({ key: 'fx_fire_anim', startFrame: Math.floor(Math.random() * 4) });
        const glow = this.scene.add.image(px, py - 10, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff8a30).setScale(1.2).setAlpha(0.4).setDepth(py + 2);
        objs.push(flame, glow);
      }
      this.decorViews.push({ d, objs, fire: !!odef.fire });
    }

    // guardas
    const want = v.guards();
    const posts = this.map.village.guardPosts;
    while (this.guards.length < want) {
      const post = posts[this.guards.length % posts.length];
      this.guards.push(new Guard(this.scene, (post.x + 0.5) * TILE, (post.y + 0.5) * TILE));
    }
  }

  // ---------------------------------------------------------------- paliçada
  nearestPiece(x: number, y: number, range: number): PalisadePiece | null {
    let best: PalisadePiece | null = null;
    let bd = range;
    for (const p of this.pieces) {
      if (!p.alive) continue;
      const d = Math.hypot((p.tx + 0.5) * TILE - x, (p.ty + 0.5) * TILE - y);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** Dano em uma peça. Retorna true se ela caiu. */
  hitPiece(p: PalisadePiece, dmg: number): boolean {
    p.hp -= dmg;
    this.scene.tweens.add({ targets: p.img, x: p.img.x + 2, duration: 40, yoyo: true, repeat: 1 });
    p.img.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => {
      if (p.img.active) p.img.clearTint();
    });
    if (p.hp > 0) return false;
    p.alive = false;
    p.pending = false;
    p.img.setVisible(false);
    this.setBlocked(p.tx, p.ty, 0);
    return true;
  }

  /** Ao amanhecer a tribo reconstrói as peças destruídas. Retorna quantas foram reparadas. */
  restorePieces(): number {
    let n = 0;
    const hp = this.game.village.wallHp();
    for (const p of this.pieces) {
      if (!p.alive && !p.pending) {
        p.pending = true;
        n++;
      }
      p.hp = hp;
    }
    return n;
  }

  piecesAlive(): number {
    return this.pieces.filter((p) => p.alive).length;
  }

  // ---------------------------------------------------------------- torres e guardas
  update(dt: number, enemies: Enemy[], hit: (g: Guard, e: Enemy, dmg: number) => void): void {
    this.t += dt;
    this.pendT -= dt;
    if (this.pendT <= 0) {
      this.pendT = 0.25;
      for (const p of this.pieces) if (p.pending && !this.occupied(p.tx, p.ty)) this.activate(p);
    }
    for (const pv of this.plots) {
      if (pv.glow) pv.glow.setAlpha(0.38 + Math.sin(this.t * 5 + pv.phase) * 0.1 + Math.sin(this.t * 11 + pv.phase) * 0.05);
    }
    // torres
    for (const tw of this.game.village.towers()) {
      const pv = this.plots.find((p) => p.plot.building === tw.id);
      if (!pv) continue;
      const cd = (this.towerCd.get(tw.id) ?? 0) - dt;
      this.towerCd.set(tw.id, cd);
      if (cd > 0) continue;
      const bx = (pv.plot.x + 0.5) * TILE;
      const by = (pv.plot.y + 1) * TILE;
      let target: Enemy | null = null;
      let best = tw.range;
      for (const e of enemies) {
        if (!e.alive || e.state === 'patrol' || e.state === 'return') continue;
        const d = Math.hypot(e.x - bx, e.y - by);
        if (d < best) {
          best = d;
          target = e;
        }
      }
      if (!target) continue;
      this.towerCd.set(tw.id, tw.cooldown);
      this.projectiles.spawn({
        x: bx, y: by - 66, tx: target.x, ty: target.y - 8, speed: 560, damage: tw.damage, friendly: true, kind: 'spear', range: tw.range + 60, knockback: 120
      });
    }
    // guardas
    const gdmg = 10 + 9 * this.game.village.level('barracks');
    for (const g of this.guards) g.update(dt, enemies, this.world, gdmg, hit);
  }

  /** Fogueiras extras (enfeites) que já surgiram: servem para cozinhar e descansar. */
  decorFires(): { x: number; y: number }[] {
    return this.decorViews.filter((v) => v.fire).map((v) => ({ x: (v.d.x + 0.5) * TILE, y: (v.d.y + 1) * TILE }));
  }

  guardCount(): number {
    return this.guards.length;
  }

  destroy(): void {
    for (const pv of this.plots) for (const o of pv.extras) o.destroy();
    for (const p of this.pieces) p.img.destroy();
    for (const g of this.guards) g.destroy();
    for (const dv of this.decorViews) for (const o of dv.objs) o.destroy();
    this.decorViews = [];
    this.plots = [];
    this.pieces = [];
    this.guards = [];
  }
}
