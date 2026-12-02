import type { ItemId } from '../items/catalog.ts';
import type { Stack } from '../items/Inventory.ts';

export interface LootEntry {
  /** null — «ничего не выпало». */
  item: ItemId | null;
  weight: number;
  min?: number;
  max?: number;
}

export interface LootTable {
  /** Выпадает всегда. */
  guaranteed?: { item: ItemId; min?: number; max?: number }[];
  /** Сколько раз тянуть из entries: число или диапазон [мин, макс]. */
  rolls: number | [number, number];
  entries: LootEntry[];
}

/**
 * Таблицы дропа MVP (деревня, сложность 1: «базовый лут, железо, трава» — PRD §3).
 * Монеты (PRD §10) — с мобов и сундуков; при подборе уходят в кошелёк.
 * Позже — редактирование в админке (T-702/T-704) и бонус редкости ночью (T-210).
 */
export const LOOT_TABLES = {
  husk: {
    rolls: 1,
    entries: [
      { item: 'coins', weight: 25, min: 1, max: 3 },
      { item: null, weight: 50 },
      { item: 'herb', weight: 25 },
      { item: 'wood', weight: 15, min: 1, max: 2 },
      { item: 'plantain_draught', weight: 10 },
    ],
  },
  hound: {
    rolls: 1,
    entries: [
      { item: 'coins', weight: 20, min: 1, max: 2 },
      { item: null, weight: 60 },
      { item: 'cloth', weight: 25 },
      { item: 'herb', weight: 15 },
    ],
  },
  spitter: {
    rolls: 1,
    entries: [
      { item: 'coins', weight: 25, min: 2, max: 4 },
      { item: null, weight: 40 },
      { item: 'herb', weight: 35, min: 1, max: 2 },
      { item: 'cloth', weight: 15 },
      { item: 'antidote', weight: 10 },
      { item: 'mana_draught', weight: 10 },
    ],
  },
  brute: {
    rolls: 2,
    entries: [
      { item: 'coins', weight: 30, min: 3, max: 6 },
      { item: null, weight: 30 },
      { item: 'iron_ore', weight: 40, min: 1, max: 2 },
      { item: 'wood', weight: 20, min: 2, max: 3 },
      { item: 'plantain_draught', weight: 10 },
    ],
  },
  /** Элита: гарантированный лут и памятная вещь. */
  bellringer: {
    guaranteed: [
      { item: 'coins', min: 12, max: 20 },
      { item: 'iron_ore', min: 2, max: 3 },
      { item: 'shepherd_bell' },
    ],
    rolls: 2,
    entries: [
      { item: 'plantain_draught', weight: 35, min: 1, max: 2 },
      { item: 'antidote', weight: 35 },
      { item: 'cloth', weight: 20, min: 1, max: 2 },
      { item: 'forester_axe', weight: 10 },
      // Руны — пока только лутом; крафт на алтаре — T-308.
      { item: 'rune_purify', weight: 10 },
      { item: 'rune_ward', weight: 10 },
    ],
  },
  chest_village: {
    guaranteed: [{ item: 'coins', min: 3, max: 8 }],
    rolls: [2, 3],
    entries: [
      { item: 'herb', weight: 30, min: 1, max: 3 },
      { item: 'wood', weight: 25, min: 2, max: 4 },
      { item: 'iron_ore', weight: 20, min: 1, max: 2 },
      { item: 'plantain_draught', weight: 15 },
      { item: 'antidote', weight: 10 },
      // Семена для грядок (T-305): основной источник, кроме урожая.
      { item: 'turnip_seed', weight: 12, min: 1, max: 2 },
      { item: 'herb_seed', weight: 8, min: 1, max: 2 },
    ],
  },
  chest_village_rare: {
    guaranteed: [
      { item: 'coins', min: 12, max: 20 },
      { item: 'plantain_draught', min: 2, max: 2 },
    ],
    rolls: 2,
    entries: [
      { item: 'iron_ore', weight: 45, min: 2, max: 3 },
      { item: 'cloth', weight: 40, min: 1, max: 2 },
      { item: 'herb_seed', weight: 20, min: 2, max: 3 },
      { item: 'forester_axe', weight: 15 },
      { item: 'rune_purify', weight: 6 },
      { item: 'rune_mend', weight: 6 },
      { item: 'mana_draught', weight: 15 },
    ],
  },
  /** Склеп Золы (сложность 3): железо, расходники, руны. */
  chest_crypt: {
    guaranteed: [{ item: 'coins', min: 8, max: 15 }],
    rolls: [2, 3],
    entries: [
      { item: 'iron_ingot', weight: 30, min: 1, max: 2 },
      { item: 'cloth', weight: 20, min: 2, max: 3 },
      { item: 'antidote', weight: 20 },
      { item: 'mana_draught', weight: 15 },
      { item: 'plantain_draught', weight: 15, min: 1, max: 2 },
      { item: 'rune_ward', weight: 5 },
      { item: 'rune_mend', weight: 5 },
    ],
  },
  /** Сундук в зале печати: уникальный лут склепа (PRD §9.1). */
  chest_crypt_rare: {
    guaranteed: [
      { item: 'coins', min: 25, max: 40 },
      { item: 'iron_ingot', min: 2, max: 3 },
    ],
    rolls: 2,
    entries: [
      { item: 'ash_blade', weight: 25 },
      { item: 'revival_talisman', weight: 20 },
      { item: 'rune_purify', weight: 15 },
      { item: 'rune_ward', weight: 15 },
      { item: 'rune_mend', weight: 15 },
      { item: 'mana_draught', weight: 20, min: 1, max: 2 },
    ],
  },
  /** Чумной хранитель (PRD §6): эссенция — для рун ранга III; плюс хороший лут. */
  boss_keeper: {
    guaranteed: [
      { item: 'coins', min: 60, max: 90 },
      { item: 'keeper_essence', min: 1, max: 2 },
      { item: 'iron_ingot', min: 3, max: 4 },
    ],
    rolls: 2,
    entries: [
      { item: 'revival_talisman', weight: 25 },
      { item: 'ash_blade', weight: 15 },
      { item: 'rune_mend', weight: 20 },
      { item: 'rune_ward', weight: 20 },
      { item: 'mana_draught', weight: 20, min: 1, max: 2 },
    ],
  },
  /** Избранный (редкая встреча, PRD §9.1): «опасный, с хорошим лутом». */
  chosen: {
    guaranteed: [{ item: 'coins', min: 15, max: 25 }],
    rolls: 2,
    entries: [
      { item: 'iron_ingot', weight: 30, min: 1, max: 2 },
      { item: 'revival_talisman', weight: 15 },
      { item: 'mana_draught', weight: 20 },
      { item: 'antidote', weight: 20 },
      { item: 'rune_purify', weight: 5 },
      { item: 'rune_ward', weight: 5 },
      { item: 'rune_mend', weight: 5 },
    ],
  },
} satisfies Record<string, LootTable>;

export type LootTableId = keyof typeof LOOT_TABLES;

export function isLootTableId(value: string): value is LootTableId {
  return value in LOOT_TABLES;
}

function randInt(min: number, max: number, rng: () => number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Запись, на которую попадает точка `pick` на отрезке суммы весов. */
function pickWeighted(entries: LootEntry[], pick: number): LootEntry | undefined {
  let acc = 0;
  for (const e of entries) {
    acc += e.weight;
    if (pick < acc) return e;
  }
  return entries.at(-1);
}

/**
 * Бросает таблицу. Одинаковые предметы складываются в одну запись. `emptyWeight` — множитель веса
 * пустых записей (ночью < 1: выпадает чаще).
 */
export function rollLoot(
  table: LootTable,
  rng: () => number = Math.random,
  emptyWeight = 1,
): Stack[] {
  const result = new Map<ItemId, number>();
  const put = (id: ItemId, count: number) => result.set(id, (result.get(id) ?? 0) + count);

  for (const g of table.guaranteed ?? []) {
    put(g.item, randInt(g.min ?? 1, g.max ?? g.min ?? 1, rng));
  }

  const rolls = Array.isArray(table.rolls)
    ? randInt(table.rolls[0], table.rolls[1], rng)
    : table.rolls;
  const entries =
    emptyWeight === 1
      ? table.entries
      : table.entries.map((e) => (e.item ? e : { ...e, weight: e.weight * emptyWeight }));
  const total = entries.reduce((sum, e) => sum + e.weight, 0);
  for (let i = 0; i < rolls && total > 0; i++) {
    const entry = pickWeighted(entries, rng() * total);
    if (entry?.item) put(entry.item, randInt(entry.min ?? 1, entry.max ?? entry.min ?? 1, rng));
  }

  return [...result].map(([id, count]) => ({ id, count }));
}
