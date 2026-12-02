import type { Ingredient } from '@ex-souls/shared/crafting/recipes.ts';
import type { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import { countIn, takeFrom } from '../crafting/craft.ts';

export interface BuildingLevel {
  /** Цена перехода на этот уровень (для уровня 1 — цена постройки). */
  cost: Ingredient[];
  /** Что даёт уровень — для подсказки. */
  effect: string;
}

export interface BuildingConfig {
  name: string;
  /** Уровни 1…N; уровень 0 — не построено. */
  levels: BuildingLevel[];
  /** Построено с самого начала (уровень 1 бесплатно). */
  startBuilt: boolean;
  /** Строится только после победы над этим боссом (PRD §7.1). */
  requiresBoss?: string;
}

/**
 * Постройки дома (PRD §7.1–7.2) и их уровни. Цены — стартовые, позже из админки (T-704).
 */
export const BUILDINGS = {
  safe: {
    name: 'Сейф',
    startBuilt: true,
    levels: [
      { cost: [], effect: '40 слотов' },
      {
        cost: [
          { item: 'stone', count: 10 },
          { item: 'iron_ingot', count: 2 },
        ],
        effect: '60 слотов',
      },
      {
        cost: [
          { item: 'stone', count: 20 },
          { item: 'iron_ingot', count: 6 },
        ],
        effect: '80 слотов',
      },
    ],
  },
  workbench: {
    name: 'Верстак',
    startBuilt: true,
    levels: [
      { cost: [], effect: 'базовые рецепты' },
      {
        cost: [
          { item: 'wood', count: 10 },
          { item: 'iron_ingot', count: 3 },
        ],
        effect: 'рецепты ур. 2: Перекованный тесак, Кольчуга',
      },
    ],
  },
  furnace: {
    name: 'Печь',
    startBuilt: false,
    levels: [
      {
        // PRD §7.1: печь открывается камнем.
        cost: [
          { item: 'stone', count: 8 },
          { item: 'wood', count: 2 },
        ],
        effect: 'переплавка руды в слитки',
      },
    ],
  },
  kitchen: {
    name: 'Кухня',
    startBuilt: false,
    levels: [
      {
        // PRD §7.1: кухня открывается камнем и деревом.
        cost: [
          { item: 'stone', count: 6 },
          { item: 'wood', count: 6 },
        ],
        effect: 'еда: печёная репа, похлёбка',
      },
      {
        cost: [
          { item: 'stone', count: 10 },
          { item: 'wood', count: 8 },
          { item: 'iron_ingot', count: 2 },
        ],
        effect: 'рецепты ур. 2: Густое рагу',
      },
    ],
  },
  garden: {
    name: 'Грядки',
    startBuilt: false,
    levels: [
      {
        // PRD §7.1: грядки открываются деревом и семенами. Стартового набора хватает.
        cost: [
          { item: 'wood', count: 5 },
          { item: 'turnip_seed', count: 1 },
        ],
        effect: '2 грядки',
      },
      {
        cost: [
          { item: 'wood', count: 10 },
          { item: 'stone', count: 6 },
        ],
        effect: '4 грядки',
      },
      {
        cost: [
          { item: 'wood', count: 15 },
          { item: 'stone', count: 10 },
          { item: 'iron_ingot', count: 2 },
        ],
        effect: '6 грядок',
      },
    ],
  },
  altar: {
    name: 'Алтарь рун',
    startBuilt: false,
    requiresBoss: 'keeper',
    levels: [
      {
        // PRD §7.1: алтарь открывается после победы над Чумным хранителем.
        cost: [
          { item: 'stone', count: 10 },
          { item: 'iron_ingot', count: 3 },
          { item: 'herb', count: 4 },
        ],
        effect: 'руны, улучшение до II, талисманы',
      },
      {
        cost: [
          { item: 'stone', count: 15 },
          { item: 'iron_ingot', count: 6 },
          { item: 'herb', count: 6 },
        ],
        effect: 'улучшение рун до III',
      },
    ],
  },
} satisfies Record<string, BuildingConfig>;

export type BuildingKind = keyof typeof BUILDINGS;

export const SAFE_SLOTS_BY_LEVEL = [0, 40, 60, 80];
/** Сколько грядок открыто на уровне постройки «Грядки» (PRD §7.2: «больше грядок»). */
export const GARDEN_PLOTS_BY_LEVEL = [0, 2, 4, 6];

export type UpgradeCheck =
  | { ok: true }
  | { ok: false; reason: 'maxLevel' }
  | { ok: false; reason: 'missing'; missing: Ingredient[] };

/** Уровни построек: 0 — не построено. */
export class Buildings {
  private readonly levels: Record<BuildingKind, number>;

  constructor(saved?: Partial<Record<string, number>>) {
    this.levels = {} as Record<BuildingKind, number>;
    for (const kind of Object.keys(BUILDINGS) as BuildingKind[]) {
      const cfg: BuildingConfig = BUILDINGS[kind];
      const start = cfg.startBuilt ? 1 : 0;
      const value = saved?.[kind];
      const valid = typeof value === 'number' && Number.isInteger(value);
      this.levels[kind] = valid ? Math.min(cfg.levels.length, Math.max(start, value)) : start;
    }
  }

  level(kind: BuildingKind): number {
    return this.levels[kind];
  }

  built(kind: BuildingKind): boolean {
    return this.levels[kind] > 0;
  }

  /** Следующий уровень (для постройки — уровень 1) или null, если максимум. */
  next(kind: BuildingKind): BuildingLevel | null {
    const cfg: BuildingConfig = BUILDINGS[kind];
    return cfg.levels[this.levels[kind]] ?? null;
  }

  check(kind: BuildingKind, sources: Inventory[]): UpgradeCheck {
    const next = this.next(kind);
    if (!next) return { ok: false, reason: 'maxLevel' };
    const missing = next.cost
      .map((c) => ({ item: c.item, count: c.count - countIn(sources, c.item) }))
      .filter((m) => m.count > 0);
    return missing.length > 0 ? { ok: false, reason: 'missing', missing } : { ok: true };
  }

  /** Постройка или улучшение: ресурсы списываются по порядку хранилищ (сейф, потом инвентарь). */
  upgrade(kind: BuildingKind, sources: Inventory[]): boolean {
    const next = this.next(kind);
    if (!next || !this.check(kind, sources).ok) return false;
    for (const c of next.cost) takeFrom(sources, c.item, c.count);
    this.levels[kind]++;
    return true;
  }

  toSave(): Record<string, number> {
    return { ...this.levels };
  }
}
