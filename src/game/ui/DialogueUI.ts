import type { DialogueSystem, DialogueView } from '../systems/DialogueSystem';
import { bus } from '../utils/events';
import { input } from '../utils/input';
import { sfx } from '../utils/sfx';
import { h } from './dom';

/** Caixa de diálogo com texto digitado e opções de resposta (teclas 1-9, clique, Espaço/Enter). */
export class DialogueUI {
  private root: HTMLElement;
  private who: HTMLElement;
  private txt: HTMLElement;
  private opts: HTMLElement;
  private portrait: HTMLElement;
  private more: HTMLElement;
  private dialogue: DialogueSystem;
  private view: DialogueView | null = null;
  private shown = 0;
  private timer = 0;
  private offs: (() => void)[] = [];

  constructor(parent: HTMLElement, dialogue: DialogueSystem) {
    this.dialogue = dialogue;
    this.portrait = h('div', { class: 'portrait' });
    this.who = h('div', { class: 'who' });
    this.txt = h('div', { class: 'txt' });
    this.opts = h('div', { class: 'opts' });
    this.more = h('div', { class: 'more' }, '▼ Espaço');
    this.root = h('div', { class: 'panel dlg', style: { display: 'none' } }, this.portrait, this.who, this.txt, this.opts, this.more);
    this.root.addEventListener('click', () => this.skipTyping());
    parent.append(this.root);

    this.offs.push(bus.on('dialogue', (v: DialogueView) => this.show(v)));
    this.offs.push(bus.on('dialogue:end', () => this.hide()));
    window.addEventListener('keydown', this.onKey);
  }

  get open(): boolean {
    return this.view !== null;
  }

  private typing(): boolean {
    return this.view !== null && this.shown < this.view.text.length;
  }

  private show(v: DialogueView): void {
    this.view = v;
    this.shown = 0;
    this.root.style.display = '';
    this.who.replaceChildren(v.npc.name, h('small', {}, v.npc.title.toUpperCase()));
    this.portrait.textContent = v.npc.name.charAt(0);
    this.portrait.style.background = `linear-gradient(160deg, ${v.npc.look.shirt}, #120c18)`;
    this.opts.replaceChildren();
    this.more.style.display = 'none';
    this.txt.textContent = '';
    window.clearInterval(this.timer);
    this.timer = window.setInterval(() => {
      this.shown = Math.min(v.text.length, this.shown + 2);
      this.txt.textContent = v.text.slice(0, this.shown);
      if (this.shown >= v.text.length) this.finishTyping();
    }, 22);
  }

  private finishTyping(): void {
    window.clearInterval(this.timer);
    if (!this.view) return;
    this.txt.textContent = this.view.text;
    this.shown = this.view.text.length;
    this.opts.replaceChildren();
    const single = this.view.options.length === 1 && this.view.options[0].text === 'Continuar';
    this.more.style.display = single ? '' : 'none';
    this.view.options.forEach((o, i) => {
      this.opts.append(h('button', { class: 'btn', onclick: (e: Event) => { e.stopPropagation(); this.choose(i); } }, h('b', {}, `${i + 1}`), o.text));
    });
  }

  private skipTyping(): void {
    if (this.typing()) this.finishTyping();
  }

  private choose(i: number): void {
    sfx.click();
    this.dialogue.choose(i);
    input.endFrame();
  }

  private hide(): void {
    window.clearInterval(this.timer);
    this.view = null;
    this.root.style.display = 'none';
    input.endFrame();
  }

  private onKey = (e: KeyboardEvent): void => {
    if (!this.view) return;
    if (e.code === 'Escape') {
      this.dialogue.end();
      return;
    }
    if (this.typing()) {
      if (e.code === 'Space' || e.code === 'Enter') this.skipTyping();
      input.endFrame();
      return;
    }
    const m = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (m) {
      const i = Number(m[2]) - 1;
      if (i < this.view.options.length) this.choose(i);
    } else if ((e.code === 'Space' || e.code === 'Enter') && this.view.options.length === 1) {
      this.choose(0);
    }
    input.endFrame();
  };

  destroy(): void {
    window.clearInterval(this.timer);
    window.removeEventListener('keydown', this.onKey);
    for (const off of this.offs) off();
    this.root.remove();
  }
}
