import {
  ALTAR_RECIPES,
  FURNACE_RECIPES,
  KITCHEN_RECIPES,
  type Recipe,
  WORKBENCH_RECIPES,
} from '@ex-souls/shared/crafting/recipes.ts';

export interface StationConfig {
  /** Заголовок окна. */
  title: string;
  /** Подсказка у станка: «E — верстак». */
  label: string;
  recipes: Recipe[];
  /** Цвета плейсхолдера: корпус и деталь. */
  color: number;
  accent: number;
}

/** Станки дома (PRD §7.1). */
export const STATIONS = {
  workbench: {
    title: 'Верстак',
    label: 'верстак',
    recipes: Object.values(WORKBENCH_RECIPES),
    color: 0x6a4a2a,
    accent: 0x9a7a5a,
  },
  furnace: {
    title: 'Печь',
    label: 'печь',
    recipes: Object.values(FURNACE_RECIPES),
    color: 0x5a5048,
    accent: 0xd06a2a,
  },
  kitchen: {
    title: 'Кухня',
    label: 'кухня',
    recipes: Object.values(KITCHEN_RECIPES),
    color: 0x6a5040,
    accent: 0xc0a060,
  },
  altar: {
    title: 'Алтарь рун',
    label: 'алтарь',
    recipes: Object.values(ALTAR_RECIPES),
    color: 0x4a4a5a,
    accent: 0x8fb3d9,
  },
} satisfies Record<string, StationConfig>;

export type StationKind = keyof typeof STATIONS;

export function isStationKind(value: string): value is StationKind {
  return value in STATIONS;
}
