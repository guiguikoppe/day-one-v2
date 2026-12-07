import { RAIDS } from '../data';
import type { RaidDef, RaidWave } from '../data/types';
import { bus } from '../utils/events';
import { balance } from './Balance';
import type { GameState } from './GameState';

export interface RaidState {
  /** dia em que acontece a próxima horda (0 = ainda não agendada) */
  nextDay: number;
  active: boolean;
  /** hordas já enfrentadas (vencidas ou não) */
  number: number;
  /** segundos desde o início da horda atual */
  timer: number;
  warned: boolean;
  brasaHp: number;
}

export type RaidEvent = 'warn' | 'start';

export const RAID_WARN_AT = 0.66; // ~15h50
export const RAID_START_AT = 0.77; // ~18h30
export const RAID_MAX_SECONDS = 240;

export function newRaidState(): RaidState {
  return { nextDay: 0, active: false, number: 0, timer: 0, warned: false, brasaHp: 0 };
}

/** Agenda e compõe as hordas que atacam a aldeia ao anoitecer. Não depende do Phaser. */
export class RaidSystem {
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  get state(): RaidState {
    return this.game.raid;
  }

  enabled(): boolean {
    return !!this.game.flags.raids_enabled;
  }

  def(): RaidDef {
    return RAIDS[Math.min(this.state.number, RAIDS.length - 1)];
  }

  /** Composição da horda atual (hordas além da última da lista crescem 20% a cada vez). */
  composition(): RaidWave[] {
    const extra = Math.max(0, this.state.number - (RAIDS.length - 1));
    const mult = (1 + 0.2 * extra) * balance().raid;
    return this.def().waves.map((w) => ({ ...w, count: Math.max(1, Math.round(w.count * mult)) }));
  }

  /** Avança o relógio. Retorna 'warn' (aviso) ou 'start' (horda chegou). */
  tick(dt: number): RaidEvent | null {
    const st = this.state;
    if (!this.enabled()) return null;
    if (st.nextDay === 0) st.nextDay = this.game.day + 1;
    if (st.active) {
      st.timer += dt;
      return null;
    }
    if (this.game.day < st.nextDay) return null;
    if (this.game.day === st.nextDay && this.game.time < RAID_WARN_AT) return null;
    if (!st.warned) {
      st.warned = true;
      bus.emit('raidWarn');
      return 'warn';
    }
    if (this.game.day > st.nextDay || this.game.time >= RAID_START_AT) {
      st.active = true;
      st.timer = 0;
      st.brasaHp = this.game.village.brasaMax();
      bus.emit('raidStart');
      return 'start';
    }
    return null;
  }

  /** Encerra a horda. `won` = todos os atacantes derrotados antes da Brasa se apagar. */
  finish(won: boolean): void {
    const st = this.state;
    st.active = false;
    st.warned = false;
    st.timer = 0;
    st.number++;
    st.nextDay = this.game.day + (won ? 2 : 1);
    if (won) {
      this.game.raidsWon++;
      const r = RAIDS[Math.min(st.number - 1, RAIDS.length - 1)].reward;
      this.game.addGold(r.gold);
      for (const it of r.items ?? []) {
        const left = this.game.inv.add(it.id, it.qty);
        if (left > 0) bus.emit('dropItem', it.id, left);
      }
      this.game.addXp(r.xp);
      bus.emit('toast', 'A aldeia resistiu! A horda foi derrotada.', 'quest');
    } else {
      bus.emit('toast', 'A Brasa Mãe enfraqueceu... a horda se dispersou.', 'bad');
    }
    this.game.quests.refresh();
    bus.emit('raidEnd', won);
  }
}
