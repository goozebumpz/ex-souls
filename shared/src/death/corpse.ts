import type { Inventory, Stack } from '../items/Inventory.ts';

/**
 * Состояние локации на момент смерти: при забеге за вещами зачищенное не возрождается (PRD §4).
 * Индексы — порядок объектов на карте.
 */
export interface LocationSnapshot {
  /** Содержимое сундуков: null — не открывался, массив — что осталось (пустой — обчищен). */
  chests: (Stack[] | null)[];
  /** Убитые мобы. */
  deadMobs: number[];
  /** Сид вариантов содержимого и была ли ночь на входе: забег повторяет тот же набор (T-501). */
  seed: number | null;
  night: boolean;
  /** Лут на земле: выпавший с мобов и выброшенный. */
  piles: PileState[];
  /** Костры, у которых уже отдыхали. */
  bonfiresUsed: number[];
}

export interface PileState {
  x: number;
  y: number;
  name: string;
  stacks: Stack[];
}

/** Труп игрока: инвентарь вылазки на месте смерти (PRD §4). */
export interface CorpseState {
  locationId: string;
  x: number;
  y: number;
  stacks: Stack[];
  snapshot: LocationSnapshot;
  /**
   * Временная локация (PRD §4): останки хранятся до следующего открытия окна, потом исчезают.
   * null — постоянная локация, лежат до подбора.
   */
  expiresAtMs: number | null;
  /**
   * Место смерти неизвестно (вылазка брошена — перезагрузка, закрытая вкладка, T-605):
   * останки лежат у входа в локацию, `x`/`y` не используются.
   */
  atEntrance?: boolean;
}

export const EMPTY_SNAPSHOT: LocationSnapshot = {
  chests: [],
  deadMobs: [],
  seed: null,
  night: false,
  piles: [],
  bonfiresUsed: [],
};

/**
 * Смерть: весь инвентарь вылазки переходит в труп, инвентарь пустеет. Экипировка не трогается.
 * Труп один: новая смерть заменяет старый — вещи из старого пропадают (правило второй смерти).
 * Пустой инвентарь — трупа нет.
 */
export function dropInventoryOnDeath(
  inventory: Inventory,
  locationId: string,
  x: number,
  y: number,
  snapshot: LocationSnapshot = EMPTY_SNAPSHOT,
): CorpseState | null {
  const stacks = inventory.slots.filter((s): s is Stack => s !== null).map((s) => ({ ...s }));
  inventory.clear();
  return stacks.length > 0 ? { locationId, x, y, stacks, snapshot, expiresAtMs: null } : null;
}

export type EntryTerms =
  /** Обычный вход за энергию. */
  | { kind: 'paid'; cost: number }
  /** Забег за вещами: бесплатно, зачищенное не возрождается. */
  | { kind: 'corpseRun' }
  /** Труп здесь, но в инвентаре есть вещи — бесплатный вход недоступен, только за энергию. */
  | { kind: 'paidWithItems'; cost: number };

/**
 * Условия входа в локацию (PRD §4): бесплатно — только в локацию с трупом и с пустым инвентарём.
 */
export function entryTerms(
  locationId: string,
  cost: number,
  corpse: CorpseState | null,
  inventoryEmpty: boolean,
): EntryTerms {
  if (corpse?.locationId !== locationId) return { kind: 'paid', cost };
  return inventoryEmpty ? { kind: 'corpseRun' } : { kind: 'paidWithItems', cost };
}
