import { describe, expect, it } from 'vitest';
import { bestSample, GameClock } from './gameClock.ts';

const SERVER = Date.UTC(2026, 11, 2, 12);

describe('GameClock', () => {
  it('без синхронизации — часы браузера (режим разработки)', () => {
    const c = new GameClock(
      () => 0,
      () => 1234,
    );
    expect(c.synced).toBe(false);
    expect(c.now()).toBe(1234);
  });

  it('после синхронизации: сервер + половина RTT + прошедшее по монотонным часам', () => {
    let perf = 1000;
    const c = new GameClock(
      () => perf,
      () => 0,
    );
    c.sync({ serverMs: SERVER, sentPerf: 900, receivedPerf: 1000 });
    expect(c.now()).toBe(SERVER + 50);
    perf += 60_000;
    expect(c.now()).toBe(SERVER + 50 + 60_000);
  });

  it('перевод системных часов после синхронизации ни на что не влияет', () => {
    let wall = SERVER;
    const c = new GameClock(
      () => 0,
      () => wall,
    );
    c.sync({ serverMs: SERVER, sentPerf: 0, receivedPerf: 0 });
    wall += 24 * 60 * 60_000;
    expect(c.now()).toBe(SERVER);
  });

  it('отладочный сдвиг работает поверх серверного времени', () => {
    const c = new GameClock(() => 0);
    c.sync({ serverMs: SERVER, sentPerf: 0, receivedPerf: 0 });
    c.offsetMs = 5000;
    expect(c.now()).toBe(SERVER + 5000);
  });

  it('из замеров берётся самый быстрый', () => {
    const slow = { serverMs: 1, sentPerf: 0, receivedPerf: 300 };
    const fast = { serverMs: 2, sentPerf: 0, receivedPerf: 40 };
    const broken = { serverMs: 3, sentPerf: 10, receivedPerf: 5 };
    expect(bestSample([slow, fast, broken])).toBe(fast);
    expect(bestSample([])).toBeNull();
  });
});
