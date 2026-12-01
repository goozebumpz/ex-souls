import { type ItemId, stackLimit } from './catalog.ts';

export interface Stack {
  id: ItemId;
  count: number;
}

/** Инвентарь вылазки: фиксированное число слотов, стопки до лимита предмета. */
export class Inventory {
  readonly slots: (Stack | null)[];

  constructor(size = 20) {
    this.slots = Array.from({ length: size }, () => null);
  }

  get size(): number {
    return this.slots.length;
  }

  get usedSlots(): number {
    return this.slots.filter(Boolean).length;
  }

  count(id: ItemId): number {
    return this.slots.reduce((sum, s) => sum + (s?.id === id ? s.count : 0), 0);
  }

  /** Сколько штук ещё поместится. */
  spaceFor(id: ItemId): number {
    const limit = stackLimit(id);
    return this.slots.reduce((sum, s) => {
      if (!s) return sum + limit;
      return s.id === id ? sum + (limit - s.count) : sum;
    }, 0);
  }

  /** Кладёт предметы: сначала добивает стопки, потом занимает пустые слоты. Возвращает, сколько не влезло. */
  add(id: ItemId, count: number): number {
    const limit = stackLimit(id);
    let left = count;
    for (const s of this.slots) {
      if (left === 0) break;
      if (s?.id !== id || s.count >= limit) continue;
      const put = Math.min(limit - s.count, left);
      s.count += put;
      left -= put;
    }
    for (let i = 0; i < this.slots.length && left > 0; i++) {
      if (this.slots[i]) continue;
      const put = Math.min(limit, left);
      this.slots[i] = { id, count: put };
      left -= put;
    }
    return left;
  }

  /** Забирает предметы, начиная с последних стопок. Возвращает, сколько удалось забрать. */
  remove(id: ItemId, count: number): number {
    let left = count;
    for (let i = this.slots.length - 1; i >= 0 && left > 0; i--) {
      const s = this.slots[i];
      if (s?.id !== id) continue;
      const take = Math.min(s.count, left);
      s.count -= take;
      left -= take;
      if (s.count === 0) this.slots[i] = null;
    }
    return count - left;
  }

  /** Вынимает стопку из слота целиком. */
  takeAt(index: number): Stack | null {
    const s = this.slots[index] ?? null;
    this.slots[index] = null;
    return s;
  }

  /** Перекладывает слот from в to: одинаковые предметы сливаются, разные меняются местами. */
  move(from: number, to: number): void {
    if (from === to) return;
    const a = this.slots[from];
    const b = this.slots[to];
    if (!a) return;
    if (b && b.id === a.id) {
      const put = Math.min(stackLimit(a.id) - b.count, a.count);
      b.count += put;
      a.count -= put;
      if (a.count === 0) this.slots[from] = null;
      return;
    }
    this.slots[from] = b ?? null;
    this.slots[to] = a;
  }

  clear(): void {
    this.slots.fill(null);
  }

  /** Добавить пустые слоты (улучшение сейфа). Уменьшать нельзя — вещи не должны пропадать. */
  grow(size: number): void {
    while (this.slots.length < size) this.slots.push(null);
  }
}
