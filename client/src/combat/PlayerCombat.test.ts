import { describe, expect, it } from 'vitest';
import { COMBAT } from './config.ts';
import { type CombatInput, PlayerCombat } from './PlayerCombat.ts';

const RIGHT = { x: 1, y: 0 };
const base: CombatInput = { attackDown: false, rollPressed: false, aim: RIGHT, rollDir: RIGHT };
const STEP = 10;

/** Гоняет машину шагами по 10 мс с одним и тем же вводом. */
function run(c: PlayerCombat, ms: number, input: Partial<CombatInput> = {}): void {
  for (let t = 0; t < ms; t += STEP) c.update(STEP, { ...base, ...input });
}

function tap(c: PlayerCombat): void {
  run(c, 50, { attackDown: true });
  run(c, STEP);
}

/** Время до начала восстановления лёгкого удара. */
const LIGHT_TO_RECOVERY = COMBAT.light.windupMs + COMBAT.light.activeMs;

describe('лёгкая атака', () => {
  it('короткое нажатие даёт лёгкий удар с базовым уроном', () => {
    const c = new PlayerCombat();
    tap(c);
    run(c, COMBAT.light.windupMs);
    expect(c.activeSwing?.kind).toBe('light');
    expect(c.activeSwing?.damage).toBe(COMBAT.light.damage);
    expect(c.activeSwing?.dir).toEqual(RIGHT);
  });

  it('хитбокс активен только в фазе active', () => {
    const c = new PlayerCombat();
    tap(c);
    expect(c.activeSwing).toBeNull(); // замах
    run(c, COMBAT.light.windupMs);
    expect(c.activeSwing).not.toBeNull();
    run(c, COMBAT.light.activeMs);
    expect(c.activeSwing).toBeNull(); // восстановление
  });

  it('три нажатия подряд — комбо из трёх ударов, третий сильнее', () => {
    const c = new PlayerCombat();
    const steps: number[] = [];
    const damages: number[] = [];
    let lastId = 0;
    const watch = (ms: number, input: Partial<CombatInput> = {}) => {
      for (let t = 0; t < ms; t += STEP) {
        c.update(STEP, { ...base, ...input });
        const swing = c.activeSwing;
        if (swing && swing.id !== lastId) {
          lastId = swing.id;
          steps.push(swing.comboStep);
          damages.push(swing.damage);
        }
      }
    };
    for (let i = 0; i < 3; i++) {
      watch(30, { attackDown: true });
      watch(LIGHT_TO_RECOVERY + 20);
    }
    watch(500);
    expect(steps).toEqual([1, 2, 3]);
    expect(damages[2]).toBeCloseTo(COMBAT.light.damage * 1.4);
  });

  it('пауза дольше восстановления сбрасывает комбо', () => {
    const c = new PlayerCombat();
    tap(c);
    run(c, 1000);
    expect(c.state.kind).toBe('idle');
    tap(c);
    run(c, COMBAT.light.windupMs);
    expect(c.activeSwing?.comboStep).toBe(1);
  });
});

describe('тяжёлая атака', () => {
  it('удержание на весь заряд даёт тяжёлый удар ×2.2', () => {
    const c = new PlayerCombat();
    run(c, COMBAT.heavy.chargeMs + STEP, { attackDown: true });
    expect(c.activeSwing?.kind).toBe('heavy');
    expect(c.activeSwing?.damage).toBeCloseTo(COMBAT.light.damage * 2.2);
  });

  it('во время заряда показывается прогресс и замедляется ходьба', () => {
    const c = new PlayerCombat();
    run(c, 300, { attackDown: true });
    expect(c.state.kind).toBe('charging');
    expect(c.chargeProgress).toBeCloseTo(0.5, 1);
    expect(c.moveMultiplier).toBeLessThan(1);
  });

  it('отпускание до конца заряда отменяет удар', () => {
    const c = new PlayerCombat();
    run(c, 400, { attackDown: true });
    run(c, 200);
    expect(c.state.kind).toBe('idle');
  });
});

describe('перекат', () => {
  it('неуязвимость только первые 250 мс, затем восстановление', () => {
    const c = new PlayerCombat();
    c.update(STEP, { ...base, rollPressed: true });
    expect(c.invulnerable).toBe(true);
    run(c, COMBAT.roll.iframesMs);
    expect(c.invulnerable).toBe(false);
    expect(c.state.kind).toBe('roll');
    run(c, COMBAT.roll.durationMs - COMBAT.roll.iframesMs);
    expect(c.state.kind).toBe('rollRecovery');
    run(c, COMBAT.roll.recoveryMs);
    expect(c.state.kind).toBe('idle');
  });

  it('катится в заданном направлении', () => {
    const c = new PlayerCombat();
    c.update(STEP, { ...base, rollPressed: true, rollDir: { x: 0, y: -1 } });
    expect(c.rollVelocity).toEqual({ x: 0, y: -COMBAT.roll.speed });
  });

  it('замах не отменяется перекатом, но перекат выполняется после удара (буфер)', () => {
    const c = new PlayerCombat();
    tap(c);
    c.update(STEP, { ...base, rollPressed: true });
    expect(c.state.kind).toBe('attack');
    run(c, LIGHT_TO_RECOVERY);
    expect(c.state.kind).toBe('roll');
  });

  it('восстановление после удара отменяется перекатом сразу', () => {
    const c = new PlayerCombat();
    tap(c);
    run(c, LIGHT_TO_RECOVERY);
    expect(c.state).toMatchObject({ kind: 'attack', phase: 'recovery' });
    c.update(STEP, { ...base, rollPressed: true });
    expect(c.state.kind).toBe('roll');
  });

  it('в восстановлении после переката действия не выполняются', () => {
    const c = new PlayerCombat();
    c.update(STEP, { ...base, rollPressed: true });
    run(c, COMBAT.roll.durationMs);
    expect(c.state.kind).toBe('rollRecovery');
    c.update(STEP, { ...base, rollPressed: true });
    expect(c.state.kind).toBe('rollRecovery');
  });
});
