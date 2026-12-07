import type { Condition } from '../data/types';
import type { GameState } from './GameState';

/** Avalia uma condição de diálogo/morador. Compartilhada entre diálogos, moradores e eventos. */
export function evalCondition(game: GameState, c: Condition): boolean {
  switch (c.type) {
    case 'questState':
      return game.quests.status(c.quest) === c.state;
    case 'flag':
      return !!game.flags[c.flag];
    case 'hasItem':
      return game.inv.has(c.item, c.qty ?? 1);
    case 'level':
      return game.level >= c.min;
    case 'building':
      return game.village.level(c.building) >= (c.level ?? 1);
    case 'raids':
      return game.raidsWon >= c.min;
    case 'tier':
      return game.village.tier() >= c.min && game.village.tier() <= (c.max ?? 99);
    case 'event':
      return game.events.active === c.event;
  }
}
