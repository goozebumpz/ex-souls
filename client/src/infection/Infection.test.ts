import { describe, expect, it } from 'vitest';
import { Infection, ratePerSecForMinutes } from './Infection.ts';

const MIN = 60_000;

describe('Infection', () => {
  it('на сложности 1 заполняется примерно за 12 минут', () => {
    const inf = new Infection();
    const rate = ratePerSecForMinutes(12);
    for (let t = 0; t < 11 * MIN; t += 100) inf.tick(100, rate);
    expect(inf.current).toBeLessThan(100);
    for (let t = 0; t < 1 * MIN; t += 100) inf.tick(100, rate);
    expect(inf.current).toBeCloseTo(100, 0);
  });

  it('множитель (ночь ×1.5) ускоряет рост', () => {
    const day = new Infection();
    const night = new Infection();
    const rate = ratePerSecForMinutes(12);
    day.tick(60_000, rate);
    night.tick(60_000, rate, 1.5);
    expect(night.current).toBeCloseTo(day.current * 1.5);
  });

  it('эффекты порогов по PRD §5.1', () => {
    const inf = new Infection();
    expect([inf.staminaRegenMultiplier, inf.maxHpMultiplier, inf.damagePerSec]).toEqual([1, 1, 0]);
    inf.add(25);
    expect(inf.staminaRegenMultiplier).toBe(0.9);
    inf.add(25);
    expect(inf.maxHpMultiplier).toBe(0.75);
    inf.add(25);
    expect(inf.staminaRegenMultiplier).toBe(0.5);
    expect(inf.distortion).toBe(0);
    inf.add(25);
    expect(inf.damagePerSec).toBe(1);
    expect(inf.distortion).toBe(1);
  });

  it('сообщает о пересечении порога только один раз и только вверх', () => {
    const inf = new Infection();
    expect(inf.add(10)).toBeNull();
    expect(inf.add(20)).toContain('выносливости');
    expect(inf.add(5)).toBeNull();
    inf.reduce(20);
    expect(inf.add(10)).toContain('выносливости');
  });

  it('держится в пределах 0…100', () => {
    const inf = new Infection();
    inf.add(150);
    expect(inf.current).toBe(100);
    inf.reduce(500);
    expect(inf.current).toBe(0);
  });
});

describe('Health и штраф к максимуму', async () => {
  const { Health } = await import('../combat/Health.ts');

  it('максимум −25% срезает текущее здоровье, снятие штрафа его не возвращает', () => {
    const h = new Health(100);
    h.setMaxMultiplier(0.75);
    expect(h.max).toBe(75);
    expect(h.current).toBe(75);
    h.setMaxMultiplier(1);
    expect(h.max).toBe(100);
    expect(h.current).toBe(75);
    h.heal(100);
    expect(h.current).toBe(100);
  });
});
