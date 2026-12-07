import Phaser from 'phaser';
import { ITEMS } from '../data';

const RARITY_TINT: Record<string, number> = { common: 0xcfe8ff, uncommon: 0x8dff9a, rare: 0xffd23a };

/** Item no chão. Itens de zona reaparecem; drops de criaturas somem após um tempo. */
export class Pickup {
  readonly itemId: string;
  qty: number;
  readonly zoneId: string | null;
  readonly x: number;
  readonly y: number;
  ttl: number;
  private sprite: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Image;
  private t = Math.random() * 6;

  /** largado pelo jogador: só pode ser recolhido depois que ele se afastar (evita pegar de volta na hora) */
  locked: boolean;

  constructor(scene: Phaser.Scene, itemId: string, qty: number, x: number, y: number, zoneId: string | null = null, ttl = Infinity, locked = false) {
    this.locked = locked;
    this.itemId = itemId;
    this.qty = qty;
    this.zoneId = zoneId;
    this.x = x;
    this.y = y;
    this.ttl = ttl;
    const tint = RARITY_TINT[ITEMS[itemId]?.rarity ?? 'common'];
    this.shadow = scene.add.image(x, y + 3, 'shadow').setScale(0.5).setDepth(y - 1);
    this.glow = scene.add.image(x, y - 6, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setAlpha(0.35).setScale(0.28).setDepth(y + 1);
    this.sprite = scene.add.image(x, y - 6, `icon_${itemId}`).setDepth(y + 2);
    if (ttl !== Infinity) {
      this.sprite.setY(y - 18);
      scene.tweens.add({ targets: this.sprite, y: y - 6, duration: 260, ease: 'Bounce.easeOut' });
    }
  }

  update(dt: number): boolean {
    this.t += dt;
    this.sprite.y = this.y - 8 + Math.sin(this.t * 3) * 1.6;
    this.glow.y = this.sprite.y;
    if (this.ttl !== Infinity) {
      this.ttl -= dt;
      const blink = this.ttl < 8 && Math.floor(this.t * 8) % 2 === 0;
      this.sprite.setAlpha(blink ? 0.3 : 1);
      if (this.ttl <= 0) return false;
    }
    return true;
  }

  destroy(): void {
    this.sprite.destroy();
    this.glow.destroy();
    this.shadow.destroy();
  }
}
