import { describe, expect, it } from 'vitest';
import { DAY_NIGHT, dayPhase, nightFactor, nightScale } from './dayNight.ts';

const { epochMs: E, dayMs: D, nightMs: N, transitionMs: T } = DAY_NIGHT;
const C = D + N;

describe('День и ночь', () => {
  it('30 мин день, 20 мин ночь, цикл повторяется', () => {
    expect(dayPhase(E)).toEqual({ night: false, msToChange: D });
    expect(dayPhase(E + D)).toEqual({ night: true, msToChange: N });
    expect(dayPhase(E + C + 1000)).toEqual({ night: false, msToChange: D - 1000 });
    expect(dayPhase(E - 1000)).toEqual({ night: true, msToChange: 1000 });
  });

  it('ночь наступает и уходит плавно', () => {
    expect(nightFactor(E + D / 2)).toBe(0);
    expect(nightFactor(E + D - T)).toBe(0);
    expect(nightFactor(E + D)).toBe(0.5);
    expect(nightFactor(E + D + T / 4)).toBe(0.75);
    expect(nightFactor(E + D + N / 2)).toBe(1);
    expect(nightFactor(E + C)).toBe(0.5);
    expect(nightFactor(E + C + T)).toBe(0);
    expect(nightFactor(E + C - T / 4)).toBe(0.75);
  });

  it('множитель эффекта по фактору ночи', () => {
    expect(nightScale(1.5, 0)).toBe(1);
    expect(nightScale(1.5, 1)).toBe(1.5);
    expect(nightScale(1.5, 0.5)).toBe(1.25);
  });
});
