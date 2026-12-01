import { describe, expect, it } from 'vitest';
import { Equipment } from '../items/Equipment.ts';
import { Inventory } from '../items/Inventory.ts';
import { RuneCaster } from './RuneCaster.ts';
import { SPELLS } from './spells.ts';

const COST = SPELLS.purify.manaCost;
const CD = SPELLS.purify.cooldownMs;

describe('RuneCaster', () => {
  it('пустой слот, нехватка маны, откат', () => {
    const c = new RuneCaster();
    expect(c.check(0, null, 50, 0)).toEqual({ ok: false, reason: 'empty' });
    expect(c.check(0, 'purify', COST - 1, 0)).toEqual({ ok: false, reason: 'mana', need: COST });
    expect(c.check(0, 'purify', COST, 0)).toEqual({ ok: true, spell: 'purify' });
    c.startCooldown(0, 'purify', 1000);
    expect(c.check(0, 'purify', 50, 1000 + CD / 2)).toEqual({
      ok: false,
      reason: 'cooldown',
      msLeft: CD / 2,
    });
    expect(c.cooldownRatio(0, 'purify', 1000 + CD / 2)).toBe(0.5);
    expect(c.check(0, 'purify', 50, 1000 + CD).ok).toBe(true);
  });

  it('откаты слотов независимы', () => {
    const c = new RuneCaster();
    c.startCooldown(0, 'purify', 0);
    expect(c.check(1, 'purify', 50, 0).ok).toBe(true);
  });
});

describe('Equipment: руны', () => {
  it('надевается в свободный слот, при занятых — меняется с первым', () => {
    const e = new Equipment();
    const inv = new Inventory(5);
    inv.add('rune_purify', 3);
    expect(e.equipFrom(inv, 0)).toBe(true);
    expect(e.runes).toEqual(['rune_purify', null]);
    expect(e.equipFrom(inv, 1)).toBe(true);
    expect(e.runes).toEqual(['rune_purify', 'rune_purify']);
    expect(inv.count('rune_purify')).toBe(1);
    // Оба заняты: руна встаёт в первый слот, прежняя — на её место в инвентаре.
    expect(e.equipFrom(inv, 2)).toBe(true);
    expect(inv.slots[2]).toEqual({ id: 'rune_purify', count: 1 });
  });

  it('снимается в инвентарь; заклинание слота', () => {
    const e = new Equipment();
    e.runes[1] = 'rune_purify';
    expect(e.spellIn(1)).toBe('purify');
    expect(e.spellIn(0)).toBeNull();
    const inv = new Inventory(2);
    expect(e.unequipRune(1, inv)).toBe(true);
    expect(e.runes[1]).toBeNull();
    expect(inv.count('rune_purify')).toBe(1);
  });
});
