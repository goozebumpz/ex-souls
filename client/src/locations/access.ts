import { type CorpseState, entryTerms } from '../death/corpse.ts';
import type { ItemId } from '../items/catalog.ts';
import type { LocationInfo, UnlockCondition } from './config.ts';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

/** Открыто ли по условию, пояснение для игрока и (для окна) сколько до смены состояния. */
export interface UnlockState {
  open: boolean;
  text: string;
  /** Для окна по расписанию: мс до закрытия (если открыто) или до открытия. */
  msToChange?: number;
}

export interface AccessContext {
  nowMs: number;
  energy: number;
  /** Предмет есть в инвентаре или сейфе. */
  hasItem: (id: ItemId) => boolean;
  itemName: (id: ItemId) => string;
  corpse: CorpseState | null;
  inventoryEmpty: boolean;
}

export function checkUnlock(cond: UnlockCondition, ctx: AccessContext): UnlockState {
  switch (cond.kind) {
    case 'always':
      return { open: true, text: 'открыто' };
    case 'item': {
      const name = ctx.itemName(cond.item);
      return ctx.hasItem(cond.item)
        ? { open: true, text: `есть ключ: ${name}` }
        : { open: false, text: `нужен ключ: ${name}` };
    }
    case 'dailyWindow': {
      const start = cond.startHourUtc * HOUR;
      const length = cond.hours * HOUR;
      // Сколько прошло от начала сегодняшнего окна (по UTC), в пределах суток.
      const sinceStart = (((ctx.nowMs - start) % DAY) + DAY) % DAY;
      return sinceStart < length
        ? { open: true, text: 'окно открыто', msToChange: length - sinceStart }
        : { open: false, text: 'откроется', msToChange: DAY - sinceStart };
    }
  }
}

/**
 * Когда окно откроется в следующий раз (строго после `nowMs`); null — у условия нет окна.
 * Останки во временной локации живут до этого момента (PRD §4).
 */
export function nextWindowStart(cond: UnlockCondition, nowMs: number): number | null {
  if (cond.kind !== 'dailyWindow') return null;
  const start = cond.startHourUtc * HOUR;
  const sinceStart = (((nowMs - start) % DAY) + DAY) % DAY;
  return nowMs + (DAY - sinceStart);
}

export type LocationAccess =
  /** Карты ещё нет: видно в списке, войти нельзя; условие показывается заранее. */
  | { kind: 'soon'; unlock: UnlockState }
  | { kind: 'locked'; unlock: UnlockState }
  | { kind: 'corpseRun'; unlock: UnlockState }
  /** Вход за энергию; `withItems` — здесь останки, но инвентарь не пуст. */
  | { kind: 'paid'; cost: number; enough: boolean; withItems: boolean; unlock: UnlockState };

/**
 * Можно ли войти и на каких условиях (PRD §3, §4, §9.2). Забег за вещами пускает и в закрытую
 * по расписанию локацию: труп во временной локации — T-503/T-505.
 */
export function locationAccess(id: string, info: LocationInfo, ctx: AccessContext): LocationAccess {
  const unlock = checkUnlock(info.unlock, ctx);
  if (!info.playable) return { kind: 'soon', unlock };
  const terms = entryTerms(id, info.energyCost, ctx.corpse, ctx.inventoryEmpty);
  if (terms.kind === 'corpseRun') return { kind: 'corpseRun', unlock };
  if (!unlock.open) return { kind: 'locked', unlock };
  return {
    kind: 'paid',
    cost: terms.cost,
    enough: ctx.energy >= terms.cost,
    withItems: terms.kind === 'paidWithItems',
    unlock,
  };
}
