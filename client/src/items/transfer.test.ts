import { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import { describe, expect, it } from 'vitest';
import { transferAll, transferStack } from './transfer.ts';

describe('transferStack', () => {
  it('без целевого слота — как подбор, с доливкой стопок', () => {
    const inv = new Inventory(4);
    const safe = new Inventory(4);
    inv.add('wood', 5);
    safe.add('wood', 18);
    expect(transferStack(inv, 0, safe)).toBe(5);
    expect(safe.slots[0]).toEqual({ id: 'wood', count: 20 });
    expect(safe.slots[1]).toEqual({ id: 'wood', count: 3 });
    expect(inv.slots[0]).toBeNull();
  });

  it('что не влезло — остаётся на месте', () => {
    const inv = new Inventory(4);
    const safe = new Inventory(1);
    inv.add('wood', 10);
    safe.add('wood', 15);
    expect(transferStack(inv, 0, safe)).toBe(5);
    expect(inv.slots[0]).toEqual({ id: 'wood', count: 5 });
  });

  it('в пустой слот — кладёт, в слот с тем же предметом — сливает', () => {
    const inv = new Inventory(4);
    const safe = new Inventory(4);
    inv.add('herb', 3);
    transferStack(inv, 0, safe, 2);
    expect(safe.slots[2]).toEqual({ id: 'herb', count: 3 });
    inv.add('herb', 4);
    transferStack(inv, 0, safe, 2);
    expect(safe.slots[2]).toEqual({ id: 'herb', count: 7 });
  });

  it('в слот с другим предметом — меняет местами', () => {
    const inv = new Inventory(2);
    const safe = new Inventory(2);
    inv.add('herb', 1);
    safe.add('stone', 4);
    transferStack(inv, 0, safe, 0);
    expect(safe.slots[0]).toEqual({ id: 'herb', count: 1 });
    expect(inv.slots[0]).toEqual({ id: 'stone', count: 4 });
  });
});

describe('transferAll', () => {
  it('всё в сейф, что влезет', () => {
    const inv = new Inventory(4);
    const safe = new Inventory(2);
    inv.add('wood', 5);
    inv.add('herb', 2);
    inv.add('stone', 1);
    expect(transferAll(inv, safe)).toBe(7);
    expect(inv.slots.filter(Boolean)).toEqual([{ id: 'stone', count: 1 }]);
  });
});
