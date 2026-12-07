import { ITEMS } from '../data';
import type { GameState } from '../systems/GameState';
import { INV_SLOTS } from '../systems/InventorySystem';
import { sfx } from '../utils/sfx';
import { h } from './dom';
import { itemIcon } from './InventoryUI';

/** Aba "Depósito": guarda e retira itens com um clique (o que está guardado conta para construir e fabricar). */
export class DepotUI {
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  render(container: HTMLElement): void {
    const g = this.game;
    const st = g.storage;
    st.sync();
    if (st.capacity <= 0) {
      container.replaceChildren(
        h('h2', { class: 'title' }, 'Depósito da Tribo'),
        h('p', {}, 'A tribo ainda não tem um depósito. Construa o Depósito da Tribo no menu da Aldeia (tecla V) para guardar recursos fora da bolsa.'),
        h('p', { class: 'muted' }, 'Dica: converse com Torg depois de ajudar Ugra com os compsognathus dos campos.'));
      return;
    }
    const mk = (slot: { id: string; qty: number } | null, onclick: () => void, cls: string): HTMLElement => {
      if (!slot) return h('div', { class: 'slot empty' });
      const def = ITEMS[slot.id];
      return h('button', { class: `slot r-${def.rarity} ${cls}`, title: `${def.name}${slot.qty > 1 ? ` x${slot.qty}` : ''}`, onclick }, itemIcon(slot.id), slot.qty > 1 ? h('span', { class: 'qty' }, String(slot.qty)) : null);
    };
    const bag = h('div', { class: 'grid bag' });
    for (let i = 0; i < INV_SLOTS; i++) bag.append(mk(g.inv.slots[i], () => { st.deposit(i); sfx.click(); }, ''));
    const store = h('div', { class: 'grid wide' });
    for (let i = 0; i < st.slots.length; i++) store.append(mk(st.slots[i], () => { st.withdraw(i); sfx.click(); }, ''));
    const where = g.inVillage ? null : h('p', { class: 'muted' }, 'Você está fora da aldeia: só dá para ver o depósito.');
    const used = g.inv.slots.filter((s) => s !== null).length;
    const left = h('div', { class: 'left', style: { flex: '0 0 auto' } },
      h('h2', { class: 'title' }, 'Bolsa'),
      h('div', { class: 'depot-head' }, h('span', { class: 'muted' }, `${used}/${INV_SLOTS} espaços`),
        h('button', { class: 'btn small', disabled: !g.inVillage, onclick: () => { st.depositResources(); sfx.click(); } }, 'Guardar recursos')),
      bag, h('p', { class: 'muted' }, 'Clique num item da bolsa para guardá-lo; clique num item do depósito para retirá-lo.'));
    const right = h('div', { class: 'right' },
      h('h2', { class: 'title' }, 'Depósito da Tribo'),
      h('div', { class: 'depot-head' }, h('span', { class: 'muted' }, `${st.usedSlots()}/${st.capacity} espaços · nível ${g.village.level('depot')}`)),
      store);
    const kids: Node[] = [h('div', { class: 'cols' }, left, right)];
    if (where) kids.unshift(where);
    container.replaceChildren(...kids);
  }
}
