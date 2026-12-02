import { defaultGameConfig, type GameConfigData } from '@ex-souls/shared/config/gameConfig.ts';
import type { Kysely } from 'kysely';
import type { Database } from '../db/schema.ts';

export interface ActiveConfig {
  version: number;
  data: GameConfigData;
}

/** Активная версия конфига; null — ещё ни одной (см. `ensureDefaultConfig`). */
export async function activeConfig(db: Kysely<Database>): Promise<ActiveConfig | null> {
  const row = await db
    .selectFrom('configs')
    .select(['version', 'data_json'])
    .where('active', '=', 1)
    .executeTakeFirst();
  return row ? { version: row.version, data: JSON.parse(row.data_json) as GameConfigData } : null;
}

/**
 * Новая версия конфига и сделать её активной (старые остаются — для отката, T-607).
 * Пока вызывается только при первом запуске и в тестах; дальше — из админки (T-704).
 */
export async function publishConfig(
  db: Kysely<Database>,
  data: GameConfigData,
  comment: string,
  nowMs: number,
): Promise<number> {
  return db.transaction().execute(async (trx) => {
    const last = await trx
      .selectFrom('configs')
      .select((eb) => eb.fn.max('version').as('v'))
      .executeTakeFirst();
    const version = Number(last?.v ?? 0) + 1;
    await trx.updateTable('configs').set({ active: 0 }).where('active', '=', 1).execute();
    await trx
      .insertInto('configs')
      .values({
        version,
        data_json: JSON.stringify(data),
        comment,
        created_at: nowMs,
        active: 1,
      })
      .execute();
    return version;
  });
}

/** Первый запуск: конфиг по умолчанию из кода — версия 1. */
export async function ensureDefaultConfig(
  db: Kysely<Database>,
  nowMs: number,
): Promise<ActiveConfig> {
  const active = await activeConfig(db);
  if (active) return active;
  const data = defaultGameConfig();
  const version = await publishConfig(db, data, 'по умолчанию (из кода)', nowMs);
  return { version, data };
}
