import { describe, expect, it } from 'vitest';
import { NavGrid } from '../world/NavGrid.ts';
import { FACELESS, facelessChance, pickSpawnPoint, planFaceless, touchOutcome } from './rules.ts';

function grid(rows: string[]): NavGrid {
  const w = rows[0]?.length ?? 0;
  return new NavGrid(w, rows.length, 16, (x, y) => rows[y]?.[x] === '#');
}
const at = (tx: number, ty: number) => ({ x: tx * 16 + 8, y: ty * 16 + 8 });

describe('Безликий: правила', () => {
  it('шанс по сложности, растёт со стадией чумы', () => {
    expect(facelessChance(0, 2)).toBe(0);
    expect(facelessChance(1, 0)).toBe(0.05);
    expect(facelessChance(4, 0)).toBe(0.3);
    expect(facelessChance(2, 2)).toBeCloseTo(0.3);
    expect(facelessChance(4, 5)).toBe(1);
  });

  it('план: не выпал — null; выпал — не раньше 2-й минуты', () => {
    expect(planFaceless(1, 0, () => 0.5)).toBeNull();
    const seq = [0.01, 0];
    expect(planFaceless(1, 0, () => seq.shift() ?? 0)).toBe(FACELESS.earliestMs);
    const late = [0.01, 0.999];
    expect(planFaceless(1, 0, () => late.shift() ?? 0)).toBeLessThan(FACELESS.latestMs);
  });

  it('первое касание калечит, второе убивает', () => {
    expect(touchOutcome(0, 100)).toEqual({ kind: 'maim', damage: 70, infection: 30 });
    expect(touchOutcome(1, 100)).toEqual({ kind: 'kill' });
  });

  it('появляется далеко и только там, куда можно дойти', () => {
    const g = grid([
      '...........#....',
      '...........#....',
      '...........#....',
      '...........#....',
    ]);
    const player = at(0, 0);
    for (const r of [0, 0.5, 0.99]) {
      const p = pickSpawnPoint(g, player, 120, () => r);
      expect(p).not.toBeNull();
      if (!p) continue;
      expect(Math.hypot(p.x - player.x, p.y - player.y)).toBeGreaterThanOrEqual(120);
      // За стеной (закрытая часть) — никогда.
      expect(p.x).toBeLessThan(11 * 16);
    }
    expect(pickSpawnPoint(g, player, 1000)).toBeNull();
  });
});
