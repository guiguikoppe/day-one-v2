import { ITEMS } from '../data';
import type { RecipeDef } from '../data/types';
import type { GameState } from '../systems/GameState';
import { checkRecipe, craft, recipesFor, STATION_LABEL } from '../systems/CraftingSystem';
import { sfx } from '../utils/sfx';
import { h } from './dom';
import { itemIcon, statLines } from './InventoryUI';

const STATIONS: RecipeDef['station'][] = ['forge', 'tannery', 'altar'];

/** Aba "Ofício": fabricar armas, armaduras, amuletos e pastas nas oficinas da aldeia. */
export class CraftUI {
  station: RecipeDef['station'] = 'forge';
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  render(container: HTMLElement): void {
    const g = this.game;
    const bar = h('div', { class: 'cstations' });
    for (const st of STATIONS) {
      const lvl = g.village.level(st);
      bar.append(h('button', {
        class: `btn small ${this.station === st ? 'primary' : ''}`,
        onclick: () => { this.station = st; sfx.click(); this.render(container); }
      }, `${STATION_LABEL[st]} · ${lvl > 0 ? `nv ${lvl}` : 'não construída'}`));
    }
    const list = h('div', { class: 'clist' });
    for (const r of recipesFor(this.station)) {
      const chk = checkRecipe(g, r);
      const def = ITEMS[r.result];
      const ing = h('div', { class: 'vcost' });
      for (const i of chk.ingredients) ing.append(h('span', { class: i.have >= i.qty ? 'ok' : 'lack', title: ITEMS[i.item]?.name }, itemIcon(i.item), `${i.have}/${i.qty}`));
      list.append(h('div', { class: `vcard ${chk.ok ? 'built' : ''}` },
        h('div', { class: 'vtitle' }, itemIcon(r.result), h('span', { class: `rarity-${def.rarity}` }, `${def.name}${r.qty > 1 ? ` x${r.qty}` : ''}`),
          r.minLevel > 1 ? h('span', { class: 'vlvl' }, `oficina nv ${r.minLevel}`) : null),
        h('div', { class: 'vnow' }, statLines(def).join(' · ') || def.description),
        ing,
        h('div', { class: 'vact' },
          h('button', { class: 'btn small primary', disabled: !chk.ok, onclick: () => { if (craft(g, r.id)) sfx.craft(); } }, 'Fabricar'),
          chk.ok ? null : h('span', { class: 'muted vreason' }, chk.reason))));
    }
    const kids: Node[] = [h('h2', { class: 'title' }, 'Ofício'), bar];
    if (!g.inVillage) kids.push(h('p', { class: 'muted' }, 'Volte à aldeia para fabricar.'));
    kids.push(list);
    container.replaceChildren(...kids);
  }
}
