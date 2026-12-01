import { FURNACE_RECIPES, type Recipe, WORKBENCH_RECIPES } from './recipes.ts';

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

/** Станки дома (PRD §7.1). Кухня (T-306) и алтарь (T-308) добавятся сюда же. */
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
} satisfies Record<string, StationConfig>;

export type StationKind = keyof typeof STATIONS;

export function isStationKind(value: string): value is StationKind {
  return value in STATIONS;
}
