import type { Kysely, Transaction } from 'kysely';
import type { Database } from './db/schema.ts';

/**
 * Телеметрия (T-606, PRD §12.2): события входа, выхода, смерти, лута — для статистики админки
 * (T-705: где умирают, что выносят, вылазки в день, EV на энергию). Время — серверное.
 * Сервер сам пишет `sortie_start` и `sortie_end`; клиент — типы из `CLIENT_EVENT_TYPES`.
 */
export { CLIENT_EVENT_TYPES } from '@ex-souls/shared/telemetry/events.ts';

/** Записать событие. Ошибка записи телеметрии не должна ломать игру — её проглатываем. */
export async function logEvent(
  db: Kysely<Database> | Transaction<Database>,
  accountId: number | null,
  type: string,
  data: Record<string, unknown>,
  nowMs: number,
): Promise<void> {
  try {
    await db
      .insertInto('events')
      .values({ account_id: accountId, type, at: nowMs, data_json: JSON.stringify(data) })
      .execute();
  } catch {
    // Телеметрия — не критичный путь.
  }
}
