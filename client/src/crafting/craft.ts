import type { Ingredient, Recipe } from '@ex-souls/shared/crafting/recipes.ts';
import type { ItemId } from '@ex-souls/shared/items/catalog.ts';
import { Inventory } from '@ex-souls/shared/items/Inventory.ts';

export type CraftCheck =
  | { ok: true }
  /** Станок слишком низкого уровня. */
  | { ok: false; reason: 'tier'; needTier: number }
  /** Не хватает ингредиентов. */
  | { ok: false; reason: 'missing'; missing: Ingredient[] }
  /** Готовый предмет некуда положить. */
  | { ok: false; reason: 'noSpace' };

/** Сколько предмета во всех хранилищах. */
export function countIn(stores: Inventory[], id: ItemId): number {
  return stores.reduce((sum, s) => sum + s.count(id), 0);
}

/** Забрать предмет по порядку хранилищ (сначала сейф, потом инвентарь). Возвращает, сколько забрано. */
export function takeFrom(stores: Inventory[], id: ItemId, count: number): number {
  let left = count;
  for (const store of stores) {
    if (left === 0) break;
    left -= store.remove(id, left);
  }
  return count - left;
}

/**
 * Можно ли скрафтить. `sources` — откуда брать ингредиенты, `outputs` — куда класть результат.
 */
export function checkCraft(
  recipe: Recipe,
  sources: Inventory[],
  outputs: Inventory[],
  benchTier: number,
): CraftCheck {
  if (recipe.tier > benchTier) return { ok: false, reason: 'tier', needTier: recipe.tier };
  const missing = recipe.ingredients
    .map((ing) => ({ item: ing.item, count: ing.count - countIn(sources, ing.item) }))
    .filter((m) => m.count > 0);
  if (missing.length > 0) return { ok: false, reason: 'missing', missing };
  // Место ищем с учётом того, что ингредиенты освободят слоты: проверяем на копиях.
  const trial = outputs.map(cloneInventory);
  const trialSources = sources.map((s) => trial[outputs.indexOf(s)] ?? cloneInventory(s));
  consume(recipe, trialSources);
  if (!fits(trial, recipe.output, recipe.count)) return { ok: false, reason: 'noSpace' };
  return { ok: true };
}

/**
 * Крафт: ингредиенты списываются по порядку хранилищ (сначала сейф, потом инвентарь),
 * результат кладётся в первое хранилище с местом. false — нельзя (см. checkCraft).
 */
export function craft(
  recipe: Recipe,
  sources: Inventory[],
  outputs: Inventory[],
  benchTier: number,
): boolean {
  if (!checkCraft(recipe, sources, outputs, benchTier).ok) return false;
  consume(recipe, sources);
  let left = recipe.count;
  for (const out of outputs) {
    if (left === 0) break;
    left = out.add(recipe.output, left);
  }
  return true;
}

function consume(recipe: Recipe, sources: Inventory[]): void {
  for (const ing of recipe.ingredients) {
    let left = ing.count;
    for (const store of sources) {
      if (left === 0) break;
      left -= store.remove(ing.item, left);
    }
  }
}

function fits(stores: Inventory[], id: ItemId, count: number): boolean {
  let left = count;
  for (const s of stores) left -= Math.min(left, s.spaceFor(id));
  return left === 0;
}

function cloneInventory(inv: Inventory): Inventory {
  const copy = new Inventory(inv.size);
  inv.slots.forEach((s, i) => {
    copy.slots[i] = s ? { ...s } : null;
  });
  return copy;
}
