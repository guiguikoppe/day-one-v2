import type { Difficulty } from '../utils/settings';
import { settings } from '../utils/settings';

export interface Balance {
  label: string;
  hp: number; // multiplicador da vida dos inimigos
  dmg: number; // multiplicador do dano dos inimigos
  xp: number; // multiplicador do XP ganho
  raid: number; // tamanho das hordas
  death: number; // fração das conchas perdida ao desmaiar
  aggro: number; // alcance de percepção dos inimigos
}

/** Parâmetros de dificuldade. "Normal" já é mais duro que a primeira versão do jogo. */
export const DIFFICULTIES: Record<Difficulty, Balance> = {
  easy: { label: 'Tranquilo', hp: 1.0, dmg: 1.0, xp: 1.1, raid: 0.8, death: 0.1, aggro: 0.95 },
  normal: { label: 'Normal', hp: 1.6, dmg: 1.7, xp: 1, raid: 1, death: 0.2, aggro: 1 },
  hard: { label: 'Brutal', hp: 2.3, dmg: 2.4, xp: 0.9, raid: 1.5, death: 0.35, aggro: 1.2 }
};

export function balance(): Balance {
  return DIFFICULTIES[settings.data.difficulty] ?? DIFFICULTIES.normal;
}
