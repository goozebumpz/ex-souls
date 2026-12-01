import { type ItemId, item } from './catalog.ts';
import type { Inventory } from './Inventory.ts';

export type EquipSlot = 'weapon' | 'armor';

/** Экипировка: сохраняется при смерти (PRD §4). Руны — T-401. */
export class Equipment {
  weapon: ItemId | null = null;
  armor: ItemId | null = null;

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

  /** Надевает предмет из слота инвентаря; снятое кладётся на его место. false — предмет не надевается. */
  equipFrom(inventory: Inventory, index: number): boolean {
    const stack = inventory.slots[index];
    if (!stack) return false;
    const kind = item(stack.id).kind;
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
}
