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
  expiresAtMs: null,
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
      text: 'окно откроется',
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

describe('checkUnlock: условия T-505', () => {
  const boss = { kind: 'boss', boss: 'keeper' } as const;
  const stage = { kind: 'stage', min: 1 } as const;
  const key = { kind: 'item', item: 'crypt_seal' } as const;
  const win = { kind: 'dailyWindow', startHourUtc: 18, hours: 3 } as const;

  it('босс, стадия чумы, ручной переключатель', () => {
    expect(checkUnlock(boss, ctx()).open).toBe(false);
    expect(checkUnlock(boss, ctx({ bossDefeated: (b) => b === 'keeper' })).open).toBe(true);
    expect(checkUnlock(stage, ctx({ plagueStage: 0 })).open).toBe(false);
    expect(checkUnlock(stage, ctx({ plagueStage: 2 })).open).toBe(true);
    expect(checkUnlock({ kind: 'stage', min: 0, max: 1 }, ctx({ plagueStage: 2 })).open).toBe(
      false,
    );
    const manual = { kind: 'manual', flag: 'bell_night' } as const;
    expect(checkUnlock(manual, ctx()).open).toBe(false);
    expect(checkUnlock(manual, ctx({ manual: (f) => f === 'bell_night' })).open).toBe(true);
  });

  it('окно по дням недели: 2026-12-01 — вторник', () => {
    const tueThu = { ...win, days: [2, 4] };
    expect(checkUnlock(tueThu, ctx({ nowMs: MIDNIGHT + 19 * HOUR })).open).toBe(true);
    // Среда — окна нет; следующее — в четверг 18:00.
    const wed = MIDNIGHT + 24 * HOUR + 19 * HOUR;
    const st = checkUnlock(tueThu, ctx({ nowMs: wed }));
    expect(st.open).toBe(false);
    expect(st.msToChange).toBe(23 * HOUR);
    expect(nextWindowStart(tueThu, wed)).toBe(MIDNIGHT + 2 * 24 * HOUR + 18 * HOUR);
  });

  it('И / ИЛИ и вложенность; текст и таймер', () => {
    const both = { kind: 'all', of: [key, win] } as const;
    const withKey = ctx({ hasItem: () => true, nowMs: MIDNIGHT + 17 * HOUR });
    const st = checkUnlock(both, withKey);
    expect(st.open).toBe(false);
    expect(st.text).toBe('есть ключ: crypt_seal и окно откроется');
    expect(st.msToChange).toBe(HOUR);
    // Без ключа таймер не обещаем: открытие зависит не от времени.
    expect(checkUnlock(both, ctx({ nowMs: MIDNIGHT + 17 * HOUR })).msToChange).toBeUndefined();

    const either = { kind: 'any', of: [boss, { kind: 'all', of: [stage, win] }] } as const;
    const night = ctx({ plagueStage: 1, nowMs: MIDNIGHT + 19 * HOUR });
    const e = checkUnlock(either, night);
    expect(e.open).toBe(true);
    expect(e.text).toContain('или (стадия чумы');
    expect(checkUnlock(either, ctx({ plagueStage: 0, nowMs: MIDNIGHT + 19 * HOUR })).open).toBe(
      false,
    );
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

  it('окно внутри комбинации тоже считается', () => {
    const combo = { kind: 'all', of: [{ kind: 'boss', boss: 'keeper' }, cond] } as const;
    expect(nextWindowStart(combo, day + h(10))).toBe(day + h(18));
  });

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
