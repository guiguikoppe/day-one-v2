import { ITEMS } from '../data';
import type { WeaponStats } from '../data/types';
import type { GameState } from './GameState';
import { clamp } from '../utils/helpers';

export interface HitResult {
  damage: number;
  crit: boolean;
}

const BARE_HANDS: WeaponStats = { range: 34, arc: 100, cooldown: 500 };

export interface Incoming {
  damage: number;
  blocked: boolean;
}

/** Regras de combate (cálculos puros). Os efeitos visuais ficam em FxSystem. */
export class CombatSystem {
  static readonly ENERGY_COST = 8;
  private game: GameState;
  private rng: () => number;

  constructor(game: GameState, rng: () => number = Math.random) {
    this.game = game;
    this.rng = rng;
  }

  weapon(): WeaponStats {
    const id = this.game.inv.equipment.weapon;
    return (id && ITEMS[id]?.weapon) || BARE_HANDS;
  }

  energyCost(): number {
    return this.weapon().energy ?? CombatSystem.ENERGY_COST;
  }

  knockback(): number {
    return this.weapon().knockback ?? 150;
  }

  /** Recarga do ataque em segundos (agilidade reduz o tempo). */
  cooldown(): number {
    const base = this.weapon().cooldown;
    return clamp(base - (this.game.attrs.agility - 5) * 6, 240, 900) / 1000;
  }

  rollPlayerHit(): HitResult {
    const crit = this.rng() < 0.1;
    const variance = 0.85 + this.rng() * 0.3;
    let dmg = this.game.attack * variance;
    if (crit) dmg *= 1.6;
    return { damage: Math.max(1, Math.round(dmg)), crit };
  }

  /** Dano recebido pelo jogador após a defesa (retornos decrescentes: armaduras fortes ajudam sempre, mas não anulam). */
  mitigate(raw: number): number {
    return Math.max(1, Math.round((raw * 60) / (60 + this.game.defense * 2.2)));
  }

  /** Dano recebido considerando defesa e a chance de bloqueio dos escudos. */
  incoming(raw: number): Incoming {
    let damage = this.mitigate(raw);
    const block = Math.min(0.6, this.game.gear('block'));
    const blocked = block > 0 && this.rng() < block;
    if (blocked) damage = Math.max(1, Math.round(damage * 0.35));
    return { damage, blocked };
  }

  /** O alvo está dentro do cone de ataque? (fx, fy = direção unitária do ataque) */
  static inCone(
    ox: number, oy: number, fx: number, fy: number,
    tx: number, ty: number, range: number, arcDeg: number, targetRadius: number
  ): boolean {
    const dx = tx - ox;
    const dy = ty - oy;
    const d = Math.hypot(dx, dy);
    if (d > range + targetRadius) return false;
    if (d <= targetRadius + 6) return true; // colado no jogador
    const cos = (dx * fx + dy * fy) / d;
    const half = (arcDeg * Math.PI) / 360;
    return cos >= Math.cos(half);
  }
}
