import { describe, expect, it } from 'vitest';
import { NavGrid } from './NavGrid.ts';

/** Строит сетку из ASCII: '#' — стена. Тайл 16 px. */
function grid(rows: string[]): NavGrid {
  return new NavGrid(rows[0].length, rows.length, 16, (x, y) => rows[y][x] === '#');
}

const at = (tx: number, ty: number) => ({ x: tx * 16 + 8, y: ty * 16 + 8 });
const tiles = (path: { x: number; y: number }[] | null) =>
  path?.map((p) => [Math.floor(p.x / 16), Math.floor(p.y / 16)]);

describe('NavGrid.findPath', () => {
  it('по открытому полю идёт по диагонали', () => {
    const g = grid(['....', '....', '....']);
    expect(tiles(g.findPath(at(0, 0), at(2, 2)))).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it('обходит стену', () => {
    const g = grid(['.....', '..#..', '..#..', '..#..', '.....']);
    const path = tiles(g.findPath(at(0, 2), at(4, 2)));
    expect(path?.at(-1)).toEqual([4, 2]);
    expect(path?.some(([x, y]) => x === 2 && y >= 1 && y <= 3)).toBe(false);
  });

  it('не срезает углы по диагонали', () => {
    const g = grid(['.#', '..']);
    // Из (0,0) в (1,1) напрямую по диагонали нельзя — угол стены.
    expect(tiles(g.findPath(at(0, 0), at(1, 1)))).toEqual([
      [0, 1],
      [1, 1],
    ]);
  });

  it('возвращает null, если цель недостижима или в стене', () => {
    const g = grid(['..#..', '..#..', '..#..']);
    expect(g.findPath(at(0, 1), at(4, 1))).toBeNull();
    expect(g.findPath(at(0, 1), at(2, 1))).toBeNull();
  });

  it('пустой путь, если уже в целевом тайле', () => {
    const g = grid(['...']);
    expect(g.findPath(at(1, 0), { x: 20, y: 4 })).toEqual([]);
  });
});

describe('NavGrid.clearPath', () => {
  const g = grid(['.....', '.....', '..#..', '.....', '.....']);

  it('свободная линия', () => {
    expect(g.clearPath(at(0, 0), at(4, 0))).toBe(true);
  });

  it('линия через стену', () => {
    expect(g.clearPath(at(0, 2), at(4, 2))).toBe(false);
  });

  it('тело с радиусом не проходит впритирку к углу, где точка прошла бы', () => {
    // Линия по нижней границе 1-й строки: центр проходит, край тела задевает стену.
    const a = { x: 8, y: 30 };
    const b = { x: 72, y: 30 };
    expect(g.clearPath(a, b, 0)).toBe(true);
    expect(g.clearPath(a, b, 6)).toBe(false);
  });
});
