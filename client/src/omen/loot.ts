import type { Stack } from '@ex-souls/shared/items/Inventory.ts';
import { type LootTable, rollLoot } from '@ex-souls/shared/loot/tables.ts';
import { omenEffects, omenOf, scaleCoins } from '@ex-souls/shared/omen/omens.ts';
import { emptyLootWeight } from '@ex-souls/shared/time/dayNight.ts';

/**
 * Лут в вылазке: ночь (PRD §5.3) и знамение дня (PRD §11) делают его щедрее или скуднее,
 * знамение может умножить монеты.
 */
export function sortieLoot(
  table: LootTable,
  nowMs: number,
  rng: () => number = Math.random,
): Stack[] {
  const omen = omenEffects(omenOf(nowMs));
  const stacks = rollLoot(table, rng, emptyLootWeight(nowMs) * omen.emptyLoot);
  return scaleCoins(stacks, omen.coins);
}
