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

export interface ConfigVersionInfo {
  version: number;
  comment: string;
  createdAt: number;
  active: boolean;
}

/** Все версии — для отката (T-607) и истории в админке (T-706). */
export async function listConfigs(db: Kysely<Database>): Promise<ConfigVersionInfo[]> {
  const rows = await db
    .selectFrom('configs')
    .select(['version', 'comment', 'created_at', 'active'])
    .orderBy('version')
    .execute();
  return rows.map((r) => ({
    version: r.version,
    comment: r.comment,
    createdAt: r.created_at,
    active: r.active === 1,
  }));
}

/**
 * Откат (или возврат вперёд): сделать активной существующую версию. Новая версия не создаётся —
 * история остаётся как была. false — такой версии нет.
 */
export async function activateConfig(db: Kysely<Database>, version: number): Promise<boolean> {
  return db.transaction().execute(async (trx) => {
    const exists = await trx
      .selectFrom('configs')
      .select('id')
      .where('version', '=', version)
      .executeTakeFirst();
    if (!exists) return false;
    await trx.updateTable('configs').set({ active: 0 }).where('active', '=', 1).execute();
    await trx.updateTable('configs').set({ active: 1 }).where('version', '=', version).execute();
    return true;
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
