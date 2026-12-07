import { DIFFICULTIES } from '../systems/Balance';
import type { Difficulty } from '../utils/settings';
import { ACTION_LABELS, DEFAULT_KEYS, keyLabel, settings } from '../utils/settings';
import type { ActionId } from '../utils/settings';
import { input } from '../utils/input';
import { sfx } from '../utils/sfx';
import { h } from './dom';

/** Opções: som, salvamento automático, interface e teclas configuráveis. */
export class SettingsUI {
  private onChange: () => void;
  private waiting: ActionId | null = null;

  constructor(onChange: () => void = () => undefined) {
    this.onChange = onChange;
  }

  render(container: HTMLElement): void {
    const d = settings.data;
    const toggle = (get: () => boolean, set: (v: boolean) => void): HTMLElement => {
      const b = h('button', { class: `toggle ${get() ? 'on' : ''}`, onclick: () => { set(!get()); settings.save(); this.onChange(); this.render(container); } });
      return b;
    };
    const row = (label: string, control: HTMLElement): HTMLElement => h('div', { class: 'setrow' }, h('span', {}, label), control);

    const volume = h('input', { type: 'range', min: '0', max: '100', value: String(Math.round(d.volume * 100)) });
    volume.addEventListener('input', () => { d.volume = Number(volume.value) / 100; });
    volume.addEventListener('change', () => { settings.save(); sfx.pickup(); });

    const keys = h('div', { class: 'keys' });
    (Object.keys(ACTION_LABELS) as ActionId[]).forEach((a) => {
      const waiting = this.waiting === a;
      keys.append(h('div', { class: 'setrow' }, h('span', {}, ACTION_LABELS[a]),
        h('button', {
          class: 'btn small', style: { minWidth: '110px' },
          onclick: () => {
            this.waiting = a;
            this.render(container);
            input.capture = (code: string) => {
              this.waiting = null;
              if (code !== 'Escape') {
                const clash = (Object.keys(d.keys) as ActionId[]).find((o) => o !== a && d.keys[o] === code);
                if (clash) d.keys[clash] = d.keys[a]; // troca as teclas
                d.keys[a] = code;
                settings.save();
                this.onChange();
              }
              this.render(container);
            };
          }
        }, waiting ? 'Pressione uma tecla…' : keyLabel(d.keys[a]))));
    });

    container.replaceChildren(
      h('h2', { class: 'title' }, 'Configurações'),
      row('Efeitos sonoros', toggle(() => d.sound, (v) => { d.sound = v; })),
      row('Volume', volume),
      row('Salvamento automático', toggle(() => d.autosave, (v) => { d.autosave = v; })),
      row('Números de dano', toggle(() => d.damageNumbers, (v) => { d.damageNumbers = v; })),
      row('Minimapa', toggle(() => d.minimap, (v) => { d.minimap = v; })),
      row('Guardar recursos no depósito ao entrar na aldeia', toggle(() => d.autoDeposit, (v) => { d.autoDeposit = v; })),
      row('Dificuldade (vale ao iniciar ou continuar o jogo)', h('div', { class: 'seg' }, ...(['easy', 'normal', 'hard'] as Difficulty[]).map((k) => h('button', {
        class: `btn small ${d.difficulty === k ? 'primary' : ''}`, title: `Vida dos inimigos x${DIFFICULTIES[k].hp} · dano x${DIFFICULTIES[k].dmg} · hordas x${DIFFICULTIES[k].raid}`,
        onclick: () => { d.difficulty = k; settings.save(); this.onChange(); this.render(container); }
      }, DIFFICULTIES[k].label)))),
      h('h2', { class: 'title', style: { marginTop: '18px' } }, 'Teclas'),
      h('p', { class: 'muted', style: { margin: '0 0 6px' } }, 'Movimento: WASD ou setas (fixo). Clique com o botão esquerdo também ataca. Esc abre o menu.'),
      keys,
      h('div', { style: { marginTop: '12px' } }, h('button', {
        class: 'btn small',
        onclick: () => { settings.resetKeys(); this.onChange(); this.render(container); }
      }, 'Restaurar teclas padrão'))
    );
    void DEFAULT_KEYS;
  }
}
