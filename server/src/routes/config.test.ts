import { defaultGameConfig } from '@ex-souls/shared/config/gameConfig.ts';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import {
  activateConfig,
  activeConfig,
  ensureDefaultConfig,
  listConfigs,
  publishConfig,
} from '../config/store.ts';
import { openDatabase } from '../db/database.ts';
import { migrateToLatest } from '../db/migrations.ts';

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

describe('Конфиг игры на сервере', () => {
  it('откат: активной становится старая версия, история не меняется', async () => {
    const { app, db } = await setup();
    await ensureDefaultConfig(db, NOW);
    const data = defaultGameConfig();
    (data.locations.village as { energyCost: number }).energyCost = 99;
    await publishConfig(db, data, 'ошибка баланса', NOW);
    expect(await activateConfig(db, 1)).toBe(true);
    expect(await activateConfig(db, 42)).toBe(false);
    const res = (await app.inject({ method: 'GET', url: '/api/config' })).json();
    expect(res.version).toBe(1);
    expect(res.data.locations.village.energyCost).toBe(15);
    expect((await listConfigs(db)).map((c) => [c.version, c.active])).toEqual([
      [1, true],
      [2, false],
    ]);
  });

  it('первый запуск: версия 1 — значения из кода; повтор ничего не создаёт', async () => {
    const { db } = await setup();
    expect(await activeConfig(db)).toBeNull();
    const first = await ensureDefaultConfig(db, NOW);
    expect(first.version).toBe(1);
    expect(first.data).toEqual(defaultGameConfig());
    expect((await ensureDefaultConfig(db, NOW)).version).toBe(1);
  });

  it('GET /api/config: активная версия, ETag и 304', async () => {
    const { app, db } = await setup();
    expect((await app.inject({ method: 'GET', url: '/api/config' })).statusCode).toBe(503);
    await ensureDefaultConfig(db, NOW);
    const res = await app.inject({ method: 'GET', url: '/api/config' });
    expect(res.statusCode).toBe(200);
    expect(res.headers.etag).toBe('"cfg-1"');
    expect(res.json().version).toBe(1);
    const again = await app.inject({
      method: 'GET',
      url: '/api/config',
      headers: { 'if-none-match': '"cfg-1"' },
    });
    expect(again.statusCode).toBe(304);
    expect(again.body).toBe('');
  });

  it('новая версия становится активной, старая остаётся', async () => {
    const { app, db } = await setup();
    await ensureDefaultConfig(db, NOW);
    const data = defaultGameConfig();
    (data.locations.village as { energyCost: number }).energyCost = 20;
    expect(await publishConfig(db, data, 'деревня дороже', NOW)).toBe(2);
    const res = (await app.inject({ method: 'GET', url: '/api/config' })).json();
    expect(res.version).toBe(2);
    expect(res.data.locations.village.energyCost).toBe(20);
    const rows = await db.selectFrom('configs').select(['version', 'active']).execute();
    expect(rows).toEqual([
      { version: 1, active: 0 },
      { version: 2, active: 1 },
    ]);
  });
});
