import { afterEach, describe, expect, it } from 'vitest';
import {
  describeOmenEffects,
  OMEN_IDS,
  OMEN_OVERRIDE,
  omenEffects,
  omenOf,
  scaleCoins,
} from './omens.ts';

const DAY = 24 * 60 * 60_000;
const D0 = Date.UTC(2026, 11, 2);

describe('Знамение дня', () => {
  afterEach(() => {
    OMEN_OVERRIDE.id = null;
  });

  it('одно на весь день, сменяется в 00:00 UTC', () => {
    expect(omenOf(D0 + 1000)).toBe(omenOf(D0 + DAY - 1000));
    const month = new Set(Array.from({ length: 30 }, (_, i) => omenOf(D0 + i * DAY)));
    // За месяц выпадают разные знамения.
    expect(month.size).toBeGreaterThan(3);
  });

  it('ручной выбор (админка) перекрывает дату', () => {
    OMEN_OVERRIDE.id = 'ash_rain';
    expect(omenOf(D0)).toBe('ash_rain');
  });

  it('у каждого — эффекты по умолчанию 1 и понятное описание', () => {
    for (const id of OMEN_IDS) {
      const e = omenEffects(id);
      for (const v of Object.values(e)) expect(v).toBeGreaterThan(0);
      expect(describeOmenEffects(id).length).toBeGreaterThan(0);
    }
    expect(describeOmenEffects('quiet')).toBe('без перемен');
    expect(describeOmenEffects('bounty')).toBe('лут щедрее, заражение ×1.2');
  });

  it('монеты в луте умножаются, остальное — нет', () => {
    const loot = [
      { id: 'coins' as const, count: 5 },
      { id: 'wood' as const, count: 2 },
    ];
    expect(scaleCoins(loot, 1.5)).toEqual([
      { id: 'coins', count: 8 },
      { id: 'wood', count: 2 },
    ]);
    expect(scaleCoins(loot, 1)).toBe(loot);
  });
});
