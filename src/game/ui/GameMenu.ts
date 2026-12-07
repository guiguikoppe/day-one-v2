import type { GameState } from '../systems/GameState';
import { formatPlaytime } from '../utils/helpers';
import { bus } from '../utils/events';
import { keyLabel, settings } from '../utils/settings';
import { sfx } from '../utils/sfx';
import { CharacterUI } from './CharacterUI';
import { CraftUI } from './CraftUI';
import { DepotUI } from './DepotUI';
import { VillageUI } from './VillageUI';
import { h } from './dom';
import { InventoryUI } from './InventoryUI';
import { QuestUI } from './QuestUI';
import { SettingsUI } from './SettingsUI';

export type TabId = 'pause' | 'character' | 'inventory' | 'quests' | 'village' | 'craft' | 'depot' | 'settings';

export interface MenuHooks {
  onSave: () => boolean;
  onQuit: () => void;
  region: () => string;
  onSettingsChanged: () => void;
}

/** Menu do jogo em abas: Pausa, Personagem, Inventário, Missões e Configurações. */
export class GameMenu {
  private overlay: HTMLElement;
  private tabsEl: HTMLElement;
  private body: HTMLElement;
  private foot: HTMLElement;
  private tab: TabId = 'pause';
  private game: GameState;
  private hooks: MenuHooks;
  private views: { inv: InventoryUI; chr: CharacterUI; qst: QuestUI; set: SettingsUI; vil: VillageUI; crf: CraftUI; dep: DepotUI };
  private offs: (() => void)[] = [];
  private saveNote = '';

  constructor(parent: HTMLElement, game: GameState, hooks: MenuHooks) {
    this.game = game;
    this.hooks = hooks;
    this.views = {
      inv: new InventoryUI(game), chr: new CharacterUI(game), qst: new QuestUI(game), set: new SettingsUI(hooks.onSettingsChanged), vil: new VillageUI(game), crf: new CraftUI(game), dep: new DepotUI(game)
    };
    this.tabsEl = h('div', { class: 'tabs' });
    this.body = h('div', { class: 'tab-body' });
    this.foot = h('div', { class: 'menu-foot' });
    this.overlay = h('div', { class: 'overlay', style: { display: 'none' } },
      h('div', { class: 'panel menu' }, this.tabsEl, this.body, this.foot));
    parent.append(this.overlay);
    this.offs.push(bus.on('openVillage', () => this.open('village')));
    this.offs.push(bus.on('openDepot', () => this.open('depot')));
    this.offs.push(bus.on('openCrafting', (station: string) => {
      if (station === 'forge' || station === 'tannery' || station === 'altar') this.views.crf.station = station;
      this.open('craft');
    }));
    for (const ev of ['inventory', 'quests', 'stats', 'xp', 'village', 'crafted', 'raidEnd', 'storage']) this.offs.push(bus.on(ev, () => { if (this.isOpen && this.tab !== 'pause' && this.tab !== 'settings') this.renderBody(); }));
  }

  get isOpen(): boolean {
    return this.overlay.style.display !== 'none';
  }

  open(tab: TabId = 'pause'): void {
    this.tab = tab;
    this.overlay.style.display = '';
    this.render();
    sfx.click();
  }

  close(): void {
    this.overlay.style.display = 'none';
  }

  /** Abre a aba; se já estiver nela, fecha. */
  toggle(tab: TabId): void {
    if (this.isOpen && this.tab === tab) this.close();
    else this.open(tab);
  }

  private render(): void {
    const k = settings.data.keys;
    const defs: [TabId, string, string][] = [
      ['pause', 'Menu', 'Esc'], ['character', 'Personagem', keyLabel(k.character)], ['inventory', 'Inventário', keyLabel(k.inventory)],
      ['quests', 'Missões', keyLabel(k.quests)], ['village', 'Aldeia', keyLabel(k.village)], ['craft', 'Ofício', keyLabel(k.craft)], ['depot', 'Depósito', keyLabel(k.depot)], ['settings', 'Opções', '']
    ];
    this.tabsEl.replaceChildren(...defs.map(([id, name, key]) =>
      h('button', { class: `tab ${this.tab === id ? 'active' : ''}`, onclick: () => this.open(id) }, name, key ? h('kbd', {}, key) : null)));
    this.foot.replaceChildren(h('span', {}, 'Esc para fechar'), h('span', {}, this.saveNote));
    this.renderBody();
  }

  private renderBody(): void {
    const g = this.game;
    switch (this.tab) {
      case 'inventory': this.views.inv.render(this.body); break;
      case 'character': this.views.chr.render(this.body); break;
      case 'quests': this.views.qst.render(this.body); break;
      case 'village': this.views.vil.render(this.body); break;
      case 'craft': this.views.crf.render(this.body); break;
      case 'depot': this.views.dep.render(this.body); break;
      case 'settings': this.views.set.render(this.body); break;
      default:
        this.body.replaceChildren(
          h('h2', { class: 'title' }, 'Jogo em pausa'),
          h('div', { class: 'pause-info' },
            h('div', {}, 'Local: ', h('b', {}, this.hooks.region())),
            h('div', {}, 'Nível ', h('b', {}, String(g.level)), ' · Tempo de jogo ', h('b', {}, formatPlaytime(g.playtime)))),
          h('div', { class: 'pausebtns' },
            h('button', { class: 'btn primary', onclick: () => this.close() }, 'Continuar'),
            h('button', { class: 'btn', onclick: () => { this.saveNote = this.hooks.onSave() ? 'Jogo salvo!' : 'Não foi possível salvar.'; this.render(); } }, 'Salvar jogo'),
            h('button', { class: 'btn', onclick: () => this.open('settings') }, 'Configurações'),
            h('button', { class: 'btn', onclick: () => { this.hooks.onSave(); this.close(); this.hooks.onQuit(); } }, 'Salvar e voltar ao menu')));
    }
  }

  destroy(): void {
    for (const off of this.offs) off();
    this.overlay.remove();
  }
}
