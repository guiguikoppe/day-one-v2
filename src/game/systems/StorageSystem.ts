import { ITEMS } from '../data';
import { bus } from '../utils/events';
import type { GameState } from './GameState';
import type { Slot } from './InventorySystem';

/** Espaços do depósito por nível da construção (0 = não construída). */
export const STORAGE_CAPACITY = [0, 40, 80, 140];

export interface StorageSnapshot {
  slots: (Slot | null)[];
}

/**
 * Depósito da tribo: guarda recursos na aldeia. Os materiais guardados contam
 * automaticamente para construir e fabricar. Só pode ser usado dentro da aldeia.
 */
export class StorageSystem {
  slots: (Slot | null)[] = [];
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  get capacity(): number {
    return STORAGE_CAPACITY[Math.min(this.game.village.level('depot'), STORAGE_CAPACITY.length - 1)] ?? 0;
  }

  /** Ajusta o tamanho ao nível atual (cresce; nunca perde itens). */
  sync(): void {
    const cap = this.capacity;
    while (this.slots.length < cap) this.slots.push(null);
    while (this.slots.length > cap && this.slots[this.slots.length - 1] === null) this.slots.pop();
  }

  usedSlots(): number {
    return this.slots.filter((s) => s !== null).length;
  }

  count(id: string): number {
    let n = 0;
    for (const s of this.slots) if (s && s.id === id) n += s.qty;
    return n;
  }

  /** Adiciona itens. Retorna o que NÃO coube. */
  add(id: string, qty: number): number {
    const def = ITEMS[id];
    if (!def || qty <= 0) return qty;
    this.sync();
    let left = qty;
    for (const s of this.slots) {
      if (s && s.id === id && s.qty < def.maxStack && def.stackable) {
        const n = Math.min(def.maxStack - s.qty, left);
        s.qty += n;
        left -= n;
        if (left <= 0) break;
      }
    }
    while (left > 0) {
      const i = this.slots.indexOf(null);
      if (i < 0) break;
      const n = def.stackable ? Math.min(def.maxStack, left) : 1;
      this.slots[i] = { id, qty: n };
      left -= n;
    }
    if (left < qty) bus.emit('storage');
    return left;
  }

  remove(id: string, qty: number): boolean {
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
    bus.emit('storage');
    return true;
  }

  private usable(): boolean {
    if (this.capacity <= 0) {
      bus.emit('toast', 'Construa o Depósito da Tribo para guardar itens.', 'bad');
      return false;
    }
    if (!this.game.inVillage) {
      bus.emit('toast', 'Vá até a aldeia para usar o depósito.', 'bad');
      return false;
    }
    return true;
  }

  /** Guarda (parte de) um slot do inventário. Retorna quantos foram guardados. */
  deposit(invIndex: number, qty = Infinity): number {
    if (!this.usable()) return 0;
    const s = this.game.inv.slots[invIndex];
    if (!s) return 0;
    const want = Math.min(qty, s.qty);
    const left = this.add(s.id, want);
    const moved = want - left;
    if (moved > 0) {
      this.game.inv.takeFromSlot(invIndex, moved);
      this.game.quests.onDeposit(moved);
    } else bus.emit('toast', 'Depósito cheio.', 'bad');
    return moved;
  }

  /** Retira um slot do depósito para o inventário. Retorna quantos foram retirados. */
  withdraw(storeIndex: number, qty = Infinity): number {
    if (!this.usable()) return 0;
    const s = this.slots[storeIndex];
    if (!s) return 0;
    const want = Math.min(qty, s.qty);
    const left = this.game.inv.add(s.id, want);
    const moved = want - left;
    if (moved > 0) {
      s.qty -= moved;
      if (s.qty <= 0) this.slots[storeIndex] = null;
      bus.emit('storage');
    } else bus.emit('toast', 'Inventário cheio.', 'bad');
    return moved;
  }

  /**
   * Guarda todos os recursos do inventário, exceto os pedidos por missões ativas.
   * Retorna a quantidade de itens guardados (0 se nada foi possível).
   */
  depositResources(silent = false): number {
    if (this.capacity <= 0 || !this.game.inVillage) return 0;
    const keep = this.game.questItems();
    let total = 0;
    for (let i = 0; i < this.game.inv.slots.length; i++) {
      const s = this.game.inv.slots[i];
      if (!s || ITEMS[s.id].type !== 'resource' || keep.has(s.id)) continue;
      const left = this.add(s.id, s.qty);
      const moved = s.qty - left;
      if (moved > 0) {
        this.game.inv.takeFromSlot(i, moved);
        total += moved;
      }
    }
    if (total > 0) {
      this.game.quests.onDeposit(total);
      if (!silent) bus.emit('toast', `${total} recursos guardados no depósito.`, 'info');
    }
    return total;
  }

  serialize(): StorageSnapshot {
    return { slots: this.slots.map((s) => (s ? { id: s.id, qty: s.qty } : null)) };
  }

  load(snap: Partial<StorageSnapshot> | undefined): void {
    this.slots = [];
    for (const s of snap?.slots ?? []) {
      this.slots.push(s && typeof s.id === 'string' && ITEMS[s.id] && s.qty > 0 ? { id: s.id, qty: Math.min(ITEMS[s.id].maxStack, Math.floor(s.qty)) } : null);
    }
  }
}
