import type { ItemId } from '../items/catalog.ts';

/**
 * Условие открытия локации (PRD §9.2): расписание, ключ, босс, стадия чумы, ручной
 * переключатель и любые их комбинации И/ИЛИ. Позже — редактор в админке (T-702).
 */
export type UnlockCondition =
  | { kind: 'always' }
  /** Предмет-ключ в инвентаре или сейфе. */
  | { kind: 'item'; item: ItemId }
  /**
   * Окно по расписанию UTC (PRD §9.1: одинаково для всех, по серверному времени — T-602).
   * Открыто с `startHourUtc` на `hours` часов; `days` — дни недели UTC (0 — воскресенье),
   * по умолчанию каждый день.
   */
  | { kind: 'dailyWindow'; startHourUtc: number; hours: number; days?: number[] }
  /** Побеждён босс (id из boss/keeper.ts). */
  | { kind: 'boss'; boss: string }
  /** Стадия чумы мира не ниже `min` (и не выше `max`, если задано). */
  | { kind: 'stage'; min: number; max?: number }
  /** Ручной переключатель администратора (locations/switches.ts; позже — с сервера). */
  | { kind: 'manual'; flag: string }
  | { kind: 'all'; of: readonly UnlockCondition[] }
  | { kind: 'any'; of: readonly UnlockCondition[] };

export interface LocationInfo {
  name: string;
  /** 0 — дом, 1…4 — сложность (PRD §3). */
  difficulty: number;
  /** Энергия на вход; покрывает дорогу туда и обратно. */
  energyCost: number;
  /** Целевая вероятность смерти 0…1 (PRD §3) — показывается игроку как «риск». */
  risk: number;
  /** Что там можно найти (PRD §3). */
  reward: string;
  /** За сколько минут заражение доходит до 100% (PRD §5.1: 12/9/7 на сложности 1/2/3). */
  infectionMinutesToFull: number;
  unlock: UnlockCondition;
  /** Есть ли карта: локации без карты видны в списке, но войти нельзя (контент — этап 5). */
  playable: boolean;
  /** Может ли прийти Безликий (PRD §5.4: не на арене босса). */
  faceless: boolean;
  /** Ключ Tiled-карты (`maps/<map>.tmj`) — шаблон локации. */
  map: string;
  /** Варианты (PRD §9.1): сколько точек появляется из каждой группы `pool` шаблона. */
  pools: Record<string, number>;
}

/** Локации MVP (PRD §3, §9.3). Позже — конфиг с сервера и редактор в админке (T-501, T-702). */
export const LOCATIONS = {
  village: {
    name: 'Заражённая деревня',
    difficulty: 1,
    energyCost: 15,
    risk: 0.1,
    reward: 'базовый лут, железо, трава, записки о деревне',
    infectionMinutesToFull: 12,
    unlock: { kind: 'always' },
    playable: true,
    faceless: true,
    map: 'village',
    pools: { yard: 2, patrol: 2 },
  },
  swamp: {
    name: 'Болота',
    difficulty: 2,
    energyCost: 30,
    risk: 0.25,
    reward: 'хороший лут, руны, редкие ингредиенты',
    infectionMinutesToFull: 9,
    // Постоянная зона, открывается прогрессом (PRD §9.1): после Хранителя.
    unlock: { kind: 'boss', boss: 'keeper' },
    playable: false,
    faceless: true,
    map: 'swamp',
    pools: {},
  },
  crypt: {
    // Имена — по лору (lore.md); «временный» — тип локации (окно раз в сутки), а не название.
    name: 'Склеп Золы',
    difficulty: 3,
    energyCost: 40,
    risk: 0.35,
    reward: 'печать склепа (ключ к храму Колодца), Зольный клинок, руны',
    infectionMinutesToFull: 7,
    unlock: { kind: 'dailyWindow', startHourUtc: 18, hours: 3 },
    playable: true,
    faceless: true,
    map: 'crypt',
    pools: { nave: 2, side: 1 },
  },
  arena: {
    name: 'Храм Колодца Леса',
    // PRD §3: арена — 3–4; очень сложная: 1 талисман, дальше — воскрешение за монеты (§4).
    difficulty: 4,
    energyCost: 45,
    risk: 0.45,
    reward: 'Чумной хранитель: эссенция для рун, рецепт Лекарства; победа откатывает чуму',
    infectionMinutesToFull: 7,
    unlock: { kind: 'item', item: 'crypt_seal' },
    playable: true,
    faceless: false,
    map: 'arena',
    pools: {},
  },
} satisfies Record<string, LocationInfo>;

export type LocationId = keyof typeof LOCATIONS;

export const LOCATION_IDS = Object.keys(LOCATIONS) as LocationId[];

export function locationInfo(id: string): LocationInfo | null {
  return id in LOCATIONS ? LOCATIONS[id as LocationId] : null;
}
