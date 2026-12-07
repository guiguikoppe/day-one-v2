import type { GameState } from '../systems/GameState';
import { bus } from '../utils/events';
import { keyLabel, settings } from '../utils/settings';
import { h } from './dom';

interface Bar {
  root: HTMLElement;
  fill: HTMLElement;
  text: HTMLElement;
}

function makeBar(cls: string): Bar {
  const fill = h('i');
  const text = h('span');
  return { root: h('div', { class: `bar ${cls}` }, fill, text), fill, text };
}

/** HUD discreto: vida, energia, experiência, conchas, missões, avisos e dicas. */
export class HUD {
  readonly root: HTMLElement;
  readonly minimapBox: HTMLElement;
  readonly minimapName: HTMLElement;
  private game: GameState;
  private lvl: HTMLElement;
  private hp = makeBar('hp');
  private en = makeBar('en');
  private xp = makeBar('xp');
  private gold: HTMLElement;
  private tracker: HTMLElement;
  private banner: HTMLElement;
  private prompt: HTMLElement;
  private toasts: HTMLElement;
  private hint: HTMLElement;
  private clock: HTMLElement;
  private statusBox: HTMLElement;
  private lastStatus = '';
  private raidBox: HTMLElement;
  private raidFill: HTMLElement;
  private raidText: HTMLElement;
  private raidSub: HTMLElement;
  private bossBox: HTMLElement;
  private bossFill: HTMLElement;
  private bossName: HTMLElement;
  private lastClock = '';
  private last = { hp: -1, maxHp: -1, en: -1, maxEn: -1, xp: -1, lvl: -1, gold: -1, prompt: '' };
  private bannerTimer = 0;
  private offs: (() => void)[] = [];

  constructor(parent: HTMLElement, game: GameState) {
    this.game = game;
    this.lvl = h('div', { class: 'hud-lvl' }, '1');
    this.gold = h('div', { class: 'hud-gold' }, h('b'), h('span', {}, '0'));
    this.tracker = h('div', { class: 'hud-tracker' });
    this.banner = h('div', { class: 'hud-banner' });
    this.prompt = h('div', { class: 'hud-prompt' });
    this.toasts = h('div', { class: 'hud-toasts' });
    this.hint = h('div', { class: 'hud-hint' });
    this.clock = h('div', { class: 'hud-clock' });
    this.statusBox = h('div', { class: 'hud-status' });
    this.raidFill = h('i');
    this.raidText = h('div', { class: 'raid-title' });
    this.raidSub = h('div', { class: 'raid-sub' });
    this.raidBox = h('div', { class: 'panel hud-raid', style: { display: 'none' } }, this.raidText, h('div', { class: 'bar raid' }, this.raidFill), this.raidSub);
    this.bossFill = h('i');
    this.bossName = h('div', { class: 'boss-name' });
    this.bossBox = h('div', { class: 'hud-boss', style: { display: 'none' } }, this.bossName, h('div', { class: 'bar boss' }, this.bossFill));
    this.minimapName = h('div', { class: 'mm-name' });
    this.minimapBox = h('div', { class: 'panel hud-minimap' }, this.minimapName);

    this.root = h(
      'div', { class: 'hud' },
      h('div', { class: 'hud-player' }, this.lvl, h('div', { class: 'hud-bars' }, this.hp.root, this.en.root, this.xp.root)),
      this.gold, this.clock, this.statusBox, this.raidBox, this.bossBox, this.minimapBox, this.tracker, this.banner, this.prompt, this.toasts, this.hint
    );
    parent.append(this.root);

    this.offs.push(bus.on('toast', (t: string, kind: string) => this.toast(t, kind)));
    this.offs.push(bus.on('quests', () => this.renderTracker()));
    this.renderTracker();
    this.renderHint();
  }

  renderHint(): void {
    const k = settings.data.keys;
    this.hint.innerHTML = '';
    this.hint.append(
      h('span', {}, `Mover `), h('b', {}, 'WASD'), h('span', {}, ` · Atacar `), h('b', {}, keyLabel(k.attack)),
      h('span', {}, ` · Correr `), h('b', {}, keyLabel(k.sprint)), h('span', {}, ` · Inventário `), h('b', {}, keyLabel(k.inventory)),
      h('span', {}, ` · Missões `), h('b', {}, keyLabel(k.quests)), h('span', {}, ` · Aldeia `), h('b', {}, keyLabel(k.village)), h('span', {}, ` · Ofício `), h('b', {}, keyLabel(k.craft)), h('span', {}, ` · Depósito `), h('b', {}, keyLabel(k.depot)), h('span', {}, ` · Esquivar `), h('b', {}, keyLabel(k.dodge)), h('span', {}, ` · Menu `), h('b', {}, 'Esc')
    );
  }

  /** Atualiza as barras; só mexe no DOM quando um valor mudou. */
  update(prompt: string | null): void {
    const g = this.game;
    const hp = Math.ceil(g.hp);
    const en = Math.floor(g.energy);
    if (hp !== this.last.hp || g.maxHp !== this.last.maxHp) {
      this.last.hp = hp;
      this.last.maxHp = g.maxHp;
      this.hp.fill.style.width = `${(hp / g.maxHp) * 100}%`;
      this.hp.text.textContent = `${hp} / ${g.maxHp}`;
    }
    if (en !== this.last.en || g.maxEnergy !== this.last.maxEn) {
      this.last.en = en;
      this.last.maxEn = g.maxEnergy;
      this.en.fill.style.width = `${(en / g.maxEnergy) * 100}%`;
      this.en.text.textContent = `${en} / ${g.maxEnergy}`;
    }
    const xp = Math.floor(g.xp);
    if (xp !== this.last.xp || g.level !== this.last.lvl) {
      this.last.xp = xp;
      this.xp.fill.style.width = `${(g.xp / g.xpToNext()) * 100}%`;
      this.xp.root.title = `Experiência: ${xp} / ${g.xpToNext()}`;
    }
    if (g.level !== this.last.lvl) {
      this.last.lvl = g.level;
      this.lvl.replaceChildren(String(g.level), h('small', {}, 'NÍVEL'));
    }
    if (g.gold !== this.last.gold) {
      this.last.gold = g.gold;
      (this.gold.lastElementChild as HTMLElement).textContent = String(g.gold);
    }
    const p = prompt ?? '';
    if (p !== this.last.prompt) {
      this.last.prompt = p;
      this.prompt.replaceChildren();
      if (p) {
        const i = p.indexOf('|');
        this.prompt.append(h('kbd', {}, p.slice(0, i)), p.slice(i + 1));
      }
      this.prompt.classList.toggle('show', p !== '');
    }
  }

  toast(text: string, kind = 'info'): void {
    const el = h('div', { class: `toast ${kind}` }, text);
    this.toasts.prepend(el);
    while (this.toasts.children.length > 5) this.toasts.lastElementChild?.remove();
    window.setTimeout(() => el.classList.add('out'), 3000);
    window.setTimeout(() => el.remove(), 3500);
  }

  showBanner(title: string, sub = 'Nova região'): void {
    this.banner.replaceChildren(h('small', {}, sub), title);
    this.banner.classList.add('show');
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('show'), 3200);
  }

  /** Efeitos ativos (sangramento, veneno, atordoamento) e espera de cura. */
  setStatus(g: { status: Record<string, number>; healCd: number }): void {
    const parts: [string, string][] = [];
    if (g.status.bleed > 0) parts.push(['bleed', `Sangrando ${Math.ceil(g.status.bleed)}s`]);
    if (g.status.poison > 0) parts.push(['poison', `Envenenado ${Math.ceil(g.status.poison)}s`]);
    if (g.status.stun > 0) parts.push(['stun', 'Atordoado!']);
    if (g.status.slow > 0) parts.push(['slow', `Lento ${Math.ceil(g.status.slow)}s`]);
    if (g.healCd > 0) parts.push(['cd', `Cura em ${Math.ceil(g.healCd)}s`]);
    const sig = parts.map((p) => p.join(':')).join('|');
    if (sig === this.lastStatus) return;
    this.lastStatus = sig;
    this.statusBox.replaceChildren(...parts.map((p) => h('span', { class: `stbadge ${p[0]}` }, p[1])));
  }

  /** Relógio do dia e aviso de horda iminente. */
  setClock(day: number, time: number, raidDue: boolean): void {
    const mins = Math.floor(time * 24 * 60);
    const text = `Dia ${day} · ${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}${raidDue ? ' · ⚠ horda ao anoitecer' : ''}`;
    if (text === this.lastClock) return;
    this.lastClock = text;
    this.clock.textContent = text;
    this.clock.classList.toggle('warn', raidDue);
  }

  /** Painel de ataque à aldeia (null = escondido). */
  setRaid(info: { brasa: number; brasaMax: number; left: number; total: number; seconds: number } | null): void {
    if (!info) {
      this.raidBox.style.display = 'none';
      return;
    }
    this.raidBox.style.display = '';
    this.raidText.textContent = `Ataque à aldeia — ${info.left}/${info.total} invasores`;
    this.raidFill.style.width = `${Math.max(0, (info.brasa / info.brasaMax) * 100)}%`;
    this.raidSub.textContent = `Brasa Mãe: ${Math.max(0, Math.ceil(info.brasa))} / ${info.brasaMax} · ${Math.max(0, Math.ceil(info.seconds))}s`;
  }

  /** Barra de vida do chefe (null = escondida). */
  setBoss(info: { name: string; hp: number; maxHp: number } | null): void {
    if (!info) {
      this.bossBox.style.display = 'none';
      return;
    }
    this.bossBox.style.display = '';
    this.bossName.textContent = info.name;
    this.bossFill.style.width = `${Math.max(0, (info.hp / info.maxHp) * 100)}%`;
  }

  setMinimapVisible(v: boolean): void {
    this.minimapBox.style.display = v ? '' : 'none';
    this.tracker.style.top = v ? '226px' : '14px';
  }

  renderTracker(): void {
    const g = this.game;
    this.tracker.replaceChildren();
    for (const q of g.quests.activeList().slice(0, 3)) {
      const ready = g.quests.status(q.id) === 'ready';
      const box = h('div', { class: 'q' }, h('div', { class: `qt ${q.type}` }, q.title));
      if (ready) {
        box.append(h('div', { class: 'qo ready' }, '✔ Pronta! Volte para entregar.'));
      } else {
        for (const o of q.objectives) {
          const c = Math.min(o.count, g.quests.count(q, o));
          const done = c >= o.count;
          box.append(h('div', { class: `qo ${done ? 'done' : ''}` }, o.count > 1 ? `${o.text} (${c}/${o.count})` : o.text));
        }
      }
      this.tracker.append(box);
    }
  }

  destroy(): void {
    window.clearTimeout(this.bannerTimer);
    for (const off of this.offs) off();
    this.root.remove();
  }
}
