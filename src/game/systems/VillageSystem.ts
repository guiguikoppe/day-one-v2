import { BUILDINGS, BUILDING_LIST, ITEMS, NPC_LIST, QUESTS } from '../data';
import type { BuildingDef, BuildingLevel } from '../data/types';
import { bus } from '../utils/events';
import { evalCondition } from './Conditions';
import type { GameState } from './GameState';

export interface VillageSnapshot {
  built: Record<string, number>;
}

export interface BuildCheck {
  ok: boolean;
  reason: string;
  /** custo do próximo nível com o que o jogador tem */
  cost: { item: string; qty: number; have: number }[];
  level: number;
  maxLevel: number;
}

export interface TowerInfo {
  id: string;
  level: number;
  damage: number;
  range: number;
  cooldown: number;
}

/** Estado e regras da aldeia: construções, níveis, custos e defesas. Não depende do Phaser. */
export class VillageSystem {
  built: Record<string, number> = {};
  onChange: (() => void) | null = null;
  private game: GameState;

  constructor(game: GameState) {
    this.game = game;
  }

  def(id: string): BuildingDef | undefined {
    return BUILDINGS[id];
  }

  level(id: string): number {
    return this.built[id] ?? 0;
  }

  /** Para missões: id exato, ou 'tower' (qualquer torre), ou 'guards' (guardas recrutados). */
  count(target: string): number {
    if (target === 'tower') return BUILDING_LIST.filter((b) => b.kind === 'tower' && this.level(b.id) > 0).length;
    if (target === 'guards') return this.guards();
    return this.level(target);
  }

  levelDef(id: string, level: number): BuildingLevel | null {
    const d = BUILDINGS[id];
    return d && level >= 1 && level <= d.levels.length ? d.levels[level - 1] : null;
  }

  check(id: string): BuildCheck {
    const d = BUILDINGS[id];
    const lvl = this.level(id);
    if (!d) return { ok: false, reason: 'Construção desconhecida.', cost: [], level: 0, maxLevel: 0 };
    const next = d.levels[lvl];
    if (!next) return { ok: false, reason: 'Nível máximo.', cost: [], level: lvl, maxLevel: d.levels.length };
    const cost = next.cost.map((c) => ({ item: c.item, qty: c.qty, have: this.game.stock(c.item) }));
    let reason = '';
    if (next.requiresFlag && !this.game.flags[next.requiresFlag.flag]) {
      reason = next.requiresFlag.hint;
    } else if (next.requiresQuest && this.game.quests.status(next.requiresQuest) !== 'completed') {
      reason = `Requer a missão: ${QUESTS[next.requiresQuest]?.title ?? next.requiresQuest}`;
    } else if (next.requiresBuilding && this.level(next.requiresBuilding.id) < next.requiresBuilding.level) {
      const req = BUILDINGS[next.requiresBuilding.id];
      reason = `Requer ${req?.name ?? next.requiresBuilding.id} nível ${next.requiresBuilding.level}`;
    } else if (cost.some((c) => c.have < c.qty)) {
      reason = 'Faltam materiais.';
    } else if (!this.game.inVillage) {
      reason = 'Vá até a aldeia para construir.';
    }
    return { ok: reason === '', reason, cost, level: lvl, maxLevel: d.levels.length };
  }

  build(id: string): boolean {
    const chk = this.check(id);
    if (!chk.ok) {
      if (chk.reason) bus.emit('toast', chk.reason, 'bad');
      return false;
    }
    const d = BUILDINGS[id];
    const next = d.levels[chk.level];
    for (const c of next.cost) this.game.consume(c.item, c.qty);
    this.built[id] = chk.level + 1;
    bus.emit('toast', `${d.name}: nível ${chk.level + 1} construído!`, 'quest');
    bus.emit('village', id);
    if (this.onChange) this.onChange();
    return true;
  }

  // ---------- evolução da aldeia ----------
  /** Pontos de progresso: níveis de todas as construções + moradores que se mudaram. */
  points(): number {
    let p = 0;
    for (const id of Object.keys(this.built)) p += this.built[id];
    for (const n of NPC_LIST) if (n.villager && !n.villager.eventOnly && this.game.flags[`villager_${n.id}`]) p++;
    return p;
  }

  /** Nível (tier) da aldeia: 1 Acampamento, 2 Aldeia, 3 Vila Fortificada, 4 Cidadela. */
  tier(): number {
    const p = this.points();
    return p >= 22 ? 4 : p >= 12 ? 3 : p >= 5 ? 2 : 1;
  }

  tierName(t = this.tier()): string {
    return ['', 'Acampamento da Brasa', 'Aldeia da Brasa', 'Vila Fortificada', 'Cidadela da Brasa'][t] ?? 'Aldeia';
  }

  /** Moradores cujos requisitos foram atingidos passam a viver na aldeia. Retorna os novos. */
  checkVillagers(): string[] {
    const joined: string[] = [];
    for (const n of NPC_LIST) {
      if (!n.villager || n.villager.eventOnly || this.game.flags[`villager_${n.id}`]) continue;
      if (evalCondition(this.game, n.villager.requires)) {
        this.game.flags[`villager_${n.id}`] = true;
        joined.push(n.id);
        bus.emit('villagerJoined', n.id);
      }
    }
    if (joined.length > 0 && this.onChange) this.onChange();
    return joined;
  }

  /** Produção dos moradores ao amanhecer, guardada no depósito. Retorna o resumo. */
  produce(rng: () => number = Math.random): { item: string; qty: number; lost: number }[] {
    const out: Record<string, { qty: number; lost: number }> = {};
    const mul = 1 + 0.25 * (this.tier() - 1);
    for (const n of NPC_LIST) {
      if (!n.villager?.production || !this.game.flags[`villager_${n.id}`]) continue;
      for (const p of n.villager.production) {
        const q = Math.round((p.qty[0] + rng() * (p.qty[1] - p.qty[0])) * mul);
        if (q <= 0) continue;
        const left = this.game.storage.add(p.item, q);
        const o = (out[p.item] ??= { qty: 0, lost: 0 });
        o.qty += q - left;
        o.lost += left;
      }
    }
    return Object.keys(out).map((item) => ({ item, ...out[item] }));
  }

  // ---------- defesas ----------
  private stat(kind: BuildingDef['kind'], id: string, pick: (s: NonNullable<BuildingLevel['stats']>) => number | undefined): number {
    const lvl = this.level(id);
    return lvl > 0 ? pick(BUILDINGS[id].levels[lvl - 1].stats ?? {}) ?? 0 : (kind ? 0 : 0);
  }

  wallHp(): number {
    return this.stat('palisade', 'palisade', (s) => s.wallHp);
  }

  guards(): number {
    return this.stat('barracks', 'barracks', (s) => s.guards);
  }

  towers(): TowerInfo[] {
    const out: TowerInfo[] = [];
    for (const b of BUILDING_LIST) {
      if (b.kind !== 'tower') continue;
      const lvl = this.level(b.id);
      if (lvl <= 0) continue;
      const s = b.levels[lvl - 1].stats ?? {};
      out.push({ id: b.id, level: lvl, damage: s.towerDamage ?? 10, range: s.towerRange ?? 200, cooldown: s.towerCooldown ?? 1.7 });
    }
    return out;
  }

  /** Vida máxima da Brasa Mãe (alvo dos ataques). */
  brasaMax(): number {
    return 120 + 30 * this.level('altar') + 20 * this.level('palisade');
  }

  /** Nota de defesa da aldeia (para a interface). */
  defenseRating(): number {
    let r = this.wallHp() * 0.25 + this.guards() * 25;
    for (const t of this.towers()) r += t.damage * 1.5 * t.level;
    return Math.round(r);
  }

  describeCost(cost: { item: string; qty: number }[]): string {
    return cost.map((c) => `${c.qty} ${ITEMS[c.item]?.name ?? c.item}`).join(', ');
  }

  serialize(): VillageSnapshot {
    return { built: { ...this.built } };
  }

  load(s: Partial<VillageSnapshot> | undefined): void {
    this.built = {};
    if (!s?.built) return;
    for (const id of Object.keys(s.built)) {
      const d = BUILDINGS[id];
      const n = Math.floor(Number(s.built[id]));
      if (d && n > 0) this.built[id] = Math.min(n, d.levels.length);
    }
  }
}
