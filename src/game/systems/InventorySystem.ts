import { ITEMS } from '../data';
import type { EquipSlot } from '../data/types';
import type { GameState } from './GameState';
import { bus } from '../utils/events';

export const INV_SLOTS = 24;

export interface Slot {
  id: string;
  qty: number;
}
export type EquipMap = Record<EquipSlot, string | null>;
export const EQUIP_SLOTS: EquipSlot[] = ['weapon', 'shield', 'head', 'body', 'boots', 'accessory'];
export const EQUIP_LABELS: Record<EquipSlot, string> = {
  weapon: 'Arma',
  shield: 'Escudo',
  head: 'Cabeça',
  body: 'Corpo',
  boots: 'Pés',
  accessory: 'Acessório'
};

function emptyEquipment(): EquipMap {
  return { weapon: null, shield: null, head: null, body: null, boots: null, accessory: null };
}

export interface InventorySnapshot {
  slots: (Slot | null)[];
  equipment: EquipMap;
}

export class InventorySystem {
  slots: (Slot | null)[] = new Array(INV_SLOTS).fill(null);
  equipment: EquipMap = emptyEquipment();
  /** Chamado sempre que algo muda (GameState usa para atualizar missões e UI). */
  onChange: (() => void) | null = null;

  private changed(): void {
    if (this.onChange) this.onChange();
    else bus.emit('inventory');
  }

  count(id: string): number {
    let n = 0;
    for (const s of this.slots) if (s && s.id === id) n += s.qty;
    return n;
  }

  has(id: string, qty = 1): boolean {
    return this.count(id) >= qty;
  }

  /** Quantidade que ainda cabe no inventário. */
  capacityFor(id: string): number {
    const def = ITEMS[id];
    if (!def) return 0;
    let cap = 0;
    for (const s of this.slots) {
      if (s === null) cap += def.stackable ? def.maxStack : 1;
      else if (def.stackable && s.id === id) cap += def.maxStack - s.qty;
    }
    return cap;
  }

  canAdd(id: string, qty = 1): boolean {
    return this.capacityFor(id) >= qty;
  }

  /** Adiciona itens. Retorna a quantidade que NÃO coube. */
  add(id: string, qty = 1): number {
    const def = ITEMS[id];
    if (!def || qty <= 0) return qty;
    let left = qty;
    if (def.stackable) {
      for (const s of this.slots) {
        if (s && s.id === id && s.qty < def.maxStack) {
          const n = Math.min(def.maxStack - s.qty, left);
          s.qty += n;
          left -= n;
          if (left <= 0) break;
        }
      }
    }
    while (left > 0) {
      const i = this.slots.indexOf(null);
      if (i < 0) break;
      const n = def.stackable ? Math.min(def.maxStack, left) : 1;
      this.slots[i] = { id, qty: n };
      left -= n;
    }
    if (left < qty) this.changed();
    return left;
  }

  remove(id: string, qty = 1): boolean {
    if (this.count(id) < qty) return false;
    let left = qty;
    for (let i = this.slots.length - 1; i >= 0 && left > 0; i--) {
      const s = this.slots[i];
      if (!s || s.id !== id) continue;
      const n = Math.min(s.qty, left);
      s.qty -= n;
      left -= n;
      if (s.qty <= 0) this.slots[i] = null;
    }
    this.changed();
    return true;
  }

  /** Remove (parte de) um slot e devolve o que foi retirado. */
  takeFromSlot(index: number, qty: number): Slot | null {
    const s = this.slots[index];
    if (!s) return null;
    const n = Math.min(qty, s.qty);
    s.qty -= n;
    const taken = { id: s.id, qty: n };
    if (s.qty <= 0) this.slots[index] = null;
    this.changed();
    return taken;
  }

  /** Junta pilhas e ordena: armas, armaduras, consumíveis, recursos; raros primeiro, depois por nome. */
  sort(): void {
    const merged = new Map<string, number>();
    const items: Slot[] = [];
    for (const s of this.slots) {
      if (!s) continue;
      if (ITEMS[s.id].stackable) merged.set(s.id, (merged.get(s.id) ?? 0) + s.qty);
      else items.push({ id: s.id, qty: 1 });
    }
    for (const [id, q0] of merged) {
      let q = q0;
      while (q > 0) {
        const n = Math.min(ITEMS[id].maxStack, q);
        items.push({ id, qty: n });
        q -= n;
      }
    }
    const kind: Record<string, number> = { weapon: 0, armor: 1, consumable: 2, resource: 3 };
    const rar: Record<string, number> = { rare: 0, uncommon: 1, common: 2 };
    items.sort((a, b) => {
      const A = ITEMS[a.id];
      const B = ITEMS[b.id];
      return (kind[A.type] - kind[B.type]) || (rar[A.rarity] - rar[B.rarity]) || A.name.localeCompare(B.name);
    });
    this.slots = [...items, ...new Array(INV_SLOTS - items.length).fill(null)];
    this.changed();
  }

  /** Equipa o item do slot, trocando com o que já estava equipado. */
  equip(index: number): boolean {
    const s = this.slots[index];
    if (!s) return false;
    const def = ITEMS[s.id];
    if (!def || !def.slot) return false;
    const prev = this.equipment[def.slot];
    this.equipment[def.slot] = def.id;
    this.slots[index] = prev ? { id: prev, qty: 1 } : null;
    this.changed();
    return true;
  }

  unequip(slot: EquipSlot): boolean {
    const id = this.equipment[slot];
    if (!id) return false;
    const i = this.slots.indexOf(null);
    if (i < 0) return false;
    this.slots[i] = { id, qty: 1 };
    this.equipment[slot] = null;
    this.changed();
    return true;
  }

  /** Usa um consumível do slot. */
  use(index: number, game: GameState): boolean {
    const s = this.slots[index];
    if (!s) return false;
    const def = ITEMS[s.id];
    if (!def || def.type !== 'consumable' || !def.use) return false;
    const heal = def.use.heal ?? 0;
    const energy = def.use.energy ?? 0;
    if (heal > 0 && game.healCd > 0) {
      bus.emit('toast', `Cura em espera (${Math.ceil(game.healCd)}s).`, 'bad');
      return false;
    }
    if (heal > 0 && game.hp >= game.maxHp && energy <= 0 && !(def.use.cure && game.hasStatus())) {
      bus.emit('toast', 'Sua vida já está cheia.', 'info');
      return false;
    }
    if (energy > 0 && heal <= 0 && game.energy >= game.maxEnergy) {
      bus.emit('toast', 'Sua energia já está cheia.', 'info');
      return false;
    }
    if (heal > 0) {
      game.heal(heal);
      game.healCd = def.use.cooldown ?? 7;
    }
    if (def.use.cure) game.clearStatus(def.use.cure);
    if (energy > 0) game.energy = Math.min(game.maxEnergy, game.energy + energy);
    this.takeFromSlot(index, 1);
    bus.emit('toast', `Usou ${def.name}`, 'info');
    bus.emit('healFx');
    return true;
  }

  /** Usa o primeiro consumível encontrado que tenha o efeito pedido. */
  useFirst(effect: 'heal' | 'energy', game: GameState): boolean {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s) continue;
      const def = ITEMS[s.id];
      if (def && def.type === 'consumable' && def.use && (def.use[effect] ?? 0) > 0) return this.use(i, game);
    }
    bus.emit('toast', effect === 'heal' ? 'Você não tem poções de vida.' : 'Você não tem tônicos de vigor.', 'info');
    return false;
  }

  serialize(): InventorySnapshot {
    return {
      slots: this.slots.map((s) => (s ? { id: s.id, qty: s.qty } : null)),
      equipment: { ...this.equipment }
    };
  }

  /** Carrega um snapshot, descartando itens que não existem mais nos dados. */
  load(snap: Partial<InventorySnapshot> | undefined): void {
    this.slots = new Array(INV_SLOTS).fill(null);
    this.equipment = emptyEquipment();
    if (!snap) return;
    const list = Array.isArray(snap.slots) ? snap.slots : [];
    for (let i = 0; i < Math.min(INV_SLOTS, list.length); i++) {
      const s = list[i];
      if (s && typeof s.id === 'string' && ITEMS[s.id] && s.qty > 0) {
        this.slots[i] = { id: s.id, qty: Math.min(ITEMS[s.id].maxStack, Math.floor(s.qty)) };
      }
    }
    for (const slot of EQUIP_SLOTS) {
      const id = snap.equipment?.[slot];
      if (id && ITEMS[id] && ITEMS[id].slot === slot) this.equipment[slot] = id;
    }
  }
}
