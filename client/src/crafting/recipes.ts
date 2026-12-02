import type { ItemId } from '@ex-souls/shared/items/catalog.ts';

export interface Ingredient {
  item: ItemId;
  count: number;
}

/** «камень 8, дерево 2» — цена для подсказок. */
export function formatCost(cost: Ingredient[], nameOf: (id: ItemId) => string): string {
  return cost.map((c) => `${nameOf(c.item).toLowerCase()} ${c.count}`).join(', ');
}

/**
 * Улучшение руны (T-403, PRD §8): руна предыдущего ранга + ресурсы → руна следующего ранга.
 * Ранг 3 — на алтаре ур. 2 и с эссенцией Хранителя (PRD §8: «ресурсы и эссенции боссов»).
 */
function runeUpgrade(from: ItemId, to: ItemId, rank: 2 | 3): Recipe {
  const cost = RUNE_UPGRADE_COST[rank];
  return {
    output: to,
    count: 1,
    ingredients: [
      { item: from, count: 1 },
      { item: 'iron_ingot', count: cost.iron },
      { item: 'herb', count: cost.herb },
      ...(rank === 3 ? [{ item: 'keeper_essence' as const, count: 1 }] : []),
    ],
    tier: rank - 1,
  };
}

const RUNE_UPGRADE_COST = {
  2: { iron: 2, herb: 3 },
  3: { iron: 4, herb: 6 },
};

export interface Recipe {
  /** Что получается. */
  output: ItemId;
  count: number;
  ingredients: Ingredient[];
  /** Нужный уровень станка (улучшения дома — T-302). */
  tier: number;
}

/**
 * Рецепты верстака (PRD §7.1: оружие, броня, противоядия). Позже — из конфига сервера (T-604),
 * изучение рецептов из лута и свитков (PRD §8).
 */
export const WORKBENCH_RECIPES = {
  antidote: {
    output: 'antidote',
    count: 1,
    // Лор: «чистая соль и зола» — трава и пепел от дерева.
    ingredients: [
      { item: 'herb', count: 2 },
      { item: 'wood', count: 1 },
    ],
    tier: 1,
  },
  mana_draught: {
    output: 'mana_draught',
    count: 1,
    // PRD §8: мана восстанавливается зельем.
    ingredients: [
      { item: 'herb', count: 2 },
      { item: 'turnip', count: 1 },
    ],
    tier: 1,
  },
  forester_axe: {
    output: 'forester_axe',
    count: 1,
    ingredients: [
      { item: 'wood', count: 4 },
      { item: 'iron_ore', count: 3 },
    ],
    tier: 1,
  },
  forester_jacket: {
    output: 'forester_jacket',
    count: 1,
    ingredients: [
      { item: 'cloth', count: 3 },
      { item: 'wood', count: 1 },
    ],
    tier: 1,
  },
  padded_coat: {
    output: 'padded_coat',
    count: 1,
    ingredients: [
      { item: 'cloth', count: 6 },
      { item: 'herb', count: 2 },
    ],
    tier: 1,
  },
  iron_cleaver: {
    output: 'iron_cleaver',
    count: 1,
    ingredients: [
      { item: 'iron_ingot', count: 4 },
      { item: 'wood', count: 2 },
    ],
    tier: 2,
  },
  iron_mail: {
    output: 'iron_mail',
    count: 1,
    ingredients: [
      { item: 'iron_ingot', count: 6 },
      { item: 'cloth', count: 3 },
    ],
    tier: 2,
  },
} satisfies Record<string, Recipe>;

export type WorkbenchRecipeId = keyof typeof WORKBENCH_RECIPES;

/** Рецепты печи (PRD §7.1: переплавка руды в металл). Дерево — топливо. */
export const FURNACE_RECIPES = {
  iron_ingot: {
    output: 'iron_ingot',
    count: 1,
    ingredients: [
      { item: 'iron_ore', count: 2 },
      { item: 'wood', count: 1 },
    ],
    tier: 1,
  },
} satisfies Record<string, Recipe>;

/** Рецепты кухни (PRD §7.1, §3: еда даёт энергию +10…+40 и бафы). Дерево — топливо. */
export const KITCHEN_RECIPES = {
  baked_turnip: {
    output: 'baked_turnip',
    count: 1,
    ingredients: [
      { item: 'turnip', count: 2 },
      { item: 'wood', count: 1 },
    ],
    tier: 1,
  },
  turnip_stew: {
    output: 'turnip_stew',
    count: 1,
    ingredients: [
      { item: 'turnip', count: 3 },
      { item: 'herb', count: 1 },
      { item: 'wood', count: 1 },
    ],
    tier: 1,
  },
  hearty_stew: {
    output: 'hearty_stew',
    count: 1,
    ingredients: [
      { item: 'turnip', count: 4 },
      { item: 'herb', count: 2 },
      { item: 'wood', count: 2 },
    ],
    tier: 2,
  },
} satisfies Record<string, Recipe>;

/**
 * Рецепты алтаря рун (PRD §7.1, §8): руны из ресурсов, улучшение рун (T-403), Талисман
 * воскрешения (PRD §4). Позже — ингредиенты боссов (T-504), изучение магии.
 */
export const ALTAR_RECIPES = {
  rune_purify: {
    output: 'rune_purify',
    count: 1,
    // Лор: очищение — «чистая соль и зола»: трава, камень, немного железа.
    ingredients: [
      { item: 'herb', count: 4 },
      { item: 'stone', count: 3 },
      { item: 'iron_ingot', count: 1 },
    ],
    tier: 1,
  },
  rune_mend: {
    output: 'rune_mend',
    count: 1,
    ingredients: [
      { item: 'herb', count: 3 },
      { item: 'turnip', count: 3 },
      { item: 'stone', count: 3 },
    ],
    tier: 1,
  },
  rune_ward: {
    output: 'rune_ward',
    count: 1,
    ingredients: [
      { item: 'iron_ingot', count: 2 },
      { item: 'stone', count: 3 },
      { item: 'cloth', count: 2 },
    ],
    tier: 1,
  },
  revival_talisman: {
    output: 'revival_talisman',
    count: 1,
    // PRD §4: если талисманы окажутся дешёвыми — цена поднимается в админке (T-704).
    ingredients: [
      { item: 'iron_ingot', count: 3 },
      { item: 'herb', count: 4 },
      { item: 'cloth', count: 2 },
    ],
    tier: 1,
  },
  rune_purify_2: runeUpgrade('rune_purify', 'rune_purify_2', 2),
  rune_purify_3: runeUpgrade('rune_purify_2', 'rune_purify_3', 3),
  rune_mend_2: runeUpgrade('rune_mend', 'rune_mend_2', 2),
  rune_mend_3: runeUpgrade('rune_mend_2', 'rune_mend_3', 3),
  rune_ward_2: runeUpgrade('rune_ward', 'rune_ward_2', 2),
  rune_ward_3: runeUpgrade('rune_ward_2', 'rune_ward_3', 3),
} satisfies Record<string, Recipe>;
