import { FURNACE_RECIPES, WORKBENCH_RECIPES } from '@ex-souls/shared/crafting/recipes.ts';
import { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import { describe, expect, it } from 'vitest';
import { checkCraft, craft } from './craft.ts';

const { antidote, forester_axe, iron_mail } = WORKBENCH_RECIPES;

describe('craft', () => {
  it('списывает ингредиенты и кладёт результат в инвентарь', () => {
    const safe = new Inventory(10);
    const inv = new Inventory(10);
    safe.add('herb', 3);
    safe.add('wood', 1);
    expect(craft(antidote, [safe, inv], [inv, safe], 1)).toBe(true);
    expect(safe.count('herb')).toBe(1);
    expect(safe.count('wood')).toBe(0);
    expect(inv.count('antidote')).toBe(1);
  });

  it('берёт сначала из сейфа, потом из инвентаря', () => {
    const safe = new Inventory(10);
    const inv = new Inventory(10);
    safe.add('wood', 2);
    inv.add('wood', 5);
    inv.add('iron_ore', 3);
    craft(forester_axe, [safe, inv], [inv, safe], 1);
    expect(safe.count('wood')).toBe(0);
    expect(inv.count('wood')).toBe(3);
  });

  it('не хватает — сообщает, чего и сколько', () => {
    const inv = new Inventory(10);
    inv.add('herb', 1);
    expect(checkCraft(antidote, [inv], [inv], 1)).toEqual({
      ok: false,
      reason: 'missing',
      missing: [
        { item: 'herb', count: 1 },
        { item: 'wood', count: 1 },
      ],
    });
    expect(craft(antidote, [inv], [inv], 1)).toBe(false);
    expect(inv.count('herb')).toBe(1);
  });

  it('рецепт выше уровня станка — закрыт', () => {
    const inv = new Inventory(10);
    inv.add('iron_ingot', 6);
    inv.add('cloth', 3);
    expect(checkCraft(iron_mail, [inv], [inv], 1)).toEqual({
      ok: false,
      reason: 'tier',
      needTier: 2,
    });
    expect(checkCraft(iron_mail, [inv], [inv], 2).ok).toBe(true);
  });

  it('учитывает, что ингредиенты освобождают место', () => {
    // Инвентарь забит, но трава и дерево уйдут — противоядию найдётся место.
    const inv = new Inventory(2);
    inv.add('herb', 2);
    inv.add('wood', 1);
    expect(craft(antidote, [inv], [inv], 1)).toBe(true);
    expect(inv.count('antidote')).toBe(1);
  });

  it('некуда положить — не крафтит и ничего не тратит', () => {
    const inv = new Inventory(1);
    const safe = new Inventory(1);
    inv.add('stone', 20);
    safe.add('iron_ore', 1);
    const tiny = { ...antidote, ingredients: [{ item: 'iron_ore' as const, count: 1 }] };
    // Руда уходит из сейфа — там освобождается место, значит крафт возможен.
    expect(checkCraft(tiny, [safe], [inv, safe], 1).ok).toBe(true);
    const blocked = { ...antidote, ingredients: [{ item: 'stone' as const, count: 1 }] };
    expect(checkCraft(blocked, [inv], [inv], 1)).toEqual({ ok: false, reason: 'noSpace' });
  });
});

describe('печь', () => {
  it('2 руды + дерево → слиток; слитки открывают рецепты ур. 2', () => {
    const inv = new Inventory(10);
    inv.add('iron_ore', 4);
    inv.add('wood', 2);
    expect(craft(FURNACE_RECIPES.iron_ingot, [inv], [inv], 1)).toBe(true);
    expect(craft(FURNACE_RECIPES.iron_ingot, [inv], [inv], 1)).toBe(true);
    expect(inv.count('iron_ingot')).toBe(2);
    expect(inv.count('iron_ore')).toBe(0);
    expect(craft(FURNACE_RECIPES.iron_ingot, [inv], [inv], 1)).toBe(false);
  });
});
