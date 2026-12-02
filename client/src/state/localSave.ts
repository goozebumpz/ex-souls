import type { CorpseState, LocationSnapshot, PileState } from '@ex-souls/shared/death/corpse.ts';
import type { EnergySave } from '@ex-souls/shared/energy/Energy.ts';
import type { FoodBuffSave } from '@ex-souls/shared/food/FoodBuff.ts';
import type { HomeSave } from '@ex-souls/shared/home/HomeState.ts';
import { type ItemId, isItemId, item } from '@ex-souls/shared/items/catalog.ts';
import type { Stack } from '@ex-souls/shared/items/Inventory.ts';
import type { GardenSave } from '../home/Garden.ts';
import type { MerchantSave } from '../merchant/Merchant.ts';

/** Игрок: инвентарь вылазки, экипировка, быстрые слоты, останки. */
export interface PlayerSave {
  inventory: (Stack | null)[];
  weapon: ItemId | null;
  armor: ItemId | null;
  /** Слоты рун (PRD §8); нет в старых сейвах. */
  runes: (ItemId | null)[];
  quick: (ItemId | null)[];
  quickSelected: number;
  corpse: CorpseState | null;
}

/**
 * Временное локальное сохранение (localStorage) до серверных сейвов (T-603).
 * Хранилище может быть недоступно или содержать мусор — тогда битые части игнорируются.
 */
export interface LocalSave {
  version: 1;
  energy?: EnergySave;
  home?: HomeSave;
  /** Слоты сейфа (null — пустой). */
  safe?: (Stack | null)[];
  /** Нет — новая игра: выдаётся стартовый набор. */
  player?: PlayerSave;
  /** Уровни построек дома (0 — не построено). */
  buildings?: Record<string, number>;
  /** Посадки на грядках; битые записи отбрасывает `Garden`. */
  garden?: GardenSave;
  /** Баф от еды; битый отбрасывает `FoodBuff`. */
  foodBuff?: FoodBuffSave | null;
  /** Прогресс мира: побеждённые боссы и моменты побед (откат стадии чумы, PRD §5.2). */
  progress?: ProgressSave;
  /** Найденные записки (журнал, PRD §11). */
  journal?: string[];
  /** Кошелёк (PRD §10). */
  coins?: number;
  /** Дневные лимиты торговца. */
  merchant?: MerchantSave;
}

export interface ProgressSave {
  bosses: string[];
  victories: number[];
}

const KEY = 'ex-souls.save.v1';

export function loadLocalSave(): LocalSave | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<LocalSave>;
    if (data.version !== 1) return null;
    const energy = data.energy;
    const validEnergy =
      energy && typeof energy.value === 'number' && typeof energy.anchorMs === 'number';
    const home = data.home;
    const validHome =
      home &&
      typeof home.day === 'number' &&
      typeof home.harvests === 'number' &&
      typeof home.respawnAt === 'object' &&
      home.respawnAt !== null;
    return {
      version: 1,
      energy: validEnergy ? energy : undefined,
      home: validHome ? home : undefined,
      safe: Array.isArray(data.safe) ? data.safe.map(validSlot) : undefined,
      player: validPlayer(data.player),
      buildings:
        typeof data.buildings === 'object' && data.buildings !== null ? data.buildings : undefined,
      garden: typeof data.garden === 'object' && data.garden !== null ? data.garden : undefined,
      foodBuff: data.foodBuff ?? null,
      progress: validProgress(data.progress),
      coins:
        typeof data.coins === 'number' && Number.isFinite(data.coins) ? Math.max(0, data.coins) : 0,
      merchant:
        typeof data.merchant === 'object' && data.merchant !== null ? data.merchant : undefined,
      journal: Array.isArray(data.journal)
        ? data.journal.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return null;
  }
}

function validProgress(value: unknown): ProgressSave {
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

/** Сейв как есть, без проверки — для переноса на сервер (T-603). null — нет или битый JSON. */
export function readRawSave(): unknown {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

/** Положить сейв с сервера в локальный кеш; проверку делает `loadLocalSave` при загрузке. */
export function writeRawSave(save: unknown): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Нет хранилища — игра начнётся с нуля, а сервер сохранит прогресс дальше.
  }
}

export function writeLocalSave(save: LocalSave): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Не сохранилось — прогресс потеряется при перезагрузке, игра продолжает работать.
  }
}

/** Битый слот превращается в пустой, а не ломает загрузку. */
function validSlot(slot: unknown): Stack | null {
  if (typeof slot !== 'object' || slot === null) return null;
  const { id, count } = slot as { id?: unknown; count?: unknown };
  if (typeof id !== 'string' || !isItemId(id)) return null;
  if (typeof count !== 'number' || !Number.isInteger(count) || count <= 0) return null;
  return { id, count };
}

function validItem(value: unknown, kind?: 'weapon' | 'armor' | 'rune'): ItemId | null {
  if (typeof value !== 'string' || !isItemId(value)) return null;
  return !kind || item(value).kind === kind ? value : null;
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
  return { locationId: c.locationId, x: c.x, y: c.y, stacks, snapshot, expiresAtMs };
}

function validPlayer(value: unknown): PlayerSave | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const p = value as Partial<PlayerSave>;
  return {
    inventory: Array.isArray(p.inventory) ? p.inventory.map(validSlot) : [],
    weapon: validItem(p.weapon, 'weapon'),
    armor: validItem(p.armor, 'armor'),
    runes: Array.isArray(p.runes) ? p.runes.map((r) => validItem(r, 'rune')) : [],
    quick: Array.isArray(p.quick) ? p.quick.map((q) => validItem(q)) : [],
    quickSelected: Number.isInteger(p.quickSelected) ? (p.quickSelected as number) : 0,
    corpse: validCorpse(p.corpse),
  };
}
