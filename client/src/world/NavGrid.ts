import type { Vector } from '../entities/movement.ts';

const SQRT2 = Math.SQRT2;
/** Соседи: 4 прямых + 4 диагональных. */
const NEIGHBORS: readonly [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, SQRT2],
  [1, -1, SQRT2],
  [-1, 1, SQRT2],
  [-1, -1, SQRT2],
];
/** Предел раскрытых узлов на один поиск — защита от долгого поиска к недостижимой цели. */
const MAX_EXPANDED = 4000;

/**
 * Сетка проходимости по тайлам и поиск пути A*.
 * Без Phaser: строится из массива «занято/свободно» (см. navGridFromLayer).
 */
export class NavGrid {
  readonly width: number;
  readonly height: number;
  readonly tileSize: number;
  private readonly blocked: Uint8Array;

  constructor(
    width: number,
    height: number,
    tileSize: number,
    isBlocked: (tx: number, ty: number) => boolean,
  ) {
    this.width = width;
    this.height = height;
    this.tileSize = tileSize;
    this.blocked = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) this.blocked[y * width + x] = isBlocked(x, y) ? 1 : 0;
    }
  }

  isBlocked(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= this.width || ty >= this.height) return true;
    return this.blocked[ty * this.width + tx] === 1;
  }

  toTile(p: Vector): { tx: number; ty: number } {
    return { tx: Math.floor(p.x / this.tileSize), ty: Math.floor(p.y / this.tileSize) };
  }

  tileCenter(tx: number, ty: number): Vector {
    return { x: (tx + 0.5) * this.tileSize, y: (ty + 0.5) * this.tileSize };
  }

  /**
   * Свободен ли прямой проход шириной 2·radius: проверяются центральная линия и две параллельные по краям тела.
   */
  clearPath(a: Vector, b: Vector, radius = 0): boolean {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length < 1e-6) return !this.isBlockedAt(a);
    const nx = (-dy / length) * radius;
    const ny = (dx / length) * radius;
    const offsets = radius > 0 ? [0, 1, -1] : [0];
    const steps = Math.ceil(length / (this.tileSize / 4));
    for (const k of offsets) {
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        if (this.isBlockedAt({ x: a.x + dx * t + nx * k, y: a.y + dy * t + ny * k })) return false;
      }
    }
    return true;
  }

  /**
   * A* от точки до точки. Возвращает центры тайлов маршрута (без стартового) или null, если пути нет.
   * Диагональ разрешена, только если оба соседних прямых тайла свободны — без срезания углов.
   */
  findPath(from: Vector, to: Vector): Vector[] | null {
    const start = this.toTile(from);
    const goal = this.toTile(to);
    if (this.isBlocked(goal.tx, goal.ty)) return null;
    const w = this.width;
    const startIdx = start.ty * w + start.tx;
    const goalIdx = goal.ty * w + goal.tx;
    if (startIdx === goalIdx) return [];

    const g = new Float64Array(w * this.height).fill(Number.POSITIVE_INFINITY);
    const parent = new Int32Array(w * this.height).fill(-1);
    const closed = new Uint8Array(w * this.height);
    const open = new MinHeap();
    g[startIdx] = 0;
    open.push(startIdx, octile(start.tx, start.ty, goal.tx, goal.ty));

    let expanded = 0;
    while (open.size > 0 && expanded < MAX_EXPANDED) {
      const current = open.pop();
      if (current === goalIdx) return this.reconstruct(parent, goalIdx, startIdx);
      if (closed[current]) continue;
      closed[current] = 1;
      expanded++;
      const cx = current % w;
      const cy = (current - cx) / w;

      for (const [ox, oy, cost] of NEIGHBORS) {
        const nx = cx + ox;
        const ny = cy + oy;
        if (this.isBlocked(nx, ny)) continue;
        if (ox !== 0 && oy !== 0 && (this.isBlocked(cx + ox, cy) || this.isBlocked(cx, cy + oy)))
          continue;
        const ni = ny * w + nx;
        if (closed[ni]) continue;
        const ng = g[current] + cost;
        if (ng >= g[ni]) continue;
        g[ni] = ng;
        parent[ni] = current;
        open.push(ni, ng + octile(nx, ny, goal.tx, goal.ty));
      }
    }
    return null;
  }

  private isBlockedAt(p: Vector): boolean {
    const { tx, ty } = this.toTile(p);
    return this.isBlocked(tx, ty);
  }

  private reconstruct(parent: Int32Array, goalIdx: number, startIdx: number): Vector[] {
    const path: Vector[] = [];
    for (let i = goalIdx; i !== startIdx && i !== -1; i = parent[i]) {
      const tx = i % this.width;
      path.push(this.tileCenter(tx, (i - tx) / this.width));
    }
    return path.reverse();
  }
}

function octile(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  return Math.max(dx, dy) + (SQRT2 - 1) * Math.min(dx, dy);
}

/** Минимальная двоичная куча индексов по приоритету. */
class MinHeap {
  private readonly items: number[] = [];
  private readonly priorities: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, priority: number): void {
    this.items.push(item);
    this.priorities.push(priority);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.priorities[p] <= this.priorities[i]) break;
      this.swap(i, p);
      i = p;
    }
  }

  pop(): number {
    const top = this.items[0];
    const lastItem = this.items.pop() as number;
    const lastPriority = this.priorities.pop() as number;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.priorities[0] = lastPriority;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.items.length && this.priorities[l] < this.priorities[m]) m = l;
        if (r < this.items.length && this.priorities[r] < this.priorities[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
    [this.priorities[a], this.priorities[b]] = [this.priorities[b], this.priorities[a]];
  }
}
