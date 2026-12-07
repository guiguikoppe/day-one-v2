import Phaser from 'phaser';
import type { Enemy } from './Enemy';
import type { WorldSystem } from '../systems/WorldSystem';
import { approach } from '../utils/helpers';

type Dir = 'down' | 'up' | 'side';

/** Guarda da tribo (aliado): defende a aldeia de criaturas hostis. Protegido pela Brasa: não sofre dano. */
export class Guard {
  x: number;
  y: number;
  private sprite: Phaser.GameObjects.Sprite;
  private shadow: Phaser.GameObjects.Image;
  private postX: number;
  private postY: number;
  private vx = 0;
  private vy = 0;
  private swing = 0;
  private cooldown = 0;
  private dir: Dir = 'down';
  private flip = false;
  private anim = '';
  readonly radius = 7;

  constructor(scene: Phaser.Scene, px: number, py: number) {
    this.x = this.postX = px;
    this.y = this.postY = py;
    this.shadow = scene.add.image(px, py, 'shadow');
    this.sprite = scene.add.sprite(px, py, 'guard', 'idle_down_0').setOrigin(0.5, 0.95);
    this.sprite.play('guard_idle_down');
  }

  setPost(px: number, py: number): void {
    this.postX = px;
    this.postY = py;
  }

  update(dt: number, enemies: Enemy[], world: WorldSystem, damage: number, hit: (g: Guard, e: Enemy, dmg: number) => void): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.swing = Math.max(0, this.swing - dt);
    // alvo: o inimigo hostil mais próximo do posto
    let target: Enemy | null = null;
    let best = 190;
    for (const e of enemies) {
      if (!e.alive || e.state === 'patrol' || e.state === 'return') continue;
      const d = Math.hypot(e.x - this.postX, e.y - this.postY);
      if (d < best) {
        best = d;
        target = e;
      }
    }
    let tx = this.postX;
    let ty = this.postY;
    let speed = 70;
    if (target) {
      tx = target.x;
      ty = target.y;
      speed = 118;
      const d = Math.hypot(target.x - this.x, target.y - this.y);
      if (d < 30 + target.def.size) {
        speed = 0;
        if (this.cooldown <= 0) {
          this.cooldown = 0.85;
          this.swing = 0.28;
          hit(this, target, damage);
        }
      }
    }
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    const moving = speed > 0 && dist > 5;
    this.vx = approach(this.vx, moving ? (dx / dist) * speed : 0, 700 * dt);
    this.vy = approach(this.vy, moving ? (dy / dist) * speed : 0, 700 * dt);
    const mv = world.move(this.x, this.y, this.vx * dt, this.vy * dt, this.radius);
    this.x = mv.x;
    this.y = mv.y;
    const fx = target ? target.x - this.x : this.vx;
    const fy = target ? target.y - this.y : this.vy;
    if (Math.abs(fx) + Math.abs(fy) > 4) {
      this.dir = Math.abs(fx) >= Math.abs(fy) * 0.7 ? 'side' : fy > 0 ? 'down' : 'up';
      this.flip = this.dir === 'side' && fx < 0;
    }
    const kind = this.swing > 0 ? 'attack' : Math.hypot(this.vx, this.vy) > 10 ? 'walk' : 'idle';
    const key = `guard_${kind}_${this.dir}`;
    if (key !== this.anim) {
      this.anim = key;
      this.sprite.play(key);
    }
    this.sprite.setFlipX(this.flip);
    this.sprite.setPosition(this.x, this.y).setDepth(this.y);
    this.shadow.setPosition(this.x, this.y - 1).setDepth(this.y - 0.5);
  }

  destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
