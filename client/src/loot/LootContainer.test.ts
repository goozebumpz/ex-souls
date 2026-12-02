import { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import { describe, expect, it } from 'vitest';
import { LootContainer } from './LootContainer.ts';

describe('LootContainer', () => {
  it('забирает стопку целиком и убирает её из контейнера', () => {
    const c = new LootContainer([{ id: 'herb', count: 3 }]);
    const inv = new Inventory(20);
    expect(c.take(0, inv)).toBe(3);
    expect(c.empty).toBe(true);
    expect(inv.count('herb')).toBe(3);
  });

  it('что не влезло — остаётся в контейнере', () => {
    const c = new LootContainer([{ id: 'wood', count: 15 }]);
    const inv = new Inventory(1);
    inv.add('wood', 10);
    expect(c.take(0, inv)).toBe(10);
    expect(c.stacks).toEqual([{ id: 'wood', count: 5 }]);
  });

  it('takeAll забирает сверху вниз всё, что помещается', () => {
    const c = new LootContainer([
      { id: 'herb', count: 2 },
      { id: 'forester_axe', count: 1 },
      { id: 'iron_ore', count: 1 },
    ]);
    const inv = new Inventory(2);
    expect(c.takeAll(inv)).toBe(3);
    expect(c.stacks).toEqual([{ id: 'iron_ore', count: 1 }]);
  });
});
