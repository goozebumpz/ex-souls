export interface DirectionInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

export interface Vector {
  x: number;
  y: number;
}

/** Единичный вектор движения из нажатых направлений; по диагонали не быстрее, чем по прямой. */
export function movementVector({ left, right, up, down }: DirectionInput): Vector {
  const x = Number(right) - Number(left);
  const y = Number(down) - Number(up);
  const length = Math.hypot(x, y);
  return length === 0 ? { x: 0, y: 0 } : { x: x / length, y: y / length };
}
