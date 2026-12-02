/**
 * Типы событий телеметрии, которые присылает клиент (T-606). Общий список: сервер принимает
 * только их. `sortie_start` и `sortie_end` пишет сам сервер.
 */
export const CLIENT_EVENT_TYPES = [
  'boss_defeated',
  'revive_talisman',
  'revive_coins',
  'faceless_spawned',
  'corpse_recovered',
] as const;

export type ClientEventType = (typeof CLIENT_EVENT_TYPES)[number];

/** Итог вылазки к её концу: для статистики (что выносят, где умирают, EV на энергию). */
export interface SortieSummary {
  /** Выход — что вынес домой; смерть — что осталось в останках. */
  items?: { id: string; count: number }[];
  /** Монет заработано за вылазку. */
  coins?: number;
  infection?: number;
  deathAt?: { x: number; y: number };
}
