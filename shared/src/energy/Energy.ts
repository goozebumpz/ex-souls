/** Параметры энергии (PRD §3). Позже — из админки (T-801). */
export const ENERGY = {
  max: 100,
  /** +1 энергии за столько реальных мс. */
  regenIntervalMs: 5 * 60_000,
} as const;

export interface EnergySave {
  value: number;
  /** Момент, от которого отсчитывается следующий пункт регенерации. */
  anchorMs: number;
}

/**
 * Энергия: тратится только на вход в локацию, восстанавливается по реальному времени (и офлайн).
 * Регенерация считается лениво — от сохранённой точки отсчёта, без таймеров.
 */
export class Energy {
  readonly max: number;
  private value: number;
  private anchorMs: number;

  constructor(save: EnergySave | null, nowMs: number, max: number = ENERGY.max) {
    this.max = max;
    this.value = clampValue(save?.value ?? max, max);
    this.anchorMs = save?.anchorMs ?? nowMs;
    this.regen(nowMs);
  }

  /** Принять состояние с сервера (он списал энергию за вход, T-605). */
  restore(save: EnergySave, nowMs: number): void {
    this.value = clampValue(save.value, this.max);
    this.anchorMs = save.anchorMs;
    this.regen(nowMs);
  }

  /** Текущая энергия с учётом накопленной регенерации. */
  current(nowMs: number): number {
    this.regen(nowMs);
    return this.value;
  }

  ratio(nowMs: number): number {
    return this.current(nowMs) / this.max;
  }

  /** Мс до следующего пункта; null — энергия полная. */
  msToNext(nowMs: number): number | null {
    this.regen(nowMs);
    if (this.value >= this.max) return null;
    return ENERGY.regenIntervalMs - (nowMs - this.anchorMs);
  }

  /** Списывает стоимость входа. false — не хватает. */
  trySpend(cost: number, nowMs: number): boolean {
    this.regen(nowMs);
    if (this.value < cost) return false;
    const wasFull = this.value >= this.max;
    this.value -= cost;
    // С полной шкалы отсчёт начинается с момента траты: копить впрок на максимуме нельзя.
    if (wasFull) this.anchorMs = nowMs;
    return true;
  }

  /** Восстановление едой (T-306). Не выше максимума. */
  add(amount: number, nowMs: number): void {
    this.regen(nowMs);
    this.value = clampValue(this.value + amount, this.max);
    if (this.value >= this.max) this.anchorMs = nowMs;
  }

  toSave(nowMs: number): EnergySave {
    this.regen(nowMs);
    return { value: this.value, anchorMs: this.anchorMs };
  }

  private regen(nowMs: number): void {
    // Часы перевели назад — ничего не начисляем и не отнимаем, отсчёт заново от «сейчас».
    if (nowMs < this.anchorMs) {
      this.anchorMs = nowMs;
      return;
    }
    if (this.value >= this.max) {
      this.anchorMs = nowMs;
      return;
    }
    const gained = Math.floor((nowMs - this.anchorMs) / ENERGY.regenIntervalMs);
    if (gained <= 0) return;
    this.value = clampValue(this.value + gained, this.max);
    // Остаток времени сохраняется; на максимуме — сбрасывается.
    this.anchorMs =
      this.value >= this.max ? nowMs : this.anchorMs + gained * ENERGY.regenIntervalMs;
  }
}

function clampValue(value: number, max: number): number {
  if (!Number.isFinite(value)) return max;
  return Math.min(max, Math.max(0, Math.floor(value)));
}
