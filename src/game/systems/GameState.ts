import { ITEMS } from '../data';
import type { ItemStats, StatusId } from '../data/types';
import { InventorySystem } from './InventorySystem';
import type { InventorySnapshot } from './InventorySystem';
import { EventSystem, newEventState } from './EventSystem';
import type { EventState } from './EventSystem';
import { QuestSystem } from './QuestSystem';
import { StorageSystem } from './StorageSystem';
import type { StorageSnapshot } from './StorageSystem';
import { newRaidState, RaidSystem } from './RaidSystem';
import type { RaidState } from './RaidSystem';
import { VillageSystem } from './VillageSystem';
import type { VillageSnapshot } from './VillageSystem';
import type { QuestProgress } from './QuestSystem';
import { bus } from '../utils/events';
import { clamp } from '../utils/helpers';

export interface Attrs {
  strength: number;
  vitality: number;
  agility: number;
}
export type AttrKey = keyof Attrs;

export interface GameSnapshot {
  player: {
    x: number;
    y: number;
    level: number;
    xp: number;
    attrPoints: number;
    attrs: Attrs;
    hp: number;
    energy: number;
    gold: number;
  };
  inventory: InventorySnapshot;
  quests: Record<string, QuestProgress>;
  flags: Record<string, boolean>;
  visited: Record<string, boolean>;
  kills: Record<string, number>;
  time: number;
  playtime: number;
  day?: number;
  village?: VillageSnapshot;
  raid?: Pick<RaidState, 'nextDay' | 'number'>;
  raidsWon?: number;
  storage?: StorageSnapshot;
  events?: Pick<EventState, 'lastDay'>;
}

/** Estado completo do progresso do jogador. Não depende do Phaser. */
export class GameState {
  level = 1;
  xp = 0;
  attrPoints = 0;
  attrs: Attrs = { strength: 5, vitality: 5, agility: 5 };
  hp = 1;
  energy = 1;
  gold = 0;
  x = 0;
  y = 0;
  time = 0.33; // fração do dia (0 = meia-noite)
  playtime = 0;
  kills: Record<string, number> = {};
  flags: Record<string, boolean> = {};
  visited: Record<string, boolean> = {};
  day = 1;
  raidsWon = 0;
  /** true enquanto o jogador está dentro da aldeia (permite construir e fabricar) */
  inVillage = false;
  raid: RaidState = newRaidState();
  eventState: EventState = newEventState();
  /** segundos restantes de cada efeito (não é salvo) */
  status: Record<StatusId, number> = { bleed: 0, poison: 0, stun: 0, slow: 0 };
  /** espera até poder usar outro item de cura (segundos) */
  healCd = 0;
  knownTier = 1;
  inv: InventorySystem;
  quests: QuestSystem;
  village: VillageSystem;
  raids: RaidSystem;
  storage: StorageSystem;
  events: EventSystem;

  constructor() {
    this.inv = new InventorySystem();
    this.quests = new QuestSystem(this);
    this.village = new VillageSystem(this);
    this.raids = new RaidSystem(this);
    this.storage = new StorageSystem(this);
    this.events = new EventSystem(this);
    this.village.onChange = () => {
      this.hp = Math.min(this.hp, this.maxHp);
      this.storage.sync();
      this.quests.refresh();
      const t = this.village.tier();
      if (t > this.knownTier) {
        this.knownTier = t;
        bus.emit('tierUp', t);
      }
    };
    this.inv.onChange = () => {
      this.quests.refresh();
      this.hp = Math.min(this.hp, this.maxHp);
      this.energy = Math.min(this.energy, this.maxEnergy);
      bus.emit('inventory');
    };
    this.hp = this.maxHp;
    this.energy = this.maxEnergy;
  }

  // ---------- estatísticas derivadas ----------
  gear(stat: keyof ItemStats): number {
    let sum = 0;
    for (const id of Object.values(this.inv.equipment)) {
      if (id) sum += ITEMS[id]?.stats?.[stat] ?? 0;
    }
    return sum;
  }

  get maxHp(): number {
    return Math.round(60 + this.attrs.vitality * 8 + (this.level - 1) * 5 + this.gear('maxHp'));
  }
  get maxEnergy(): number {
    return Math.round(60 + this.attrs.agility * 4 + this.gear('maxEnergy'));
  }
  get attack(): number {
    return Math.round(4 + this.attrs.strength * 1.6 + this.gear('attack'));
  }
  get defense(): number {
    return Math.round(this.attrs.vitality * 0.5 + this.gear('defense'));
  }
  get speed(): number {
    return 135 + this.attrs.agility * 2 + this.gear('speed');
  }

  // ---------- estoque (inventário + depósito) ----------
  /** Quantidade disponível para construir/fabricar: inventário + depósito. */
  stock(id: string): number {
    return this.inv.count(id) + this.storage.count(id);
  }

  /** Consome do inventário primeiro e depois do depósito. */
  consume(id: string, qty: number): boolean {
    if (this.stock(id) < qty) return false;
    const fromInv = Math.min(qty, this.inv.count(id));
    if (fromInv > 0) this.inv.remove(id, fromInv);
    if (qty - fromInv > 0) this.storage.remove(id, qty - fromInv);
    return true;
  }

  /** Itens que missões ativas ainda precisam coletar (não devem ser guardados/vendidos sem querer). */
  questItems(): Set<string> {
    return this.quests.neededItems();
  }

  // ---------- comércio com a tribo ----------
  /** Preço de venda de um item (metade do valor; itens de valor 0-1 não têm comprador). */
  sellPrice(id: string): number {
    const v = ITEMS[id]?.value ?? 0;
    return v >= 2 ? Math.floor(v * 0.5) : 0;
  }

  /** Vende (parte de) um slot para a tribo. Só dentro da aldeia; protege itens de missões ativas. */
  sell(index: number, qty: number): boolean {
    const s = this.inv.slots[index];
    if (!s) return false;
    if (!this.inVillage) {
      bus.emit('toast', 'Só dá para vender dentro da aldeia.', 'bad');
      return false;
    }
    const price = this.sellPrice(s.id);
    if (price <= 0) {
      bus.emit('toast', 'Ninguém quer comprar isso. Descarte ou largue.', 'bad');
      return false;
    }
    if (this.questItems().has(s.id)) {
      bus.emit('toast', 'Você ainda precisa disso para uma missão.', 'bad');
      return false;
    }
    const taken = this.inv.takeFromSlot(index, qty);
    if (!taken) return false;
    this.gold += price * taken.qty;
    bus.emit('toast', `Vendeu ${taken.qty}x ${ITEMS[taken.id].name} (+${price * taken.qty} conchas)`, 'gold');
    return true;
  }

  /** Destrói itens que você não quer mais (protege itens de missões ativas). */
  discard(index: number, qty: number): boolean {
    const s = this.inv.slots[index];
    if (!s) return false;
    if (this.questItems().has(s.id)) {
      bus.emit('toast', 'Você ainda precisa disso para uma missão.', 'bad');
      return false;
    }
    const taken = this.inv.takeFromSlot(index, qty);
    if (!taken) return false;
    bus.emit('toast', `Descartou ${taken.qty}x ${ITEMS[taken.id].name}.`, 'info');
    return true;
  }

  // ---------- efeitos de status ----------
  applyStatus(id: StatusId, seconds: number): void {
    this.status[id] = Math.max(this.status[id], seconds);
    bus.emit('status');
  }

  clearStatus(ids?: StatusId[]): void {
    for (const k of ids ?? (Object.keys(this.status) as StatusId[])) this.status[k] = 0;
    bus.emit('status');
  }

  hasStatus(): boolean {
    return this.status.bleed > 0 || this.status.poison > 0 || this.status.stun > 0 || this.status.slow > 0;
  }

  /** Avança efeitos e esperas. Retorna o dano de vida causado neste quadro (sangramento/veneno). */
  tickStatus(dt: number): number {
    this.healCd = Math.max(0, this.healCd - dt);
    let dmg = 0;
    const had = this.hasStatus();
    if (this.status.bleed > 0) {
      dmg += 3 * dt;
      this.status.bleed = Math.max(0, this.status.bleed - dt);
    }
    if (this.status.poison > 0) {
      dmg += 2 * dt;
      this.energy = Math.max(0, this.energy - 7 * dt);
      this.status.poison = Math.max(0, this.status.poison - dt);
    }
    this.status.stun = Math.max(0, this.status.stun - dt);
    this.status.slow = Math.max(0, this.status.slow - dt);
    if (had !== this.hasStatus()) bus.emit('status');
    return dmg;
  }

  /** Avança o relógio do dia (0..1); ao virar a meia-noite, conta um novo dia. */
  advanceTime(dt: number, daySeconds: number): void {
    this.time += dt / daySeconds;
    while (this.time >= 1) {
      this.time -= 1;
      this.day++;
    }
  }

  xpToNext(level = this.level): number {
    return Math.round(40 * Math.pow(level, 1.6));
  }

  // ---------- ações ----------
  addXp(n: number): void {
    if (n <= 0) return;
    this.xp += n;
    let leveled = false;
    while (this.xp >= this.xpToNext()) {
      this.xp -= this.xpToNext();
      this.level++;
      this.attrPoints += 3;
      leveled = true;
    }
    if (leveled) {
      this.hp = this.maxHp;
      this.energy = this.maxEnergy;
      bus.emit('levelup', this.level);
      bus.emit('toast', `Nível ${this.level}! Você ganhou 3 pontos de atributo.`, 'level');
    }
    bus.emit('xp');
  }

  addGold(n: number): void {
    this.gold += n;
    if (n > 0) bus.emit('toast', `+${n} conchas`, 'gold');
  }

  heal(n: number): void {
    this.hp = clamp(this.hp + n, 0, this.maxHp);
  }

  spendAttr(key: AttrKey): boolean {
    if (this.attrPoints <= 0) return false;
    this.attrs[key]++;
    this.attrPoints--;
    bus.emit('stats');
    return true;
  }

  recordKill(creatureId: string): void {
    this.kills[creatureId] = (this.kills[creatureId] ?? 0) + 1;
    this.quests.onKill(creatureId);
  }

  // ---------- novo jogo / persistência ----------
  newGame(spawnX: number, spawnY: number): void {
    this.level = 1;
    this.xp = 0;
    this.attrPoints = 0;
    this.attrs = { strength: 5, vitality: 5, agility: 5 };
    this.gold = 10;
    this.kills = {};
    this.flags = {};
    this.visited = {};
    this.time = 0.33;
    this.playtime = 0;
    this.day = 1;
    this.raidsWon = 0;
    this.raid = newRaidState();
    this.eventState = newEventState();
    this.village.load(undefined);
    this.storage.load(undefined);
    this.clearStatus();
    this.healCd = 0;
    this.knownTier = 1;
    this.x = spawnX;
    this.y = spawnY;
    this.inv.load(undefined);
    this.quests.load(undefined);
    this.inv.slots[0] = { id: 'wooden_club', qty: 1 };
    this.inv.equip(0);
    this.inv.add('healing_salve', 3);
    this.inv.add('roasted_meat', 2);
    this.hp = this.maxHp;
    this.energy = this.maxEnergy;
  }

  serialize(): GameSnapshot {
    return {
      player: {
        x: this.x,
        y: this.y,
        level: this.level,
        xp: this.xp,
        attrPoints: this.attrPoints,
        attrs: { ...this.attrs },
        hp: this.hp,
        energy: this.energy,
        gold: this.gold
      },
      inventory: this.inv.serialize(),
      quests: this.quests.serialize(),
      flags: { ...this.flags },
      visited: { ...this.visited },
      kills: { ...this.kills },
      time: this.time,
      playtime: this.playtime,
      day: this.day,
      village: this.village.serialize(),
      raid: { nextDay: this.raid.nextDay, number: this.raid.number },
      raidsWon: this.raidsWon,
      storage: this.storage.serialize(),
      events: { lastDay: { ...this.eventState.lastDay } }
    };
  }

  deserialize(s: GameSnapshot): void {
    const num = (v: unknown, d: number): number => (typeof v === 'number' && isFinite(v) ? v : d);
    const p = s.player;
    this.level = Math.max(1, Math.floor(num(p?.level, 1)));
    this.xp = Math.max(0, num(p?.xp, 0));
    this.attrPoints = Math.max(0, Math.floor(num(p?.attrPoints, 0)));
    this.attrs = {
      strength: Math.max(1, Math.floor(num(p?.attrs?.strength, 5))),
      vitality: Math.max(1, Math.floor(num(p?.attrs?.vitality, 5))),
      agility: Math.max(1, Math.floor(num(p?.attrs?.agility, 5)))
    };
    this.gold = Math.max(0, Math.floor(num(p?.gold, 0)));
    this.x = num(p?.x, 0);
    this.y = num(p?.y, 0);
    this.flags = { ...(s.flags ?? {}) };
    this.visited = { ...(s.visited ?? {}) };
    this.kills = { ...(s.kills ?? {}) };
    this.time = clamp(num(s.time, 0.33), 0, 1);
    this.playtime = Math.max(0, num(s.playtime, 0));
    this.day = Math.max(1, Math.floor(num(s.day, 1)));
    this.raidsWon = Math.max(0, Math.floor(num(s.raidsWon, 0)));
    this.raid = newRaidState();
    this.raid.nextDay = Math.max(0, Math.floor(num(s.raid?.nextDay, 0)));
    this.raid.number = Math.max(0, Math.floor(num(s.raid?.number, 0)));
    this.village.load(s.village);
    this.storage.load(s.storage);
    this.storage.sync();
    this.eventState = newEventState();
    this.eventState.lastDay = { ...(s.events?.lastDay ?? {}) };
    this.clearStatus();
    this.healCd = 0;
    this.knownTier = this.village.tier();
    this.inv.load(s.inventory);
    this.quests.load(s.quests);
    this.hp = clamp(num(p?.hp, this.maxHp), 1, this.maxHp);
    this.energy = clamp(num(p?.energy, this.maxEnergy), 0, this.maxEnergy);
  }
}
