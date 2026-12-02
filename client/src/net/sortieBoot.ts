import type { SortieSummary } from '@ex-souls/shared/telemetry/events.ts';
import { api } from './api.ts';

/**
 * Конец вылазки, который ещё не дошёл до сервера (T-605). Записывается до отправки: если сеть
 * моргнула или вкладку закрыли, при следующем старте он уйдёт первым — и вылазка не будет
 * засчитана брошенной (= смертью) по вине связи.
 */
const PENDING_KEY = 'ex-souls.pendingEnd';

export interface PendingEnd {
  sortieId: string;
  outcome: 'exit' | 'death';
  /** Итог вылазки для телеметрии (T-606). */
  summary?: SortieSummary;
}

export function savePendingEnd(end: PendingEnd | null): void {
  try {
    if (end) window.localStorage.setItem(PENDING_KEY, JSON.stringify(end));
    else window.localStorage.removeItem(PENDING_KEY);
  } catch {
    // Нет хранилища — повторить при старте не выйдет, но отправка всё равно идёт.
  }
}

function loadPendingEnd(): PendingEnd | null {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<PendingEnd>) : null;
    return v && typeof v.sortieId === 'string' && (v.outcome === 'exit' || v.outcome === 'death')
      ? { sortieId: v.sortieId, outcome: v.outcome, summary: v.summary }
      : null;
  } catch {
    return null;
  }
}

/** Отправить конец вылазки. true — сервер его принял (или вылазка уже закрыта/неизвестна). */
export async function sendEnd(end: PendingEnd, keepalive = false): Promise<boolean> {
  try {
    const res = await api('POST', '/sortie/end', end, keepalive);
    // 404 — вылазка уже закрыта или чужая; 401 — токен не узнан (новый гость) — повторять нечего.
    const done = res.status === 200 || res.status === 404 || res.status === 401;
    if (done) savePendingEnd(null);
    return done;
  } catch {
    return false;
  }
}

/** Сообщение для дома после старта: вылазка была брошена. */
let notice: string | null = null;

export function takeBootNotice(): string | null {
  const n = notice;
  notice = null;
  return n;
}

/**
 * Старт клиента: сначала недошедший конец вылазки, потом разбор брошенной (сервер превращает её
 * в смерть и меняет сейв). Исключение — нет связи (вызывающий повторит).
 */
export async function resolveSortiesOnBoot(placeName: (id: string) => string): Promise<void> {
  const pending = loadPendingEnd();
  if (pending && !(await sendEnd(pending))) throw new Error('sortie end: unreachable');
  const res = await api('POST', '/sortie/resolve');
  // Токен не узнан — вылазок у нового гостя нет; аккаунт создаст следующий шаг старта.
  if (res.status === 401) return;
  if (res.status !== 200) throw new Error(`sortie resolve: HTTP ${res.status}`);
  const abandoned = (res.data as { abandoned?: { locationId?: unknown } | null } | null)?.abandoned;
  if (abandoned && typeof abandoned.locationId === 'string') {
    notice = `Вылазка прервалась — Тлен забрал тебя. Вещи остались у входа: ${placeName(abandoned.locationId)}.`;
  }
}
