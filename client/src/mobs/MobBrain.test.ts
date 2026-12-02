import { MOB_TYPES } from '@ex-souls/shared/mobs/types.ts';
import { describe, expect, it } from 'vitest';
import type { Vector } from '../entities/movement.ts';
import { MobBrain, type MobIntent } from './MobBrain.ts';

const cfg = MOB_TYPES.husk;
const range = cfg.attack.range;
const HOME = { x: 0, y: 0 };
const STEP = 10;

/** Мир без стен: моб двигается по своему намерению. */
class Sim {
  brain = new MobBrain(cfg, HOME, () => 0.5);
  self: Vector = { ...HOME };
  target: Vector | null = null;
  canSee = true;
  strikes: Vector[] = [];

  run(ms: number): MobIntent | null {
    let last: MobIntent | null = null;
    for (let t = 0; t < ms; t += STEP) {
      last = this.brain.update(STEP, { self: this.self, target: this.target, canSee: this.canSee });
      this.self = {
        x: this.self.x + (last.move.x * last.speed * STEP) / 1000,
        y: this.self.y + (last.move.y * last.speed * STEP) / 1000,
      };
      if (last.strike) this.strikes.push(last.strike.dir);
    }
    return last;
  }

  get kind() {
    return this.brain.state.kind;
  }
}

describe('MobBrain: обнаружение', () => {
  it('без цели патрулирует вокруг своей точки', () => {
    const sim = new Sim();
    sim.run(5000);
    expect(sim.kind).toBe('patrol');
    expect(Math.hypot(sim.self.x, sim.self.y)).toBeLessThanOrEqual(cfg.patrolRadius + 1);
  });

  it('замечает цель в радиусе агро: сначала «!», потом погоня', () => {
    const sim = new Sim();
    sim.target = { x: cfg.aggroRadius - 10, y: 0 };
    sim.run(STEP);
    expect(sim.kind).toBe('alert');
    sim.run(cfg.alertMs);
    expect(sim.kind).toBe('chase');
  });

  it('не видит цель за пределами радиуса', () => {
    const sim = new Sim();
    sim.target = { x: cfg.aggroRadius + 20, y: 0 };
    sim.run(500);
    expect(sim.kind).toBe('patrol');
  });

  it('не видит цель за стеной', () => {
    const sim = new Sim();
    sim.target = { x: 30, y: 0 };
    sim.canSee = false;
    sim.run(500);
    expect(sim.kind).toBe('patrol');
  });

  it('ночной множитель увеличивает радиус обнаружения', () => {
    const brain = new MobBrain(cfg, HOME, () => 0.5);
    brain.update(STEP, {
      self: HOME,
      target: { x: cfg.aggroRadius * 1.3, y: 0 },
      canSee: true,
      detectionMultiplier: 1.5,
    });
    expect(brain.state.kind).toBe('alert');
  });

  it('удар по мобу сразу включает погоню, даже со спины', () => {
    const sim = new Sim();
    sim.brain.provoke();
    expect(sim.kind).toBe('chase');
  });
});

describe('MobBrain: бой', () => {
  function engaged(): Sim {
    const sim = new Sim();
    sim.target = { x: 60, y: 0 };
    sim.run(cfg.alertMs + STEP * 2);
    return sim;
  }

  it('догоняет цель и начинает замах на дистанции атаки', () => {
    const sim = engaged();
    sim.run(2000);
    expect(['windup', 'recover']).toContain(sim.kind);
    expect(
      sim.target && Math.hypot(sim.target.x - sim.self.x, sim.target.y - sim.self.y),
    ).toBeLessThanOrEqual(range);
  });

  it('бьёт ровно один раз по окончании анонса, в сторону цели', () => {
    const sim = new Sim();
    sim.target = { x: 15, y: 0 };
    sim.run(cfg.alertMs + STEP * 2);
    expect(sim.kind).toBe('windup');
    sim.run(cfg.windupMs - STEP * 2);
    expect(sim.strikes).toHaveLength(0);
    sim.run(STEP * 2);
    expect(sim.strikes).toEqual([{ x: 1, y: 0 }]);
    expect(sim.kind).toBe('recover');
  });

  it('направление удара фиксируется в начале замаха: можно уйти в сторону', () => {
    const sim = new Sim();
    sim.target = { x: 15, y: 0 };
    sim.run(cfg.alertMs + STEP * 2);
    sim.target = { x: 0, y: 15 };
    sim.run(cfg.windupMs);
    expect(sim.strikes[0]).toEqual({ x: 1, y: 0 });
  });

  it('оглушение сбивает замах', () => {
    const sim = new Sim();
    sim.target = { x: 15, y: 0 };
    sim.run(cfg.alertMs + STEP * 2);
    sim.brain.stun(cfg.stunMs);
    sim.run(cfg.windupMs);
    expect(sim.strikes).toHaveLength(0);
    expect(sim.kind).toBe('stunned');
    sim.run(cfg.stunMs);
    expect(sim.kind).not.toBe('stunned');
  });

  it('теряет цель без видимости и возвращается на пост, где снова патрулирует', () => {
    const sim = engaged();
    sim.run(300);
    sim.canSee = false;
    sim.run(cfg.loseTargetMs);
    expect(sim.kind).toBe('return');
    sim.run(5000);
    expect(sim.kind).toBe('patrol');
  });

  it('не уходит от поста дальше поводка', () => {
    const sim = engaged();
    // Цель убегает со скоростью выше погони.
    for (let i = 0; i < 400; i++) {
      if (sim.target) sim.target = { x: sim.target.x + 1.5, y: 0 };
      sim.run(STEP);
    }
    expect(Math.hypot(sim.self.x, sim.self.y)).toBeLessThanOrEqual(cfg.leashRadius + 5);
    expect(['return', 'patrol']).toContain(sim.kind);
  });

  it('по пути домой не отвлекается на игрока', () => {
    const sim = engaged();
    sim.canSee = false;
    sim.run(cfg.loseTargetMs + STEP);
    expect(sim.kind).toBe('return');
    sim.canSee = true;
    sim.run(100);
    expect(sim.kind).toBe('return');
  });
});

describe('MobBrain: навигация и память', () => {
  it('без видимости идёт к месту, где видел цель, а не к её текущей позиции', () => {
    const sim = new Sim();
    sim.target = { x: 60, y: 0 };
    sim.run(cfg.alertMs + STEP * 2);
    sim.canSee = false;
    sim.target = { x: 0, y: 70 }; // ушла за угол
    sim.run(1500);
    expect(sim.self.x).toBeGreaterThan(40);
    expect(Math.abs(sim.self.y)).toBeLessThan(5);
  });

  it('движение идёт через переданную навигацию', () => {
    const calls: Vector[] = [];
    const brain = new MobBrain(
      cfg,
      HOME,
      () => 0.5,
      (_from, to) => {
        calls.push(to);
        return { x: 0, y: -1 };
      },
    );
    brain.provoke();
    const intent = brain.update(STEP, { self: HOME, target: { x: 60, y: 0 }, canSee: true });
    expect(calls).toEqual([{ x: 60, y: 0 }]);
    expect(intent.move).toEqual({ x: 0, y: -1 });
  });

  it('упёршийся в стену патруль выбирает новую точку', () => {
    let pick = 0;
    const brain = new MobBrain(cfg, HOME, () => {
      pick++;
      return 0.9;
    });
    // Моб не двигается (стоит в стене), хотя хочет идти.
    for (let t = 0; t < cfg.patrolPauseMs + 1000; t += STEP) {
      brain.update(STEP, { self: HOME, target: null, canSee: false });
    }
    expect(pick).toBeGreaterThan(3);
  });
});

describe('MobBrain: виды атак', () => {
  it('гончая после анонса делает рывок вперёд и потом восстанавливается', () => {
    const hound = MOB_TYPES.hound;
    const brain = new MobBrain(hound, HOME, () => 0.5);
    let self = { ...HOME };
    const target = { x: 40, y: 0 };
    brain.provoke();
    const kinds: string[] = [];
    let afterLungeX: number | null = null;
    for (let t = 0; t < 2000; t += STEP) {
      const intent = brain.update(STEP, { self, target, canSee: true });
      self = { x: self.x + (intent.move.x * intent.speed * STEP) / 1000, y: self.y };
      if (kinds.at(-1) !== brain.state.kind) kinds.push(brain.state.kind);
      if (afterLungeX === null && kinds.includes('lunge') && brain.state.kind === 'recover') {
        afterLungeX = self.x;
      }
    }
    expect(kinds.slice(0, 3)).toEqual(['windup', 'lunge', 'recover']);
    // Рывок пронёс гончую вперёд примерно на свою дистанцию.
    expect(afterLungeX).toBeGreaterThan(hound.attack.distance * 0.8);
  });

  it('плевальщик на кулдауне отходит от слишком близкой цели и подходит к дальней', () => {
    const spitter = MOB_TYPES.spitter;
    const brain = new MobBrain(spitter, HOME, () => 0.5);
    brain.provoke();
    const near = { x: 20, y: 0 };
    // Выстрел и восстановление; кулдаун ещё идёт.
    for (let t = 0; t < spitter.windupMs + spitter.recoverMs + STEP * 2; t += STEP) {
      brain.update(STEP, { self: HOME, target: near, canSee: true });
    }
    expect(brain.state.kind).toBe('chase');
    const retreat = brain.update(STEP, { self: HOME, target: near, canSee: true });
    expect(retreat.move.x).toBeLessThan(-0.9);

    const far = { x: 300, y: 0 };
    const approach = brain.update(STEP, { self: HOME, target: far, canSee: true });
    expect(approach.move.x).toBeGreaterThan(0.9);
  });

  it('плевальщик стреляет с дистанции, а не подходит вплотную', () => {
    const spitter = MOB_TYPES.spitter;
    const brain = new MobBrain(spitter, HOME, () => 0.5);
    brain.provoke();
    const target = { x: spitter.attack.range - 10, y: 0 };
    let strikes = 0;
    for (let t = 0; t < spitter.windupMs + 100; t += STEP) {
      if (brain.update(STEP, { self: HOME, target, canSee: true }).strike) strikes++;
    }
    expect(strikes).toBe(1);
  });

  it('тревога от союзника поднимает патрульного и ведёт к месту', () => {
    const brain = new MobBrain(cfg, HOME, () => 0.5);
    brain.notify({ x: 100, y: 0 });
    expect(brain.state).toMatchObject({ kind: 'chase', lastSeen: { x: 100, y: 0 } });
    const intent = brain.update(STEP, { self: HOME, target: { x: 0, y: 300 }, canSee: false });
    expect(intent.move.x).toBeGreaterThan(0.9);
  });
});
