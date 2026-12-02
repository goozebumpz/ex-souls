import { ENERGY } from '@ex-souls/shared/energy/Energy.ts';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { openDatabase } from '../db/database.ts';
import { migrateToLatest } from '../db/migrations.ts';

const NOW = Date.UTC(2026, 11, 2, 12);
const apps: { close(): Promise<unknown> }[] = [];

async function setup() {
  const db = openDatabase(':memory:');
  await migrateToLatest(db);
  let t = NOW;
  const app = buildApp({ db, now: () => t });
  apps.push(app);
  const token = (await app.inject({ method: 'POST', url: '/api/auth/guest' })).json().token;
  const headers = { authorization: `Bearer ${token}` };
  await app.inject({
    method: 'PUT',
    url: '/api/save',
    headers,
    payload: {
      save: {
        version: 1,
        energy: { value: ENERGY.max, anchorMs: NOW },
        player: { inventory: [{ id: 'herb', count: 1 }], corpse: null },
      },
      revision: 0,
    },
  });
  const call = (url: string, payload?: object) =>
    app.inject({ method: 'POST', url: `/api${url}`, headers, payload });
  const events = async () =>
    (await db.selectFrom('events').select(['type', 'at', 'data_json']).orderBy('id').execute()).map(
      (e) => ({ type: e.type, at: e.at, data: JSON.parse(e.data_json) as Record<string, unknown> }),
    );
  const advance = (ms: number) => {
    t += ms;
  };
  return { call, events, advance };
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

describe('Телеметрия', () => {
  it('вход и выход с итогом: что вынес, монеты, длительность', async () => {
    const { call, events, advance } = await setup();
    const { sortieId } = (await call('/sortie/start', { locationId: 'village' })).json();
    advance(5 * 60_000);
    await call('/sortie/end', {
      sortieId,
      outcome: 'exit',
      summary: { items: [{ id: 'iron_ore', count: 3 }], coins: 12, infection: 40 },
    });
    const [start, end] = await events();
    expect(start).toMatchObject({
      type: 'sortie_start',
      at: NOW,
      data: { sortieId, locationId: 'village', corpseRun: false, cost: 15 },
    });
    expect(end).toMatchObject({
      type: 'sortie_end',
      data: {
        sortieId,
        locationId: 'village',
        outcome: 'exit',
        durationMs: 5 * 60_000,
        items: [{ id: 'iron_ore', count: 3 }],
        coins: 12,
      },
    });
  });

  it('смерть — место и заражение; повторный конец не пишет второе событие', async () => {
    const { call, events } = await setup();
    const { sortieId } = (await call('/sortie/start', { locationId: 'village' })).json();
    const end = {
      sortieId,
      outcome: 'death',
      summary: { deathAt: { x: 100, y: 200 }, infection: 90 },
    };
    await call('/sortie/end', end);
    await call('/sortie/end', end);
    const ends = (await events()).filter((e) => e.type === 'sortie_end');
    expect(ends).toHaveLength(1);
    expect(ends[0]?.data).toMatchObject({ outcome: 'death', deathAt: { x: 100, y: 200 } });
  });

  it('брошенная вылазка — событие «abandoned»', async () => {
    const { call, events } = await setup();
    await call('/sortie/start', { locationId: 'village' });
    await call('/sortie/resolve');
    expect((await events()).at(-1)).toMatchObject({
      type: 'sortie_end',
      data: { outcome: 'abandoned', locationId: 'village' },
    });
  });

  it('события клиента: белый список, время — серверное', async () => {
    const { call, events } = await setup();
    const ok = await call('/events', {
      events: [
        { type: 'boss_defeated', data: { bossId: 'keeper' } },
        { type: 'revive_coins', data: { price: 300 } },
      ],
    });
    expect(ok.json()).toEqual({ accepted: 2 });
    expect((await events()).map((e) => [e.type, e.at])).toEqual([
      ['boss_defeated', NOW],
      ['revive_coins', NOW],
    ]);
    expect((await call('/events', { events: [{ type: 'sortie_start' }] })).statusCode).toBe(400);
    expect((await call('/events', { events: [{ type: 'hack' }] })).statusCode).toBe(400);
  });
});
