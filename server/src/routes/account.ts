import { migrateSave, SAVE_VERSION } from '@ex-souls/shared/save/migrations.ts';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { hashToken, newToken, requireAccount } from '../auth.ts';
import type { Database } from '../db/schema.ts';

/** Самый большой сейв, который принимаем (сейчас ~10–30 КБ). */
const MAX_SAVE_BYTES = 256 * 1024;

interface PutSaveBody {
  save: Record<string, unknown>;
  /** Ревизия, от которой клиент делал изменения: не совпала — кто-то записал раньше (409). */
  revision: number;
}

/**
 * Гостевой аккаунт и сейв (T-603, docs/server-plan.md §4). Сейв — документ JSON профиля с
 * ревизией: две вкладки не перезапишут друг друга молча.
 */
export function accountRoutes(db: Kysely<Database>, now: () => number) {
  return async (api: FastifyInstance) => {
    api.post('/auth/guest', async () => {
      const token = newToken();
      const t = now();
      await db
        .insertInto('accounts')
        .values({ token_hash: hashToken(token), created_at: t, last_seen_at: t })
        .execute();
      return { token };
    });

    api.get('/save', async (req, reply) => {
      const accountId = await requireAccount(db, req, reply, now());
      if (accountId === null) return reply;
      const row = await db
        .selectFrom('profiles')
        .select(['save_json', 'revision', 'format_version'])
        .where('account_id', '=', accountId)
        .executeTakeFirst();
      if (!row) return { save: null, revision: 0 };
      // Старый формат — приводим к текущему (T-607); новее, чем знает сервер, — отдаём как есть:
      // клиент сам увидит, что его версия устарела.
      const stored = JSON.parse(row.save_json) as unknown;
      const migrated = migrateSave(stored);
      return migrated.ok
        ? { save: migrated.save, revision: row.revision, formatVersion: SAVE_VERSION }
        : { save: stored, revision: row.revision, formatVersion: row.format_version };
    });

    api.put<{ Body: PutSaveBody }>(
      '/save',
      {
        bodyLimit: MAX_SAVE_BYTES,
        schema: {
          body: {
            type: 'object',
            required: ['save', 'revision'],
            properties: {
              save: {
                type: 'object',
                required: ['version'],
                properties: { version: { type: 'integer', minimum: 1 } },
              },
              revision: { type: 'integer', minimum: 0 },
            },
          },
        },
      },
      async (req, reply) => {
        const accountId = await requireAccount(db, req, reply, now());
        if (accountId === null) return reply;
        const { save, revision } = req.body;
        const formatVersion = Number(save.version);
        // Сейв будущего формата сервер не поймёт — не принимаем (сначала обновить сервер).
        if (formatVersion > SAVE_VERSION) {
          reply.code(400);
          return { error: 'unsupported_version', serverVersion: SAVE_VERSION };
        }
        const json = JSON.stringify(save);
        // Ревизия проверяется и меняется одним запросом: гонка двух записей невозможна.
        const result = await db.transaction().execute(async (trx) => {
          const current = await trx
            .selectFrom('profiles')
            .select('revision')
            .where('account_id', '=', accountId)
            .executeTakeFirst();
          const have = current?.revision ?? 0;
          if (have !== revision) return { ok: false as const, revision: have };
          const next = have + 1;
          const row = {
            save_json: json,
            format_version: formatVersion,
            revision: next,
            updated_at: now(),
          };
          if (current) {
            await trx
              .updateTable('profiles')
              .set(row)
              .where('account_id', '=', accountId)
              .execute();
          } else {
            await trx
              .insertInto('profiles')
              .values({ account_id: accountId, ...row })
              .execute();
          }
          return { ok: true as const, revision: next };
        });
        if (!result.ok) {
          reply.code(409);
          return { error: 'conflict', revision: result.revision };
        }
        return { revision: result.revision };
      },
    );

    /** Новая игра: удалить сейв (отладка, `window.resetSave()`). */
    api.delete('/save', async (req, reply) => {
      const accountId = await requireAccount(db, req, reply, now());
      if (accountId === null) return reply;
      await db.deleteFrom('profiles').where('account_id', '=', accountId).execute();
      return { revision: 0 };
    });
  };
}
