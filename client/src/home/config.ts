import type { ItemId } from '../items/catalog.ts';

export interface ResourceNodeConfig {
  name: string;
  item: ItemId;
  /** Сколько даёт одна добыча [мин, макс] — выход низкий (PRD §13: фарм без риска). */
  yield: [number, number];
  /** Время добычи, мс. */
  gatherMs: number;
  /** Восстановление узла после добычи (PRD §7.2: ≈ 30 реальных минут). */
  respawnMs: number;
  /** Цвета плейсхолдера: основа и деталь. */
  color: number;
  accent: number;
}

const MIN = 60_000;

/** Узлы ресурсов на участке дома (PRD §7.2). Позже — баланс из админки (T-704). */
export const RESOURCE_NODES = {
  wood: {
    name: 'Сухое дерево',
    item: 'wood',
    yield: [2, 3],
    gatherMs: 1200,
    respawnMs: 30 * MIN,
    color: 0x5a3a1a,
    accent: 0x3a5a2a,
  },
  stone: {
    name: 'Валун',
    item: 'stone',
    yield: [2, 3],
    gatherMs: 1400,
    respawnMs: 30 * MIN,
    color: 0x7a7a7a,
    accent: 0x9a9a9a,
  },
  iron: {
    name: 'Железная жила',
    item: 'iron_ore',
    yield: [1, 2],
    gatherMs: 1800,
    respawnMs: 30 * MIN,
    color: 0x4a4a55,
    accent: 0xb06a3a,
  },
} satisfies Record<string, ResourceNodeConfig>;

export type ResourceKind = keyof typeof RESOURCE_NODES;

export function isResourceKind(value: string): value is ResourceKind {
  return value in RESOURCE_NODES;
}

/** Слотов в сейфе на старте (PRD §7.1); больше — улучшениями дома (T-302). */
export const SAFE_SLOTS = 40;

/** Суточный лимит добычи на участке (PRD §7.2, §13). */
export const DAILY_HARVESTS = 12;
/** Час суточного сброса по UTC; при переходе на серверное время (T-602) — по нему. */
export const DAY_RESET_HOUR_UTC = 0;
