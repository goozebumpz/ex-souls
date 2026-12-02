import { SCHEMA_VERSION } from '@ex-souls/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { type Kysely, sql } from 'kysely';
import type { Database } from './db/schema.ts';

export interface AppDeps {
  db: Kysely<Database>;
  /** Серверные часы — единственный источник времени (PRD §12.2); в тестах подменяются. */
  now: () => number;
  logger?: boolean;
}

/**
 * Приложение без прослушивания порта: main.ts его запускает, тесты — через `inject`.
 * Все маршруты — под `/api` (Vite в разработке проксирует `/api` сюда).
 */
export function buildApp({ db, now, logger = false }: AppDeps): FastifyInstance {
  const app = Fastify({ logger });

  app.register(
    async (api) => {
      api.get('/health', async (_req, reply) => {
        let dbOk = true;
        try {
          await sql`select 1`.execute(db);
        } catch {
          dbOk = false;
        }
        if (!dbOk) reply.code(503);
        return { ok: dbOk, db: dbOk ? 'ok' : 'down', schemaVersion: SCHEMA_VERSION, time: now() };
      });
    },
    { prefix: '/api' },
  );

  app.addHook('onClose', async () => {
    await db.destroy();
  });
  return app;
}
