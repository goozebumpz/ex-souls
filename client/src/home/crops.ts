import type { ItemId } from '@ex-souls/shared/items/catalog.ts';

export interface CropConfig {
  name: string;
  /** Чем сажать. */
  seed: ItemId;
  /** Что собирается. */
  produce: ItemId;
  /** Урожай с грядки [мин, макс]. */
  yield: [number, number];
  /** Сколько семян возвращается при сборе [мин, макс]: грядки сами себя поддерживают. */
  seedsBack: [number, number];
  /** Время роста в реальном времени, в том числе офлайн (PRD §7.1). */
  growMs: number;
  /** Цвет ростка-плейсхолдера. */
  color: number;
}

const MIN = 60_000;

/**
 * Культуры грядок (PRD §7.1: провизия, реальное время роста). Репа — продукт для кухни (T-306),
 * трава — для противоядий и стёганки. Позже — баланс из админки (T-704).
 */
export const CROPS = {
  turnip: {
    name: 'Репа',
    seed: 'turnip_seed',
    produce: 'turnip',
    yield: [2, 3],
    seedsBack: [1, 2],
    growMs: 20 * MIN,
    color: 0xc07ab0,
  },
  herb: {
    name: 'Трава',
    seed: 'herb_seed',
    produce: 'herb',
    yield: [2, 3],
    seedsBack: [1, 1],
    growMs: 40 * MIN,
    color: 0x4a8a4a,
  },
} satisfies Record<string, CropConfig>;

export type CropKind = keyof typeof CROPS;

export function isCropKind(value: unknown): value is CropKind {
  return typeof value === 'string' && value in CROPS;
}

/** Время сбора урожая, мс (действие игрока с кольцом прогресса). */
export const HARVEST_MS = 800;

function randInt([min, max]: [number, number], rng: () => number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Сколько даёт созревшая грядка: урожай и семена. */
export function rollHarvest(
  kind: CropKind,
  rng: () => number = Math.random,
): { produce: number; seeds: number } {
  const cfg: CropConfig = CROPS[kind];
  return { produce: randInt(cfg.yield, rng), seeds: randInt(cfg.seedsBack, rng) };
}
