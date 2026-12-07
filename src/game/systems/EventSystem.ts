import { EVENTS } from '../data';
import type { EventDef } from '../data/types';
import { bus } from '../utils/events';
import type { GameState } from './GameState';

export interface EventState {
  /** dia da última vez que cada evento aconteceu */
  lastDay: Record<string, number>;
  /** evento em andamento (não é salvo) */
  active: string | null;
  /** tempo de jogo (s) em que o evento termina */
  endsAt: number;
}

export function newEventState(): EventState {
  return { lastDay: {}, active: null, endsAt: 0 };
}

/**
 * Eventos aleatórios do vale (migração, mercador, chuva de cinzas, ninho, caçador ferido).
 * Sorteados ao amanhecer; nunca no dia de uma horda. Não depende do Phaser.
 */
export class EventSystem {
  private game: GameState;
  /** gerador usado nos sorteios (substituível em testes) */
  rng: () => number = Math.random;

  constructor(game: GameState) {
    this.game = game;
  }

  get state(): EventState {
    return this.game.eventState;
  }

  get active(): string | null {
    return this.state.active;
  }

  def(id: string | null): EventDef | undefined {
    return EVENTS.find((e) => e.id === id);
  }

  eligible(): EventDef[] {
    const g = this.game;
    return EVENTS.filter((e) => {
      if (g.day < e.minDay) return false;
      const last = this.state.lastDay[e.id];
      if (last !== undefined && g.day - last < e.cooldown) return false;
      if (e.kind === 'merchant' && !g.village.level('depot')) return false;
      return true;
    });
  }

  /** Chamado a cada novo dia. Retorna o evento sorteado (ou null). */
  rollDay(): EventDef | null {
    const g = this.game;
    if (this.state.active) return null;
    if (g.flags.raids_enabled && g.raid.nextDay === g.day) return null; // dia de horda: sem eventos
    if (this.rng() > 0.7) return null;
    const list = this.eligible();
    if (list.length === 0) return null;
    const total = list.reduce((a, e) => a + e.weight, 0);
    let r = this.rng() * total;
    let pick = list[0];
    for (const e of list) {
      r -= e.weight;
      if (r <= 0) {
        pick = e;
        break;
      }
    }
    this.start(pick.id);
    return pick;
  }

  start(id: string): boolean {
    const d = this.def(id);
    if (!d) return false;
    this.state.active = id;
    this.state.endsAt = this.game.playtime + d.duration;
    this.state.lastDay[id] = this.game.day;
    bus.emit('eventStart', id);
    return true;
  }

  end(): void {
    const id = this.state.active;
    if (!id) return;
    this.state.active = null;
    bus.emit('eventEnd', id);
  }

  /** Verifica o fim do evento atual. */
  tick(): void {
    if (this.state.active && this.game.playtime >= this.state.endsAt) this.end();
  }
}
