import { BUILDING_LIST, ITEMS } from '../data';
import type { GameState } from '../systems/GameState';
import { sfx } from '../utils/sfx';
import { h } from './dom';
import { itemIcon } from './InventoryUI';

function effectText(d: (typeof BUILDING_LIST)[number], level: number): string {
  const lv = d.levels[level - 1];
  if (!lv?.stats) return '';
  const s = lv.stats;
  const parts: string[] = [];
  if (s.wallHp) parts.push(`Vida das estacas: ${s.wallHp}`);
  if (s.towerDamage) parts.push(`Dano ${s.towerDamage} · alcance ${s.towerRange} · tiro a cada ${s.towerCooldown}s`);
  if (s.guards) parts.push(`${s.guards} guarda${s.guards > 1 ? 's' : ''}`);
  return parts.join(' · ');
}

/** Aba "Aldeia": construções, defesa e próximo ataque. */
export class VillageUI {
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  render(container: HTMLElement): void {
    const g = this.game;
    const v = g.village;
    const head = h('div', { class: 'vhead' },
      h('div', { class: 'vstat' }, h('b', {}, String(v.defenseRating())), h('span', {}, 'Defesa')),
      h('div', { class: 'vstat' }, h('b', {}, String(v.wallHp())), h('span', {}, 'Vida da paliçada')),
      h('div', { class: 'vstat' }, h('b', {}, String(v.count('tower'))), h('span', {}, 'Torres')),
      h('div', { class: 'vstat' }, h('b', {}, String(v.guards())), h('span', {}, 'Guardas')),
      h('div', { class: 'vstat' }, h('b', {}, String(v.brasaMax())), h('span', {}, 'Brasa Mãe')),
      h('div', { class: 'vstat' }, h('b', {}, String(g.raidsWon)), h('span', {}, 'Hordas vencidas')));
    const raidInfo = !g.flags.raids_enabled
      ? 'Os ataques começam quando você aceitar construir a Paliçada com Torg.'
      : g.raid.active ? 'Há um ataque em andamento!' : `Próxima horda: dia ${Math.max(g.raid.nextDay, g.day)}, ao anoitecer.`;
    const loc = g.inVillage ? '' : 'Você está fora da aldeia: só é possível construir dentro dela.';
    const list = h('div', { class: 'vlist' });
    for (const d of BUILDING_LIST) {
      const chk = v.check(d.id);
      const lvl = chk.level;
      const nextEffect = effectText(d, lvl + 1);
      const card = h('div', { class: `vcard ${lvl > 0 ? 'built' : ''}` },
        h('div', { class: 'vtitle' }, d.name, h('span', { class: 'vlvl' }, lvl > 0 ? `Nível ${lvl}/${chk.maxLevel}` : 'Não construída')),
        h('p', { class: 'muted vdesc' }, d.description));
      if (lvl > 0 && effectText(d, lvl)) card.append(h('div', { class: 'vnow' }, `Atual: ${effectText(d, lvl)}`));
      if (chk.cost.length > 0) {
        if (nextEffect) card.append(h('div', { class: 'vnext' }, `Próximo: ${nextEffect}`));
        const cost = h('div', { class: 'vcost' });
        for (const c of chk.cost) cost.append(h('span', { class: c.have >= c.qty ? 'ok' : 'lack', title: ITEMS[c.item]?.name }, itemIcon(c.item), `${c.have}/${c.qty}`));
        card.append(cost);
        card.append(h('div', { class: 'vact' },
          h('button', { class: 'btn small primary', disabled: !chk.ok, onclick: () => { if (v.build(d.id)) sfx.build(); } }, lvl > 0 ? 'Melhorar' : 'Construir'),
          chk.ok ? null : h('span', { class: 'muted vreason' }, chk.reason)));
      } else {
        card.append(h('div', { class: 'muted vreason' }, chk.reason));
      }
      list.append(card);
    }
    const kids: Node[] = [h('h2', { class: 'title' }, 'Aldeia da Brasa'), head, h('p', { class: 'vraid' }, raidInfo)];
    if (loc) kids.push(h('p', { class: 'muted' }, loc));
    kids.push(list);
    container.replaceChildren(...kids);
  }
}
