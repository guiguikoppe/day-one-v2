import { QUESTS, QUEST_LIST } from '../data';
import type { QuestDef, QuestObjective } from '../data/types';
import type { GameState } from './GameState';
import { bus } from '../utils/events';

export type QuestStatus = 'inactive' | 'active' | 'ready' | 'completed';

export interface QuestProgress {
  state: 'active' | 'ready' | 'completed';
  counts: Record<string, number>;
}

export class QuestSystem {
  progress: Record<string, QuestProgress> = {};
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  status(id: string): QuestStatus {
    const p = this.progress[id];
    return p ? p.state : 'inactive';
  }

  canStart(id: string): boolean {
    const q = QUESTS[id];
    if (!q || this.status(id) !== 'inactive') return false;
    if (q.requires && this.status(q.requires) !== 'completed') return false;
    return true;
  }

  start(id: string): boolean {
    if (!this.canStart(id)) return false;
    this.progress[id] = { state: 'active', counts: {} };
    bus.emit('toast', `Missão iniciada: ${QUESTS[id].title}`, 'quest');
    this.refresh(true);
    bus.emit('quests');
    return true;
  }

  /** Progresso atual de um objetivo. */
  count(q: QuestDef, o: QuestObjective): number {
    if (o.type === 'collect') return this.game.inv.count(o.target);
    if (o.type === 'visit') return this.game.visited[o.target] ? 1 : 0;
    if (o.type === 'build') return this.game.village.count(o.target);
    if (o.type === 'explore') return Object.keys(this.game.visited).length;
    if (o.type === 'tier') return this.game.village.tier();
    if (o.type === 'raid') return this.game.raidsWon;
    return this.progress[q.id]?.counts[o.id] ?? 0;
  }

  isDone(q: QuestDef, o: QuestObjective): boolean {
    return this.count(q, o) >= o.count;
  }

  /** Reavalia o estado de todas as missões em andamento. */
  refresh(silent = false): void {
    let changed = false;
    for (const q of QUEST_LIST) {
      const p = this.progress[q.id];
      if (!p || p.state === 'completed') continue;
      const allDone = q.objectives.every((o) => this.isDone(q, o));
      const next = allDone ? 'ready' : 'active';
      if (p.state !== next) {
        p.state = next;
        changed = true;
        if (next === 'ready' && !silent) bus.emit('toast', `Missão pronta para entrega: ${q.title}`, 'quest');
      }
    }
    if (changed) bus.emit('quests');
  }

  /** Itens que as missões ativas ainda precisam coletar. */
  neededItems(): Set<string> {
    const out = new Set<string>();
    for (const q of QUEST_LIST) {
      const st = this.status(q.id);
      if (st !== 'active' && st !== 'ready') continue;
      for (const o of q.objectives) if (o.type === 'collect') out.add(o.target);
    }
    return out;
  }

  private bump(type: QuestObjective['type'], target: string, n = 1): void {
    for (const q of QUEST_LIST) {
      const p = this.progress[q.id];
      if (!p || p.state !== 'active') continue;
      for (const o of q.objectives) {
        if (o.type !== type || (o.target !== target && o.target !== 'any')) continue;
        const cur = p.counts[o.id] ?? 0;
        if (cur >= o.count) continue;
        p.counts[o.id] = Math.min(o.count, cur + n);
        bus.emit('toast', `${o.text}: ${Math.min(cur + n, o.count)}/${o.count}`, 'quest');
      }
    }
    this.refresh();
    bus.emit('quests');
  }

  onCraft(itemId: string): void {
    this.bump('craft', itemId);
  }

  onCook(n: number): void {
    this.bump('cook', 'meat', n);
  }

  onDeposit(n: number): void {
    this.bump('deposit', 'items', n);
  }

  onKill(creatureId: string): void {
    this.bump('kill', creatureId);
  }

  onTalk(npcId: string): void {
    this.bump('talk', npcId);
  }

  onVisit(poiId: string): void {
    if (this.game.visited[poiId]) return;
    this.game.visited[poiId] = true;
    this.refresh();
    bus.emit('quests');
  }

  /** Entrega a missão e concede as recompensas. */
  complete(id: string): boolean {
    const q = QUESTS[id];
    const p = this.progress[id];
    if (!q || !p || p.state !== 'ready') return false;
    for (const o of q.objectives) {
      if (o.type === 'collect' && o.consume) this.game.inv.remove(o.target, o.count);
    }
    p.state = 'completed';
    const r = q.rewards;
    if (r.gold) this.game.addGold(r.gold);
    if (r.items) {
      for (const it of r.items) {
        const left = this.game.inv.add(it.id, it.qty);
        if (left > 0) bus.emit('dropItem', it.id, left);
      }
    }
    bus.emit('toast', `Missão concluída: ${q.title}`, 'quest');
    bus.emit('questComplete', id);
    if (r.xp) this.game.addXp(r.xp);
    bus.emit('quests');
    return true;
  }

  /** Missões em andamento (ativas ou prontas), principais primeiro. */
  activeList(): QuestDef[] {
    return QUEST_LIST.filter((q) => {
      const s = this.status(q.id);
      return s === 'active' || s === 'ready';
    }).sort((a, b) => (a.type === b.type ? 0 : a.type === 'main' ? -1 : 1));
  }

  serialize(): Record<string, QuestProgress> {
    return JSON.parse(JSON.stringify(this.progress)) as Record<string, QuestProgress>;
  }

  load(data: Record<string, QuestProgress> | undefined): void {
    this.progress = {};
    if (!data) return;
    for (const id of Object.keys(data)) {
      const p = data[id];
      if (!QUESTS[id] || !p) continue;
      if (p.state !== 'active' && p.state !== 'ready' && p.state !== 'completed') continue;
      this.progress[id] = { state: p.state, counts: { ...(p.counts ?? {}) } };
    }
    this.refresh(true);
  }
}
