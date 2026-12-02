import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { requireAccount } from '../auth.ts';
import type { Database } from '../db/schema.ts';
import { CLIENT_EVENT_TYPES, logEvent } from '../telemetry.ts';

interface EventsBody {
  events: { type: string; data?: Record<string, unknown> }[];
}

/**
 * События от клиента пачкой (T-606): только типы из белого списка, не больше 50 за раз,
 * данные — небольшой объект. Время ставит сервер: клиентским часам не доверяем.
 */
export function eventRoutes(db: Kysely<Database>, now: () => number) {
  return async (api: FastifyInstance) => {
    api.post<{ Body: EventsBody }>(
      '/events',
      {
        bodyLimit: 64 * 1024,
        schema: {
          body: {
            type: 'object',
            required: ['events'],
            properties: {
              events: {
                type: 'array',
                maxItems: 50,
                items: {
                  type: 'object',
                  required: ['type'],
                  properties: {
                    type: { type: 'string', enum: [...CLIENT_EVENT_TYPES] },
                    data: { type: 'object', maxProperties: 20 },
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
        for (const e of req.body.events) await logEvent(db, accountId, e.type, e.data ?? {}, t);
        return { accepted: req.body.events.length };
      },
    );
  };
}
