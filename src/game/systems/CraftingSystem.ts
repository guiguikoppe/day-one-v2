import { ITEMS, RECIPES } from '../data';
import type { RecipeDef } from '../data/types';
import { bus } from '../utils/events';
import type { GameState } from './GameState';

export interface CraftCheck {
  ok: boolean;
  reason: string;
  ingredients: { item: string; qty: number; have: number }[];
}

export const STATION_BUILDING: Record<RecipeDef['station'], string> = { forge: 'forge', tannery: 'tannery', altar: 'altar' };
export const STATION_LABEL: Record<RecipeDef['station'], string> = { forge: 'Forja de Pedra', tannery: 'Curtume', altar: 'Altar da Brasa' };

export function recipesFor(station: RecipeDef['station']): RecipeDef[] {
  return RECIPES.filter((r) => r.station === station);
}

export function checkRecipe(game: GameState, r: RecipeDef): CraftCheck {
  const ingredients = r.ingredients.map((i) => ({ item: i.item, qty: i.qty, have: game.stock(i.item) }));
  const bl = game.village.level(STATION_BUILDING[r.station]);
  let reason = '';
  if (bl < r.minLevel) reason = `Requer ${STATION_LABEL[r.station]} nível ${r.minLevel}`;
  else if (ingredients.some((i) => i.have < i.qty)) reason = 'Faltam materiais.';
  else if (!game.inVillage) reason = 'Vá até a aldeia para fabricar.';
  else if (!game.inv.canAdd(r.result, r.qty) && !r.ingredients.some((i) => game.inv.count(i.item) === i.qty)) reason = 'Inventário cheio.';
  return { ok: reason === '', reason, ingredients };
}

export function craft(game: GameState, id: string): boolean {
  const r = RECIPES.find((x) => x.id === id);
  if (!r) return false;
  const chk = checkRecipe(game, r);
  if (!chk.ok) {
    bus.emit('toast', chk.reason, 'bad');
    return false;
  }
  for (const i of r.ingredients) game.consume(i.item, i.qty);
  const left = game.inv.add(r.result, r.qty);
  if (left > 0) bus.emit('dropItem', r.result, left);
  bus.emit('toast', `Fabricou: ${ITEMS[r.result].name}${r.qty > 1 ? ` x${r.qty}` : ''}`, 'quest');
  game.quests.onCraft(r.result);
  bus.emit('crafted', r.result);
  return true;
}
