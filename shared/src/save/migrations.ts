/**
 * Формат сейва и его миграции (T-607). Сейв хранится на сервере годами — когда формат меняется,
 * старые сейвы переводятся шаг за шагом: миграция с ключом N переводит версию N в N+1.
 * Уже выпущенную миграцию не меняем — добавляем следующую и поднимаем SAVE_VERSION.
 */
export const SAVE_VERSION = 1;

export type SaveObject = Record<string, unknown>;
export type SaveMigration = (save: SaveObject) => SaveObject;

/** Пока формат один — миграций нет. Пример будущей: `1: (s) => ({ ...s, version: 2, … })`. */
export const SAVE_MIGRATIONS: Readonly<Record<number, SaveMigration>> = {};

export type MigrateResult =
  | { ok: true; save: SaveObject; from: number; migrated: boolean }
  /** `newer` — сейв из более новой версии игры (обновить клиент/сервер); `invalid` — не сейв. */
  | { ok: false; reason: 'newer' | 'invalid' };

/** Привести сейв к текущей версии формата. Исходный объект не меняется. */
export function migrateSave(
  save: unknown,
  migrations: Readonly<Record<number, SaveMigration>> = SAVE_MIGRATIONS,
  target: number = SAVE_VERSION,
): MigrateResult {
  if (typeof save !== 'object' || save === null || Array.isArray(save)) {
    return { ok: false, reason: 'invalid' };
  }
  const from = (save as SaveObject).version;
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 1) {
    return { ok: false, reason: 'invalid' };
  }
  if (from > target) return { ok: false, reason: 'newer' };
  let current: SaveObject = { ...(save as SaveObject) };
  for (let v = from; v < target; v++) {
    const step = migrations[v];
    if (!step) return { ok: false, reason: 'invalid' };
    current = step(current);
    if (current.version !== v + 1) throw new Error(`save migration ${v} must set version ${v + 1}`);
  }
  return { ok: true, save: current, from, migrated: from < target };
}
