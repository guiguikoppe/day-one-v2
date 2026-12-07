import Phaser from 'phaser';
import { DEPTH } from '../utils/constants';
import { settings } from '../utils/settings';

/** Efeitos visuais de combate e feedback (golpes, números de dano, partículas). */
export class FxSystem {
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  slash(x: number, y: number, angle: number, tint = 0xffffff, size = 1): void {
    const s = this.scene.add.image(x, y, 'fx_slash').setRotation(angle).setTint(tint).setDepth(DEPTH.FX).setAlpha(0.95).setScale(0.8 * size);
    this.scene.tweens.add({
      targets: s, alpha: 0, scale: 1.15 * size, duration: 200, ease: 'Quad.easeOut', onComplete: () => s.destroy()
    });
  }

  hitSpark(x: number, y: number, tint = 0xffe08a, count = 6): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 10 + Math.random() * 14;
      const p = this.scene.add.image(x, y, 'fx_spark').setTint(tint).setDepth(DEPTH.FX).setScale(0.7 + Math.random() * 0.6);
      this.scene.tweens.add({
        targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, scale: 0.2,
        duration: 220 + Math.random() * 120, ease: 'Quad.easeOut', onComplete: () => p.destroy()
      });
    }
  }

  damageText(x: number, y: number, text: string, color = '#ffffff', big = false): void {
    if (!settings.data.damageNumbers) return;
    const t = this.scene.add.text(x, y, text, {
      fontFamily: 'Georgia, serif', fontSize: big ? '14px' : '10px', fontStyle: 'bold', color,
      stroke: '#120c18', strokeThickness: 3, resolution: 3
    }).setOrigin(0.5, 1).setDepth(DEPTH.LABEL);
    this.scene.tweens.add({
      targets: t, y: y - 24, alpha: 0, duration: 800, ease: 'Cubic.easeOut', delay: 120, onComplete: () => t.destroy()
    });
  }

  deathPuff(x: number, y: number, tint = 0xdddddd): void {
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2;
      const p = this.scene.add.image(x, y - 6, 'fx_puff').setTint(tint).setAlpha(0.8).setDepth(DEPTH.FX).setScale(0.6);
      this.scene.tweens.add({
        targets: p, x: x + Math.cos(a) * 16, y: y - 6 + Math.sin(a) * 12 - 6, alpha: 0, scale: 1.4,
        duration: 450, ease: 'Quad.easeOut', onComplete: () => p.destroy()
      });
    }
  }

  /** Marola sob os pés ao andar na água rasa. */
  ripple(x: number, y: number): void {
    const r = this.scene.add.image(x, y - 1, 'fx_ripple').setAlpha(0.8).setScale(0.5).setDepth(y - 0.7);
    this.scene.tweens.add({ targets: r, scale: 1.5, alpha: 0, duration: 650, ease: 'Quad.easeOut', onComplete: () => r.destroy() });
  }

  /** Poeira levantada ao correr (cor segue o terreno). */
  dust(x: number, y: number, tint: number): void {
    for (let i = 0; i < 2; i++) {
      const p = this.scene.add.image(x + (Math.random() - 0.5) * 6, y - 1, 'fx_puff').setTint(tint).setAlpha(0.55).setScale(0.3).setDepth(y + 0.1);
      this.scene.tweens.add({ targets: p, x: p.x - 4 - Math.random() * 6, y: p.y - 4 - Math.random() * 4, alpha: 0, scale: 0.8, duration: 380, ease: 'Quad.easeOut', onComplete: () => p.destroy() });
    }
  }

  ring(x: number, y: number, tint = 0xffe08a): void {
    const r = this.scene.add.image(x, y, 'fx_ring').setTint(tint).setDepth(DEPTH.FX).setScale(0.3).setAlpha(0.9);
    this.scene.tweens.add({ targets: r, scale: 1.2, alpha: 0, duration: 600, ease: 'Quad.easeOut', onComplete: () => r.destroy() });
  }

  /** Brilho rápido branco/vermelho em um sprite. */
  flash(sprite: Phaser.GameObjects.Sprite, color = 0xffffff, ms = 110): void {
    sprite.setTintFill(color);
    this.scene.time.delayedCall(ms, () => {
      if (sprite.active) sprite.clearTint();
    });
  }
}
