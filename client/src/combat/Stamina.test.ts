import { describe, expect, it } from 'vitest';
import { COMBAT } from './config.ts';
import { Stamina } from './Stamina.ts';

describe('Stamina', () => {
  it('после траты регенерация ждёт 800 мс', () => {
    const s = new Stamina();
    s.trySpend(50);
    s.update(COMBAT.stamina.regenPauseMs - 1);
    expect(s.current).toBe(50);
    s.update(1 + 1000);
    expect(s.current).toBeCloseTo(50 + COMBAT.stamina.regenPerSec);
  });

  it('не превышает максимум', () => {
    const s = new Stamina();
    s.trySpend(10);
    s.update(10_000);
    expect(s.current).toBe(s.max);
  });

  it('множитель регенерации (например, заражение) замедляет восстановление', () => {
    const s = new Stamina();
    s.trySpend(60);
    s.update(COMBAT.stamina.regenPauseMs);
    s.update(1000, 0.5);
    expect(s.current).toBeCloseTo(40 + COMBAT.stamina.regenPerSec * 0.5);
  });

  it('бег тратит 8 в секунду и блокирует регенерацию', () => {
    const s = new Stamina();
    for (let i = 0; i < 100; i++) {
      s.drain(COMBAT.cost.runPerSec, 10);
      s.update(10);
    }
    expect(s.current).toBeCloseTo(100 - COMBAT.cost.runPerSec);
  });

  it('при нуле действие не выполняется', () => {
    const s = new Stamina();
    s.exhaust();
    expect(s.trySpend(1)).toBe(false);
  });
});
