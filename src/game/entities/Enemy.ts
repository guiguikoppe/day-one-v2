import Phaser from 'phaser';
import { CREATURE_ART } from '../art/creatures';
import type { CreatureDef, CreatureMove } from '../data/types';
import { balance } from '../systems/Balance';
import type { WorldSystem } from '../systems/WorldSystem';
import { approach } from '../utils/helpers';
import type { Player } from './Player';

export type EnemyState = 'patrol' | 'chase' | 'windup' | 'dash' | 'recover' | 'return' | 'siege' | 'flee' | 'march' | 'dead';
type AttackKind = 'move' | 'siege' | 'wall';

export interface EnemyOpts {
  /** multiplicador de vida/dano da região */
  power?: number;
  /** "Alfa": mais vida, dano, XP e saque */
  elite?: boolean;
  /** criatura de horda: marcha até este ponto (px) e ataca a Brasa */
  raidTarget?: { x: number; y: number };
  /** manada em migração: caminha até este ponto (px) sem se importar com o jogador */
  marchTarget?: { x: number; y: number };
}

export interface EnemyCallbacks {
  /** golpe que acerta (mordida, varrida, pisão, fim de bote). A cena resolve a geometria. */
  attack: (e: Enemy, move: CreatureMove) => void;
  /** projétil (cuspe) */
  shoot: (e: Enemy, tx: number, ty: number, move: CreatureMove) => void;
  /** golpe na Brasa Mãe (hordas) */
  siege: (e: Enemy) => void;
  /** golpe na paliçada quando bloqueado (hordas) */
  wall: (e: Enemy) => void;
  /** chefe entrou em fúria */
  enrage: (e: Enemy) => void;
  /** investida bateu na parede: a criatura fica atordoada (abertura para o jogador) */
  crash: (e: Enemy) => void;
}

/** Área de perigo mostrada no chão durante o aviso de um ataque. */
export interface Telegraph {
  kind: 'cone' | 'circle' | 'line';
  x: number;
  y: number;
  dx: number;
  dy: number;
  range: number;
  width: number;
  /** progresso do aviso 0..1 */
  p: number;
}

const DASH_TIME: Record<string, number> = { lunge: 0.25, swoop: 0.32, charge: 0.55 };

export class Enemy {
  readonly def: CreatureDef;
  readonly sprite: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  hp: number;
  readonly maxHp: number;
  readonly power: number;
  readonly elite: boolean;
  /** dano já com dificuldade, região e elite */
  readonly damage: number;
  readonly raidTarget: { x: number; y: number } | null;
  readonly marchTarget: { x: number; y: number } | null;
  state: EnemyState = 'patrol';
  barTimer = 0;
  enraged = false;
  /** mais perceptivos à noite/chuva de cinzas (ajustado pela cena) */
  aggroMul = 1;
  /** direção (unitária) do golpe, travada no fim do aviso */
  aimX = 1;
  aimY = 0;
  /** chegou ao destino da marcha (a cena remove) */
  arrived = false;
  private shadow: Phaser.GameObjects.Image;
  private homeX: number;
  private homeY: number;
  private vx = 0;
  private vy = 0;
  private kbx = 0;
  private kby = 0;
  private pt: { x: number; y: number } | null = null;
  private patrolWait = 0;
  private patrolMoveT = 0;
  private stateT = 0;
  private noAggro = 0;
  private provoked = false;
  private respawnT = 0;
  private phase = Math.random() * 10;
  private shown = true;
  private t = 0;
  private attackKind: AttackKind = 'move';
  private move: CreatureMove | null = null;
  private windupTotal = 1;
  private lastMove: CreatureMove | null = null;
  private dashT = 0;
  private dashDur = 0.3;
  private dashHit = false;
  private stuckT = 0;
  private pendingEnrage = false;
  private pendingCrash = false;
  private fleeT = 0;
  private flankAngle = (Math.random() - 0.5) * 1.8;
  private baseTint: number | null = null;
  private baseScale = 1;

  constructor(scene: Phaser.Scene, def: CreatureDef, x: number, y: number, opts: EnemyOpts = {}) {
    this.def = def;
    this.x = this.homeX = x;
    this.y = this.homeY = y;
    this.power = opts.power ?? 1;
    this.elite = !!opts.elite;
    const b = balance();
    const harmless = def.behavior === 'peaceful' || def.behavior === 'skittish';
    const eliteHp = this.elite ? 1.8 : 1;
    const eliteDmg = this.elite ? 1.35 : 1;
    this.hp = this.maxHp = Math.max(1, Math.round(def.hp * this.power * (harmless ? 1 : b.hp) * eliteHp));
    this.damage = Math.max(1, Math.round(def.damage * this.power * (harmless ? 1 : b.dmg) * eliteDmg));
    this.raidTarget = opts.raidTarget ?? null;
    this.marchTarget = opts.marchTarget ?? null;
    if (this.raidTarget) this.state = 'siege';
    if (this.marchTarget) this.state = 'march';
    const art = CREATURE_ART[def.sprite] ?? CREATURE_ART.compy;
    this.baseScale = (def.scale ?? 1) * (this.elite ? 1.14 : 1);
    this.shadow = scene.add.image(x, y, 'shadow').setScale((art.w / 28) * this.baseScale);
    this.sprite = scene.add.sprite(x, y, `cr_${def.sprite}`, 'f0').setOrigin(0.5, art.feetY / art.h).setScale(this.baseScale);
    this.sprite.play(`cr_${def.sprite}_move`);
    if (def.tint) this.baseTint = parseInt(def.tint.replace('#', ''), 16);
    else if (this.elite) this.baseTint = 0xffb59a;
    if (this.elite) this.shadow.setTint(0xff3a2a);
    this.restoreTint();
    this.patrolWait = Math.random() * 2;
  }

  get alive(): boolean {
    return this.state !== 'dead';
  }

  get isBoss(): boolean {
    return !!this.def.boss;
  }

  /** hostil = ataca o jogador quando perto */
  get hostile(): boolean {
    return this.def.behavior === 'aggressive' || this.def.behavior === 'defensive';
  }

  /** nome para a interface (chefes e Alfas) */
  get displayName(): string {
    return this.elite ? `Alfa · ${this.def.name}` : this.def.name;
  }

  private restoreTint(): void {
    if (this.baseTint !== null) this.sprite.setTint(this.baseTint);
    else this.sprite.clearTint();
  }

  private setShown(v: boolean): void {
    if (this.shown === v) return;
    this.shown = v;
    this.sprite.setVisible(v);
    this.shadow.setVisible(v);
  }

  // ---------------------------------------------------------------- repertório
  private moves(): CreatureMove[] {
    const base: CreatureMove[] = this.def.moves ?? (this.def.ranged ? [{ kind: 'spit', weight: 1 }, { kind: 'bite', weight: 0.4 }] : [{ kind: 'bite', weight: 1 }]);
    return this.enraged && this.def.enragedMoves ? [...base, ...this.def.enragedMoves] : base;
  }

  private reach(m: CreatureMove): number {
    switch (m.kind) {
      case 'bite': return m.range ?? this.def.attackRange * 1.2;
      case 'sweep': return m.radius ?? 70;
      case 'stomp': return m.radius ?? 80;
      case 'spit': return this.def.ranged?.range ?? 180;
      default: return (m.dash ?? 100) * 1.4;
    }
  }

  private pickMove(pd: number): CreatureMove | null {
    const list = this.moves().filter((m) => pd >= (m.minRange ?? 0) && pd <= (m.maxRange ?? this.reach(m)) && (m.kind !== 'spit' || !!this.def.ranged));
    if (list.length === 0) return null;
    let total = 0;
    const w = list.map((m) => {
      const v = (m.weight ?? 1) * (m === this.lastMove && list.length > 1 ? 0.35 : 1);
      total += v;
      return v;
    });
    let r = Math.random() * total;
    for (let i = 0; i < list.length; i++) {
      r -= w[i];
      if (r <= 0) return list[i];
    }
    return list[0];
  }

  private beginMove(m: CreatureMove, player: Player): void {
    this.state = 'windup';
    this.attackKind = 'move';
    this.move = m;
    this.lastMove = m;
    this.windupTotal = Math.max(0.12, ((m.windup ?? this.def.attackWindup) / 1000) * (this.enraged ? 0.8 : 1));
    this.stateT = this.windupTotal;
    this.aim(player.x - this.x, player.y - this.y);
    this.flankAngle = (Math.random() - 0.5) * 1.8;
  }

  private beginSpecial(kind: AttackKind): void {
    this.state = 'windup';
    this.attackKind = kind;
    this.move = null;
    this.windupTotal = Math.max(0.12, (this.def.attackWindup / 1000) * (this.enraged ? 0.8 : 1));
    this.stateT = this.windupTotal;
  }

  private aim(dx: number, dy: number): void {
    const d = Math.hypot(dx, dy) || 1;
    this.aimX = dx / d;
    this.aimY = dy / d;
  }

  /** Área de perigo para desenhar no chão (apenas durante o aviso). */
  telegraph(): Telegraph | null {
    if (this.state !== 'windup' || !this.move || this.attackKind !== 'move') return null;
    const m = this.move;
    const p = Math.min(1, 1 - this.stateT / this.windupTotal);
    const base = { x: this.x, y: this.y, dx: this.aimX, dy: this.aimY, p };
    switch (m.kind) {
      case 'bite': return { ...base, kind: 'cone', range: this.reach(m) + 8, width: 0 };
      case 'sweep':
      case 'stomp': return { ...base, kind: 'circle', range: m.radius ?? 80, width: 0 };
      case 'spit': return { ...base, kind: 'line', range: this.def.ranged?.range ?? 180, width: 14 };
      default: return { ...base, kind: 'line', range: m.dash ?? 100, width: m.kind === 'charge' ? 34 : 26 };
    }
  }

  // ---------------------------------------------------------------- IA
  update(dt: number, player: Player, world: WorldSystem, near: boolean, cb: EnemyCallbacks): void {
    const def = this.def;
    if (this.state === 'dead') {
      if (def.respawn > 0) {
        this.respawnT -= dt;
        if (this.respawnT <= 0) this.revive();
      }
      return;
    }
    if (!near) {
      this.setShown(false);
      return;
    }
    this.setShown(true);
    this.t += dt;
    this.barTimer = Math.max(0, this.barTimer - dt);
    this.noAggro = Math.max(0, this.noAggro - dt);
    if (this.pendingEnrage) {
      this.pendingEnrage = false;
      cb.enrage(this);
    }
    if (this.pendingCrash) {
      this.pendingCrash = false;
      cb.crash(this);
    }

    const aggroRange = def.aggroRange * this.aggroMul * balance().aggro;
    const pdx = player.x - this.x;
    const pdy = player.y - this.y;
    const pd = Math.hypot(pdx, pdy) || 1;
    const hx = this.homeX - this.x;
    const hy = this.homeY - this.y;
    const homeD = Math.hypot(hx, hy) || 1;
    const speedMul = this.enraged ? 1.25 : 1;
    let mvx = 0;
    let mvy = 0;
    let speed = 0;
    let forced = false; // movimento já definido (dash) e sem aceleração suave

    switch (this.state) {
      case 'patrol': {
        if (def.behavior === 'skittish' && !player.dead && pd <= aggroRange) {
          this.state = 'flee';
          this.fleeT = 2.2;
          break;
        }
        const aggro = this.hostile && !player.dead && this.noAggro <= 0 &&
          ((def.behavior === 'aggressive' && pd <= aggroRange) || (this.provoked && pd <= def.leash));
        if (aggro) {
          this.state = 'chase';
          break;
        }
        if (this.patrolWait > 0) {
          this.patrolWait -= dt;
          break;
        }
        if (!this.pt) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.random() * def.patrolRadius;
          this.pt = { x: this.homeX + Math.cos(a) * d, y: this.homeY + Math.sin(a) * d };
          this.patrolMoveT = 0;
        }
        const ddx = this.pt.x - this.x;
        const ddy = this.pt.y - this.y;
        const dd = Math.hypot(ddx, ddy) || 1;
        this.patrolMoveT += dt;
        if (dd < 5 || this.patrolMoveT > 4) {
          this.pt = null;
          this.patrolWait = 0.8 + Math.random() * 2.2;
          break;
        }
        mvx = ddx / dd;
        mvy = ddy / dd;
        speed = def.speed * 0.4;
        break;
      }
      case 'flee': {
        this.fleeT -= dt;
        mvx = -pdx / pd;
        mvy = -pdy / pd;
        speed = def.speed * 1.15;
        if (this.fleeT <= 0 && pd > aggroRange * 0.9) {
          this.state = 'patrol';
          this.patrolWait = 1;
          this.pt = null;
        } else if (this.fleeT <= 0) this.fleeT = 0.5;
        break;
      }
      case 'march': {
        const tgt = this.marchTarget;
        if (!tgt) {
          this.state = 'patrol';
          break;
        }
        const dx = tgt.x - this.x;
        const dy = tgt.y - this.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 40) {
          this.arrived = true;
          break;
        }
        mvx = dx / d;
        mvy = dy / d;
        speed = def.speed * 0.6;
        break;
      }
      case 'chase': {
        const lost = this.raidTarget ? pd > aggroRange * 1.8 : homeD > def.leash || pd > def.leash * 1.2;
        if (player.dead || lost) {
          this.state = this.raidTarget ? 'siege' : 'return';
          this.noAggro = 2;
          this.provoked = false;
          break;
        }
        const m = this.pickMove(pd);
        if (m) {
          this.beginMove(m, player);
          break;
        }
        const ranged = def.ranged;
        if (ranged && pd < ranged.range * 0.4) {
          mvx = -pdx / pd;
          mvy = -pdy / pd;
          speed = def.speed * 0.7 * speedMul;
          break;
        }
        let tx = pdx;
        let ty = pdy;
        if (def.flank && pd > 90) {
          // cerca pelos lados: mira num ponto ao redor do jogador
          const ca = Math.cos(this.flankAngle);
          const sa = Math.sin(this.flankAngle);
          const ux = -pdx / pd;
          const uy = -pdy / pd;
          tx = pdx + (ux * ca - uy * sa) * 70;
          ty = pdy + (ux * sa + uy * ca) * 70;
        }
        const td = Math.hypot(tx, ty) || 1;
        mvx = tx / td;
        mvy = ty / td;
        speed = def.speed * speedMul;
        break;
      }
      case 'siege': {
        const tgt = this.raidTarget;
        if (!tgt) {
          this.state = 'patrol';
          break;
        }
        if (!player.dead && this.noAggro <= 0 && pd <= aggroRange * 1.2) {
          this.state = 'chase';
          break;
        }
        const dx = tgt.x - this.x;
        const dy = tgt.y - this.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d <= def.attackRange + 26) {
          this.beginSpecial('siege');
          break;
        }
        mvx = dx / d;
        mvy = dy / d;
        speed = def.speed * speedMul;
        break;
      }
      case 'windup': {
        this.stateT -= dt;
        const p = 1 - this.stateT / this.windupTotal;
        if (p < 0.6 && this.attackKind === 'move') this.aim(pdx, pdy); // segue o jogador até 60% do aviso, depois trava
        this.sprite.setTint(Math.floor(this.t * 16) % 2 === 0 ? 0xff7a7a : 0xffffff);
        if (this.stateT <= 0) {
          this.restoreTint();
          this.finishWindup(cb);
        }
        break;
      }
      case 'dash': {
        const m = this.move;
        if (!m) {
          this.state = 'recover';
          this.stateT = 0.5;
          break;
        }
        this.dashT += dt;
        const sp = (m.dash ?? 100) / this.dashDur;
        const before = { x: this.x, y: this.y };
        const mv = world.move(this.x, this.y, this.aimX * sp * dt, this.aimY * sp * dt, def.size, m.kind === 'swoop' || !!def.flying);
        this.x = mv.x;
        this.y = mv.y;
        forced = true;
        this.vx = this.aimX * sp;
        this.vy = this.aimY * sp;
        if (!this.dashHit && !player.dead && Math.hypot(player.x - this.x, player.y - this.y) < def.size + 16) {
          this.dashHit = true;
          cb.attack(this, m);
        }
        const expected = sp * dt;
        const moved = Math.hypot(this.x - before.x, this.y - before.y);
        const crashed = m.kind === 'charge' && expected > 0 && moved < expected * 0.3;
        if (crashed || this.dashT >= this.dashDur) {
          this.state = 'recover';
          this.stateT = (def.attackCooldown / 1000) * (m.recover ?? 1) * (this.enraged ? 0.7 : 1);
          if (crashed && !this.dashHit) {
            this.stateT = 1.9;
            this.pendingCrash = true;
          }
          this.vx = this.vy = 0;
        }
        break;
      }
      case 'recover': {
        this.stateT -= dt;
        if (this.stateT <= 0) this.state = player.dead ? (this.raidTarget ? 'siege' : 'return') : this.raidTarget && pd > aggroRange * 1.2 ? 'siege' : this.hostile ? 'chase' : 'patrol';
        break;
      }
      case 'return': {
        if (homeD < 10) {
          this.state = 'patrol';
          this.hp = this.maxHp;
          this.patrolWait = 1;
          this.pt = null;
          break;
        }
        mvx = hx / homeD;
        mvy = hy / homeD;
        speed = def.speed * 1.2;
        break;
      }
      default:
        break;
    }

    if (def.flying && speed > 0 && !forced) {
      mvx += Math.cos(this.t * 5 + this.phase) * 0.5;
      mvy += Math.sin(this.t * 4 + this.phase) * 0.5;
    }
    const px = this.x;
    const py = this.y;
    if (!forced) {
      const acc = 600 * dt;
      this.vx = approach(this.vx, mvx * speed, acc);
      this.vy = approach(this.vy, mvy * speed, acc);
      const mv = world.move(this.x, this.y, (this.vx + this.kbx) * dt, (this.vy + this.kby) * dt, def.size, !!def.flying);
      this.x = mv.x;
      this.y = mv.y;
    } else {
      const mv = world.move(this.x, this.y, this.kbx * dt, this.kby * dt, def.size, !!def.flying);
      this.x = mv.x;
      this.y = mv.y;
    }
    const decay = Math.exp(-dt * 10);
    this.kbx *= decay;
    this.kby *= decay;

    // cerco: se a muralha impede o avanço, ataca a paliçada
    if (this.state === 'siege' && speed > 0) {
      const moved = Math.hypot(this.x - px, this.y - py);
      this.stuckT = moved < speed * dt * 0.3 ? this.stuckT + dt : 0;
      if (this.stuckT > 0.45) {
        this.stuckT = 0;
        this.beginSpecial('wall');
      }
    } else {
      this.stuckT = 0;
    }

    if (this.state === 'windup' || this.state === 'dash') this.sprite.setFlipX(this.aimX < 0);
    else if (Math.abs(this.vx) > 4) this.sprite.setFlipX(this.vx < 0);
    else if (this.state === 'chase') this.sprite.setFlipX(pdx < 0);

    const hover = def.flying ? -12 + Math.sin(this.t * 6 + this.phase) * 3 + (this.state === 'dash' ? 8 : 0) : 0;
    this.sprite.setPosition(this.x, this.y + hover);
    this.sprite.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y - 1).setDepth(this.y - 0.5);
  }

  private finishWindup(cb: EnemyCallbacks): void {
    if (this.attackKind === 'siege') {
      cb.siege(this);
    } else if (this.attackKind === 'wall') {
      cb.wall(this);
    } else if (this.move) {
      const m = this.move;
      if (m.kind === 'lunge' || m.kind === 'charge' || m.kind === 'swoop') {
        this.state = 'dash';
        this.dashT = 0;
        this.dashHit = false;
        this.dashDur = DASH_TIME[m.kind] ?? 0.3;
        return;
      }
      if (m.kind === 'spit') {
        const range = this.def.ranged?.range ?? 180;
        cb.shoot(this, this.x + this.aimX * range, this.y - 8 + this.aimY * range, m);
      } else {
        cb.attack(this, m);
      }
    }
    this.state = 'recover';
    this.stateT = (this.def.attackCooldown / 1000) * (this.move?.recover ?? 1) * (this.enraged ? 0.7 : 1);
  }

  /** Aplica dano. Retorna true se a criatura morreu. */
  takeDamage(amount: number, fromX: number, fromY: number, knockback = 150): boolean {
    this.hp -= amount;
    this.provoked = true;
    this.barTimer = 3;
    const resist = this.def.boss ? 0.2 : this.elite ? 0.6 : 1;
    const dx = this.x - fromX;
    const dy = this.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    this.kbx = (dx / d) * knockback * resist;
    this.kby = (dy / d) * knockback * resist;
    if (this.hp <= 0) {
      this.die();
      return true;
    }
    if (this.def.enrage && !this.enraged && this.hp <= this.maxHp * 0.5) {
      this.enraged = true;
      this.pendingEnrage = true;
    }
    if (!this.hostile) {
      // mansos e arredios fogem quando feridos
      this.state = 'flee';
      this.fleeT = 3.5;
    } else if (this.state === 'windup' && !this.def.boss && this.windupTotal < 0.9) {
      this.restoreTint();
      this.state = 'recover';
      this.stateT = 0.5;
    } else if (this.state === 'patrol' || this.state === 'return' || this.state === 'march') {
      this.state = 'chase';
    }
    return false;
  }

  /** Entra em combate imediatamente (invocados, bando alertado). */
  provokeNow(): void {
    if (!this.hostile || this.state === 'dead' || this.state === 'windup' || this.state === 'dash') return;
    this.provoked = true;
    this.noAggro = 0;
    if (this.state !== 'chase' && this.state !== 'recover') this.state = 'chase';
  }

  private die(): void {
    this.state = 'dead';
    this.respawnT = this.def.respawn;
    this.restoreTint();
    this.sprite.setVisible(false);
    this.shadow.setVisible(false);
    this.shown = false;
  }

  private revive(): void {
    this.x = this.homeX;
    this.y = this.homeY;
    this.hp = this.maxHp;
    this.state = 'patrol';
    this.provoked = false;
    this.enraged = false;
    this.pt = null;
    this.vx = this.vy = this.kbx = this.kby = 0;
    this.patrolWait = 1;
    this.noAggro = 1.5;
    this.shown = false; // será exibida no próximo update
  }

  /** Barra de vida (desenhada num Graphics compartilhado, só após receber dano). */
  drawBar(g: Phaser.GameObjects.Graphics): void {
    if (this.barTimer <= 0 || this.state === 'dead' || this.def.boss) return;
    const w = Math.max(22, Math.round(this.sprite.displayWidth * 0.5));
    const x = this.x - w / 2;
    const y = this.sprite.y - this.sprite.displayHeight * 0.95 - 4;
    g.fillStyle(0x120c18, 0.85).fillRect(x - 1, y - 1, w + 2, 5);
    g.fillStyle(0x5a1d24, 1).fillRect(x, y, w, 3);
    g.fillStyle(this.elite ? 0xff9a2a : 0xe0434f, 1).fillRect(x, y, Math.max(0, (this.hp / this.maxHp) * w), 3);
  }

  destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
