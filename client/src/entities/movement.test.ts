import { describe, expect, it } from 'vitest';
import { movementVector } from './movement.ts';

const none = { left: false, right: false, up: false, down: false };

describe('movementVector', () => {
  it('стоит на месте без ввода', () => {
    expect(movementVector(none)).toEqual({ x: 0, y: 0 });
  });

  it('противоположные направления гасят друг друга', () => {
    expect(movementVector({ ...none, left: true, right: true })).toEqual({ x: 0, y: 0 });
  });

  it('по прямой — единичная длина', () => {
    expect(movementVector({ ...none, up: true })).toEqual({ x: 0, y: -1 });
  });

  it('по диагонали — тоже единичная длина', () => {
    const v = movementVector({ ...none, right: true, down: true });
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
    expect(v.x).toBeCloseTo(Math.SQRT1_2);
  });
});
