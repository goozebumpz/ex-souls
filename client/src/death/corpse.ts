import type { Inventory, Stack } from '../items/Inventory.ts';

/** Труп игрока: инвентарь вылазки на месте смерти (PRD §4). */
export interface CorpseState {
  locationId: string;
  x: number;
  y: number;
  stacks: Stack[];
}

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
): CorpseState | null {
  const stacks = inventory.slots.filter((s): s is Stack => s !== null).map((s) => ({ ...s }));
  inventory.clear();
  return stacks.length > 0 ? { locationId, x, y, stacks } : null;
}
