import { COMBAT } from './config.ts';

/**
 * Стамина: тратится на действия, восстанавливается после паузы.
 * Действие разрешено, пока стамина больше нуля, даже если её меньше стоимости (уходит в 0, как в souls).
 */
export class Stamina {
  readonly max: number;
  current: number;
  private pauseMs = 0;

  constructor(max: number = COMBAT.stamina.max) {
    this.max = max;
    this.current = max;
  }

  get canAct(): boolean {
    return this.current > 0;
  }

  get ratio(): number {
    return this.current / this.max;
  }

  /** Списывает стоимость. false — стамины нет, действие не выполняется. */
  trySpend(cost: number): boolean {
    if (!this.canAct) return false;
    this.current = Math.max(0, this.current - cost);
    this.pauseMs = COMBAT.stamina.regenPauseMs;
    return true;
  }

  /** Непрерывная трата (бег). false — стамина кончилась. */
  drain(perSec: number, dtMs: number): boolean {
    return this.trySpend((perSec * dtMs) / 1000);
  }

  /** Обнуляет стамину (пробитие блока). */
  exhaust(): void {
    this.current = 0;
    this.pauseMs = COMBAT.stamina.regenPauseMs;
  }

  /** `regenMultiplier` — штрафы, например от заражения (T-203). */
  update(dtMs: number, regenMultiplier = 1): void {
    let dt = dtMs;
    if (this.pauseMs > 0) {
      this.pauseMs -= dt;
      if (this.pauseMs > 0) return;
      dt = -this.pauseMs;
      this.pauseMs = 0;
    }
    const regen = (COMBAT.stamina.regenPerSec * regenMultiplier * dt) / 1000;
    this.current = Math.min(this.max, this.current + regen);
  }
}
