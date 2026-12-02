import { ALTAR_RECIPES } from '@ex-souls/shared/crafting/recipes.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import { MAX_RUNE_RANK, SPELLS, spellEffect } from '@ex-souls/shared/magic/spells.ts';
import { describe, expect, it } from 'vitest';
import { checkCraft, craft } from '../crafting/craft.ts';
import { Equipment } from '../items/Equipment.ts';
import { RuneCaster } from './RuneCaster.ts';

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

describe('Ранги рун (T-403)', () => {
  it('сила растёт с рангом, мана и откат — нет', () => {
    expect(spellEffect('purify', 1)).toEqual({ kind: 'cureInfection', amount: 25 });
    expect(spellEffect('purify', 2).amount).toBe(35);
    expect(spellEffect('purify', 3).amount).toBe(45);
    expect(spellEffect('ward', 3)).toEqual({ kind: 'ward', amount: 54, durationMs: 8000 });
    // Ранг за пределами — обрезается.
    expect(spellEffect('mend', MAX_RUNE_RANK + 1)).toEqual(spellEffect('mend', MAX_RUNE_RANK));
  });

  it('руна ранга: то же заклинание, ранг в слоте', () => {
    const def = item('rune_mend_3');
    expect(def.kind === 'rune' && def.spell === 'mend' && def.rank === 3).toBe(true);
    expect(def.name).toBe('Руна исцеления III');
    const e = new Equipment();
    e.runes[0] = 'rune_mend_3';
    expect(e.spellIn(0)).toBe('mend');
    expect(e.runeRank(0)).toBe(3);
    expect(e.runeRank(1)).toBe(0);
  });

  it('улучшение: руна + ресурсы → следующий ранг; ранг 3 — алтарь ур. 2', () => {
    const safe = new Inventory(10);
    safe.add('rune_ward', 1);
    safe.add('iron_ingot', 6);
    safe.add('herb', 9);
    // Ранг 3 — с эссенцией Хранителя (босс, T-504).
    safe.add('keeper_essence', 1);
    const inv = new Inventory(5);
    const up2 = ALTAR_RECIPES.rune_ward_2;
    const up3 = ALTAR_RECIPES.rune_ward_3;
    expect(craft(up2, [safe, inv], [inv, safe], 1)).toBe(true);
    expect(safe.count('rune_ward')).toBe(0);
    expect(inv.count('rune_ward_2')).toBe(1);
    expect(checkCraft(up3, [safe, inv], [inv, safe], 1)).toEqual({
      ok: false,
      reason: 'tier',
      needTier: 2,
    });
    expect(craft(up3, [safe, inv], [inv, safe], 2)).toBe(true);
    expect(inv.count('rune_ward_2')).toBe(0);
    expect(inv.count('rune_ward_3')).toBe(1);
  });
});
