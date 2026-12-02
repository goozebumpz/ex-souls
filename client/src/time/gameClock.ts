/**
 * Часы игры (PRD §12.2: «реальное время — единственный источник истины, клиент не доверяет
 * локальным часам»). После синхронизации время идёт от серверного замера по монотонному
 * `performance.now()` — перевод системных часов на него не влияет. Без синхронизации — часы
 * браузера (только для разработки, `?offline`).
 */
export interface Clock {
  now(): number;
}

/** Один замер: что ответил сервер и когда (по монотонным часам) ушёл запрос и пришёл ответ. */
export interface ClockSample {
  serverMs: number;
  sentPerf: number;
  receivedPerf: number;
}

/** Время запроса туда-обратно. */
export function rtt(s: ClockSample): number {
  return s.receivedPerf - s.sentPerf;
}

/** Лучший замер — с самым коротким RTT: у него меньше всего ошибка оценки. */
export function bestSample(samples: readonly ClockSample[]): ClockSample | null {
  let best: ClockSample | null = null;
  for (const s of samples) if (rtt(s) >= 0 && (!best || rtt(s) < rtt(best))) best = s;
  return best;
}

export class GameClock implements Clock {
  /** Сдвиг для отладки (`?debug`: window.clock.offsetMs += 5 * 60_000). */
  offsetMs = 0;
  private anchor: { serverMs: number; perf: number } | null = null;
  private readonly perf: () => number;
  private readonly wall: () => number;

  constructor(perf: () => number = () => performance.now(), wall: () => number = () => Date.now()) {
    this.perf = perf;
    this.wall = wall;
  }

  get synced(): boolean {
    return this.anchor !== null;
  }

  /** Принять замер: сервер ответил примерно на середине пути запроса. */
  sync(sample: ClockSample): void {
    this.anchor = {
      serverMs: sample.serverMs + rtt(sample) / 2,
      perf: sample.receivedPerf,
    };
  }

  now(): number {
    const base = this.anchor
      ? this.anchor.serverMs + (this.perf() - this.anchor.perf)
      : this.wall();
    return Math.round(base + this.offsetMs);
  }
}
