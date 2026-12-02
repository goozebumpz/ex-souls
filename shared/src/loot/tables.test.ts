import { describe, expect, it } from 'vitest';
import { LOOT_TABLES, type LootTable, rollLoot } from './tables.ts';

/** Детерминированный генератор: отдаёт значения по кругу. */
function seq(...values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length] as number;
}

describe('rollLoot', () => {
  const table: LootTable = {
    rolls: 2,
    entries: [
      { item: null, weight: 50 },
      { item: 'herb', weight: 30, min: 1, max: 3 },
      { item: 'wood', weight: 20 },
    ],
  };

  it('выбирает записи по весам', () => {
    // 0.1 → «ничего», 0.6 → трава (0.5…0.8), затем количество.
    expect(rollLoot(table, seq(0.1, 0.6, 0))).toEqual([{ id: 'herb', count: 1 }]);
    expect(rollLoot(table, seq(0.9, 0.95))).toEqual([{ id: 'wood', count: 2 }]);
  });

  it('ночью пустые броски реже: вес «ничего» умножается', () => {
    const one: LootTable = { ...table, rolls: 1 };
    // 0.4 днём (из 100) — «ничего»; ночью веса 30/30/20, 0.4·80 = 32 — трава.
    expect(rollLoot(one, seq(0.4, 0))).toEqual([]);
    expect(rollLoot(one, seq(0.4, 0), 0.6)).toEqual([{ id: 'herb', count: 1 }]);
  });

  it('пустой результат, если выпало «ничего»', () => {
    expect(rollLoot(table, seq(0.1))).toEqual([]);
  });

  it('гарантированный лут выпадает всегда', () => {
    const loot = rollLoot(LOOT_TABLES.bellringer, seq(0));
    expect(loot.find((s) => s.id === 'shepherd_bell')?.count).toBe(1);
    expect(loot.find((s) => s.id === 'iron_ore')?.count).toBeGreaterThanOrEqual(2);
  });

  it('распределение близко к весам на большой выборке', () => {
    let rng = 12345;
    const random = () => {
      rng = (rng * 1103515245 + 12345) % 2 ** 31;
      return rng / 2 ** 31;
    };
    const single: LootTable = { rolls: 1, entries: table.entries };
    let empty = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) if (rollLoot(single, random).length === 0) empty++;
    expect(empty / n).toBeGreaterThan(0.47);
    expect(empty / n).toBeLessThan(0.53);
  });

  it('количество в заданном диапазоне (с учётом сложения одинаковых бросков)', () => {
    // До 3 бросков, максимум записи — 4 шт.
    for (let i = 0; i < 200; i++) {
      for (const stack of rollLoot(LOOT_TABLES.chest_village)) {
        expect(stack.count).toBeGreaterThanOrEqual(1);
        expect(stack.count).toBeLessThanOrEqual(3 * 4);
      }
    }
  });
});
