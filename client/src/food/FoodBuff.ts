/**
 * Бафы от еды с кухни (PRD §7.1: «даёт энергию и бафы»). Действует один баф: новая еда с бафом
 * заменяет прежний. Время — реальное (clock), чтобы баф пережил переход Дом → Локация и перезагрузку.
 */
export const BUFFS = {
  sated: {
    name: 'Сытость',
    effect: 'заражение растёт на 25% медленнее',
    infectionRate: 0.75,
    staminaRegen: 1,
  },
  vigor: {
    name: 'Бодрость',
    effect: 'выносливость восстанавливается на 30% быстрее',
    infectionRate: 1,
    staminaRegen: 1.3,
  },
} as const;

export type BuffKind = keyof typeof BUFFS;

export function isBuffKind(value: unknown): value is BuffKind {
  return typeof value === 'string' && value in BUFFS;
}

export interface FoodBuffSave {
  kind: BuffKind;
  /** До какого момента действует (мс). */
  until: number;
}

export class FoodBuff {
  private state: FoodBuffSave | null = null;

  constructor(save?: unknown) {
    const s = save as Partial<FoodBuffSave> | null | undefined;
    if (s && isBuffKind(s.kind) && Number.isFinite(s.until)) {
      this.state = { kind: s.kind, until: s.until as number };
    }
  }

  /** Действующий баф и сколько ему осталось; null — нет. */
  active(nowMs: number): { kind: BuffKind; msLeft: number } | null {
    if (!this.state || this.state.until <= nowMs) return null;
    return { kind: this.state.kind, msLeft: this.state.until - nowMs };
  }

  /** Новый баф заменяет прежний (тот же — продлевается до новой длительности). */
  apply(kind: BuffKind, durationMs: number, nowMs: number): void {
    this.state = { kind, until: nowMs + durationMs };
  }

  /** Множитель скорости заражения (1 — без бафа). */
  infectionMultiplier(nowMs: number): number {
    const a = this.active(nowMs);
    return a ? BUFFS[a.kind].infectionRate : 1;
  }

  /** Множитель восстановления выносливости (1 — без бафа). */
  staminaMultiplier(nowMs: number): number {
    const a = this.active(nowMs);
    return a ? BUFFS[a.kind].staminaRegen : 1;
  }

  toSave(nowMs: number): FoodBuffSave | null {
    return this.active(nowMs) ? this.state : null;
  }
}
