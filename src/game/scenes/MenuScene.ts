import Phaser from 'phaser';
import { MainMenuUI } from '../ui/MainMenuUI';
import { setLight, uiRoot } from '../ui/dom';
import { GAME_H, GAME_W } from '../utils/constants';
import { mulberry32 } from '../utils/helpers';

/** Menu inicial: vale pré-histórico ao entardecer, com vulcão, dinossauros e vagalumes. */
export class MenuScene extends Phaser.Scene {
  private ui: MainMenuUI | null = null;

  constructor() {
    super('Menu');
  }

  create(): void {
    setLight('#ffffff');
    this.cameras.main.setZoom(1).setScroll(0, 0);
    this.cameras.main.fadeIn(500);
    this.paintBackground();
    this.ui = new MainMenuUI(uiRoot(), {
      onContinue: () => this.start('continue'),
      onNew: () => this.start('new')
    });
    this.events.once('shutdown', () => {
      this.ui?.destroy();
      this.ui = null;
    });
  }

  private start(mode: 'new' | 'continue'): void {
    this.ui?.destroy();
    this.ui = null;
    this.cameras.main.fadeOut(450, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('World', { mode }));
  }

  private paintBackground(): void {
    const g = this.add.graphics();
    // céu em faixas (degradê do roxo noturno ao laranja do horizonte)
    const stops: [number, number, number][] = [[22, 18, 58], [42, 31, 90], [138, 63, 106], [224, 132, 90]];
    const bands = 48;
    for (let i = 0; i < bands; i++) {
      const t = (i / (bands - 1)) * 3;
      const seg = Math.min(2, Math.floor(t));
      const f = t - seg;
      const A = stops[seg];
      const B = stops[seg + 1];
      g.fillStyle(Phaser.Display.Color.GetColor(
        Math.round(Phaser.Math.Linear(A[0], B[0], f)), Math.round(Phaser.Math.Linear(A[1], B[1], f)), Math.round(Phaser.Math.Linear(A[2], B[2], f))
      ), 1);
      g.fillRect(0, (GAME_H / bands) * i, GAME_W, GAME_H / bands + 1);
    }
    // estrelas
    const rng = mulberry32(7);
    for (let i = 0; i < 60; i++) {
      const s = this.add.image(rng() * GAME_W, rng() * GAME_H * 0.4, 'fx_spark').setAlpha(0.3 + rng() * 0.6).setScale(0.5 + rng() * 0.6);
      this.tweens.add({ targets: s, alpha: 0.1, duration: 900 + rng() * 1600, yoyo: true, repeat: -1, delay: rng() * 1500 });
    }
    // sol
    this.add.image(690, 330, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setScale(5.5).setAlpha(0.55);
    g.fillStyle(0xffe6a8, 1).fillCircle(690, 330, 46);
    g.fillStyle(0xfff6d8, 1).fillCircle(690, 330, 38);
    // nuvens
    for (let i = 0; i < 5; i++) {
      const c = this.add.image(rng() * GAME_W, 80 + rng() * 170, 'fx_puff').setScale(9 + rng() * 6, 1.6 + rng()).setAlpha(0.18).setTint(0xffc0a0);
      this.tweens.add({ targets: c, x: c.x + 60 + rng() * 80, duration: 18000 + rng() * 9000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    // montanhas
    const ridge = (base: number, amp: number, seed: number, color: number): void => {
      const pts: Phaser.Types.Math.Vector2Like[] = [{ x: 0, y: GAME_H }];
      for (let x = 0; x <= GAME_W; x += 16) {
        const y = base - amp * (0.5 + 0.5 * Math.sin(x * 0.006 + seed) * Math.sin(x * 0.0021 + seed * 2.1) + 0.25 * Math.sin(x * 0.019 + seed * 3));
        pts.push({ x, y });
      }
      pts.push({ x: GAME_W, y: GAME_H });
      g.fillStyle(color, 1).fillPoints(pts, true);
    };
    ridge(380, 120, 1.1, 0x5a3a78);
    ridge(430, 100, 3.7, 0x3d2a64);
    ridge(480, 70, 6.2, 0x251c47);
    // vulcão com brilho de lava e fumaça
    g.fillStyle(0x24182a, 1).fillPoints([
      { x: 20, y: GAME_H }, { x: 150, y: 360 }, { x: 205, y: 292 }, { x: 262, y: 292 }, { x: 318, y: 360 }, { x: 470, y: GAME_H }
    ], true);
    g.lineStyle(3, 0xe8631c, 0.9);
    g.lineBetween(214, 296, 190, 360);
    g.lineBetween(250, 296, 266, 372);
    g.lineBetween(232, 300, 236, 350);
    this.add.image(234, 292, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xff7a28).setScale(3.2).setAlpha(0.75);
    for (let i = 0; i < 7; i++) {
      const smoke = this.add.image(234, 288, 'fx_puff').setTint(0x3a2c3a).setAlpha(0).setScale(2.4);
      this.tweens.add({ targets: smoke, y: 140, x: 270 + rng() * 80, alpha: { from: 0.55, to: 0 }, scale: 7, duration: 7000, repeat: -1, delay: i * 1000 });
    }
    // brontossauros em silhueta no horizonte
    const sauro = (sx: number, sy: number, s: number): void => {
      g.fillStyle(0x1a1226, 1);
      g.fillEllipse(sx, sy, 90 * s, 34 * s);
      g.fillTriangle(sx + 30 * s, sy - 8 * s, sx + 52 * s, sy - 78 * s, sx + 42 * s, sy - 6 * s);
      g.fillEllipse(sx + 54 * s, sy - 80 * s, 16 * s, 8 * s);
      g.fillTriangle(sx - 40 * s, sy - 4 * s, sx - 100 * s, sy + 12 * s, sx - 36 * s, sy + 8 * s);
      for (const lx of [-26, -10, 14, 30]) g.fillRect(sx + lx * s, sy + 6 * s, 9 * s, 26 * s);
    };
    sauro(610, 472, 1);
    sauro(820, 480, 0.75);
    // cicadáceas em silhueta
    for (let i = 0; i < 22; i++) {
      const x = i * 46 + rng() * 24;
      const h = 40 + rng() * 70;
      const y = GAME_H - 6;
      g.fillStyle(0x120d1c, 1);
      g.fillRect(x - 2, y - h, 4, h + 6);
      for (let k = 0; k < 6; k++) {
        const ang = Math.PI + (k / 5) * Math.PI;
        const len = 22 + rng() * 14;
        const ex = x + Math.cos(ang) * len;
        const ey = y - h + Math.sin(ang) * len * 0.55 + 10;
        g.fillTriangle(x, y - h, ex, ey, ex + 3, ey + 7);
      }
    }
    g.fillStyle(0x0a0710, 1).fillRect(0, GAME_H - 8, GAME_W, 8);
    // pteranodontes cruzando o céu
    for (let i = 0; i < 4; i++) {
      const p = this.add.graphics();
      p.fillStyle(0x140e1c, 1);
      p.fillTriangle(0, 0, -22, -9, -14, 3);
      p.fillTriangle(0, 0, 22, -9, 14, 3);
      p.fillTriangle(0, -2, 20, 2, 2, 4);
      p.fillTriangle(-3, -3, -12, -10, 0, 0);
      p.setPosition(-60, 120 + i * 38 + rng() * 20);
      this.tweens.add({ targets: p, x: GAME_W + 60, y: p.y - 30 + rng() * 60, duration: 16000 + rng() * 6000, repeat: -1, delay: i * 4200 });
      this.tweens.add({ targets: p, scaleY: 0.45, duration: 380, yoyo: true, repeat: -1 });
    }
    // vagalumes
    for (let i = 0; i < 28; i++) {
      const f = this.add.image(rng() * GAME_W, GAME_H * 0.55 + rng() * GAME_H * 0.42, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0a0).setScale(0.07 + rng() * 0.05).setAlpha(0);
      this.tweens.add({ targets: f, alpha: 0.9, duration: 700 + rng() * 900, yoyo: true, repeat: -1, delay: rng() * 2000 });
      this.tweens.add({ targets: f, x: f.x + (rng() - 0.5) * 120, y: f.y + (rng() - 0.5) * 70, duration: 4000 + rng() * 4000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }
}
