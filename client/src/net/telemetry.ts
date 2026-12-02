import type { ClientEventType } from '@ex-souls/shared/telemetry/events.ts';
import { OFFLINE } from '../time/clock.ts';
import { api } from './api.ts';

/**
 * События телеметрии от клиента (T-606): копятся и уходят пачкой раз в FLUSH_MS и при уходе
 * со страницы. Потеря пачки — не беда: это статистика, не сейв.
 */
const FLUSH_MS = 30_000;
const MAX_BATCH = 50;

const queue: { type: ClientEventType; data: Record<string, unknown> }[] = [];
let timer: number | null = null;

export function track(type: ClientEventType, data: Record<string, unknown> = {}): void {
  if (OFFLINE) return;
  queue.push({ type, data });
  if (queue.length >= MAX_BATCH) flushTelemetry();
  else if (timer === null) timer = window.setTimeout(() => flushTelemetry(), FLUSH_MS);
}

export function flushTelemetry(keepalive = false): void {
  if (timer !== null) {
    window.clearTimeout(timer);
    timer = null;
  }
  while (queue.length > 0) {
    const events = queue.splice(0, MAX_BATCH);
    void api('POST', '/events', { events }, keepalive).catch(() => {});
  }
}
