import type { Vector } from '../entities/movement.ts';
import type { NavGrid } from '../world/NavGrid.ts';

/** Не чаще этого пересчитываем маршрут одного моба, мс. */
const REPATH_MS = 250;
/** Точка маршрута считается пройденной на таком расстоянии, px. */
const WAYPOINT_REACHED = 4;

/**
 * Ведёт моба к цели: напрямик, если проход свободен, иначе по маршруту A*,
 * срезая до самой дальней видимой точки маршрута.
 */
export class PathFollower {
  private readonly grid: NavGrid;
  private readonly radius: number;
  private path: Vector[] = [];
  private goalTile = -1;
  private sinceRepathMs = Number.POSITIVE_INFINITY;

  constructor(grid: NavGrid, bodyRadius: number) {
    this.grid = grid;
    this.radius = bodyRadius;
  }

  /** Вызывать раз в кадр до direction(). */
  tick(dtMs: number): void {
    this.sinceRepathMs += dtMs;
  }

  /** Направление движения (единичный вектор или ноль). */
  direction(from: Vector, to: Vector): Vector {
    if (this.grid.clearPath(from, to, this.radius)) {
      this.path = [];
      return unit(from, to);
    }

    const { tx, ty } = this.grid.toTile(to);
    const goalTile = ty * this.grid.width + tx;
    const goalChanged = goalTile !== this.goalTile;
    if (this.path.length === 0 || (goalChanged && this.sinceRepathMs >= REPATH_MS)) {
      this.path = this.grid.findPath(from, to) ?? [];
      this.goalTile = goalTile;
      this.sinceRepathMs = 0;
    }
    if (this.path.length === 0) return unit(from, to);

    // Пройденные точки и точки, до которых уже есть прямой проход к следующей, отбрасываем.
    while (this.path.length > 0 && dist(from, this.path[0]) <= WAYPOINT_REACHED) this.path.shift();
    while (this.path.length > 1 && this.grid.clearPath(from, this.path[1], this.radius))
      this.path.shift();
    const next = this.path[0];
    return next ? unit(from, next) : unit(from, to);
  }
}

function dist(a: Vector, b: Vector): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function unit(from: Vector, to: Vector): Vector {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  return length < 1e-6 ? { x: 0, y: 0 } : { x: dx / length, y: dy / length };
}
