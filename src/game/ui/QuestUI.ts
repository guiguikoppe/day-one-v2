import { ITEMS, NPCS, QUEST_LIST, QUESTS } from '../data';
import type { QuestDef } from '../data/types';
import type { GameState } from '../systems/GameState';
import { sfx } from '../utils/sfx';
import { h } from './dom';
import { itemIcon } from './InventoryUI';

export class QuestUI {
  private selected: string | null = null;
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  render(container: HTMLElement): void {
    const g = this.game;
    const known = QUEST_LIST.filter((q) => g.quests.status(q.id) !== 'inactive');
    const list = h('div', { class: 'qlist' });
    const groups: [string, QuestDef[]][] = [
      ['Principais', known.filter((q) => q.type === 'main' && g.quests.status(q.id) !== 'completed')],
      ['Secundárias', known.filter((q) => q.type === 'side' && g.quests.status(q.id) !== 'completed')],
      ['Concluídas', known.filter((q) => g.quests.status(q.id) === 'completed')]
    ];
    if (!this.selected || !QUESTS[this.selected] || g.quests.status(this.selected) === 'inactive') {
      this.selected = known.length > 0 ? (groups.find((x) => x[1].length > 0)?.[1][0].id ?? null) : null;
    }
    for (const [name, qs] of groups) {
      if (qs.length === 0) continue;
      list.append(h('div', { class: 'qsec' }, name));
      for (const q of qs) {
        const st = g.quests.status(q.id);
        list.append(h('button', {
          class: `qitem ${st} ${this.selected === q.id ? 'sel' : ''}`,
          onclick: () => { this.selected = q.id; sfx.click(); this.render(container); }
        }, q.title, h('small', {}, st === 'ready' ? 'Pronta para entregar' : st === 'completed' ? 'Concluída' : q.type === 'main' ? 'Missão principal' : 'Missão secundária')));
      }
    }
    if (known.length === 0) list.append(h('p', { class: 'muted' }, 'Nenhuma missão ainda. Converse com os moradores: quem tem algo a pedir exibe um "!" sobre a cabeça.'));

    const detail = h('div', { class: 'right qdetail' });
    const q = this.selected ? QUESTS[this.selected] : null;
    if (q) {
      const st = g.quests.status(q.id);
      detail.append(h('h3', {}, q.title), h('p', {}, q.description));
      for (const o of q.objectives) {
        const c = Math.min(o.count, g.quests.count(q, o));
        detail.append(h('div', { class: `qobj ${c >= o.count ? 'done' : ''}` }, o.count > 1 ? `${o.text} (${c}/${o.count})` : o.text));
      }
      if (st !== 'completed') detail.append(h('p', { class: 'muted', style: { marginTop: '10px' } }, `Entregar para: ${NPCS[q.turnIn]?.name ?? q.turnIn}`));
      const rew = h('div', { class: 'rew' });
      if (q.rewards.xp) rew.append(h('span', {}, `${q.rewards.xp} XP`));
      if (q.rewards.gold) rew.append(h('span', {}, `${q.rewards.gold} conchas`));
      for (const it of q.rewards.items ?? []) rew.append(h('span', {}, itemIcon(it.id), `${ITEMS[it.id].name}${it.qty > 1 ? ` x${it.qty}` : ''}`));
      detail.append(h('h2', { class: 'title', style: { marginTop: '14px' } }, 'Recompensas'), rew);
    } else {
      detail.append(h('h2', { class: 'title' }, 'Diário'), h('p', { class: 'muted' }, 'Selecione uma missão.'));
    }
    container.replaceChildren(h('div', { class: 'cols' }, h('div', { class: 'left' }, h('h2', { class: 'title' }, 'Missões'), list), detail));
  }
}
