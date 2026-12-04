import type { PlayerSave, SaveData } from '@ex-souls/shared/save/format.ts';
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

/**
 * Локальная копия сейва (кеш сервера, T-603). Формат — общий: `SaveData` (shared/save/format.ts).
 */
export type LocalSave = SaveData;
export type { PlayerSave };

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
