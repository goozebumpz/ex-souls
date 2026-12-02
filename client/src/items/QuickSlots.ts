import type { ItemId } from '@ex-souls/shared/items/catalog.ts';

/** Быстрые слоты: ссылки на расходники в инвентаре (количество — из инвентаря). */
export class QuickSlots {
  readonly slots: (ItemId | null)[];
  /** Выбранный слот (геймпад: Y — переключить, X — использовать). */
  selected = 0;

  constructor(size = 4) {
    this.slots = Array.from({ length: size }, () => null);
  }

  /** Назначает предмет в слот; повторное назначение того же — снимает. Один предмет — в одном слоте. */
  assign(index: number, id: ItemId): void {
    if (this.slots[index] === id) {
      this.slots[index] = null;
      return;
    }
    for (let i = 0; i < this.slots.length; i++) if (this.slots[i] === id) this.slots[i] = null;
    this.slots[index] = id;
  }

  cycle(): void {
    this.selected = (this.selected + 1) % this.slots.length;
  }
}
