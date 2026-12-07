import { SETTINGS_KEY } from './constants';

export type ActionId = 'attack' | 'interact' | 'inventory' | 'character' | 'quests' | 'village' | 'craft' | 'depot' | 'dodge' | 'sprint' | 'quickHeal' | 'quickEnergy';
export type Difficulty = 'easy' | 'normal' | 'hard';

export const ACTION_LABELS: Record<ActionId, string> = {
  attack: 'Atacar',
  interact: 'Interagir',
  inventory: 'Inventário',
  character: 'Personagem',
  quests: 'Missões',
  village: 'Aldeia',
  craft: 'Ofício (fabricar)',
  depot: 'Depósito',
  dodge: 'Esquivar (rolar)',
  sprint: 'Correr',
  quickHeal: 'Usar poção de vida',
  quickEnergy: 'Usar tônico de vigor'
};

export const DEFAULT_KEYS: Record<ActionId, string> = {
  attack: 'Space',
  interact: 'KeyE',
  inventory: 'KeyI',
  character: 'KeyC',
  quests: 'KeyL',
  village: 'KeyV',
  craft: 'KeyK',
  depot: 'KeyB',
  dodge: 'KeyF',
  sprint: 'ShiftLeft',
  quickHeal: 'KeyQ',
  quickEnergy: 'KeyR'
};

export interface SettingsData {
  sound: boolean;
  volume: number;
  autosave: boolean;
  damageNumbers: boolean;
  minimap: boolean;
  difficulty: Difficulty;
  /** guarda os recursos no depósito ao entrar na aldeia */
  autoDeposit: boolean;
  keys: Record<ActionId, string>;
}

function defaults(): SettingsData {
  return { sound: true, volume: 0.6, autosave: true, damageNumbers: true, minimap: true, difficulty: 'normal', autoDeposit: true, keys: { ...DEFAULT_KEYS } };
}

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    Space: 'Espaço', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Tab: 'Tab'
  };
  return map[code] ?? code;
}

class SettingsStore {
  data: SettingsData = defaults();

  load(): void {
    const s = storage();
    if (!s) return;
    try {
      const raw = s.getItem(SETTINGS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<SettingsData>;
      const base = defaults();
      this.data = {
        sound: parsed.sound ?? base.sound,
        volume: typeof parsed.volume === 'number' ? Math.min(1, Math.max(0, parsed.volume)) : base.volume,
        autosave: parsed.autosave ?? base.autosave,
        damageNumbers: parsed.damageNumbers ?? base.damageNumbers,
        minimap: parsed.minimap ?? base.minimap,
        autoDeposit: parsed.autoDeposit ?? base.autoDeposit,
        difficulty: parsed.difficulty === 'easy' || parsed.difficulty === 'hard' ? parsed.difficulty : 'normal',
        keys: { ...base.keys, ...(parsed.keys ?? {}) }
      };
    } catch {
      this.data = defaults();
    }
  }

  save(): void {
    try {
      storage()?.setItem(SETTINGS_KEY, JSON.stringify(this.data));
    } catch {
      /* armazenamento indisponível */
    }
  }

  resetKeys(): void {
    this.data.keys = { ...DEFAULT_KEYS };
    this.save();
  }
}

export const settings = new SettingsStore();
