import { ITEMS, QUESTS } from '../data';
import type { Condition, DialogueAction, DialogueNode, DialogueOption, NpcDef } from '../data/types';
import { evalCondition } from './Conditions';
import type { GameState } from './GameState';
import { bus } from '../utils/events';

export interface DialogueView {
  npc: NpcDef;
  text: string;
  options: { index: number; text: string }[];
}

/** Executa árvores de diálogo definidas em npcs.json. Não depende do Phaser. */
export class DialogueSystem {
  npc: NpcDef | null = null;
  private nodeId: string | null = null;
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  get active(): boolean {
    return this.npc !== null;
  }

  start(npc: NpcDef): void {
    this.npc = npc;
    this.game.quests.onTalk(npc.id);
    const entry = npc.dialogue.entry.find((e) => !e.when || this.check(e.when));
    this.goto(entry ? entry.node : Object.keys(npc.dialogue.nodes)[0]);
  }

  private node(): DialogueNode | null {
    if (!this.npc || !this.nodeId) return null;
    return this.npc.dialogue.nodes[this.nodeId] ?? null;
  }

  private visibleOptions(node: DialogueNode): DialogueOption[] {
    return (node.options ?? []).filter((o) => !o.when || this.check(o.when));
  }

  private goto(id: string): void {
    if (!this.npc || !this.npc.dialogue.nodes[id]) {
      this.end();
      return;
    }
    this.nodeId = id;
    bus.emit('dialogue', this.view());
  }

  view(): DialogueView | null {
    const node = this.node();
    if (!node || !this.npc) return null;
    const opts = this.visibleOptions(node);
    const options = opts.length > 0
      ? opts.map((o, i) => ({ index: i, text: o.text }))
      : [{ index: 0, text: 'Continuar' }];
    return { npc: this.npc, text: node.text, options };
  }

  choose(index: number): void {
    const node = this.node();
    if (!node) return;
    const opts = this.visibleOptions(node);
    if (opts.length === 0) {
      if (node.next) this.goto(node.next);
      else this.end();
      return;
    }
    const opt = opts[index];
    if (!opt) return;
    let ok = true;
    for (const a of opt.actions ?? []) {
      if (!this.apply(a)) {
        ok = false;
        break;
      }
    }
    const next = ok ? opt.next : opt.failNext ?? this.nodeId ?? undefined;
    if (next) this.goto(next);
    else this.end();
  }

  end(): void {
    this.npc = null;
    this.nodeId = null;
    bus.emit('dialogue:end');
  }

  check(c: Condition): boolean {
    return evalCondition(this.game, c);
  }

  private apply(a: DialogueAction): boolean {
    switch (a.type) {
      case 'startQuest':
        return QUESTS[a.quest] ? this.game.quests.start(a.quest) || this.game.quests.status(a.quest) !== 'inactive' : false;
      case 'completeQuest':
        return this.game.quests.complete(a.quest);
      case 'giveItem': {
        const qty = a.qty ?? 1;
        const left = this.game.inv.add(a.item, qty);
        if (left > 0) bus.emit('dropItem', a.item, left);
        return true;
      }
      case 'buy': {
        const qty = a.qty ?? 1;
        const def = ITEMS[a.item];
        if (!def) return false;
        if (this.game.gold < a.price) {
          bus.emit('toast', 'Conchas insuficientes.', 'info');
          return false;
        }
        if (!this.game.inv.canAdd(a.item, qty)) {
          bus.emit('toast', 'Inventário cheio.', 'info');
          return false;
        }
        this.game.gold -= a.price;
        this.game.inv.add(a.item, qty);
        bus.emit('toast', `Comprou ${def.name} (-${a.price} conchas)`, 'gold');
        return true;
      }
      case 'heal':
        this.game.hp = this.game.maxHp;
        this.game.energy = this.game.maxEnergy;
        bus.emit('healFx');
        bus.emit('toast', 'Vida e energia restauradas.', 'info');
        return true;
      case 'setFlag':
        this.game.flags[a.flag] = true;
        return true;
      case 'openCrafting':
        bus.emit('openCrafting', a.station ?? 'forge');
        return true;
      case 'openVillage':
        bus.emit('openVillage');
        return true;
    }
  }
}
