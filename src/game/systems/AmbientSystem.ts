import Phaser from 'phaser';
import { DEPTH, TERRAIN as T } from '../utils/constants';
import type { WorldSystem } from './WorldSystem';

type Kind = 'butterfly' | 'firefly' | 'ember' | 'ash' | 'leaf' | 'bird';

interface Mote {
  kind: Kind;
  obj: Phaser.GameObjects.Image;
  shadow?: Phaser.GameObjects.Image;
  x: number; y: number; vx: number; vy: number;
  t: number; life: number; phase: number; hover: number;
}

const TARGET: Record<Kind, (night: number) => number> = {
  butterfly: (n) => (n < 0.3 ? 7 : 0),
  firefly: (n) => (n > 0.45 ? 16 : 0),
  ember: () => 26,
  ash: () => 12,
  leaf: (n) => (n < 0.6 ? 5 : 2),
  bird: (n) => (n < 0.3 ? 1 : 0)
};

const BUTTERFLY_TINTS = [0xffd84a, 0xff9ac0, 0xa8ccff, 0xffffff, 0xffa05a, 0xc6a0ff];

/**
 * Vida ambiente leve (poucas dezenas de sprites por vez, só ao redor da câmera):
 * borboletas de dia, vaga-lumes à noite, brasas e cinzas, folhas caindo na selva e pássaros com sombra.
 */
export class AmbientSystem {
  private scene: Phaser.Scene;
  private wsys: WorldSystem;
  private motes: Mote[] = [];
  private spawnT = 0;
  private emberT = 0;
  private birdT = 12;

  constructor(scene: Phaser.Scene, wsys: WorldSystem) {
    this.scene = scene;
    this.wsys = wsys;
  }

  private count(kind: Kind): number {
    let n = 0;
    for (const m of this.motes) if (m.kind === kind) n++;
    return n;
  }

  update(dt: number, px: number, py: number, view: Phaser.Geom.Rectangle, night: number): void {
    const x0 = view.x - 60;
    const y0 = view.y - 60;
    const x1 = view.right + 60;
    const y1 = view.bottom + 60;

    // brasas subindo das fogueiras próximas
    this.emberT -= dt;
    if (this.emberT <= 0) {
      this.emberT = 0.11;
      const fires = this.wsys.firesNear(px, py, 420);
      if (fires.length > 0 && this.count('ember') < TARGET.ember(night)) {
        const f = fires[Math.floor(Math.random() * fires.length)];
        this.spawn('ember', f.x + (Math.random() - 0.5) * 8, f.y - 6);
      }
    }

    // reposição gradual dos demais tipos
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 0.18;
      const kinds: Kind[] = ['butterfly', 'firefly', 'ash', 'leaf'];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      if (this.count(kind) < TARGET[kind](night)) {
        const sx = x0 + Math.random() * (x1 - x0);
        const sy = y0 + Math.random() * (y1 - y0);
        const t = this.wsys.terrainAt(sx, sy);
        const ok = kind === 'butterfly' ? t === T.GRASS || t === T.FOREST
          : kind === 'firefly' ? t === T.GRASS || t === T.FOREST || t === T.SAND
            : kind === 'ash' ? t === T.SNOW || t === T.CLIFF
              : t === T.FOREST;
        if (ok) this.spawn(kind, sx, sy);
      }
    }
    this.birdT -= dt;
    if (this.birdT <= 0) {
      this.birdT = 18 + Math.random() * 25;
      if (this.count('bird') < TARGET.bird(night)) {
        const fromLeft = Math.random() < 0.5;
        this.spawn('bird', fromLeft ? x0 - 30 : x1 + 30, view.y + Math.random() * view.height, fromLeft ? 1 : -1);
      }
    }

    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.t += dt;
      this.step(m, dt, night);
      const far = m.x < x0 - 160 || m.x > x1 + 160 || m.y < y0 - 160 || m.y > y1 + 160;
      if (m.t >= m.life || far || (m.kind === 'butterfly' && night > 0.35) || (m.kind === 'firefly' && night < 0.3)) {
        m.obj.destroy();
        m.shadow?.destroy();
        this.motes.splice(i, 1);
      }
    }
  }

  private spawn(kind: Kind, x: number, y: number, dir = 1): void {
    let obj: Phaser.GameObjects.Image;
    const m: Mote = { kind, obj: null as never, x, y, vx: 0, vy: 0, t: 0, life: 8, phase: Math.random() * 6.28, hover: 0 };
    switch (kind) {
      case 'butterfly': {
        const s = this.scene.add.sprite(x, y, 'amb_butterfly_sheet', 'f0').setTint(BUTTERFLY_TINTS[Math.floor(Math.random() * BUTTERFLY_TINTS.length)]);
        s.play({ key: 'amb_butterfly', startFrame: Math.floor(Math.random() * 3) });
        obj = s;
        m.life = 14 + Math.random() * 10;
        m.hover = 10 + Math.random() * 12;
        const a = Math.random() * 6.28;
        m.vx = Math.cos(a) * 16; m.vy = Math.sin(a) * 12;
        break;
      }
      case 'firefly':
        obj = this.scene.add.image(x, y, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xd8ff72).setScale(0.1);
        m.life = 12 + Math.random() * 10;
        m.hover = 6 + Math.random() * 14;
        m.vx = (Math.random() - 0.5) * 10; m.vy = (Math.random() - 0.5) * 8;
        break;
      case 'ember':
        obj = this.scene.add.image(x, y, 'fx_spark').setBlendMode(Phaser.BlendModes.ADD).setTint(Math.random() < 0.5 ? 0xff9a2a : 0xffd23a);
        m.life = 1 + Math.random() * 1.2;
        m.vx = (Math.random() - 0.5) * 14; m.vy = -(16 + Math.random() * 18);
        break;
      case 'ash':
        obj = this.scene.add.image(x, y, 'fx_spark').setTint(0x9a94a8).setAlpha(0.7).setScale(0.6);
        m.life = 6 + Math.random() * 4;
        m.vx = 7 + Math.random() * 6; m.vy = 6 + Math.random() * 6;
        break;
      case 'leaf':
        obj = this.scene.add.image(x, y - 40, 'amb_leaf').setTint([0x6fa83a, 0xb88a3a, 0x8a6a2a, 0x4f8a3a][Math.floor(Math.random() * 4)]);
        m.life = 6 + Math.random() * 3;
        m.hover = 38;
        m.vx = 4 + Math.random() * 6; m.vy = 12 + Math.random() * 6;
        break;
      case 'bird': {
        const s = this.scene.add.sprite(x, y, 'amb_bird_sheet', 'f0');
        s.play({ key: 'amb_bird', startFrame: Math.floor(Math.random() * 3) });
        s.setFlipX(dir < 0).setScale(1.2);
        obj = s;
        m.shadow = this.scene.add.image(x, y + 44, 'shadow').setAlpha(0.3).setScale(0.6).setDepth(2);
        m.life = 20;
        m.hover = 44;
        m.vx = dir * (55 + Math.random() * 20); m.vy = (Math.random() - 0.5) * 8;
        break;
      }
    }
    m.obj = obj;
    obj.setDepth(kind === 'bird' ? DEPTH.FX - 200 : kind === 'leaf' ? DEPTH.FX - 300 : DEPTH.FX - 400);
    this.motes.push(m);
  }

  private step(m: Mote, dt: number, night: number): void {
    const o = m.obj;
    switch (m.kind) {
      case 'butterfly': {
        // trajetória errática: o rumo muda suavemente com o tempo
        const a = Math.sin(m.t * 1.3 + m.phase) * 2.4 + Math.cos(m.t * 0.7 + m.phase * 2) * 1.8;
        m.vx += Math.cos(a) * 40 * dt;
        m.vy += Math.sin(a) * 40 * dt;
        const sp = Math.hypot(m.vx, m.vy) || 1;
        const max = 26;
        if (sp > max) { m.vx = (m.vx / sp) * max; m.vy = (m.vy / sp) * max; }
        m.x += m.vx * dt; m.y += m.vy * dt;
        o.setPosition(m.x, m.y - m.hover - Math.sin(m.t * 4 + m.phase) * 3);
        (o as Phaser.GameObjects.Sprite).setFlipX(m.vx < 0);
        o.setAlpha(Math.min(1, m.t * 2, (m.life - m.t) * 2));
        break;
      }
      case 'firefly': {
        m.vx += (Math.random() - 0.5) * 30 * dt;
        m.vy += (Math.random() - 0.5) * 30 * dt;
        m.vx *= 0.98; m.vy *= 0.98;
        m.x += m.vx * dt; m.y += m.vy * dt;
        o.setPosition(m.x, m.y - m.hover);
        const blink = Math.max(0, Math.sin(m.t * 2.6 + m.phase));
        o.setAlpha(Math.min(1, m.t, m.life - m.t) * (0.2 + 0.8 * blink) * Math.min(1, night * 1.6));
        break;
      }
      case 'ember':
        m.vx += Math.sin(m.t * 9 + m.phase) * 20 * dt;
        m.x += m.vx * dt; m.y += m.vy * dt;
        o.setPosition(m.x, m.y);
        o.setAlpha(1 - m.t / m.life);
        break;
      case 'ash':
        m.x += (m.vx + Math.sin(m.t * 1.4 + m.phase) * 4) * dt;
        m.y += m.vy * dt;
        o.setPosition(m.x, m.y);
        o.setAlpha(Math.min(0.7, m.t, m.life - m.t));
        break;
      case 'leaf':
        m.x += (m.vx + Math.sin(m.t * 2.2 + m.phase) * 14) * dt;
        m.y += m.vy * dt;
        o.setPosition(m.x, m.y - Math.max(0, m.hover - m.t * 14));
        o.setRotation(Math.sin(m.t * 3 + m.phase) * 0.9);
        o.setAlpha(Math.min(1, m.t * 2, (m.life - m.t) * 1.5));
        break;
      case 'bird':
        m.x += m.vx * dt; m.y += m.vy * dt;
        o.setPosition(m.x, m.y - m.hover);
        m.shadow?.setPosition(m.x, m.y + 2);
        break;
    }
  }

  destroy(): void {
    for (const m of this.motes) { m.obj.destroy(); m.shadow?.destroy(); }
    this.motes = [];
  }
}
