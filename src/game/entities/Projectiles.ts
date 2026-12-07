import Phaser from 'phaser';
import { DEPTH } from '../utils/constants';
import type { WorldSystem } from '../systems/WorldSystem';
import type { Enemy } from './Enemy';
import type { StatusId } from '../data/types';
import type { Player } from './Player';

export type ProjectileKind = 'stone' | 'venom' | 'spear';

export interface ProjectileSpec {
  x: number;
  y: number;
  /** alvo (a direção é calculada a partir dele) */
  tx: number;
  ty: number;
  speed: number;
  damage: number;
  /** true = disparado pelo jogador/aliados (acerta inimigos) */
  friendly: boolean;
  kind: ProjectileKind;
  range: number;
  crit?: boolean;
  knockback?: number;
  status?: StatusId;
  statusChance?: number;
}

interface Projectile extends ProjectileSpec {
  vx: number;
  vy: number;
  travelled: number;
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
}

export interface ProjectileHooks {
  enemies: Enemy[];
  player: Player;
  onEnemyHit: (e: Enemy, p: ProjectileSpec) => void;
  onPlayerHit: (p: ProjectileSpec) => void;
}

const STYLE: Record<ProjectileKind, { tint: number; sx: number; sy: number }> = {
  stone: { tint: 0xe8e4dc, sx: 1.3, sy: 1.3 },
  venom: { tint: 0x8fd65a, sx: 1.8, sy: 1.8 },
  spear: { tint: 0xf4efe0, sx: 4.5, sy: 0.7 }
};

/** Projéteis: pedras da funda, cuspe venenoso e lanças das torres. */
export class ProjectileSystem {
  private scene: Phaser.Scene;
  private list: Projectile[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  spawn(spec: ProjectileSpec): void {
    const dx = spec.tx - spec.x;
    const dy = spec.ty - spec.y;
    const d = Math.hypot(dx, dy) || 1;
    const st = STYLE[spec.kind];
    const sprite = this.scene.add.image(spec.x, spec.y, 'fx_spark').setTint(st.tint).setScale(st.sx, st.sy).setDepth(DEPTH.FX).setRotation(Math.atan2(dy, dx));
    const glow = this.scene.add.image(spec.x, spec.y, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(st.tint).setScale(spec.kind === 'venom' ? 0.18 : 0.1).setAlpha(0.7).setDepth(DEPTH.FX);
    this.list.push({ ...spec, vx: (dx / d) * spec.speed, vy: (dy / d) * spec.speed, travelled: 0, sprite, glow });
  }

  update(dt: number, world: WorldSystem, h: ProjectileHooks): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      const step = Math.hypot(p.vx, p.vy) * dt;
      p.sprite.x = p.glow.x = (p.sprite.x as number) + p.vx * dt;
      p.sprite.y = p.glow.y = (p.sprite.y as number) + p.vy * dt;
      p.travelled += step;
      let dead = p.travelled >= p.range;
      const px = p.sprite.x;
      const py = p.sprite.y;
      if (!dead && world.isBlocked(px, py + 8) && p.kind !== 'spear') dead = true;
      if (!dead && p.friendly) {
        for (const e of h.enemies) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - px, e.y - 8 - py) <= e.def.size + 5) {
            h.onEnemyHit(e, p);
            dead = true;
            break;
          }
        }
      } else if (!dead && !p.friendly && !h.player.dead) {
        if (Math.hypot(h.player.x - px, h.player.y - 8 - py) <= 11) {
          h.onPlayerHit(p);
          dead = true;
        }
      }
      if (dead) {
        p.sprite.destroy();
        p.glow.destroy();
        this.list.splice(i, 1);
      }
    }
  }

  clear(): void {
    for (const p of this.list) {
      p.sprite.destroy();
      p.glow.destroy();
    }
    this.list = [];
  }
}
