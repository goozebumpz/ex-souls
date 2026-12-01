/** Шкала со значением от 0 до max: мана, заражение, энергия. */
export class Meter {
  max: number;
  current: number;

  constructor(max: number, current = max) {
    this.max = max;
    this.current = Math.min(max, Math.max(0, current));
  }

  get ratio(): number {
    return this.max > 0 ? this.current / this.max : 0;
  }

  set(value: number): void {
    this.current = Math.min(this.max, Math.max(0, value));
  }

  add(delta: number): void {
    this.set(this.current + delta);
  }
}
