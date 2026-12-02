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
  /** Побеждён ли босс и как его зовут. */
  bossDefeated?: (id: string) => boolean;
  bossName?: (id: string) => string;
  /** Стадия чумы мира сейчас. */
  plagueStage?: number;
  /** Ручной переключатель включён. */
  manual?: (flag: string) => boolean;
  /** Отладка (PRD §9.2: «включить для теста»): эти локации открыты без условий. */
  forcedOpen?: ReadonlySet<string>;
}

const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

type Window = Extract<UnlockCondition, { kind: 'dailyWindow' }>;

/** Начала окон рядом с `nowMs` (вчера … через неделю) с учётом дней недели. */
function windowStarts(cond: Window, nowMs: number): number[] {
  const dayStart = Math.floor(nowMs / DAY) * DAY;
  const starts: number[] = [];
  for (let k = -1; k <= 8; k++) {
    const s = dayStart + k * DAY + cond.startHourUtc * HOUR;
    if (!cond.days || cond.days.includes(new Date(s).getUTCDay())) starts.push(s);
  }
  return starts;
}

function checkWindow(cond: Window, nowMs: number): UnlockState {
  const length = cond.hours * HOUR;
  const starts = windowStarts(cond, nowMs);
  const current = starts.find((s) => s <= nowMs && nowMs < s + length);
  const days = cond.days ? ` (${cond.days.map((d) => WEEKDAYS[d] ?? d).join(', ')})` : '';
  if (current !== undefined)
    return { open: true, text: `окно открыто${days}`, msToChange: current + length - nowMs };
  const next = starts.find((s) => s > nowMs);
  return next === undefined
    ? { open: false, text: `окно${days} не по расписанию` }
    : { open: false, text: `окно${days} откроется`, msToChange: next - nowMs };
}

/** Комбинация: открыто ли и когда изменится (если это можно сказать по таймерам частей). */
function combine(kind: 'all' | 'any', parts: UnlockState[]): UnlockState {
  const open = kind === 'all' ? parts.every((p) => p.open) : parts.some((p) => p.open);
  const glue = kind === 'all' ? ' и ' : ' или ';
  const text = parts.map((p) => p.text).join(glue);
  // Состояние меняется, когда меняется решающая часть: у «И» — первая закрывающаяся (или последняя
  // открывающаяся), у «ИЛИ» — наоборот. Если решающая часть без таймера — таймера нет.
  const deciding = parts.filter((p) => p.open === open);
  const timers = deciding.map((p) => p.msToChange);
  const known = timers.every((t) => t !== undefined) ? (timers as number[]) : null;
  let msToChange: number | undefined;
  if (known && known.length > 0) {
    const closingAll = kind === 'all' && open;
    const openingAny = kind === 'any' && !open;
    msToChange = closingAll || openingAny ? Math.min(...known) : Math.max(...known);
  }
  return msToChange === undefined ? { open, text } : { open, text, msToChange };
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
    case 'dailyWindow':
      return checkWindow(cond, ctx.nowMs);
    case 'boss': {
      const name = ctx.bossName?.(cond.boss) ?? cond.boss;
      return ctx.bossDefeated?.(cond.boss)
        ? { open: true, text: `побеждён ${name}` }
        : { open: false, text: `победить: ${name}` };
    }
    case 'stage': {
      const stage = ctx.plagueStage ?? 0;
      const ok = stage >= cond.min && (cond.max === undefined || stage <= cond.max);
      const range = cond.max === undefined ? `от ${cond.min}` : `${cond.min}–${cond.max}`;
      return { open: ok, text: `стадия чумы ${range} (сейчас ${stage})` };
    }
    case 'manual':
      return ctx.manual?.(cond.flag)
        ? { open: true, text: 'событие идёт' }
        : { open: false, text: 'ждёт события' };
    case 'all':
    case 'any': {
      const parts = cond.of.map((c) => {
        const st = checkUnlock(c, ctx);
        const nested = c.kind === 'all' || c.kind === 'any';
        return nested ? { ...st, text: `(${st.text})` } : st;
      });
      return combine(cond.kind, parts);
    }
  }
}

/** Есть ли в условии окно по расписанию — временная локация (PRD §4: правило трупа). */
export function isTemporary(cond: UnlockCondition): boolean {
  if (cond.kind === 'dailyWindow') return true;
  if (cond.kind === 'all' || cond.kind === 'any') return cond.of.some(isTemporary);
  return false;
}

/**
 * Когда окно откроется в следующий раз (строго после `nowMs`); null — у условия нет окна.
 * Останки во временной локации живут до этого момента (PRD §4).
 */
export function nextWindowStart(cond: UnlockCondition, nowMs: number): number | null {
  if (cond.kind === 'all' || cond.kind === 'any') {
    const all = cond.of
      .map((c) => nextWindowStart(c, nowMs))
      .filter((t): t is number => t !== null);
    return all.length > 0 ? Math.min(...all) : null;
  }
  if (cond.kind !== 'dailyWindow') return null;
  return windowStarts(cond, nowMs).find((s) => s > nowMs) ?? null;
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
  const unlock = ctx.forcedOpen?.has(id)
    ? { open: true, text: 'открыто для теста' }
    : checkUnlock(info.unlock, ctx);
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
