import { DAILY_HARVESTS, DAY_RESET_HOUR_UTC } from './config.ts';

const DAY_MS = 24 * 60 * 60_000;
const RESET_OFFSET_MS = DAY_RESET_HOUR_UTC * 60 * 60_000;

export interface HomeSave {
  /** Узел → момент, когда он снова будет готов. */
  respawnAt: Record<string, number>;
  /** Номер суток (с учётом часа сброса) и сколько добыч за них сделано. */
  day: number;
  harvests: number;
}

export type HarvestBlock =
  /** Узел ещё восстанавливается. */
  | { kind: 'depleted'; msLeft: number }
  /** Суточный лимит исчерпан. */
  | { kind: 'dailyLimit'; msToReset: number };

/** Номер суток с учётом часа сброса. */
export function dayIndex(nowMs: number): number {
  return Math.floor((nowMs - RESET_OFFSET_MS) / DAY_MS);
}

/**
 * Состояние участка: таймеры восстановления узлов и суточный лимит добычи.
 * Время — снаружи (clock), чтобы позже перейти на серверное (T-602).
 */
export class HomeState {
  private respawnAt: Record<string, number>;
  private day: number;
  private harvests: number;
  readonly dailyLimit: number;

  constructor(save: HomeSave | null, nowMs: number, dailyLimit = DAILY_HARVESTS) {
    this.respawnAt = { ...(save?.respawnAt ?? {}) };
    this.day = save?.day ?? dayIndex(nowMs);
    this.harvests = save?.harvests ?? 0;
    this.dailyLimit = dailyLimit;
    this.rollDay(nowMs);
  }

  harvestsLeft(nowMs: number): number {
    this.rollDay(nowMs);
    return Math.max(0, this.dailyLimit - this.harvests);
  }

  harvestsToday(nowMs: number): number {
    this.rollDay(nowMs);
    return this.harvests;
  }

  msToDailyReset(nowMs: number): number {
    return (dayIndex(nowMs) + 1) * DAY_MS + RESET_OFFSET_MS - nowMs;
  }

  isReady(nodeId: string, nowMs: number): boolean {
    return (this.respawnAt[nodeId] ?? 0) <= nowMs;
  }

  msToReady(nodeId: string, nowMs: number): number {
    return Math.max(0, (this.respawnAt[nodeId] ?? 0) - nowMs);
  }

  /** Почему сейчас нельзя добыть (null — можно). */
  blocked(nodeId: string, nowMs: number): HarvestBlock | null {
    if (!this.isReady(nodeId, nowMs)) {
      return { kind: 'depleted', msLeft: this.msToReady(nodeId, nowMs) };
    }
    if (this.harvestsLeft(nowMs) === 0) {
      return { kind: 'dailyLimit', msToReset: this.msToDailyReset(nowMs) };
    }
    return null;
  }

  /** Добыча: узел уходит на восстановление, счётчик дня растёт. false — нельзя. */
  harvest(nodeId: string, respawnMs: number, nowMs: number): boolean {
    if (this.blocked(nodeId, nowMs)) return false;
    this.respawnAt[nodeId] = nowMs + respawnMs;
    this.harvests++;
    return true;
  }

  toSave(nowMs: number): HomeSave {
    this.rollDay(nowMs);
    // Восстановившиеся узлы в сейве не нужны.
    const respawnAt = Object.fromEntries(
      Object.entries(this.respawnAt).filter(([, at]) => at > nowMs),
    );
    return { respawnAt, day: this.day, harvests: this.harvests };
  }

  /** Новые сутки — лимит обнуляется. Перевод часов назад лимит не возвращает. */
  private rollDay(nowMs: number): void {
    const today = dayIndex(nowMs);
    if (today > this.day) {
      this.day = today;
      this.harvests = 0;
    }
  }
}
