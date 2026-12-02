import { randomUUID } from 'node:crypto';
import { migrateSave } from '@ex-souls/shared/save/migrations.ts';
import {
  abandonSortie,
  decideStart,
  readSortieFacts,
  type SortieParams,
  sortieParams,
  spendEnergyInSave,
} from '@ex-souls/shared/sortie/rules.ts';
import type { SortieSummary } from '@ex-souls/shared/telemetry/events.ts';
import type { FastifyInstance } from 'fastify';
import type { Kysely, Transaction } from 'kysely';
import { requireAccount } from '../auth.ts';
import type { Database } from '../db/schema.ts';
import { logEvent } from '../telemetry.ts';

interface StartBody {
  locationId: string;
  /** Отладка «включить для теста» — только если сервер запущен в режиме разработки. */
  force?: boolean;
}

interface EndBody {
  sortieId: string;
  outcome: 'exit' | 'death';
  /** Итог вылазки для телеметрии (T-606). */
  summary?: SortieSummary;
}

type Db = Kysely<Database> | Transaction<Database>;

async function loadProfile(db: Db, accountId: number) {
  const row = await db
    .selectFrom('profiles')
    .select(['save_json', 'revision'])
    .where('account_id', '=', accountId)
    .executeTakeFirst();
  if (!row) return null;
  // Правила вылазки читают сейв текущего формата (T-607); непонятный — как будто сейва нет.
  const migrated = migrateSave(JSON.parse(row.save_json) as unknown);
  return migrated.ok ? { save: migrated.save as unknown, revision: row.revision } : null;
}

async function writeProfile(
  db: Db,
  accountId: number,
  save: unknown,
  revision: number,
  nowMs: number,
) {
  await db
    .updateTable('profiles')
    .set({ save_json: JSON.stringify(save), revision, updated_at: nowMs })
    .where('account_id', '=', accountId)
    .execute();
}

async function openSortie(db: Db, accountId: number) {
  return db
    .selectFrom('sorties')
    .select(['id', 'location_id', 'params_json'])
    .where('account_id', '=', accountId)
    .where('ended_at', 'is', null)
    .executeTakeFirst();
}

/**
 * Вылазка на сервере (T-605, docs/server-plan.md §2): сервер проверяет вход (условие открытия,
 * энергия, забег за вещами), сам списывает энергию и выдаёт параметры вылазки. Брошенная
 * вылазка (перезагрузка) — смерть: вещи остаются у входа.
 */
export function sortieRoutes(db: Kysely<Database>, now: () => number, allowDebug: boolean) {
  return async (api: FastifyInstance) => {
    api.post<{ Body: StartBody }>(
      '/sortie/start',
      {
        schema: {
          body: {
            type: 'object',
            required: ['locationId'],
            properties: {
              locationId: { type: 'string', minLength: 1, maxLength: 64 },
              force: { type: 'boolean' },
            },
          },
        },
      },
      async (req, reply) => {
        const t = now();
        const accountId = await requireAccount(db, req, reply, t);
        if (accountId === null) return reply;
        const { locationId, force = false } = req.body;
        const result = await db.transaction().execute(async (trx) => {
          if (await openSortie(trx, accountId))
            return { status: 409, body: { error: 'sortie_open' } };
          const profile = await loadProfile(trx, accountId);
          if (!profile) return { status: 409, body: { error: 'no_save' } };
          const facts = readSortieFacts(profile.save);
          const decision = decideStart(locationId, facts, t, force && allowDebug);
          if (!decision.ok)
            return { status: 403, body: { error: 'refused', reason: decision.reason } };

          let save = profile.save;
          let revision = profile.revision;
          if (decision.cost > 0) {
            save = spendEnergyInSave(save, decision.cost, t);
            revision += 1;
            await writeProfile(trx, accountId, save, revision, t);
          }
          const params: SortieParams = sortieParams(facts, decision.corpseRun, t);
          const sortieId = randomUUID();
          await trx
            .insertInto('sorties')
            .values({
              id: sortieId,
              account_id: accountId,
              location_id: locationId,
              started_at: t,
              ended_at: null,
              outcome: null,
              params_json: JSON.stringify({ ...params, corpseRun: decision.corpseRun }),
            })
            .execute();
          await logEvent(
            trx,
            accountId,
            'sortie_start',
            { sortieId, locationId, corpseRun: decision.corpseRun, cost: decision.cost, ...params },
            t,
          );
          return {
            status: 200,
            body: {
              sortieId,
              corpseRun: decision.corpseRun,
              params,
              energy: readSortieFacts(save).energy ?? null,
              revision,
            },
          };
        });
        reply.code(result.status);
        return result.body;
      },
    );

    api.post<{ Body: EndBody }>(
      '/sortie/end',
      {
        schema: {
          body: {
            type: 'object',
            required: ['sortieId', 'outcome'],
            properties: {
              sortieId: { type: 'string', minLength: 1, maxLength: 64 },
              outcome: { type: 'string', enum: ['exit', 'death'] },
              summary: {
                type: 'object',
                properties: {
                  items: {
                    type: 'array',
                    maxItems: 60,
                    items: {
                      type: 'object',
                      required: ['id', 'count'],
                      properties: {
                        id: { type: 'string', maxLength: 64 },
                        count: { type: 'integer', minimum: 1, maximum: 9999 },
                      },
                    },
                  },
                  coins: { type: 'integer', minimum: 0, maximum: 1000000 },
                  infection: { type: 'number', minimum: 0, maximum: 100 },
                  deathAt: {
                    type: 'object',
                    required: ['x', 'y'],
                    properties: { x: { type: 'number' }, y: { type: 'number' } },
                  },
                },
              },
            },
          },
        },
      },
      async (req, reply) => {
        const t = now();
        const accountId = await requireAccount(db, req, reply, t);
        if (accountId === null) return reply;
        const { sortieId, outcome } = req.body;
        const row = await db
          .selectFrom('sorties')
          .select(['ended_at', 'location_id', 'started_at'])
          .where('id', '=', sortieId)
          .where('account_id', '=', accountId)
          .executeTakeFirst();
        if (!row) {
          reply.code(404);
          return { error: 'not_found' };
        }
        // Повтор (сеть моргнула, отложенная отправка при старте) — не ошибка.
        if (row.ended_at !== null) return { closed: false };
        await db
          .updateTable('sorties')
          .set({ ended_at: t, outcome })
          .where('id', '=', sortieId)
          .execute();
        await logEvent(
          db,
          accountId,
          'sortie_end',
          {
            sortieId,
            locationId: row.location_id,
            outcome,
            durationMs: t - row.started_at,
            ...req.body.summary,
          },
          t,
        );
        return { closed: true };
      },
    );

    /** Старт клиента: открытая вылазка — брошена (перезагрузка) → смерть. */
    api.post('/sortie/resolve', async (req, reply) => {
      const t = now();
      const accountId = await requireAccount(db, req, reply, t);
      if (accountId === null) return reply;
      return db.transaction().execute(async (trx) => {
        const open = await openSortie(trx, accountId);
        if (!open) return { abandoned: null };
        const params = JSON.parse(open.params_json) as SortieParams;
        const profile = await loadProfile(trx, accountId);
        let revision = profile?.revision ?? 0;
        if (profile) {
          const save = abandonSortie(profile.save, open.location_id, params, t);
          revision += 1;
          await writeProfile(trx, accountId, save, revision, t);
        }
        await trx
          .updateTable('sorties')
          .set({ ended_at: t, outcome: 'abandoned' })
          .where('id', '=', open.id)
          .execute();
        await logEvent(
          trx,
          accountId,
          'sortie_end',
          { sortieId: open.id, locationId: open.location_id, outcome: 'abandoned' },
          t,
        );
        return { abandoned: { locationId: open.location_id }, revision };
      });
    });
  };
}
