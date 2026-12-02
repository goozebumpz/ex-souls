import { type ItemId, item } from '@ex-souls/shared/items/catalog.ts';
import type { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import type { SpellId } from '@ex-souls/shared/magic/spells.ts';
import { RUNE_SLOTS } from '../magic/RuneCaster.ts';

export type EquipSlot = 'weapon' | 'armor';

/** Экипировка: оружие, броня, 2 руны (PRD §8). Сохраняется при смерти (PRD §4). */
export class Equipment {
  weapon: ItemId | null = null;
  armor: ItemId | null = null;
  readonly runes: (ItemId | null)[] = Array(RUNE_SLOTS).fill(null);

  get weaponDamage(): number | null {
    if (!this.weapon) return null;
    const def = item(this.weapon);
    return def.kind === 'weapon' ? def.damage : null;
  }

  get armorReduction(): number {
    if (!this.armor) return 0;
    const def = item(this.armor);
    return def.kind === 'armor' ? def.reduction : 0;
  }

  /** Заклинание руны в слоте (null — слот пуст). */
  spellIn(slot: number): SpellId | null {
    const id = this.runes[slot];
    if (!id) return null;
    const def = item(id);
    return def.kind === 'rune' ? def.spell : null;
  }

  /** Ранг руны в слоте (0 — слот пуст). */
  runeRank(slot: number): number {
    const id = this.runes[slot];
    if (!id) return 0;
    const def = item(id);
    return def.kind === 'rune' ? def.rank : 0;
  }

  /**
   * Надевает предмет из слота инвентаря; снятое кладётся на его место. Руна встаёт в свободный
   * слот рун, а если оба заняты — в первый. false — предмет не надевается.
   */
  equipFrom(inventory: Inventory, index: number): boolean {
    const stack = inventory.slots[index];
    if (!stack) return false;
    const kind = item(stack.id).kind;
    if (kind === 'rune') {
      const free = this.runes.indexOf(null);
      const slot = free === -1 ? 0 : free;
      const previous = this.runes[slot] ?? null;
      this.runes[slot] = stack.id;
      inventory.slots[index] = previous ? { id: previous, count: 1 } : null;
      return true;
    }
    if (kind !== 'weapon' && kind !== 'armor') return false;
    const previous = this[kind];
    this[kind] = stack.id;
    inventory.slots[index] = previous ? { id: previous, count: 1 } : null;
    return true;
  }

  /** Снимает предмет в инвентарь. false — нет места. */
  unequip(slot: EquipSlot, inventory: Inventory): boolean {
    const id = this[slot];
    if (!id) return false;
    if (inventory.add(id, 1) > 0) return false;
    this[slot] = null;
    return true;
  }

  /** Снимает руну в инвентарь. false — слот пуст или нет места. */
  unequipRune(slot: number, inventory: Inventory): boolean {
    const id = this.runes[slot];
    if (!id) return false;
    if (inventory.add(id, 1) > 0) return false;
    this.runes[slot] = null;
    return true;
  }
}
