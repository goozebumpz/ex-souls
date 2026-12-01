export class Health {
  readonly max: number;
  current: number;

  constructor(max: number) {
    this.max = max;
    this.current = max;
  }

  get dead(): boolean {
    return this.current <= 0;
  }

  get ratio(): number {
    return this.current / this.max;
  }

  damage(amount: number): void {
    this.current = Math.max(0, this.current - amount);
  }

  heal(amount: number): void {
    if (this.dead) return;
    this.current = Math.min(this.max, this.current + amount);
  }
}
