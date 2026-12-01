export interface LocationInfo {
  name: string;
  /** 0 — дом, 1…4 — сложность (PRD §3). */
  difficulty: number;
  /** Энергия на вход; покрывает дорогу туда и обратно. */
  energyCost: number;
}

/** Локации MVP (PRD §3). Позже — конфиг с сервера и редактор в админке (T-501, T-702). */
export const LOCATIONS = {
  village: { name: 'Заражённая деревня', difficulty: 1, energyCost: 15 },
} satisfies Record<string, LocationInfo>;

export type LocationId = keyof typeof LOCATIONS;

export function locationInfo(id: string): LocationInfo | null {
  return id in LOCATIONS ? LOCATIONS[id as LocationId] : null;
}
