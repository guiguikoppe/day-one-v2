import Phaser from 'phaser';
import type { Dir } from '../art/characters';
import { ensurePlayerOutfit } from '../art/SpriteFactory';
import { CombatSystem } from '../systems/CombatSystem';
import type { GameState } from '../systems/GameState';
import type { WorldSystem } from '../systems/WorldSystem';
import { TERRAIN_SPEED } from '../utils/constants';
import { approach } from '../utils/helpers';

const ATTACK_TIME = 0.28;
const ATTACK_HIT_AT = 0.1;

export class Player {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly radius = 7;
  x: number;
  y: number;
  facing: Dir = 'down';
  /** direção unitária do último movimento/ataque */
  fx = 0;
  fy = 1;
  state: 'idle' | 'walk' | 'attack' = 'idle';
  attackT = 0;
  cooldown = 0;
  invuln = 0;
  sprinting = false;
  dead = false;
  private shadow: Phaser.GameObjects.Image;
  private scene: Phaser.Scene;
  /** chave da textura do jogador com o equipamento atual desenhado no sprite */
  private skin = 'player';
  private gearSig = '';
  private game: GameState;
  private vx = 0;
  private vy = 0;
  private kbx = 0;
  private kby = 0;
  private exhausted = false;
  private energyDelay = 0;
  private attackHit = false;
  private blink = 0;
  private dodgeT = 0;
  private dodgeCd = 0;
  private dodgeDx = 0;
  private dodgeDy = 0;

  constructor(scene: Phaser.Scene, game: GameState, x: number, y: number) {
    this.game = game;
    this.x = x;
    this.y = y;
    this.scene = scene;
    this.shadow = scene.add.image(x, y, 'shadow');
    this.skin = this.syncOutfit();
    this.sprite = scene.add.sprite(x, y, this.skin, 'idle_down_0').setOrigin(0.5, 0.95);
    this.sprite.play(`${this.skin}_idle_down`);
  }

  /** true durante a rolagem de esquiva (não pode ser atingido). */
  get dodging(): boolean {
    return this.dodgeT > 0;
  }

  /** Rola na direção do movimento (ou da frente). Custa energia, tem recarga e dá invulnerabilidade curta. */
  tryDodge(ax: number, ay: number, cost = 16): boolean {
    const g = this.game;
    if (this.dead || this.dodgeCd > 0 || this.dodgeT > 0 || g.status.stun > 0 || g.energy < cost) return false;
    const len = Math.hypot(ax, ay);
    this.dodgeDx = len > 0 ? ax / len : this.fx;
    this.dodgeDy = len > 0 ? ay / len : this.fy;
    this.setFacing(this.dodgeDx, this.dodgeDy);
    g.energy = Math.max(0, g.energy - cost);
    this.energyDelay = 0.9;
    this.dodgeT = 0.24;
    this.dodgeCd = 0.75;
    this.invuln = Math.max(this.invuln, 0.3);
    this.state = 'idle';
    this.attackT = 0;
    return true;
  }

  teleport(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.vx = this.vy = this.kbx = this.kby = 0;
  }

  setFacing(dx: number, dy: number): void {
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return;
    this.fx = dx / len;
    this.fy = dy / len;
    this.facing = Math.abs(dx) >= Math.abs(dy) * 0.7 ? 'side' : dy > 0 ? 'down' : 'up';
  }

  /** Inicia um ataque se possível. Retorna true se começou. */
  tryAttack(cooldownSec: number, energyCost: number = CombatSystem.ENERGY_COST): boolean {
    if (this.dead || this.state === 'attack' || this.cooldown > 0 || this.dodgeT > 0 || this.game.status.stun > 0) return false;
    if (this.game.energy < Math.min(energyCost, 5)) return false;
    this.game.energy = Math.max(0, this.game.energy - energyCost);
    this.energyDelay = 0.9;
    this.state = 'attack';
    this.attackT = 0;
    this.attackHit = false;
    this.cooldown = cooldownSec;
    this.sprite.play(`${this.skin}_attack_${this.facing}`);
    return true;
  }

  hurt(amount: number, fromX: number, fromY: number, kb = 170): void {
    this.game.hp = Math.max(0, this.game.hp - amount);
    this.invuln = 0.7;
    const dx = this.x - fromX;
    const dy = this.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    this.kbx = (dx / d) * kb;
    this.kby = (dy / d) * kb;
  }

  update(dt: number, ax: number, ay: number, wantSprint: boolean, world: WorldSystem, onHitFrame: () => void): void {
    const g = this.game;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    const stunned = g.status.stun > 0;
    if (stunned) {
      ax = 0;
      ay = 0;
      wantSprint = false;
    }

    if (this.dead) {
      this.vx = this.vy = 0;
    } else {
      const len = Math.hypot(ax, ay);
      const dx = len > 0 ? ax / len : 0;
      const dy = len > 0 ? ay / len : 0;
      const terr = TERRAIN_SPEED[world.terrainAt(this.x, this.y)] || 1;

      this.sprinting = wantSprint && len > 0 && !this.exhausted && g.energy > 1 && this.state !== 'attack';
      const slow = g.status.slow > 0 ? 0.6 : 1;
      const max = g.speed * terr * slow * (this.sprinting ? 1.55 : 1) * (this.state === 'attack' ? 0.35 : 1);
      const acc = (len > 0 ? 1600 : 2100) * dt;
      if (this.dodgeT > 0) {
        this.dodgeT -= dt;
        this.vx = this.dodgeDx * 430;
        this.vy = this.dodgeDy * 430;
      } else {
        this.vx = approach(this.vx, dx * max, acc);
        this.vy = approach(this.vy, dy * max, acc);
      }

      const mx = (this.vx + this.kbx) * dt;
      const my = (this.vy + this.kby) * dt;
      const mv = world.move(this.x, this.y, mx, my, this.radius);
      if (Math.abs(mx) > 0.001 && mv.x === this.x) this.vx = 0;
      if (Math.abs(my) > 0.001 && mv.y === this.y) this.vy = 0;
      this.x = mv.x;
      this.y = mv.y;
      const decay = Math.exp(-dt * 12);
      this.kbx *= decay;
      this.kby *= decay;

      // energia
      if (this.sprinting) {
        g.energy = Math.max(0, g.energy - 20 * dt);
        this.energyDelay = 0.8;
        if (g.energy <= 0.5) this.exhausted = true;
      } else {
        this.energyDelay -= dt;
        if (this.energyDelay <= 0) g.energy = Math.min(g.maxEnergy, g.energy + 16 * dt);
        if (this.exhausted && g.energy >= 25) this.exhausted = false;
      }

      if (len > 0 && this.state !== 'attack' && this.dodgeT <= 0) this.setFacing(dx, dy);

      if (this.state === 'attack') {
        this.attackT += dt;
        if (!this.attackHit && this.attackT >= ATTACK_HIT_AT) {
          this.attackHit = true;
          onHitFrame();
        }
        if (this.attackT >= ATTACK_TIME) this.state = 'idle';
      }
      if (this.state !== 'attack') this.state = Math.hypot(this.vx, this.vy) > 10 ? 'walk' : 'idle';
    }

    // animação (a textura muda quando o equipamento muda)
    this.syncOutfit();
    if (this.state !== 'attack') {
      const key = `${this.skin}_${this.state}_${this.facing}`;
      if (this.sprite.anims.currentAnim?.key !== key) this.sprite.play(key);
      this.sprite.anims.timeScale = this.sprinting ? 1.5 : 1;
    }
    this.sprite.setFlipX(this.facing === 'side' && this.fx < 0);

    // piscar ao ser ferido
    this.blink += dt;
    this.sprite.setAlpha(this.dodgeT > 0 ? 0.5 : this.invuln > 0 && Math.floor(this.blink * 20) % 2 === 0 ? 0.35 : 1);

    this.sprite.setPosition(this.x, this.y);
    this.sprite.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y - 1).setDepth(this.y - 0.5);
    g.x = this.x;
    g.y = this.y;
  }

  /** Garante a textura com o equipamento atual (armas/armadura/elmo/amuleto são desenhados no sprite). */
  private syncOutfit(): string {
    const eq = this.game.inv.equipment;
    const sig = `${eq.weapon}|${eq.head}|${eq.body}|${eq.boots}|${eq.shield}|${eq.accessory}`;
    if (sig !== this.gearSig) {
      this.gearSig = sig;
      this.skin = ensurePlayerOutfit(this.scene, eq);
    }
    return this.skin;
  }

  setDead(dead: boolean): void {
    this.dead = dead;
    this.sprite.setAngle(dead ? 90 : 0);
    if (!dead) this.state = 'idle';
  }
}
