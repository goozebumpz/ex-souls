import { describe, expect, it } from 'vitest';
import { type CorpseState, EMPTY_SNAPSHOT } from '../death/corpse.ts';
import type { ItemId } from '../items/catalog.ts';
import { type AccessContext, checkUnlock, locationAccess, nextWindowStart } from './access.ts';
import { LOCATIONS } from './config.ts';

const HOUR = 60 * 60_000;
/** 2026-12-01 00:00 UTC. */
const MIDNIGHT = Date.UTC(2026, 11, 1);

function ctx(over: Partial<AccessContext> = {}): AccessContext {
  return {
    nowMs: MIDNIGHT,
    energy: 100,
    hasItem: () => false,
    itemName: (id: ItemId) => id,
    corpse: null,
    inventoryEmpty: true,
    ...over,
  };
}

const corpseIn = (locationId: string): CorpseState => ({
  locationId,
  x: 0,
  y: 0,
  stacks: [{ id: 'wood', count: 1 }],
  snapshot: EMPTY_SNAPSHOT,
});

describe('checkUnlock', () => {
  it('ключ: в инвентаре или сейфе', () => {
    const cond = { kind: 'item', item: 'crypt_seal' } as const;
    expect(checkUnlock(cond, ctx()).open).toBe(false);
    expect(checkUnlock(cond, ctx({ hasItem: (id) => id === 'crypt_seal' })).open).toBe(true);
  });

  it('окно раз в сутки: открыто внутри окна, таймеры до закрытия и открытия', () => {
    const cond = { kind: 'dailyWindow', startHourUtc: 18, hours: 3 } as const;
    expect(checkUnlock(cond, ctx({ nowMs: MIDNIGHT + 17 * HOUR }))).toEqual({
      open: false,
      text: 'откроется',
      msToChange: HOUR,
    });
    expect(checkUnlock(cond, ctx({ nowMs: MIDNIGHT + 19 * HOUR }))).toEqual({
      open: true,
      text: 'окно открыто',
      msToChange: 2 * HOUR,
    });
    // Окно закрылось в 21:00 — следующее завтра в 18:00.
    expect(checkUnlock(cond, ctx({ nowMs: MIDNIGHT + 21 * HOUR })).msToChange).toBe(21 * HOUR);
  });

  it('окно через полночь', () => {
    const cond = { kind: 'dailyWindow', startHourUtc: 23, hours: 3 } as const;
    expect(checkUnlock(cond, ctx({ nowMs: MIDNIGHT + HOUR })).open).toBe(true);
    expect(checkUnlock(cond, ctx({ nowMs: MIDNIGHT + 2 * HOUR })).open).toBe(false);
  });
});

describe('locationAccess', () => {
  it('открытая локация: вход за энергию, хватает или нет', () => {
    expect(locationAccess('village', LOCATIONS.village, ctx())).toMatchObject({
      kind: 'paid',
      cost: 15,
      enough: true,
      withItems: false,
    });
    expect(locationAccess('village', LOCATIONS.village, ctx({ energy: 10 }))).toMatchObject({
      kind: 'paid',
      enough: false,
    });
  });

  it('без карты — «скоро», даже если условие выполнено', () => {
    expect(locationAccess('swamp', LOCATIONS.swamp, ctx())).toMatchObject({ kind: 'soon' });
  });

  it('закрытая по условию', () => {
    const info = { ...LOCATIONS.arena, playable: true };
    expect(locationAccess('arena', info, ctx())).toMatchObject({ kind: 'locked' });
  });

  it('забег за вещами бесплатный и пускает даже без энергии; с вещами — платно', () => {
    const corpse = corpseIn('village');
    expect(locationAccess('village', LOCATIONS.village, ctx({ corpse, energy: 0 }))).toMatchObject({
      kind: 'corpseRun',
    });
    expect(
      locationAccess('village', LOCATIONS.village, ctx({ corpse, inventoryEmpty: false })),
    ).toMatchObject({ kind: 'paid', withItems: true });
  });
});

describe('nextWindowStart: останки во временной локации', () => {
  const cond = { kind: 'dailyWindow', startHourUtc: 18, hours: 3 } as const;
  const day = Date.UTC(2026, 11, 2);
  const h = (n: number) => n * 60 * 60_000;

  it('погиб в окне — до открытия завтрашнего окна', () => {
    expect(nextWindowStart(cond, day + h(19))).toBe(day + h(24 + 18));
  });

  it('погиб вне окна (забег за вещами) — до ближайшего открытия', () => {
    expect(nextWindowStart(cond, day + h(10))).toBe(day + h(18));
  });

  it('постоянная локация — без срока', () => {
    expect(nextWindowStart({ kind: 'always' }, day)).toBeNull();
  });
});
