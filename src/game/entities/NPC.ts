import Phaser from 'phaser';
import type { NpcDef } from '../data/types';
import { DEPTH, TILE } from '../utils/constants';

export type MarkerKind = 'none' | 'offer' | 'turnin';

export class NPC {
  readonly def: NpcDef;
  readonly x: number;
  readonly y: number;
  private sprite: Phaser.GameObjects.Sprite;
  private shadow: Phaser.GameObjects.Image;
  private label: Phaser.GameObjects.Text;
  private marker: Phaser.GameObjects.Text;
  private zz: Phaser.GameObjects.Text;
  sleeping = false;
  private kind: MarkerKind = 'none';
  private dir: 'down' | 'up' | 'side' = 'down';
  private t = Math.random() * 6;

  constructor(scene: Phaser.Scene, def: NpcDef) {
    this.def = def;
    this.x = def.x * TILE + TILE / 2;
    this.y = def.y * TILE + TILE - 4;
    const key = `npc_${def.id}`;
    this.shadow = scene.add.image(this.x, this.y - 1, 'shadow').setDepth(this.y - 0.5);
    this.sprite = scene.add.sprite(this.x, this.y, key, 'idle_down_0').setOrigin(0.5, 0.95).setDepth(this.y);
    this.sprite.play(`${key}_idle_down`);
    this.label = scene.add.text(this.x, this.y - 50, def.name, {
      fontFamily: 'Georgia, serif', fontSize: '9px', color: '#fff6d8', stroke: '#120c18', strokeThickness: 3, resolution: 3
    }).setOrigin(0.5, 1).setDepth(DEPTH.LABEL).setAlpha(0);
    this.marker = scene.add.text(this.x, this.y - 52, '', {
      fontFamily: 'Georgia, serif', fontSize: '16px', fontStyle: 'bold', color: '#ffd23a', stroke: '#120c18', strokeThickness: 4, resolution: 3
    }).setOrigin(0.5, 1).setDepth(DEPTH.LABEL);
    this.zz = scene.add.text(this.x + 8, this.y - 40, 'Zzz', {
      fontFamily: 'Georgia, serif', fontSize: '10px', fontStyle: 'italic', color: '#bcd0ff', stroke: '#0a0f24', strokeThickness: 3, resolution: 3
    }).setOrigin(0.5, 1).setDepth(DEPTH.LABEL).setVisible(false);
  }

  /** Dorme à noite (visual): fica escurecido, com "Zzz". Continua podendo conversar. */
  setSleeping(v: boolean): void {
    if (v === this.sleeping) return;
    this.sleeping = v;
    if (v) this.sprite.setTint(0x6f7fa8);
    else this.sprite.clearTint();
    this.zz.setVisible(v);
    this.marker.setVisible(!v);
  }

  setMarker(kind: MarkerKind): void {
    if (kind === this.kind) return;
    this.kind = kind;
    this.marker.setText(kind === 'offer' ? '!' : kind === 'turnin' ? '?' : '');
    this.marker.setColor(kind === 'turnin' ? '#9be37a' : '#ffd23a');
  }

  /** Vira-se para o jogador e mostra o nome quando ele está perto. */
  update(dt: number, px: number, py: number): void {
    this.t += dt;
    const dx = px - this.x;
    const dy = py - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 110) {
      const dir = Math.abs(dx) >= Math.abs(dy) * 0.7 ? 'side' : dy > 0 ? 'down' : 'up';
      if (dir !== this.dir) {
        this.dir = dir;
        this.sprite.play(`npc_${this.def.id}_idle_${dir}`);
      }
      this.sprite.setFlipX(dir === 'side' && dx < 0);
    }
    this.label.setAlpha(d < 90 ? 1 : 0);
    this.marker.setY(this.y - 52 + Math.sin(this.t * 4) * 2);
    if (this.sleeping) this.zz.setY(this.y - 42 + Math.sin(this.t * 2) * 2);
  }

  distanceTo(px: number, py: number): number {
    return Math.hypot(px - this.x, py - this.y);
  }

  destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
    this.label.destroy();
    this.marker.destroy();
    this.zz.destroy();
  }
}
