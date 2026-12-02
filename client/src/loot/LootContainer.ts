import type { Inventory, Stack } from '@ex-souls/shared/items/Inventory.ts';

/** Содержимое сундука или кучки на земле. Что не влезло в инвентарь — остаётся здесь. */
export class LootContainer {
  readonly stacks: Stack[];

  constructor(stacks: Stack[]) {
    this.stacks = stacks.map((s) => ({ ...s }));
  }

  get empty(): boolean {
    return this.stacks.length === 0;
  }

  /** Берёт стопку в инвентарь, сколько влезет. Возвращает, сколько взято. */
  take(index: number, inventory: Inventory): number {
    const stack = this.stacks[index];
    if (!stack) return 0;
    const left = inventory.add(stack.id, stack.count);
    const taken = stack.count - left;
    stack.count = left;
    if (left === 0) this.stacks.splice(index, 1);
    return taken;
  }

  /** Берёт всё, что влезет, сверху вниз — как в окне. Возвращает, сколько штук взято. */
  takeAll(inventory: Inventory): number {
    let taken = 0;
    let i = 0;
    while (i < this.stacks.length) {
      const before = this.stacks.length;
      taken += this.take(i, inventory);
      // Стопка забрана целиком — на её место сдвинулась следующая; иначе идём дальше.
      if (this.stacks.length === before) i++;
    }
    return taken;
  }
}
