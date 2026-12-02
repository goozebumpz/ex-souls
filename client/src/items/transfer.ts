import { stackLimit } from '@ex-souls/shared/items/catalog.ts';
import type { Inventory } from '@ex-souls/shared/items/Inventory.ts';

/**
 * Переносит стопку между хранилищами (инвентарь ↔ сейф).
 * Без целевого слота — как подбор: добивает стопки, занимает пустые; что не влезло — остаётся на месте.
 * Со слотом: пустой — кладёт туда; тот же предмет — сливает до лимита; другой — меняет местами.
 * Возвращает, сколько штук перенесено (при обмене — размер перенесённой стопки).
 */
export function transferStack(
  from: Inventory,
  fromIndex: number,
  to: Inventory,
  toIndex?: number,
): number {
  const stack = from.slots[fromIndex];
  if (!stack) return 0;

  if (toIndex === undefined) {
    const left = to.add(stack.id, stack.count);
    const moved = stack.count - left;
    stack.count = left;
    if (left === 0) from.slots[fromIndex] = null;
    return moved;
  }

  if (from === to) {
    from.move(fromIndex, toIndex);
    return stack.count;
  }

  const target = to.slots[toIndex];
  if (!target) {
    to.slots[toIndex] = stack;
    from.slots[fromIndex] = null;
    return stack.count;
  }
  if (target.id === stack.id) {
    const moved = Math.min(stackLimit(stack.id) - target.count, stack.count);
    target.count += moved;
    stack.count -= moved;
    if (stack.count === 0) from.slots[fromIndex] = null;
    return moved;
  }
  to.slots[toIndex] = stack;
  from.slots[fromIndex] = target;
  return stack.count;
}

/** Всё из одного хранилища в другое (кнопка «всё в сейф»). Возвращает, сколько штук перенесено. */
export function transferAll(from: Inventory, to: Inventory): number {
  let moved = 0;
  for (let i = 0; i < from.size; i++) moved += transferStack(from, i, to);
  return moved;
}
