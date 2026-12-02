import { describe, expect, it } from 'vitest';
import { BossBrain } from './BossBrain.ts';
import { KEEPER } from './keeper.ts';

const self = { x: 0, y: 0 };
const at = (x: number) => ({ x, y: 0 });
const A = KEEPER.attacks;

describe('BossBrain', () => {
  it('спит, пока игрок не подошёл', () => {
    const b = new BossBrain(KEEPER, () => 0);
    b.update(16, { self, target: at(KEEPER.aggroRadius + 10), hpRatio: 1 });
    expect(b.engaged).toBe(false);
    b.update(16, { self, target: at(KEEPER.aggroRadius - 10), hpRatio: 1 });
    expect(b.engaged).toBe(true);
  });

  it('далеко — идёт к игроку; близко — замах и удар после windupMs', () => {
    const b = new BossBrain(KEEPER, () => 0);
    b.update(16, { self, target: at(100), hpRatio: 1 });
    const walk = b.update(16, { self, target: at(100), hpRatio: 1 });
    expect(walk.speed).toBe(KEEPER.phases[0]?.speed);
    expect(walk.move.x).toBeCloseTo(1);

    const close = at(30);
    b.update(16, { self, target: close, hpRatio: 1 });
    const t = b.telegraph;
    expect(t?.attack).toBe('sweep');
    const hit = b.update(A.sweep.windupMs, { self, target: close, hpRatio: 1 });
    expect(hit.strike?.attack).toBe('sweep');
    expect(b.state.kind).toBe('recover');
  });

  it('не повторяет атаку подряд, если есть другая', () => {
    const b = new BossBrain(KEEPER, () => 0);
    const close = at(30);
    b.update(16, { self, target: close, hpRatio: 1 });
    b.update(16, { self, target: close, hpRatio: 1 });
    expect(b.telegraph?.attack).toBe('sweep');
    b.update(A.sweep.windupMs, { self, target: close, hpRatio: 1 });
    b.update(A.sweep.recoverMs, { self, target: close, hpRatio: 1 });
    b.update(16, { self, target: close, hpRatio: 1 });
    expect(b.telegraph?.attack).toBe('slam');
  });

  it('фаза 2 на 66% HP: рёв, затем доступен рывок', () => {
    const b = new BossBrain(KEEPER, () => 0);
    b.update(16, { self, target: at(100), hpRatio: 1 });
    const roar = b.update(16, { self, target: at(100), hpRatio: 0.6 });
    expect(roar.phaseChanged).toBe(1);
    expect(b.state.kind).toBe('roar');
    b.update(KEEPER.roarMs, { self, target: at(100), hpRatio: 0.6 });
    b.update(16, { self, target: at(100), hpRatio: 0.6 });
    expect(b.telegraph?.attack).toBe('charge');
  });

  it('рывок проходит дистанцию и восстанавливается', () => {
    const b = new BossBrain(KEEPER, () => 0);
    b.phase = 1;
    b.state = { kind: 'approach' };
    b.update(16, { self, target: at(100), hpRatio: 0.6 });
    const start = b.update(A.charge.windupMs, { self, target: at(100), hpRatio: 0.6 });
    expect(start.strike?.attack).toBe('charge');
    const move = b.update(100, { self, target: at(100), hpRatio: 0.6 });
    expect(move.speed).toBe(A.charge.speed);
    b.update((A.charge.distance / A.charge.speed) * 1000, { self, target: at(100), hpRatio: 0.6 });
    expect(b.state.kind).toBe('recover');
  });

  it('парирование оглушает', () => {
    const b = new BossBrain(KEEPER);
    b.state = { kind: 'approach' };
    b.stun(KEEPER.parryStunMs);
    expect(b.update(16, { self, target: at(30), hpRatio: 1 }).strike).toBeUndefined();
    expect(b.state.kind).toBe('stunned');
  });
});
