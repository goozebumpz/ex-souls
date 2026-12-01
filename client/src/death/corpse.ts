import type { Inventory, Stack } from '../items/Inventory.ts';

/**
 * Состояние локации на момент смерти: при забеге за вещами зачищенное не возрождается (PRD §4).
 * Индексы — порядок объектов на карте.
 */
export interface LocationSnapshot {
  /** Содержимое сундуков: null — не открывался, массив — что осталось (пустой — обчищен). */
  chests: (Stack[] | null)[];
  /** Убитые мобы. */
  deadMobs: number[];
}

/** Труп игрока: инвентарь вылазки на месте смерти (PRD §4). */
export interface CorpseState {
  locationId: string;
  x: number;
  y: number;
  stacks: Stack[];
  snapshot: LocationSnapshot;
}

export const EMPTY_SNAPSHOT: LocationSnapshot = { chests: [], deadMobs: [] };

/**
 * Смерть: весь инвентарь вылазки переходит в труп, инвентарь пустеет. Экипировка не трогается.
 * Труп один: новая смерть заменяет старый — вещи из старого пропадают (правило второй смерти).
 * Пустой инвентарь — трупа нет.
 */
export function dropInventoryOnDeath(
  inventory: Inventory,
  locationId: string,
  x: number,
  y: number,
  snapshot: LocationSnapshot = EMPTY_SNAPSHOT,
): CorpseState | null {
  const stacks = inventory.slots.filter((s): s is Stack => s !== null).map((s) => ({ ...s }));
  inventory.clear();
  return stacks.length > 0 ? { locationId, x, y, stacks, snapshot } : null;
}

export type EntryTerms =
  /** Обычный вход за энергию. */
  | { kind: 'paid'; cost: number }
  /** Забег за вещами: бесплатно, зачищенное не возрождается. */
  | { kind: 'corpseRun' }
  /** Труп здесь, но в инвентаре есть вещи — бесплатный вход недоступен, только за энергию. */
  | { kind: 'paidWithItems'; cost: number };

/**
 * Условия входа в локацию (PRD §4): бесплатно — только в локацию с трупом и с пустым инвентарём.
 */
export function entryTerms(
  locationId: string,
  cost: number,
  corpse: CorpseState | null,
  inventoryEmpty: boolean,
): EntryTerms {
  if (corpse?.locationId !== locationId) return { kind: 'paid', cost };
  return inventoryEmpty ? { kind: 'corpseRun' } : { kind: 'paidWithItems', cost };
}
