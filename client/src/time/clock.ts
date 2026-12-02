import { DEBUG } from '../config.ts';
import { bestSample, type ClockSample, GameClock } from './gameClock.ts';

export type { Clock } from './gameClock.ts';

/**
 * Источник времени для энергии, грядок, окон локаций, суточных событий (T-602): серверное время.
 * Синхронизация — до старта игры (main.ts) и раз в RESYNC_MS.
 */
export const clock = new GameClock();

/** Разработка без сервера: `?offline` — часы браузера (не для игры: им нельзя доверять). */
export const OFFLINE = new URLSearchParams(window.location.search).has('offline');

const SAMPLES = 3;
const RESYNC_MS = 5 * 60_000;
const TIMEOUT_MS = 4000;

async function sample(): Promise<ClockSample> {
  const sentPerf = performance.now();
  const res = await fetch('/api/time', {
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const receivedPerf = performance.now();
  if (!res.ok) throw new Error(`time: HTTP ${res.status}`);
  const body = (await res.json()) as { now?: unknown };
  if (typeof body.now !== 'number') throw new Error('time: bad response');
  return { serverMs: body.now, sentPerf, receivedPerf };
}

/** Несколько замеров, берём самый быстрый. false — сервер недоступен. */
export async function syncClock(): Promise<boolean> {
  const samples: ClockSample[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    try {
      samples.push(await sample());
    } catch {
      // Один неудачный замер — не беда; нет ни одного — нет связи.
    }
  }
  const best = bestSample(samples);
  if (!best) return false;
  clock.sync(best);
  return true;
}

/** Периодическая пересинхронизация: неудача оставляет прежнюю привязку (время идёт дальше). */
export function startClockResync(): void {
  if (OFFLINE) return;
  window.setInterval(() => void syncClock(), RESYNC_MS);
}

if (DEBUG) Object.assign(window, { clock });
