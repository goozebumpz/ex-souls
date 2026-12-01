export class Health {
  /** Максимум без штрафов. */
  readonly baseMax: number;
  current: number;
  /** Штраф к максимуму (заражение 50%+: ×0.75). */
  private maxMultiplier = 1;

  constructor(max: number) {
    this.baseMax = max;
    this.current = max;
  }

  get max(): number {
    return this.baseMax * this.maxMultiplier;
  }

  get dead(): boolean {
    return this.current <= 0;
  }

  get ratio(): number {
    return this.current / this.max;
  }

  /** Меняет штраф к максимуму; если текущее здоровье выше нового максимума — срезается. */
  setMaxMultiplier(multiplier: number): void {
    this.maxMultiplier = multiplier;
    this.current = Math.min(this.current, this.max);
  }

  damage(amount: number): void {
    this.current = Math.max(0, this.current - amount);
  }

  heal(amount: number): void {
    if (this.dead) return;
    this.current = Math.min(this.max, this.current + amount);
  }
}
