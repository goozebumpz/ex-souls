import { seededRng } from '@ex-souls/shared/locations/variant.ts';
import { MOB_TYPES } from '@ex-souls/shared/mobs/types.ts';
import { describe, expect, it } from 'vitest';
import { chosenMob, ENCOUNTERS, planEncounters } from './encounters.ts';

const mobs = [
  { included: true, elite: false },
  { included: false, elite: false },
  { included: true, elite: true },
];
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length] as number;
};

describe('Редкие встречи', () => {
  it('избранный — только обычный моб из варианта', () => {
    // Выпало (0) — единственный кандидат: моб 0 (второй не в варианте, третий — элита).
    expect(planEncounters(mobs, 0, seq(0, 0.99, 1, 0), false).chosen).toBe(0);
    expect(planEncounters(mobs, 0, seq(0.99), false).chosen).toBeNull();
  });

  it('ночью избранные чаще', () => {
    const r = ENCOUNTERS.chosenChance * 1.2;
    expect(planEncounters(mobs, 0, seq(r, 0, 1, 0), false).chosen).toBeNull();
    expect(planEncounters(mobs, 0, seq(r, 0, 1, 0), true).chosen).toBe(0);
  });

  it('меняла: шанс и точка; нет точек — нет встречи', () => {
    expect(planEncounters(mobs, 3, seq(1, 0, 0, 0.7), false).wanderer).toBe(2);
    expect(planEncounters(mobs, 3, seq(1, 0, 0.9, 0), false).wanderer).toBeNull();
    expect(planEncounters(mobs, 0, seq(0), false).wanderer).toBeNull();
  });

  it('один сид — один расклад', () => {
    const a = planEncounters(mobs, 3, seededRng(7), true);
    expect(planEncounters(mobs, 3, seededRng(7), true)).toEqual(a);
  });

  it('избранный сильнее и элитный', () => {
    const c = chosenMob(MOB_TYPES.husk);
    expect(c.hp).toBe(MOB_TYPES.husk.hp * 2);
    expect(c.elite).toBe(true);
    expect(c.loot).toBe('chosen');
    expect(c.name).toContain('Избранный');
  });
});
