import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Kysely } from 'kysely';
import type { Database } from './db/schema.ts';

/** Гостевой токен: 256 бит случайности, в БД — только хеш (утечка БД не даёт войти). */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Токен из `Authorization: Bearer …`. */
function bearer(req: FastifyRequest): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

/**
 * Аккаунт запроса по токену; нет или неверный — ответ 401 и null.
 * Заодно отмечает, когда аккаунт был виден последним.
 */
export async function requireAccount(
  db: Kysely<Database>,
  req: FastifyRequest,
  reply: FastifyReply,
  nowMs: number,
): Promise<number | null> {
  const token = bearer(req);
  const row = token
    ? await db
        .selectFrom('accounts')
        .select('id')
        .where('token_hash', '=', hashToken(token))
        .executeTakeFirst()
    : undefined;
  if (!row) {
    reply.code(401).send({ error: 'unauthorized' });
    return null;
  }
  await db.updateTable('accounts').set({ last_seen_at: nowMs }).where('id', '=', row.id).execute();
  return row.id;
}
