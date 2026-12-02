import type { CorpseState, LocationSnapshot, PileState } from '../death/corpse.ts';
import type { EnergySave } from '../energy/Energy.ts';
import { type ItemId, isItemId, item } from '../items/catalog.ts';
import type { Stack } from '../items/Inventory.ts';

/**
 * Проверка частей сейва — общая для клиента (загрузка) и сервера (вылазки, T-605).
 * Сейв приходит из хранилища или по сети: битые части превращаются в пустые, а не ломают игру.
 */

export interface ProgressSave {
  bosses: string[];
  victories: number[];
}

/** Битый слот превращается в пустой. */
export function validSlot(slot: unknown): Stack | null {
  if (typeof slot !== 'object' || slot === null) return null;
  const { id, count } = slot as { id?: unknown; count?: unknown };
  if (typeof id !== 'string' || !isItemId(id)) return null;
  if (typeof count !== 'number' || !Number.isInteger(count) || count <= 0) return null;
  return { id, count };
}

export function validItem(value: unknown, kind?: 'weapon' | 'armor' | 'rune'): ItemId | null {
  if (typeof value !== 'string' || !isItemId(value)) return null;
  return !kind || item(value).kind === kind ? value : null;
}

export function validEnergy(value: unknown): EnergySave | undefined {
  const e = value as Partial<EnergySave> | null | undefined;
  return e && typeof e.value === 'number' && typeof e.anchorMs === 'number'
    ? { value: e.value, anchorMs: e.anchorMs }
    : undefined;
}

export function validProgress(value: unknown): ProgressSave {
  const p = (typeof value === 'object' && value !== null ? value : {}) as Partial<ProgressSave>;
  return {
    bosses: Array.isArray(p.bosses)
      ? p.bosses.filter((b): b is string => typeof b === 'string')
      : [],
    victories: Array.isArray(p.victories)
      ? p.victories.filter((t): t is number => typeof t === 'number' && Number.isFinite(t))
      : [],
  };
}

function validPile(value: unknown): PileState[] {
  if (typeof value !== 'object' || value === null) return [];
  const p = value as Partial<PileState>;
  if (typeof p.x !== 'number' || typeof p.y !== 'number') return [];
  const stacks = Array.isArray(p.stacks)
    ? p.stacks.map(validSlot).filter((s): s is Stack => s !== null)
    : [];
  if (stacks.length === 0) return [];
  return [{ x: p.x, y: p.y, name: typeof p.name === 'string' ? p.name : 'Добыча', stacks }];
}

export function validCorpse(value: unknown): CorpseState | null {
  if (typeof value !== 'object' || value === null) return null;
  const c = value as Partial<CorpseState>;
  if (typeof c.locationId !== 'string' || typeof c.x !== 'number' || typeof c.y !== 'number') {
    return null;
  }
  const stacks = Array.isArray(c.stacks)
    ? c.stacks.map(validSlot).filter((s): s is Stack => s !== null)
    : [];
  if (stacks.length === 0) return null;
  const snap = c.snapshot as Partial<LocationSnapshot> | undefined;
  const snapshot: LocationSnapshot = {
    chests: Array.isArray(snap?.chests)
      ? snap.chests.map((ch) =>
          Array.isArray(ch) ? ch.map(validSlot).filter((s): s is Stack => s !== null) : null,
        )
      : [],
    deadMobs: Array.isArray(snap?.deadMobs)
      ? snap.deadMobs.filter((i): i is number => Number.isInteger(i))
      : [],
    seed: Number.isInteger(snap?.seed) ? (snap?.seed as number) : null,
    night: snap?.night === true,
    piles: Array.isArray(snap?.piles) ? snap.piles.flatMap(validPile) : [],
    bonfiresUsed: Array.isArray(snap?.bonfiresUsed)
      ? snap.bonfiresUsed.filter((i): i is number => Number.isInteger(i))
      : [],
  };
  const expiresAtMs = typeof c.expiresAtMs === 'number' ? c.expiresAtMs : null;
  const corpse: CorpseState = {
    locationId: c.locationId,
    x: c.x,
    y: c.y,
    stacks,
    snapshot,
    expiresAtMs,
  };
  if (c.atEntrance === true) corpse.atEntrance = true;
  return corpse;
}

/** Слоты хранилища; не массив — пусто. */
export function validSlots(value: unknown): (Stack | null)[] {
  return Array.isArray(value) ? value.map(validSlot) : [];
}
