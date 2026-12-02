import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { activeConfig } from '../config/store.ts';
import type { Database } from '../db/schema.ts';

/**
 * Конфиг игры для клиента (T-604): активная версия. ETag — номер версии: если у клиента та же,
 * ответ 304 без тела. Без токена — конфиг не секрет.
 */
export function configRoutes(db: Kysely<Database>) {
  return async (api: FastifyInstance) => {
    api.get('/config', async (req, reply) => {
      const active = await activeConfig(db);
      if (!active) {
        reply.code(503);
        return { error: 'no_config' };
      }
      const etag = `"cfg-${active.version}"`;
      reply.header('etag', etag).header('cache-control', 'no-cache');
      if (req.headers['if-none-match'] === etag) {
        reply.code(304);
        return reply.send();
      }
      return { version: active.version, data: active.data };
    });
  };
}
