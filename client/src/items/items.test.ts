import { ITEMS, MAX_STACK } from '@ex-souls/shared/items/catalog.ts';
import { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import { describe, expect, it } from 'vitest';
import { Equipment } from './Equipment.ts';
import { QuickSlots } from './QuickSlots.ts';

describe('Inventory', () => {
  it('складывает одинаковые предметы в стопки до 20', () => {
    const inv = new Inventory(20);
    expect(inv.add('wood', 25)).toBe(0);
    expect(inv.slots[0]).toEqual({ id: 'wood', count: MAX_STACK });
    expect(inv.slots[1]).toEqual({ id: 'wood', count: 5 });
    expect(inv.usedSlots).toBe(2);
  });

  it('сначала добивает неполные стопки', () => {
    const inv = new Inventory(20);
    inv.add('wood', 5);
    inv.add('herb', 1);
    inv.add('wood', 10);
    expect(inv.slots[0]).toEqual({ id: 'wood', count: 15 });
    expect(inv.usedSlots).toBe(2);
  });

  it('учитывает лимит стопки предмета (оружие — по одному)', () => {
    const inv = new Inventory(20);
    inv.add('forester_axe', 2);
    expect(inv.usedSlots).toBe(2);
  });

  it('возвращает то, что не влезло в полный инвентарь', () => {
    const inv = new Inventory(2);
    expect(inv.add('wood', 45)).toBe(5);
    expect(inv.spaceFor('wood')).toBe(0);
    expect(inv.spaceFor('herb')).toBe(0);
  });

  it('remove забирает с конца и освобождает пустые слоты', () => {
    const inv = new Inventory(20);
    inv.add('wood', 25);
    expect(inv.remove('wood', 7)).toBe(7);
    expect(inv.count('wood')).toBe(18);
    expect(inv.slots[1]).toBeNull();
    expect(inv.remove('wood', 100)).toBe(18);
    expect(inv.usedSlots).toBe(0);
  });

  it('move сливает одинаковые стопки и меняет разные местами', () => {
    const inv = new Inventory(4);
    inv.slots[0] = { id: 'wood', count: 15 };
    inv.slots[1] = { id: 'wood', count: 10 };
    inv.slots[2] = { id: 'herb', count: 1 };
    inv.move(1, 0);
    expect(inv.slots[0]).toEqual({ id: 'wood', count: 20 });
    expect(inv.slots[1]).toEqual({ id: 'wood', count: 5 });
    inv.move(2, 1);
    expect(inv.slots[1]).toEqual({ id: 'herb', count: 1 });
    expect(inv.slots[2]).toEqual({ id: 'wood', count: 5 });
  });
});

describe('Equipment', () => {
  it('надевает оружие из инвентаря, а старое кладёт на его место', () => {
    const inv = new Inventory(4);
    const eq = new Equipment();
    eq.weapon = 'rusty_cleaver';
    inv.add('forester_axe', 1);
    expect(eq.equipFrom(inv, 0)).toBe(true);
    expect(eq.weapon).toBe('forester_axe');
    expect(eq.weaponDamage).toBe(14);
    expect(inv.slots[0]).toEqual({ id: 'rusty_cleaver', count: 1 });
  });

  it('не надевает расходники и ресурсы', () => {
    const inv = new Inventory(4);
    const eq = new Equipment();
    inv.add('plantain_draught', 1);
    expect(eq.equipFrom(inv, 0)).toBe(false);
    expect(inv.count('plantain_draught')).toBe(1);
  });

  it('броня снижает урон, снять можно только при свободном месте', () => {
    const inv = new Inventory(1);
    const eq = new Equipment();
    eq.armor = 'forester_jacket';
    expect(eq.armorReduction).toBeCloseTo(0.1);
    inv.add('wood', 1);
    expect(eq.unequip('armor', inv)).toBe(false);
    inv.clear();
    expect(eq.unequip('armor', inv)).toBe(true);
    expect(eq.armorReduction).toBe(0);
  });
});

describe('QuickSlots', () => {
  it('предмет в одном слоте; повторное назначение снимает', () => {
    const q = new QuickSlots(4);
    q.assign(0, 'plantain_draught');
    q.assign(2, 'plantain_draught');
    expect(q.slots).toEqual([null, null, 'plantain_draught', null]);
    q.assign(2, 'plantain_draught');
    expect(q.slots[2]).toBeNull();
  });

  it('cycle идёт по кругу', () => {
    const q = new QuickSlots(2);
    q.cycle();
    q.cycle();
    expect(q.selected).toBe(0);
  });
});

describe('Описания предметов', () => {
  it('влезают в окно описания инвентаря (~3 строки)', () => {
    for (const [id, def] of Object.entries(ITEMS)) {
      expect(def.description.length, id).toBeLessThanOrEqual(180);
    }
  });
});
