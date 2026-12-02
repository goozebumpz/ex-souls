import {
  ALTAR_RECIPES,
  FURNACE_RECIPES,
  KITCHEN_RECIPES,
  WORKBENCH_RECIPES,
} from '../crafting/recipes.ts';
import { LOCATIONS } from '../locations/config.ts';
import { LOOT_TABLES } from '../loot/tables.ts';
import { MOB_TYPES } from '../mobs/types.ts';

/**
 * Конфиг игры (T-604, PRD §12.1: «данные баланса — JSON с версиями; клиент загружает конфиг
 * с сервера»). Разделы — таблицы, которые уже есть в коде; значения в коде — конфиг по умолчанию
 * и запасной вариант без сервера. Позже — редактор в админке (T-702, T-704).
 */
const TABLES = {
  locations: LOCATIONS,
  mobs: MOB_TYPES,
  loot: LOOT_TABLES,
  'recipes.workbench': WORKBENCH_RECIPES,
  'recipes.furnace': FURNACE_RECIPES,
  'recipes.kitchen': KITCHEN_RECIPES,
  'recipes.altar': ALTAR_RECIPES,
} as const;

export type ConfigSection = keyof typeof TABLES;

export const CONFIG_SECTIONS = Object.keys(TABLES) as ConfigSection[];

/** Данные конфига: раздел → ключ записи → запись. */
export type GameConfigData = Record<ConfigSection, Record<string, unknown>>;

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Значения из кода, снятые до любых изменений: конфиг по умолчанию. */
const DEFAULTS: GameConfigData = clone(TABLES) as unknown as GameConfigData;

export function defaultGameConfig(): GameConfigData {
  return clone(DEFAULTS);
}

export interface ApplyReport {
  /** Применённые записи: «раздел/ключ». */
  applied: string[];
  /** Пропущенное и почему: неизвестный раздел или ключ, неверный тип поля. */
  skipped: string[];
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const kindOf = (v: unknown) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);

/**
 * Запись подходит, если каждое её поле, известное по значению по умолчанию, того же вида
 * (число — числом, массив — массивом). Поля, которых в значении по умолчанию нет, принимаются
 * без проверки — так задаются необязательные (`elite`, `max`…). Новых записей код не понимает:
 * новые локации и мобы требуют карт и кода (T-702).
 */
function checkEntry(def: Record<string, unknown>, entry: unknown): string | null {
  if (!isObject(entry)) return 'не объект';
  for (const [field, value] of Object.entries(entry)) {
    if (!(field in def)) continue;
    const want = kindOf(def[field]);
    const got = kindOf(value);
    if (want !== got) return `поле ${field}: ${got} вместо ${want}`;
  }
  return null;
}

/**
 * Применить конфиг к таблицам игры (на месте: ссылки на записи остаются прежними).
 * Вызывать до старта игры (клиент) или при запуске сервера — изменения не «на лету».
 */
export function applyGameConfig(data: unknown): ApplyReport {
  const report: ApplyReport = { applied: [], skipped: [] };
  if (!isObject(data)) {
    report.skipped.push('конфиг: не объект');
    return report;
  }
  for (const [section, entries] of Object.entries(data)) {
    const table = (TABLES as Record<string, Record<string, unknown>>)[section];
    const defaults = (DEFAULTS as Record<string, Record<string, unknown>>)[section];
    if (!table || !defaults || !isObject(entries)) {
      report.skipped.push(`${section}: неизвестный раздел`);
      continue;
    }
    for (const [key, entry] of Object.entries(entries)) {
      const def = defaults[key];
      if (!isObject(def)) {
        report.skipped.push(`${section}/${key}: неизвестная запись`);
        continue;
      }
      const problem = checkEntry(def, entry);
      if (problem) {
        report.skipped.push(`${section}/${key}: ${problem}`);
        continue;
      }
      // Сначала — значения по умолчанию (поле, убранное из конфига, вернётся к исходному).
      const target = table[key] as Record<string, unknown>;
      for (const field of Object.keys(target)) delete target[field];
      Object.assign(target, clone(def), clone(entry));
      report.applied.push(`${section}/${key}`);
    }
  }
  return report;
}

/** Вернуть таблицы к значениям по умолчанию (тесты, откат). */
export function resetGameConfig(): void {
  applyGameConfig(DEFAULTS);
}
