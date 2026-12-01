import { describe, expect, it } from 'vitest';
import { FoodBuff } from './FoodBuff.ts';

describe('FoodBuff', () => {
  it('без бафа множители — 1', () => {
    const b = new FoodBuff();
    expect(b.active(0)).toBeNull();
    expect(b.infectionMultiplier(0)).toBe(1);
    expect(b.staminaMultiplier(0)).toBe(1);
  });

  it('действует заданное время, потом кончается', () => {
    const b = new FoodBuff();
    b.apply('sated', 1000, 0);
    expect(b.active(400)).toEqual({ kind: 'sated', msLeft: 600 });
    expect(b.infectionMultiplier(400)).toBe(0.75);
    expect(b.staminaMultiplier(400)).toBe(1);
    expect(b.active(1000)).toBeNull();
    expect(b.infectionMultiplier(1000)).toBe(1);
  });

  it('новый баф заменяет прежний', () => {
    const b = new FoodBuff();
    b.apply('sated', 10_000, 0);
    b.apply('vigor', 1000, 100);
    expect(b.active(200)).toEqual({ kind: 'vigor', msLeft: 900 });
    expect(b.infectionMultiplier(200)).toBe(1);
    expect(b.staminaMultiplier(200)).toBe(1.3);
  });

  it('переживает сохранение; истёкший и битый не сохраняются', () => {
    const b = new FoodBuff();
    b.apply('vigor', 1000, 0);
    expect(new FoodBuff(b.toSave(500)).active(500)).toEqual({ kind: 'vigor', msLeft: 500 });
    expect(b.toSave(1000)).toBeNull();
    expect(new FoodBuff({ kind: 'jam', until: 9e15 }).active(0)).toBeNull();
    expect(new FoodBuff('мусор').active(0)).toBeNull();
  });
});
