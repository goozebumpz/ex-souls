import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';

// World.ts импортирует Phaser ради классов; для hasLineOfSight он не нужен.
vi.mock('phaser', () => ({ default: {} }));

const { hasLineOfSight } = await import('./World.ts');

/** Слой 16×16: стена в колонке x = 2 (32…48 px), вода в колонке x = 5 (80…96 px). */
const walls = {
  getTileAtWorldXY: (x: number) => {
    const col = Math.floor(x / 16);
    if (col === 2) return { collides: true, properties: { collides: true, opaque: true } };
    if (col === 5) return { collides: true, properties: { collides: true } };
    return null;
  },
} as unknown as Phaser.Tilemaps.TilemapLayer;

describe('hasLineOfSight', () => {
  it('видно, если между точками нет стен', () => {
    expect(hasLineOfSight(walls, { x: 0, y: 0 }, { x: 30, y: 40 })).toBe(true);
  });

  it('не видно сквозь стену', () => {
    expect(hasLineOfSight(walls, { x: 10, y: 8 }, { x: 70, y: 8 })).toBe(false);
  });

  it('вода непроходима, но сквозь неё видно', () => {
    expect(hasLineOfSight(walls, { x: 60, y: 8 }, { x: 120, y: 8 })).toBe(true);
  });

  it('стена за целью не мешает', () => {
    expect(hasLineOfSight(walls, { x: 0, y: 8 }, { x: 28, y: 8 })).toBe(true);
  });
});
