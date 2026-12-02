import type { CorpseState } from '@ex-souls/shared/death/corpse.ts';
import type { EnergySave } from '@ex-souls/shared/energy/Energy.ts';
import type { FoodBuffSave } from '@ex-souls/shared/food/FoodBuff.ts';
import type { HomeSave } from '@ex-souls/shared/home/HomeState.ts';
import type { ItemId } from '@ex-souls/shared/items/catalog.ts';
import type { Stack } from '@ex-souls/shared/items/Inventory.ts';
import {
  type ProgressSave,
  validCorpse,
  validEnergy,
  validItem,
  validProgress,
  validSlot,
  validSlots,
} from '@ex-souls/shared/save/validate.ts';

export type { ProgressSave };
export { validCorpse };

import { migrateSave, SAVE_VERSION } from '@ex-souls/shared/save/migrations.ts';
import type { GardenSave } from '../home/Garden.ts';
import type { MerchantSave } from '../merchant/Merchant.ts';

/** Игрок: инвентарь вылазки, экипировка, быстрые слоты, останки. */
export interface PlayerSave {
  inventory: (Stack | null)[];
  weapon: ItemId | null;
  armor: ItemId | null;
  /** Слоты рун (PRD §8); нет в старых сейвах. */
  runes: (ItemId | null)[];
  quick: (ItemId | null)[];
  quickSelected: number;
  corpse: CorpseState | null;
}

/**
 * Временное локальное сохранение (localStorage) до серверных сейвов (T-603).
 * Хранилище может быть недоступно или содержать мусор — тогда битые части игнорируются.
 */
export interface LocalSave {
  version: number;
  energy?: EnergySave;
  home?: HomeSave;
  /** Слоты сейфа (null — пустой). */
  safe?: (Stack | null)[];
  /** Нет — новая игра: выдаётся стартовый набор. */
  player?: PlayerSave;
  /** Уровни построек дома (0 — не построено). */
  buildings?: Record<string, number>;
  /** Посадки на грядках; битые записи отбрасывает `Garden`. */
  garden?: GardenSave;
  /** Баф от еды; битый отбрасывает `FoodBuff`. */
  foodBuff?: FoodBuffSave | null;
  /** Прогресс мира: побеждённые боссы и моменты побед (откат стадии чумы, PRD §5.2). */
  progress?: ProgressSave;
  /** Найденные записки (журнал, PRD §11). */
  journal?: string[];
  /** Кошелёк (PRD §10). */
  coins?: number;
  /** Дневные лимиты торговца. */
  merchant?: MerchantSave;
}

const KEY = 'ex-souls.save.v1';

export function loadLocalSave(): LocalSave | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    // Старый формат — миграции (T-607); новее, чем знает клиент, — не грузим (см. net/cloud.ts).
    const migrated = migrateSave(JSON.parse(raw) as unknown);
    if (!migrated.ok) return null;
    const data = migrated.save as Partial<LocalSave>;
    const home = data.home;
    const validHome =
      home &&
      typeof home.day === 'number' &&
      typeof home.harvests === 'number' &&
      typeof home.respawnAt === 'object' &&
      home.respawnAt !== null;
    return {
      version: SAVE_VERSION,
      energy: validEnergy(data.energy),
      home: validHome ? home : undefined,
      safe: Array.isArray(data.safe) ? validSlots(data.safe) : undefined,
      player: validPlayer(data.player),
      buildings:
        typeof data.buildings === 'object' && data.buildings !== null ? data.buildings : undefined,
      garden: typeof data.garden === 'object' && data.garden !== null ? data.garden : undefined,
      foodBuff: data.foodBuff ?? null,
      progress: validProgress(data.progress),
      coins:
        typeof data.coins === 'number' && Number.isFinite(data.coins) ? Math.max(0, data.coins) : 0,
      merchant:
        typeof data.merchant === 'object' && data.merchant !== null ? data.merchant : undefined,
      journal: Array.isArray(data.journal)
        ? data.journal.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return null;
  }
}

/** Сейв как есть, без проверки — для переноса на сервер (T-603). null — нет или битый JSON. */
export function readRawSave(): unknown {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

/** Положить сейв с сервера в локальный кеш; проверку делает `loadLocalSave` при загрузке. */
export function writeRawSave(save: unknown): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Нет хранилища — игра начнётся с нуля, а сервер сохранит прогресс дальше.
  }
}

export function writeLocalSave(save: LocalSave): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Не сохранилось — прогресс потеряется при перезагрузке, игра продолжает работать.
  }
}

function validPlayer(value: unknown): PlayerSave | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const p = value as Partial<PlayerSave>;
  return {
    inventory: Array.isArray(p.inventory) ? p.inventory.map(validSlot) : [],
    weapon: validItem(p.weapon, 'weapon'),
    armor: validItem(p.armor, 'armor'),
    runes: Array.isArray(p.runes) ? p.runes.map((r) => validItem(r, 'rune')) : [],
    quick: Array.isArray(p.quick) ? p.quick.map((q) => validItem(q)) : [],
    quickSelected: Number.isInteger(p.quickSelected) ? (p.quickSelected as number) : 0,
    corpse: validCorpse(p.corpse),
  };
}
