import { ITEMS } from '../data';
import type { ItemDef } from '../data/types';
import { iconUrl } from '../art/SpriteFactory';
import type { GameState } from '../systems/GameState';
import { EQUIP_LABELS, EQUIP_SLOTS, INV_SLOTS } from '../systems/InventorySystem';
import { bus } from '../utils/events';
import { sfx } from '../utils/sfx';
import { h } from './dom';

const TYPE_LABEL: Record<string, string> = { weapon: 'Arma', armor: 'Equipamento', consumable: 'Consumível', resource: 'Recurso' };
const STAT_LABEL: Record<string, string> = { attack: 'Ataque', defense: 'Defesa', maxHp: 'Vida máx.', maxEnergy: 'Energia máx.', speed: 'Velocidade' };

export function statLines(def: ItemDef): string[] {
  const out: string[] = [];
  for (const k of Object.keys(def.stats ?? {})) {
    const v = (def.stats as Record<string, number>)[k];
    out.push(k === 'block' ? `+${Math.round(v * 100)}% Bloqueio` : `${v > 0 ? '+' : ''}${v} ${STAT_LABEL[k] ?? k}`);
  }
  if (def.weapon) out.push(`${def.weapon.ranged ? 'Arremesso · ' : ''}Alcance ${def.weapon.range} · Arco ${def.weapon.arc}° · Recarga ${def.weapon.cooldown}ms · Energia ${def.weapon.energy ?? 8}`);
  if (def.use?.heal) out.push(`Restaura ${def.use.heal} de vida`);
  if (def.use?.energy) out.push(`Restaura ${def.use.energy} de energia`);
  return out;
}

export function itemIcon(id: string): HTMLImageElement {
  return h('img', { src: iconUrl(id), alt: ITEMS[id]?.name ?? id, draggable: 'false' });
}

/** Aba de inventário: grade de slots, equipamentos e painel de detalhes. */
export class InventoryUI {
  private selected: number | null = null;
  private confirm: number | null = null;
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  render(container: HTMLElement): void {
    const g = this.game;
    const inv = g.inv;
    if (this.selected !== null && !inv.slots[this.selected]) this.selected = null;

    const grid = h('div', { class: 'grid' });
    for (let i = 0; i < INV_SLOTS; i++) {
      const s = inv.slots[i];
      if (!s) {
        grid.append(h('div', { class: 'slot empty' }));
        continue;
      }
      const def = ITEMS[s.id];
      const btn = h(
        'button',
        {
          class: `slot r-${def.rarity} ${this.selected === i ? 'sel' : ''}`, title: def.name,
          onclick: (e: MouseEvent) => {
            if (e.shiftKey && this.quickStore(i)) return;
            this.selected = i;
            this.confirm = null;
            sfx.click();
            this.render(container);
          },
          ondblclick: () => this.primary(i)
        },
        itemIcon(s.id), s.qty > 1 ? h('span', { class: 'qty' }, String(s.qty)) : null
      );
      grid.append(btn);
    }

    const equip = h('div', { class: 'equip-row' });
    for (const slot of EQUIP_SLOTS) {
      const id = inv.equipment[slot];
      const b = h('button', {
        class: `slot ${id ? `r-${ITEMS[id].rarity}` : 'empty'}`, title: id ? `${ITEMS[id].name} (clique para desequipar)` : EQUIP_LABELS[slot],
        onclick: () => { if (id && !inv.unequip(slot)) bus.emit('toast', 'Inventário cheio.', 'bad'); }
      }, id ? itemIcon(id) : null);
      equip.append(h('div', { class: 'eq' }, b, EQUIP_LABELS[slot]));
    }

    const used = inv.slots.filter((s) => s !== null).length;
    const tools = h('div', { class: 'invtools' },
      h('span', { class: 'muted' }, `${used}/${INV_SLOTS} espaços`),
      h('button', { class: 'btn small', onclick: () => { inv.sort(); sfx.click(); } }, 'Organizar'),
      g.storage.capacity > 0 ? h('button', { class: 'btn small', title: 'Guarda todos os recursos no depósito (itens de missões ficam)', disabled: !g.inVillage, onclick: () => { g.storage.depositResources(); sfx.click(); } }, 'Guardar recursos') : null);
    const left = h('div', { class: 'left' }, h('h2', { class: 'title' }, 'Inventário'), tools, grid, h('h2', { class: 'title', style: { marginTop: '16px' } }, 'Equipado'), equip,
      h('div', { class: 'goldline' }, `Conchas: ${g.gold}`));
    const right = h('div', { class: 'right detail' }, this.detail(container));
    container.replaceChildren(h('div', { class: 'cols' }, left, right));
  }

  private detail(container: HTMLElement): HTMLElement {
    const wrap = h('div');
    const i = this.selected;
    const slot = i !== null ? this.game.inv.slots[i] : null;
    if (i === null || !slot) {
      wrap.append(h('h2', { class: 'title' }, 'Detalhes'), h('p', { class: 'muted' }, 'Selecione um item para ver detalhes. Clique duas vezes para usar ou equipar.'));
      return wrap;
    }
    const def = ITEMS[slot.id];
    wrap.append(
      h('h3', { class: `rarity-${def.rarity}` }, def.name),
      h('div', { class: 'type' }, `${TYPE_LABEL[def.type]} · ${def.rarity === 'common' ? 'Comum' : def.rarity === 'uncommon' ? 'Incomum' : 'Raro'}${def.slot ? ` · ${EQUIP_LABELS[def.slot]}` : ''}`),
      h('p', {}, def.description)
    );
    for (const l of statLines(def)) wrap.append(h('div', { class: 'stat' }, l));
    wrap.append(h('p', { class: 'muted' }, `Quantidade: ${slot.qty} · Valor: ${def.value} conchas`));
    const actions = h('div', { class: 'actions' });
    if (def.slot) actions.append(h('button', { class: 'btn primary small', onclick: () => this.primary(i) }, 'Equipar'));
    if (def.type === 'consumable') actions.append(h('button', { class: 'btn primary small', onclick: () => this.primary(i) }, 'Usar'));
    const g = this.game;
    const price = g.sellPrice(slot.id);
    if (price > 0) actions.append(h('button', { class: 'btn small', disabled: !g.inVillage, title: g.inVillage ? 'Vende para a tribo' : 'Só dentro da aldeia', onclick: () => { g.sell(i, slot.qty); sfx.pickup(); } }, `Vender (+${price * slot.qty})`));
    if (g.storage.capacity > 0) actions.append(h('button', { class: 'btn small', disabled: !g.inVillage, onclick: () => { g.storage.deposit(i); sfx.click(); } }, 'Guardar'));
    const risky = def.rarity !== 'common' || def.value >= 30 || !!def.slot;
    if (this.confirm === i) {
      actions.append(h('button', { class: 'btn small danger', onclick: () => { this.confirm = null; g.discard(i, slot.qty); sfx.click(); } }, 'Confirmar descarte'));
    } else {
      actions.append(h('button', { class: 'btn small', title: 'Destrói o item', onclick: () => { if (risky) { this.confirm = i; this.render(container); } else { g.discard(i, slot.qty); sfx.click(); } } }, 'Descartar'));
    }
    if (slot.qty > 1) actions.append(h('button', { class: 'btn small', onclick: () => this.drop(i, 1) }, 'Largar 1'));
    actions.append(h('button', { class: 'btn small', onclick: () => this.drop(i, slot.qty) }, slot.qty > 1 ? 'Largar tudo' : 'Largar'));
    actions.append(h('div', { class: 'muted hint2' }, 'Dica: Shift+clique guarda no depósito.'));
    wrap.append(actions);
    void container;
    return wrap;
  }

  /** Shift+clique: guarda o slot no depósito, se possível. */
  private quickStore(i: number): boolean {
    const g = this.game;
    if (g.storage.capacity <= 0 || !g.inVillage) return false;
    g.storage.deposit(i);
    return true;
  }

  private primary(i: number): void {
    const s = this.game.inv.slots[i];
    if (!s) return;
    const def = ITEMS[s.id];
    if (def.slot) {
      this.game.inv.equip(i);
      sfx.click();
    } else if (def.type === 'consumable') {
      if (this.game.inv.use(i, this.game)) sfx.heal();
    }
  }

  private drop(i: number, qty: number): void {
    const taken = this.game.inv.takeFromSlot(i, qty);
    if (taken) {
      bus.emit('dropItem', taken.id, taken.qty);
      bus.emit('toast', `Largou ${ITEMS[taken.id].name}${taken.qty > 1 ? ` x${taken.qty}` : ''}`, 'info');
    }
  }
}
