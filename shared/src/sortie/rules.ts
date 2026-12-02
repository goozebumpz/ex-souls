import { type CorpseState, EMPTY_SNAPSHOT } from '../death/corpse.ts';
import { Energy, type EnergySave } from '../energy/Energy.ts';
import { item } from '../items/catalog.ts';
import type { Stack } from '../items/Inventory.ts';
import { locationAccess, nextWindowStart } from '../locations/access.ts';
import { locationInfo } from '../locations/config.ts';
import { MANUAL_SWITCHES } from '../locations/switches.ts';
import { type OmenId, omenOf } from '../omen/omens.ts';
import { plagueStage } from '../plague/stage.ts';
import {
  type ProgressSave,
  validCorpse,
  validEnergy,
  validProgress,
  validSlots,
} from '../save/validate.ts';
import { nightFactor } from '../time/dayNight.ts';

/**
 * Вылазка на сервере (T-605, docs/server-plan.md §2): проверка входа, параметры, брошенная
 * вылазка. Чистые функции — их же можно запускать на клиенте в режиме разработки.
 */

/** Что из сейва нужно для решения о входе. */
export interface SortieFacts {
  energy: EnergySave | undefined;
  inventory: (Stack | null)[];
  safe: (Stack | null)[];
  corpse: CorpseState | null;
  progress: ProgressSave;
}

type SaveObject = Record<string, unknown>;

function asObject(value: unknown): SaveObject {
  return typeof value === 'object' && value !== null ? (value as SaveObject) : {};
}

export function readSortieFacts(save: unknown): SortieFacts {
  const s = asObject(save);
  const player = asObject(s.player);
  return {
    energy: validEnergy(s.energy),
    inventory: validSlots(player.inventory),
    safe: validSlots(s.safe),
    corpse: validCorpse(player.corpse),
    progress: validProgress(s.progress),
  };
}

export type StartRefusal = 'unknown' | 'soon' | 'locked' | 'energy';

export type StartDecision =
  | { ok: true; corpseRun: boolean; cost: number }
  | { ok: false; reason: StartRefusal };

const count = (slots: (Stack | null)[], id: string) =>
  slots.reduce((n, s) => n + (s?.id === id ? s.count : 0), 0);

/**
 * Можно ли войти (PRD §3, §4, §9.2): условие открытия, энергия, забег за вещами.
 * `forceOpen` — отладка («включить для теста»): условие открытия не проверяется.
 */
export function decideStart(
  locationId: string,
  facts: SortieFacts,
  nowMs: number,
  forceOpen = false,
): StartDecision {
  const info = locationInfo(locationId);
  if (!info) return { ok: false, reason: 'unknown' };
  const access = locationAccess(locationId, info, {
    nowMs,
    energy: new Energy(facts.energy ?? null, nowMs).current(nowMs),
    hasItem: (id) => count(facts.inventory, id) + count(facts.safe, id) > 0,
    itemName: (id) => item(id).name,
    corpse: facts.corpse,
    inventoryEmpty: facts.inventory.every((s) => s === null),
    bossDefeated: (id) => facts.progress.bosses.includes(id),
    plagueStage: plagueStage(nowMs, facts.progress.victories),
    manual: (flag) => MANUAL_SWITCHES[flag] === true,
    forcedOpen: forceOpen ? new Set([locationId]) : undefined,
  });
  switch (access.kind) {
    case 'soon':
      return { ok: false, reason: 'soon' };
    case 'locked':
      return { ok: false, reason: 'locked' };
    case 'corpseRun':
      return { ok: true, corpseRun: true, cost: 0 };
    case 'paid':
      return access.enough
        ? { ok: true, corpseRun: false, cost: access.cost }
        : { ok: false, reason: 'energy' };
  }
}

/** Параметры вылазки, которые выдаёт сервер: клиент их не бросает сам. */
export interface SortieParams {
  /** Сид вариантов содержимого и редких встреч. */
  seed: number;
  /** Ночь на входе (варианты с тегом `night`). */
  night: boolean;
  omen: OmenId;
  /** Стадия чумы мира на входе. */
  stage: number;
}

export function sortieParams(
  facts: SortieFacts,
  corpseRun: boolean,
  nowMs: number,
  rng: () => number = Math.random,
): SortieParams {
  // Забег за вещами — тот же вариант, что был при смерти.
  const snap = corpseRun ? facts.corpse?.snapshot : undefined;
  return {
    seed: snap?.seed ?? Math.floor(rng() * 0x1_0000_0000),
    night: snap?.seed != null ? snap.night : nightFactor(nowMs) >= 0.5,
    omen: omenOf(nowMs),
    stage: plagueStage(nowMs, facts.progress.victories),
  };
}

/** Списать энергию за вход в сейве. Возвращает новый сейв (исходный не меняется). */
export function spendEnergyInSave(save: unknown, cost: number, nowMs: number): SaveObject {
  const s = asObject(save);
  const energy = new Energy(validEnergy(s.energy) ?? null, nowMs);
  if (!energy.trySpend(cost, nowMs)) throw new Error('not enough energy');
  return { ...s, energy: energy.toSave(nowMs) };
}

/**
 * Брошенная вылазка (перезагрузка, закрытая вкладка) — смерть (docs/server-plan.md):
 * инвентарь вылазки — в останки у входа, прежние останки теряются (правило второй смерти),
 * во временной локации — до следующего открытия окна. Возвращает новый сейв.
 */
export function abandonSortie(
  save: unknown,
  locationId: string,
  params: Pick<SortieParams, 'seed' | 'night'>,
  nowMs: number,
): SaveObject {
  const s = asObject(save);
  const player = asObject(s.player);
  const inventory = validSlots(player.inventory);
  const stacks = inventory.filter((st): st is Stack => st !== null);
  const unlock = locationInfo(locationId)?.unlock;
  const corpse: CorpseState | null =
    stacks.length > 0
      ? {
          locationId,
          x: 0,
          y: 0,
          atEntrance: true,
          stacks,
          snapshot: { ...EMPTY_SNAPSHOT, seed: params.seed, night: params.night },
          expiresAtMs: unlock ? nextWindowStart(unlock, nowMs) : null,
        }
      : null;
  return {
    ...s,
    player: { ...player, inventory: inventory.map(() => null), corpse },
  };
}
