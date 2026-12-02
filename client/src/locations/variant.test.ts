import { describe, expect, it } from 'vitest';
import { rollVariant, seededRng } from './variant.ts';

describe('Варианты содержимого', () => {
  it('сид повторяет последовательность', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(seededRng(43)()).not.toBe(xs[0]);
  });

  it('без тегов — всё на месте', () => {
    expect(rollVariant([{}, {}], {}, seededRng(1), false)).toEqual([true, true]);
  });

  it('группа: ровно заданное число точек, одинаково для одного сида', () => {
    const spawns = [{ pool: 'yard' }, { pool: 'yard' }, { pool: 'yard' }, {}];
    for (let seed = 0; seed < 20; seed++) {
      const v = rollVariant(spawns, { yard: 2 }, seededRng(seed), false);
      expect(v.slice(0, 3).filter(Boolean)).toHaveLength(2);
      expect(v[3]).toBe(true);
      expect(rollVariant(spawns, { yard: 2 }, seededRng(seed), false)).toEqual(v);
    }
  });

  it('разные сиды дают разные наборы', () => {
    const spawns = [{ pool: 'p' }, { pool: 'p' }, { pool: 'p' }, { pool: 'p' }];
    const seen = new Set<string>();
    for (let seed = 0; seed < 30; seed++) {
      seen.add(JSON.stringify(rollVariant(spawns, { p: 1 }, seededRng(seed), false)));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('шанс и ночь', () => {
    const always = () => 0.5;
    expect(rollVariant([{ chance: 0.6 }, { chance: 0.4 }], {}, always, false)).toEqual([
      true,
      false,
    ]);
    expect(rollVariant([{ night: true }], {}, always, false)).toEqual([false]);
    expect(rollVariant([{ night: true }], {}, always, true)).toEqual([true]);
  });
});
