import { SaveSystem } from '../systems/SaveSystem';
import { formatPlaytime } from '../utils/helpers';
import { keyLabel, settings } from '../utils/settings';
import { sfx } from '../utils/sfx';
import { h } from './dom';
import { SettingsUI } from './SettingsUI';

export interface MainMenuHooks {
  onContinue: () => void;
  onNew: () => void;
}

/** Tela inicial: logo, Continuar, Novo Jogo, Configurações e Como Jogar. */
export class MainMenuUI {
  private root: HTMLElement;
  private modal: HTMLElement | null = null;

  constructor(parent: HTMLElement, hooks: MainMenuHooks) {
    const save = SaveSystem.read();
    const menu = h('div', { class: 'title-menu' });
    if (save) {
      const p = save.data.player;
      menu.append(h('button', { class: 'btn primary', onclick: () => { sfx.click(); hooks.onContinue(); } },
        'Continuar', h('span', { class: 'sub' }, `Nível ${p.level} · ${formatPlaytime(save.data.playtime)} · ${new Date(save.savedAt).toLocaleString('pt-BR')}`)));
    }
    menu.append(
      h('button', { class: save ? 'btn' : 'btn primary', onclick: () => { sfx.click(); save ? this.confirmNew(hooks.onNew) : hooks.onNew(); } }, 'Novo Jogo'),
      h('button', { class: 'btn', onclick: () => { sfx.click(); this.settingsModal(); } }, 'Configurações'),
      h('button', { class: 'btn', onclick: () => { sfx.click(); this.howTo(); } }, 'Como Jogar')
    );
    this.root = h('div', { class: 'title-screen' },
      h('div', { class: 'logo' }, h('h1', {}, 'DAY-ONE'), h('p', {}, 'SOBREVIVA AO PRIMEIRO DIA')),
      menu,
      h('div', { class: 'title-foot' }, 'Versão 0.1 · seu progresso é salvo neste navegador'));
    parent.append(this.root);
  }

  private open(content: HTMLElement): void {
    this.closeModal();
    const close = h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => this.closeModal() }, 'Fechar'));
    this.modal = h('div', { class: 'overlay' }, h('div', { class: 'panel modal' }, content, close));
    this.root.parentElement?.append(this.modal);
  }

  private closeModal(): void {
    this.modal?.remove();
    this.modal = null;
  }

  private settingsModal(): void {
    const box = h('div');
    new SettingsUI().render(box);
    this.open(box);
  }

  private howTo(): void {
    const k = settings.data.keys;
    const rows: [string, string][] = [
      ['WASD / Setas', 'Mover (8 direções)'],
      [keyLabel(k.attack) + ' ou clique', 'Atacar'], [keyLabel(k.sprint), 'Correr (gasta energia)'],
      [keyLabel(k.interact), 'Conversar / interagir'], [keyLabel(k.inventory), 'Inventário'],
      [keyLabel(k.character), 'Personagem'], [keyLabel(k.quests), 'Missões'],
      [keyLabel(k.quickHeal), 'Usar poção de vida'], [keyLabel(k.quickEnergy), 'Usar tônico de vigor'], ['Esc', 'Menu / pausa']
    ];
    const grid = h('div', { class: 'howto' });
    for (const [a, b] of rows) grid.append(h('span', { class: 'keycap' }, a), h('span', {}, b));
    this.open(h('div', {},
      h('h2', { class: 'title' }, 'Como jogar'), grid,
      h('p', { class: 'muted', style: { marginTop: '14px' } }, 'Itens brilhantes no chão são coletados ao caminhar sobre eles. Fique perto de uma fogueira para cozinhar carne crua e descansar. Membros da tribo com "!" têm missões. O jogo salva automaticamente.')));
  }

  private confirmNew(onNew: () => void): void {
    this.open(h('div', {},
      h('h2', { class: 'title' }, 'Começar novo jogo?'),
      h('p', {}, 'Já existe um jogo salvo. Começar um novo jogo apagará o progresso atual.'),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { SaveSystem.delete(); this.closeModal(); onNew(); } }, 'Apagar e começar'))));
  }

  destroy(): void {
    this.closeModal();
    this.root.remove();
  }
}

