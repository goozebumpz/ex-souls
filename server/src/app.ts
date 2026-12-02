import { SCHEMA_VERSION } from '@ex-souls/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { type Kysely, sql } from 'kysely';
import type { Database } from './db/schema.ts';
import { accountRoutes } from './routes/account.ts';
import { configRoutes } from './routes/config.ts';
import { eventRoutes } from './routes/events.ts';
import { sortieRoutes } from './routes/sortie.ts';

export interface AppDeps {
  db: Kysely<Database>;
  /** Серверные часы — единственный источник времени (PRD §12.2); в тестах подменяются. */
  now: () => number;
  logger?: boolean;
  /** Режим разработки: разрешает отладочный вход «включить для теста» (PRD §9.2). */
  allowDebug?: boolean;
}

/**
 * Приложение без прослушивания порта: main.ts его запускает, тесты — через `inject`.
 * Все маршруты — под `/api` (Vite в разработке проксирует `/api` сюда).
 */
export function buildApp({
  db,
  now,
  logger = false,
  allowDebug = false,
}: AppDeps): FastifyInstance {
  const app = Fastify({ logger });

  app.register(
    async (api) => {
      // Серверное время (T-602): клиент сверяет по нему часы и не доверяет своим.
      api.get('/time', async (_req, reply) => {
        reply.header('cache-control', 'no-store');
        return { now: now() };
      });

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
  app.register(accountRoutes(db, now), { prefix: '/api' });
  app.register(sortieRoutes(db, now, allowDebug), { prefix: '/api' });
  app.register(configRoutes(db), { prefix: '/api' });
  app.register(eventRoutes(db, now), { prefix: '/api' });

  app.addHook('onClose', async () => {
    await db.destroy();
  });
  return app;
}
