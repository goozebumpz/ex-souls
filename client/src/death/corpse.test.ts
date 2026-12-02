import { dropInventoryOnDeath, EMPTY_SNAPSHOT, entryTerms } from '@ex-souls/shared/death/corpse.ts';
import { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import { describe, expect, it } from 'vitest';
import { Equipment } from '../items/Equipment.ts';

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
      snapshot: EMPTY_SNAPSHOT,
      expiresAtMs: null,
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

describe('entryTerms', () => {
  const corpse = {
    locationId: 'village',
    x: 0,
    y: 0,
    stacks: [{ id: 'herb' as const, count: 1 }],
    snapshot: EMPTY_SNAPSHOT,
    expiresAtMs: null,
  };

  it('без трупа — обычный вход за энергию', () => {
    expect(entryTerms('village', 15, null, true)).toEqual({ kind: 'paid', cost: 15 });
  });

  it('в локацию с трупом и с пустым инвентарём — бесплатно', () => {
    expect(entryTerms('village', 15, corpse, true)).toEqual({ kind: 'corpseRun' });
  });

  it('с вещами в инвентаре — только за энергию', () => {
    expect(entryTerms('village', 15, corpse, false)).toEqual({ kind: 'paidWithItems', cost: 15 });
  });

  it('бесплатно — только в локацию смерти', () => {
    expect(entryTerms('swamp', 30, corpse, true)).toEqual({ kind: 'paid', cost: 30 });
  });

  it('после подбора трупа бесплатный вход закрыт', () => {
    expect(entryTerms('village', 15, null, true).kind).toBe('paid');
  });
});
