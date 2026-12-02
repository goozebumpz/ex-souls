import { ENERGY } from '@ex-souls/shared/energy/Energy.ts';
import { LOCATIONS } from '@ex-souls/shared/locations/config.ts';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { openDatabase } from '../db/database.ts';
import { migrateToLatest } from '../db/migrations.ts';

const NOW = Date.UTC(2026, 11, 2, 12);
const COST = LOCATIONS.village.energyCost;
const apps: { close(): Promise<unknown> }[] = [];

const baseSave = (over: Record<string, unknown> = {}) => ({
  version: 1,
  energy: { value: ENERGY.max, anchorMs: NOW },
  safe: [],
  player: { inventory: [{ id: 'herb', count: 2 }, null], corpse: null },
  progress: { bosses: [], victories: [] },
  ...over,
});

async function setup(opts: { allowDebug?: boolean; save?: Record<string, unknown> | null } = {}) {
  const db = openDatabase(':memory:');
  await migrateToLatest(db);
  const app = buildApp({ db, now: () => NOW, allowDebug: opts.allowDebug ?? false });
  apps.push(app);
  const token = (await app.inject({ method: 'POST', url: '/api/auth/guest' })).json().token;
  const headers = { authorization: `Bearer ${token}` };
  if (opts.save !== null) {
    await app.inject({
      method: 'PUT',
      url: '/api/save',
      headers,
      payload: { save: opts.save ?? baseSave(), revision: 0 },
    });
  }
  const call = (url: string, payload?: object) =>
    app.inject({ method: 'POST', url: `/api${url}`, headers, payload });
  const getSave = async () =>
    (await app.inject({ method: 'GET', url: '/api/save', headers })).json() as {
      save: { energy: { value: number }; player: { inventory: unknown[]; corpse: unknown } };
      revision: number;
    };
  return { call, getSave };
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

describe('Вылазка на сервере', () => {
  it('старт: сервер списывает энергию, выдаёт параметры и новую ревизию', async () => {
    const { call, getSave } = await setup();
    const res = await call('/sortie/start', { locationId: 'village' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.corpseRun).toBe(false);
    expect(body.energy.value).toBe(ENERGY.max - COST);
    expect(body.revision).toBe(2);
    expect(body.params).toMatchObject({ omen: expect.any(String), stage: 0 });
    expect(Number.isInteger(body.params.seed)).toBe(true);
    const stored = await getSave();
    expect(stored.revision).toBe(2);
    expect(stored.save.energy.value).toBe(ENERGY.max - COST);
  });

  it('отказы: нет энергии, закрыто, неизвестно, нет сейва', async () => {
    const poor = await setup({ save: baseSave({ energy: { value: 0, anchorMs: NOW } }) });
    const r1 = await poor.call('/sortie/start', { locationId: 'village' });
    expect([r1.statusCode, r1.json().reason]).toEqual([403, 'energy']);
    const r2 = await poor.call('/sortie/start', { locationId: 'arena' });
    expect(r2.json().reason).toBe('locked');
    const r3 = await poor.call('/sortie/start', { locationId: 'nowhere' });
    expect(r3.json().reason).toBe('unknown');
    const fresh = await setup({ save: null });
    expect((await fresh.call('/sortie/start', { locationId: 'village' })).json()).toEqual({
      error: 'no_save',
    });
  });

  it('«включить для теста» работает только в режиме разработки', async () => {
    const prod = await setup();
    expect(
      (await prod.call('/sortie/start', { locationId: 'arena', force: true })).statusCode,
    ).toBe(403);
    const dev = await setup({ allowDebug: true });
    expect((await dev.call('/sortie/start', { locationId: 'arena', force: true })).statusCode).toBe(
      200,
    );
  });

  it('вторая вылазка, пока первая открыта, — нельзя; конец закрывает, повтор — не ошибка', async () => {
    const { call } = await setup();
    const { sortieId } = (await call('/sortie/start', { locationId: 'village' })).json();
    expect((await call('/sortie/start', { locationId: 'village' })).statusCode).toBe(409);
    expect((await call('/sortie/end', { sortieId, outcome: 'exit' })).json()).toEqual({
      closed: true,
    });
    expect((await call('/sortie/end', { sortieId, outcome: 'exit' })).json()).toEqual({
      closed: false,
    });
    expect((await call('/sortie/end', { sortieId: 'nope', outcome: 'exit' })).statusCode).toBe(404);
    expect((await call('/sortie/start', { locationId: 'village' })).statusCode).toBe(200);
  });

  it('брошенная вылазка при старте клиента — смерть: вещи у входа', async () => {
    const { call, getSave } = await setup();
    await call('/sortie/start', { locationId: 'village' });
    const res = (await call('/sortie/resolve')).json();
    expect(res.abandoned).toEqual({ locationId: 'village' });
    const { save, revision } = await getSave();
    expect(revision).toBe(res.revision);
    expect(save.player.inventory).toEqual([null, null]);
    expect(save.player.corpse).toMatchObject({
      locationId: 'village',
      atEntrance: true,
      stacks: [{ id: 'herb', count: 2 }],
    });
    // Повторный разбор — уже нечего.
    expect((await call('/sortie/resolve')).json()).toEqual({ abandoned: null });
    // Забег за вещами — бесплатный (инвентарь пуст), тот же сид.
    const run = (await call('/sortie/start', { locationId: 'village' })).json();
    expect(run.corpseRun).toBe(true);
  });
});
