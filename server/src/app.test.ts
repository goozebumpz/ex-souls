import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from './app.ts';
import { openDatabase } from './db/database.ts';
import { MIGRATIONS, migrateToLatest } from './db/migrations.ts';

const NOW = Date.UTC(2026, 11, 2, 12);
const apps: { close(): Promise<unknown> }[] = [];

async function setup() {
  const db = openDatabase(':memory:');
  await migrateToLatest(db);
  const app = buildApp({ db, now: () => NOW });
  apps.push(app);
  return { app, db };
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

describe('Сервер: каркас', () => {
  it('GET /api/health: БД доступна, время — серверное', async () => {
    const { app } = await setup();
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true, db: 'ok', schemaVersion: 1, time: NOW });
  });

  it('GET /api/time: серверное время, без кеша', async () => {
    const { app } = await setup();
    const res = await app.inject({ method: 'GET', url: '/api/time' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({ now: NOW });
  });

  it('неизвестный маршрут — 404', async () => {
    const { app } = await setup();
    expect((await app.inject({ method: 'GET', url: '/api/nope' })).statusCode).toBe(404);
  });

  it('миграции: все таблицы на месте, повторный запуск ничего не делает', async () => {
    const { db } = await setup();
    const tables = await db.introspection.getTables();
    expect(tables.map((t) => t.name).sort()).toEqual(
      ['accounts', 'configs', 'events', 'profiles', 'sorties', 'world'].sort(),
    );
    expect(await migrateToLatest(db)).toEqual([]);
    expect(Object.keys(MIGRATIONS)).toEqual(['0001_init', '0002_configs']);
  });

  it('внешние ключи включены: профиль без аккаунта не создать', async () => {
    const { db } = await setup();
    await expect(
      db
        .insertInto('profiles')
        .values({
          account_id: 999,
          save_json: '{}',
          format_version: 1,
          revision: 0,
          updated_at: NOW,
        })
        .execute(),
    ).rejects.toThrow();
  });
});
