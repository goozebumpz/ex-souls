/** Через сколько после урона «хвост» начинает догонять текущее значение, мс. */
const TRAIL_DELAY_MS = 450;
/** Скорость догоняния: доля максимума в секунду. */
const TRAIL_SPEED = 0.6;

/**
 * «Хвост» потерянного значения на полоске (как белый остаток HP в souls):
 * при уроне держится на прежнем уровне, затем плавно догоняет текущее. При лечении — сразу вровень.
 */
export class TrailValue {
  value: number;
  private holdMs = 0;

  constructor(initial: number) {
    this.value = initial;
  }

  /** Значения — доли 0…1. */
  update(current: number, dtMs: number): number {
    if (current >= this.value) {
      this.value = current;
      this.holdMs = 0;
      return this.value;
    }
    this.holdMs += dtMs;
    if (this.holdMs >= TRAIL_DELAY_MS) {
      this.value = Math.max(current, this.value - (TRAIL_SPEED * dtMs) / 1000);
    }
    return this.value;
  }

  /** Новый урон — задержка начинается заново. */
  hit(): void {
    this.holdMs = 0;
  }
}
