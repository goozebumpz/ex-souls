import { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import { describe, expect, it } from 'vitest';
import { Buildings } from './buildings.ts';

describe('Buildings', () => {
  it('стартовое состояние: сейф и верстак построены, печь — нет', () => {
    const b = new Buildings();
    expect(b.level('safe')).toBe(1);
    expect(b.level('workbench')).toBe(1);
    expect(b.built('furnace')).toBe(false);
  });

  it('постройка печи стоит камень и дерево', () => {
    const b = new Buildings();
    const safe = new Inventory(10);
    safe.add('stone', 5);
    expect(b.check('furnace', [safe])).toEqual({
      ok: false,
      reason: 'missing',
      missing: [
        { item: 'stone', count: 3 },
        { item: 'wood', count: 2 },
      ],
    });
    safe.add('stone', 3);
    safe.add('wood', 2);
    expect(b.upgrade('furnace', [safe])).toBe(true);
    expect(b.built('furnace')).toBe(true);
    expect(safe.usedSlots).toBe(0);
  });

  it('улучшение берёт ресурсы сначала из сейфа, потом из инвентаря', () => {
    const b = new Buildings();
    const safe = new Inventory(10);
    const inv = new Inventory(10);
    safe.add('wood', 6);
    inv.add('wood', 6);
    inv.add('iron_ingot', 3);
    expect(b.upgrade('workbench', [safe, inv])).toBe(true);
    expect(b.level('workbench')).toBe(2);
    expect(safe.count('wood')).toBe(0);
    expect(inv.count('wood')).toBe(2);
    // Ур. 3 верстака появится вместе с рецептами ур. 3.
    expect(b.check('workbench', [safe, inv])).toEqual({ ok: false, reason: 'maxLevel' });
  });

  it('алтарь: не построен, ур. 2 — после ур. 1; старые сейвы без алтаря грузятся', () => {
    const b = new Buildings({ safe: 1, workbench: 1 });
    expect(b.built('altar')).toBe(false);
    const safe = new Inventory(10);
    safe.add('stone', 25);
    safe.add('iron_ingot', 9);
    safe.add('herb', 10);
    expect(b.upgrade('altar', [safe])).toBe(true);
    expect(b.upgrade('altar', [safe])).toBe(true);
    expect(b.level('altar')).toBe(2);
    expect(safe.usedSlots).toBe(0);
  });

  it('на максимуме улучшать нельзя', () => {
    const b = new Buildings({ furnace: 1 });
    expect(b.check('furnace', [])).toEqual({ ok: false, reason: 'maxLevel' });
  });

  it('загрузка: мусор и выход за пределы не ломают уровни', () => {
    const b = new Buildings({ safe: 99, workbench: -3, furnace: Number.NaN });
    expect(b.level('safe')).toBe(3);
    expect(b.level('workbench')).toBe(1);
    expect(b.level('furnace')).toBe(0);
  });
});
