import { SAVE_KEY, SAVE_VERSION } from '../utils/constants';
import type { GameSnapshot, GameState } from './GameState';

export interface SaveFile {
  version: number;
  savedAt: number;
  data: GameSnapshot;
}

/**
 * Migrações: chave = versão de origem. Cada função recebe o snapshot na versão N
 * e devolve na versão N+1. Quando mudar o formato, aumente SAVE_VERSION e
 * adicione a migração correspondente aqui.
 */
const MIGRATIONS: Record<number, (data: any) => any> = {
  // v1 -> v2: capítulo da aldeia (construções, ataques, dias)
  1: (d: any) => ({ ...d, day: 1, village: { built: {} }, raid: { nextDay: 0, number: 0 }, raidsWon: 0 }),
  // v2 -> v3: depósito, eventos e moradores
  2: (d: any) => ({ ...d, storage: { slots: [] }, events: { lastDay: {} } }),
};

function store(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export const SaveSystem = {
  hasSave(): boolean {
    return SaveSystem.read() !== null;
  },

  save(game: GameState): boolean {
    const s = store();
    if (!s) return false;
    const file: SaveFile = { version: SAVE_VERSION, savedAt: Date.now(), data: game.serialize() };
    try {
      const prev = s.getItem(SAVE_KEY);
      if (prev) s.setItem(SAVE_KEY + ':backup', prev);
      s.setItem(SAVE_KEY, JSON.stringify(file));
      return true;
    } catch {
      return false;
    }
  },

  /** Lê e migra o save. Retorna null se não existir ou estiver corrompido. */
  read(): SaveFile | null {
    const s = store();
    if (!s) return null;
    for (const key of [SAVE_KEY, SAVE_KEY + ':backup']) {
      try {
        const raw = s.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as SaveFile;
        if (!parsed || typeof parsed.version !== 'number' || !parsed.data) continue;
        let { version, data } = parsed;
        if (version > SAVE_VERSION) continue; // save de uma versão futura
        while (version < SAVE_VERSION) {
          const m = MIGRATIONS[version];
          if (!m) {
            data = null as any;
            break;
          }
          data = m(data);
          version++;
        }
        if (!data) continue;
        return { version, savedAt: parsed.savedAt ?? 0, data };
      } catch {
        /* tenta o backup */
      }
    }
    return null;
  },

  load(game: GameState): boolean {
    const file = SaveSystem.read();
    if (!file) return false;
    game.deserialize(file.data);
    return true;
  },

  delete(): void {
    const s = store();
    if (!s) return;
    s.removeItem(SAVE_KEY);
    s.removeItem(SAVE_KEY + ':backup');
  }
};
