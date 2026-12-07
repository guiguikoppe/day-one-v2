// Tipos dos dados carregados dos arquivos JSON. Para adicionar conteúdo novo,
// basta editar os JSON: nenhuma alteração de código é necessária.

export type ItemType = 'weapon' | 'armor' | 'consumable' | 'resource';
export type EquipSlot = 'weapon' | 'head' | 'body' | 'boots' | 'shield' | 'accessory';
export type Rarity = 'common' | 'uncommon' | 'rare';

export interface ItemStats {
  attack?: number;
  defense?: number;
  maxHp?: number;
  maxEnergy?: number;
  speed?: number;
  /** chance (0-1) de bloquear parte do dano (escudos) */
  block?: number;
}

export interface WeaponStats {
  range: number; // alcance em pixels
  arc: number; // abertura do golpe em graus
  cooldown: number; // recarga base em ms
  energy?: number; // custo de energia por ataque (padrão 8)
  knockback?: number; // empurrão nos inimigos (padrão 150)
  /** arma de arremesso: dispara um projétil em vez de golpear em arco */
  ranged?: { speed: number };
}

export interface ItemDef {
  id: string;
  name: string;
  type: ItemType;
  slot?: EquipSlot;
  description: string;
  icon: string;
  color: string;
  stackable: boolean;
  maxStack: number;
  value: number;
  rarity: Rarity;
  stats?: ItemStats;
  weapon?: WeaponStats;
  /** aparência no sprite do jogador (arma: club|axe|spear|dagger|maul|sling; armadura: tier 1-4) */
  visual?: string;
  use?: { heal?: number; energy?: number; cure?: StatusId[]; cooldown?: number };
}

export interface DropDef {
  item: string;
  chance: number;
  min: number;
  max: number;
}

export type MoveKind = 'bite' | 'lunge' | 'charge' | 'sweep' | 'stomp' | 'swoop' | 'spit';
export type StatusId = 'bleed' | 'poison' | 'stun' | 'slow';

/** Um ataque do repertório de uma criatura (com aviso no chão antes de acertar). */
export interface CreatureMove {
  kind: MoveKind;
  weight?: number; // chance relativa de ser escolhido
  windup?: number; // ms de aviso (padrão: o da criatura)
  range?: number; // alcance do bote/mordida (px)
  radius?: number; // raio de varrida/pisão (px)
  dash?: number; // distância do avanço (lunge/charge/swoop)
  damage?: number; // multiplicador do dano
  minRange?: number; // só usa o golpe se o alvo estiver ao menos tão longe
  maxRange?: number; // ...e no máximo tão longe
  status?: StatusId;
  statusChance?: number;
  recover?: number; // multiplicador do tempo de recuperação
  knockback?: number;
}

export interface CreatureDef {
  id: string;
  name: string;
  sprite: string;
  hp: number;
  damage: number;
  speed: number;
  behavior: 'aggressive' | 'defensive' | 'skittish' | 'peaceful';
  aggroRange: number;
  attackRange: number;
  attackCooldown: number;
  attackWindup: number;
  leash: number;
  patrolRadius: number;
  size: number; // raio de colisão
  flying?: boolean;
  xp: number;
  gold: [number, number];
  drops: DropDef[];
  respawn: number; // segundos (0 = não renasce; chefes)
  /** ataque à distância (cuspe, arremesso) */
  ranged?: { range: number; speed: number; damage: number; color?: string };
  boss?: boolean;
  tint?: string;
  scale?: number;
  /** abaixo de 50% de vida: mais rápido e agressivo */
  enrage?: boolean;
  /** ao enfurecer, invoca aliados */
  summon?: { creature: string; count: number };
  /** repertório de ataques; sem isso a criatura só morde */
  moves?: CreatureMove[];
  /** golpes extras quando enfurecida */
  enragedMoves?: CreatureMove[];
  /** raio (px) em que alerta os da mesma espécie ao entrar em combate */
  pack?: number;
  /** cerca o jogador pelos lados em vez de ir direto */
  flank?: boolean;
}

export type Condition =
  | { type: 'questState'; quest: string; state: 'inactive' | 'active' | 'ready' | 'completed' }
  | { type: 'flag'; flag: string }
  | { type: 'hasItem'; item: string; qty?: number }
  | { type: 'level'; min: number }
  | { type: 'building'; building: string; level?: number }
  | { type: 'tier'; min: number; max?: number }
  | { type: 'event'; event: string }
  | { type: 'raids'; min: number };

export type DialogueAction =
  | { type: 'startQuest'; quest: string }
  | { type: 'completeQuest'; quest: string }
  | { type: 'giveItem'; item: string; qty?: number }
  | { type: 'buy'; item: string; qty?: number; price: number }
  | { type: 'heal' }
  | { type: 'setFlag'; flag: string }
  | { type: 'openCrafting'; station?: string }
  | { type: 'openVillage' };

export interface DialogueOption {
  text: string;
  next?: string; // ausente => encerra a conversa
  failNext?: string; // usado quando uma ação falha (ex.: compra sem ouro)
  when?: Condition;
  actions?: DialogueAction[];
}

export interface DialogueNode {
  text: string;
  options?: DialogueOption[];
  next?: string;
}

export interface NpcLook {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  style: 'short' | 'long' | 'bald' | 'hood' | 'cap';
  paint?: string; // pintura de guerra no rosto
  weapon?: 'club' | 'axe' | 'spear' | 'staff'; // arma segurada
  cloak?: string; // cor da capa/xale
  beard?: boolean;
  bag?: boolean; // bolsa de couro no quadril
  bones?: boolean; // ombreiras/colar de ossos
  antlers?: boolean; // chifres/galhada na cabeça
}

/** Morador que se muda para a aldeia quando a condição é atendida e produz recursos a cada amanhecer. */
export interface VillagerCfg {
  requires: Condition;
  production?: { item: string; qty: [number, number] }[];
  /** só aparece enquanto o evento estiver ativo (ex.: mercador viajante) */
  eventOnly?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  x: number;
  y: number;
  look: NpcLook;
  villager?: VillagerCfg;
  dialogue: {
    entry: { when?: Condition; node: string }[];
    nodes: Record<string, DialogueNode>;
  };
}

export interface QuestObjective {
  id: string;
  type: 'kill' | 'collect' | 'talk' | 'visit' | 'build' | 'raid' | 'craft' | 'cook' | 'deposit' | 'explore' | 'tier';
  target: string;
  count: number;
  text: string;
  consume?: boolean;
}

export interface QuestReward {
  xp?: number;
  gold?: number;
  items?: { id: string; qty: number }[];
}

export interface QuestDef {
  id: string;
  type: 'main' | 'side';
  title: string;
  description: string;
  giver: string;
  turnIn: string;
  requires?: string;
  objectives: QuestObjective[];
  rewards: QuestReward;
}

export interface Poi {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number; // raio de descoberta
  clear: number; // raio limpo de vegetação
  terrain?: 'grass' | 'rock' | 'dry' | 'ash' | 'sand';
}
export interface Structure {
  type: string;
  x: number;
  y: number;
}
export interface Polyline {
  id: string;
  width: number;
  points: [number, number][];
}
export interface Influence {
  kind: 'elevation' | 'moisture';
  x: number;
  y: number;
  radius: number;
  amount: number;
}
export interface Region {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
}
export interface SpawnZone {
  id: string;
  creature: string;
  x: number;
  y: number;
  radius: number;
  count: number;
  /** multiplicador de vida/dano da região (dificuldade crescente) */
  power?: number;
  /** chance (0-1) de cada criatura ser "Alfa" (elite) */
  elite?: number;
}
export interface PickupZone {
  id: string;
  item: string;
  x: number;
  y: number;
  radius: number;
  count: number;
  respawn: number;
  qty?: [number, number];
}

export interface BuildPlot {
  id: string;
  building: string;
  x: number;
  y: number;
}
export interface Biome {
  type: 'swamp' | 'badlands' | 'caldera';
  x: number;
  y: number;
  radius: number;
}
export interface VillageCfg {
  cx: number;
  cy: number;
  /** raio (tiles) até onde vale construir/fabricar */
  radius: number;
  /** raio da paliçada em tiles */
  palisadeRadius: number;
  /** posição (tiles) da Brasa Mãe, alvo dos ataques */
  brasa: { x: number; y: number };
  /** anel (tiles do centro) onde as hordas surgem */
  raidRing: { min: number; max: number };
  guardPosts: { x: number; y: number }[];
  /** casas e enfeites que surgem quando a aldeia atinge o nível (tier) indicado */
  decor: { tier: number; type: string; x: number; y: number }[];
}

export interface BuildingLevel {
  cost: { item: string; qty: number }[];
  requiresQuest?: string;
  requiresBuilding?: { id: string; level: number };
  /** liberado por um evento da história (flag ativado em diálogo) */
  requiresFlag?: { flag: string; hint: string };
  stats?: { wallHp?: number; towerDamage?: number; towerRange?: number; towerCooldown?: number; guards?: number };
}
export interface BuildingDef {
  id: string;
  name: string;
  description: string;
  kind: 'palisade' | 'tower' | 'forge' | 'barracks' | 'tannery' | 'altar' | 'depot';
  levels: BuildingLevel[];
}
export interface RecipeDef {
  id: string;
  result: string;
  qty: number;
  station: 'forge' | 'tannery' | 'altar';
  minLevel: number;
  ingredients: { item: string; qty: number }[];
}
export interface EventDef {
  id: string;
  name: string;
  description: string;
  kind: 'migration' | 'merchant' | 'ashfall' | 'nest' | 'hunter';
  weight: number;
  minDay: number;
  /** dias mínimos até poder acontecer de novo */
  cooldown: number;
  /** duração em segundos de jogo */
  duration: number;
}

export interface RaidWave {
  creature: string;
  count: number;
  power?: number;
}
export interface RaidDef {
  id: string;
  name: string;
  waves: RaidWave[];
  reward: { xp: number; gold: number; items?: { id: string; qty: number }[] };
}

export interface MapDef {
  id: string;
  name: string;
  width: number;
  height: number;
  chunkSize: number;
  seed: number;
  spawn: { x: number; y: number };
  noise: {
    scale: number;
    moistureScale: number;
    contrast: number;
    ridgeScale: number;
    deep: number;
    shallow: number;
    sand: number;
    rock: number;
    cliff: number;
    snow: number;
    forestMoisture: number;
  };
  defaultRegion: string;
  influences: Influence[];
  regions: Region[];
  pois: Poi[];
  structures: Structure[];
  rivers: Polyline[];
  roads: Polyline[];
  spawnZones: SpawnZone[];
  pickupZones: PickupZone[];
  village: VillageCfg;
  buildPlots: BuildPlot[];
  biomes: Biome[];
}
