import type { BuildingDef, CreatureDef, EventDef, ItemDef, MapDef, NpcDef, QuestDef, RaidDef, RecipeDef } from './types';
import itemsJson from './items.json';
import creaturesJson from './creatures.json';
import npcsJson from './npcs.json';
import questsJson from './quests.json';
import mapsJson from './maps.json';
import buildingsJson from './buildings.json';
import recipesJson from './recipes.json';
import raidsJson from './raids.json';
import eventsJson from './events.json';

function indexById<T extends { id: string }>(list: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const e of list) out[e.id] = e;
  return out;
}

export const ITEMS: Record<string, ItemDef> = indexById(itemsJson as unknown as ItemDef[]);
export const CREATURES: Record<string, CreatureDef> = indexById(creaturesJson as unknown as CreatureDef[]);
export const NPCS: Record<string, NpcDef> = indexById(npcsJson as unknown as NpcDef[]);
export const QUESTS: Record<string, QuestDef> = indexById(questsJson as unknown as QuestDef[]);
export const MAP: MapDef = mapsJson as unknown as MapDef;

export const BUILDINGS: Record<string, BuildingDef> = indexById(buildingsJson as unknown as BuildingDef[]);
export const BUILDING_LIST: BuildingDef[] = Object.values(BUILDINGS);
export const RECIPES: RecipeDef[] = recipesJson as unknown as RecipeDef[];
export const RAIDS: RaidDef[] = raidsJson as unknown as RaidDef[];
export const EVENTS: EventDef[] = eventsJson as unknown as EventDef[];

export const QUEST_LIST: QuestDef[] = Object.values(QUESTS);
export const NPC_LIST: NpcDef[] = Object.values(NPCS);
