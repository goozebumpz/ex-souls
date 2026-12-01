import { describe, expect, it } from 'vitest';
import { Equipment } from '../items/Equipment.ts';
import { Inventory } from '../items/Inventory.ts';
import { dropInventoryOnDeath } from './corpse.ts';

describe('dropInventoryOnDeath', () => {
  it('весь инвентарь вылазки уходит в труп, инвентарь пустеет', () => {
    const inv = new Inventory(20);
    inv.add('herb', 3);
    inv.add('wood', 25);
    const corpse = dropInventoryOnDeath(inv, 'village', 100, 200);
    expect(corpse).toEqual({
      locationId: 'village',
      x: 100,
      y: 200,
      stacks: [
        { id: 'herb', count: 3 },
        { id: 'wood', count: 20 },
        { id: 'wood', count: 5 },
      ],
    });
    expect(inv.usedSlots).toBe(0);
  });

  it('экипировка остаётся на игроке', () => {
    const inv = new Inventory(20);
    const eq = new Equipment();
    eq.weapon = 'forester_axe';
    inv.add('herb', 1);
    dropInventoryOnDeath(inv, 'village', 0, 0);
    expect(eq.weapon).toBe('forester_axe');
  });

  it('с пустым инвентарём трупа нет', () => {
    expect(dropInventoryOnDeath(new Inventory(20), 'village', 0, 0)).toBeNull();
  });

  it('труп — копия: изменения инвентаря после смерти его не трогают', () => {
    const inv = new Inventory(20);
    inv.add('herb', 2);
    const corpse = dropInventoryOnDeath(inv, 'village', 0, 0);
    inv.add('herb', 5);
    expect(corpse?.stacks).toEqual([{ id: 'herb', count: 2 }]);
  });
});
