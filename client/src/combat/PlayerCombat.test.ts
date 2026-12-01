import { describe, expect, it } from 'vitest';
import { COMBAT } from './config.ts';
import { type CombatInput, PlayerCombat } from './PlayerCombat.ts';

const RIGHT = { x: 1, y: 0 };
const base: CombatInput = {
  attackDown: false,
  rollPressed: false,
  blockDown: false,
  aim: RIGHT,
  rollDir: RIGHT,
};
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

describe('стамина', () => {
  it('удары и перекат тратят стамину по PRD', () => {
    const c = new PlayerCombat();
    tap(c);
    expect(c.stamina.current).toBe(100 - COMBAT.cost.light);
    run(c, 1000);
    const before = c.stamina.current;
    c.update(STEP, { ...base, rollPressed: true });
    expect(c.stamina.current).toBeCloseTo(before - COMBAT.cost.roll);
  });

  it('без стамины перекат не выполняется', () => {
    const c = new PlayerCombat();
    c.stamina.exhaust();
    c.update(STEP, { ...base, rollPressed: true });
    expect(c.state.kind).toBe('idle');
  });

  it('можно действовать, пока стамина > 0, даже если её меньше стоимости', () => {
    const c = new PlayerCombat();
    c.stamina.current = 5;
    c.update(STEP, { ...base, rollPressed: true });
    expect(c.state.kind).toBe('roll');
    expect(c.stamina.current).toBe(0);
  });
});

describe('блок и парирование', () => {
  const FROM_RIGHT = { x: 1, y: 0 };
  const FROM_LEFT = { x: -1, y: 0 };

  function startBlock(c: PlayerCombat): void {
    c.update(STEP, { ...base, blockDown: true });
  }

  it('удар в первые 150 мс блока парируется без траты стамины и урона', () => {
    const c = new PlayerCombat();
    startBlock(c);
    run(c, 100, { blockDown: true });
    expect(c.receiveHit(12, FROM_RIGHT)).toBe('parried');
    expect(c.stamina.current).toBe(100);
    expect(c.health.current).toBe(COMBAT.player.hp);
  });

  it('после окна парирования удар принимается на блок за 20 стамины', () => {
    const c = new PlayerCombat();
    startBlock(c);
    run(c, 300, { blockDown: true });
    expect(c.receiveHit(12, FROM_RIGHT)).toBe('blocked');
    expect(c.stamina.current).toBe(100 - COMBAT.cost.blockPerHit);
    expect(c.health.current).toBe(COMBAT.player.hp);
  });

  it('удар со спины проходит сквозь блок', () => {
    const c = new PlayerCombat();
    startBlock(c);
    run(c, 300, { blockDown: true });
    expect(c.receiveHit(12, FROM_LEFT)).toBe('hit');
    expect(c.health.current).toBe(COMBAT.player.hp - 12);
  });

  it('нехватка стамины пробивает блок: полный урон и долгое оглушение', () => {
    const c = new PlayerCombat();
    startBlock(c);
    run(c, 300, { blockDown: true });
    c.stamina.current = 10;
    expect(c.receiveHit(12, FROM_RIGHT)).toBe('guardBroken');
    expect(c.stamina.current).toBe(0);
    expect(c.health.current).toBe(COMBAT.player.hp - 12);
    expect(c.state).toMatchObject({ kind: 'stagger', remainingMs: COMBAT.stagger.guardBreakMs });
  });

  it('спам блоком не даёт парирования', () => {
    const c = new PlayerCombat();
    startBlock(c);
    run(c, 50, { blockDown: true });
    run(c, 100); // отпустил
    startBlock(c);
    expect(c.receiveHit(12, FROM_RIGHT)).toBe('blocked');
  });

  it('в i-frames переката удар не проходит', () => {
    const c = new PlayerCombat();
    c.update(STEP, { ...base, rollPressed: true });
    expect(c.receiveHit(12, FROM_RIGHT)).toBe('evaded');
    expect(c.health.current).toBe(COMBAT.player.hp);
  });

  it('пропущенный удар прерывает замах', () => {
    const c = new PlayerCombat();
    tap(c);
    expect(c.receiveHit(12, FROM_RIGHT)).toBe('hit');
    expect(c.state.kind).toBe('stagger');
    run(c, COMBAT.stagger.hitMs);
    expect(c.state.kind).toBe('idle');
  });
});

describe('экипировка и предметы', () => {
  it('урон ударов берётся из оружия', () => {
    const c = new PlayerCombat();
    c.weaponDamage = 14;
    tap(c);
    run(c, COMBAT.light.windupMs);
    expect(c.activeSwing?.damage).toBe(14);
  });

  it('броня снижает пропущенный урон', () => {
    const c = new PlayerCombat();
    c.armorReduction = 0.1;
    c.receiveHit(20, { x: 1, y: 0 });
    expect(c.health.current).toBeCloseTo(COMBAT.player.hp - 18);
  });

  it('использование предмета завершается эффектом и замедляет ходьбу', () => {
    const c = new PlayerCombat();
    let done = 0;
    expect(c.startUse(700, () => done++)).toBe(true);
    expect(c.moveMultiplier).toBeLessThan(1);
    run(c, 690);
    expect(done).toBe(0);
    run(c, 20);
    expect(done).toBe(1);
    expect(c.state.kind).toBe('idle');
  });

  it('удар по игроку прерывает использование — эффекта нет', () => {
    const c = new PlayerCombat();
    let done = 0;
    c.startUse(700, () => done++);
    run(c, 300);
    c.receiveHit(10, { x: 1, y: 0 });
    run(c, 1000);
    expect(done).toBe(0);
  });

  it('во время удара предмет не используется', () => {
    const c = new PlayerCombat();
    tap(c);
    expect(c.startUse(700, () => {})).toBe(false);
  });
});

describe('оберег (руна, T-402)', () => {
  const FROM = { x: -1, y: 0 };

  it('поглощает удар целиком: ни урона, ни оглушения', () => {
    const c = new PlayerCombat();
    c.applyWard(30, 5000);
    expect(c.receiveHit(12, FROM)).toBe('warded');
    expect(c.health.current).toBe(COMBAT.player.hp);
    expect(c.state.kind).toBe('idle');
    expect(c.ward?.amount).toBe(18);
  });

  it('пробитый оберег пропускает остаток и исчезает; броня считается до оберега', () => {
    const c = new PlayerCombat();
    c.armorReduction = 0.5;
    c.applyWard(5, 5000);
    expect(c.receiveHit(20, FROM)).toBe('hit');
    expect(c.health.current).toBe(COMBAT.player.hp - 5);
    expect(c.ward).toBeNull();
  });

  it('истекает по времени', () => {
    const c = new PlayerCombat();
    c.applyWard(30, 100);
    run(c, 100);
    expect(c.ward).toBeNull();
    expect(c.receiveHit(12, FROM)).toBe('hit');
  });
});
