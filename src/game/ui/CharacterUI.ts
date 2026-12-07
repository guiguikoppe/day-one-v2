import { ITEMS } from '../data';
import { CREATURES } from '../data';
import type { AttrKey, GameState } from '../systems/GameState';
import { EQUIP_LABELS, EQUIP_SLOTS } from '../systems/InventorySystem';
import { bus } from '../utils/events';
import { formatPlaytime } from '../utils/helpers';
import { sfx } from '../utils/sfx';
import { h } from './dom';
import { itemIcon } from './InventoryUI';

const ATTRS: { key: AttrKey; name: string; desc: string }[] = [
  { key: 'strength', name: 'Força', desc: 'Aumenta o dano dos ataques' },
  { key: 'vitality', name: 'Vigor', desc: 'Aumenta vida máxima e defesa' },
  { key: 'agility', name: 'Agilidade', desc: 'Velocidade, energia e recarga do ataque' }
];

export class CharacterUI {
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  render(container: HTMLElement): void {
    const g = this.game;
    const left = h('div', { class: 'left' }, h('h2', { class: 'title' }, `Sobrevivente — Nível ${g.level}`));
    left.append(h('div', { class: 'muted', style: { marginBottom: '10px' } }, `Experiência: ${Math.floor(g.xp)} / ${g.xpToNext()}`));
    left.append(h('div', { class: g.attrPoints > 0 ? 'pts' : 'muted' }, g.attrPoints > 0 ? `Pontos de atributo disponíveis: ${g.attrPoints}` : 'Sem pontos de atributo (ganhe 3 por nível)'));
    for (const a of ATTRS) {
      left.append(h('div', { class: 'attr' },
        h('div', { class: 'nm' }, a.name, h('small', {}, a.desc)),
        h('div', { class: 'val' }, String(g.attrs[a.key])),
        h('button', {
          class: 'btn small', disabled: g.attrPoints <= 0, title: 'Gastar 1 ponto',
          onclick: () => { if (g.spendAttr(a.key)) sfx.click(); }
        }, '+')
      ));
    }
    const eq = h('div', { class: 'equip-row' });
    for (const slot of EQUIP_SLOTS) {
      const id = g.inv.equipment[slot];
      eq.append(h('div', { class: 'eq' },
        h('button', {
          class: `slot ${id ? `r-${ITEMS[id].rarity}` : 'empty'}`, title: id ? `${ITEMS[id].name} (clique para desequipar)` : EQUIP_LABELS[slot],
          onclick: () => { if (id && !g.inv.unequip(slot)) bus.emit('toast', 'Inventário cheio.', 'bad'); }
        }, id ? itemIcon(id) : null),
        EQUIP_LABELS[slot]));
    }
    left.append(h('h2', { class: 'title', style: { marginTop: '16px' } }, 'Equipamento'), eq);

    const row = (k: string, v: string | number): HTMLElement => h('div', { class: 'statrow' }, h('span', {}, k), h('b', {}, String(v)));
    const right = h('div', { class: 'right' }, h('h2', { class: 'title' }, 'Estatísticas'),
      row('Vida máxima', g.maxHp), row('Energia máxima', g.maxEnergy), row('Ataque', g.attack), row('Defesa', g.defense),
      row('Velocidade', g.speed), row('Conchas', g.gold), row('Tempo de jogo', formatPlaytime(g.playtime)));
    right.append(h('h2', { class: 'title', style: { marginTop: '16px' } }, 'Criaturas derrotadas'));
    const kills = Object.keys(g.kills);
    if (kills.length === 0) right.append(h('p', { class: 'muted' }, 'Nenhuma ainda.'));
    for (const id of kills) right.append(row(CREATURES[id]?.name ?? id, g.kills[id]));
    container.replaceChildren(h('div', { class: 'cols' }, left, right));
  }
}
