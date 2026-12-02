import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { hashToken } from '../auth.ts';
import { openDatabase } from '../db/database.ts';
import { migrateToLatest } from '../db/migrations.ts';

const NOW = Date.UTC(2026, 11, 2, 12);
const apps: { close(): Promise<unknown> }[] = [];

async function setup() {
  const db = openDatabase(':memory:');
  await migrateToLatest(db);
  const app = buildApp({ db, now: () => NOW });
  apps.push(app);
  const token = (await app.inject({ method: 'POST', url: '/api/auth/guest' })).json()
    .token as string;
  const auth = { authorization: `Bearer ${token}` };
  return { app, db, token, auth };
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

describe('Гостевой аккаунт и сейв', () => {
  it('токен длинный, в БД — только хеш', async () => {
    const { db, token } = await setup();
    expect(token.length).toBeGreaterThanOrEqual(43);
    const rows = await db.selectFrom('accounts').select('token_hash').execute();
    expect(rows).toEqual([{ token_hash: hashToken(token) }]);
  });

  it('без токена и с чужим токеном — 401', async () => {
    const { app } = await setup();
    expect((await app.inject({ method: 'GET', url: '/api/save' })).statusCode).toBe(401);
    const bad = { authorization: 'Bearer nope' };
    expect((await app.inject({ method: 'GET', url: '/api/save', headers: bad })).statusCode).toBe(
      401,
    );
  });

  it('новый аккаунт — сейва нет; запись увеличивает ревизию; чтение отдаёт записанное', async () => {
    const { app, auth } = await setup();
    const empty = await app.inject({ method: 'GET', url: '/api/save', headers: auth });
    expect(empty.json()).toEqual({ save: null, revision: 0 });
    const save = { version: 1, coins: 7 };
    const put = await app.inject({
      method: 'PUT',
      url: '/api/save',
      headers: auth,
      payload: { save, revision: 0 },
    });
    expect(put.json()).toEqual({ revision: 1 });
    const got = await app.inject({ method: 'GET', url: '/api/save', headers: auth });
    expect(got.json()).toEqual({ save, revision: 1, formatVersion: 1 });
  });

  it('устаревшая ревизия — 409: другая вкладка не затрёт сейв', async () => {
    const { app, auth } = await setup();
    const put = (revision: number) =>
      app.inject({
        method: 'PUT',
        url: '/api/save',
        headers: auth,
        payload: { save: { version: 1 }, revision },
      });
    expect((await put(0)).statusCode).toBe(200);
    const stale = await put(0);
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toEqual({ error: 'conflict', revision: 1 });
    expect((await put(1)).json()).toEqual({ revision: 2 });
  });

  it('кривое тело — 400', async () => {
    const { app, auth } = await setup();
    const bad = (payload: unknown) =>
      app.inject({ method: 'PUT', url: '/api/save', headers: auth, payload: payload as object });
    expect((await bad({ save: { coins: 1 }, revision: 0 })).statusCode).toBe(400);
    expect((await bad({ save: { version: 1 }, revision: -1 })).statusCode).toBe(400);
    expect((await bad({ revision: 0 })).statusCode).toBe(400);
  });

  it('сейв будущего формата не принимается (T-607)', async () => {
    const { app, auth } = await setup();
    const res = await app.inject({
      method: 'PUT',
      url: '/api/save',
      headers: auth,
      payload: { save: { version: 99 }, revision: 0 },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'unsupported_version', serverVersion: 1 });
  });

  it('сейвы разных аккаунтов не пересекаются; удаление — новая игра', async () => {
    const { app, auth } = await setup();
    await app.inject({
      method: 'PUT',
      url: '/api/save',
      headers: auth,
      payload: { save: { version: 1, coins: 1 }, revision: 0 },
    });
    const other = (await app.inject({ method: 'POST', url: '/api/auth/guest' })).json()
      .token as string;
    const otherSave = await app.inject({
      method: 'GET',
      url: '/api/save',
      headers: { authorization: `Bearer ${other}` },
    });
    expect(otherSave.json().save).toBeNull();
    await app.inject({ method: 'DELETE', url: '/api/save', headers: auth });
    const after = await app.inject({ method: 'GET', url: '/api/save', headers: auth });
    expect(after.json()).toEqual({ save: null, revision: 0 });
  });
});
