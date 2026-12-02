import type { Sortie } from '../net/sortie.ts';
export const SceneKey = {
  Boot: 'Boot',
  MainMenu: 'MainMenu',
  Controls: 'Controls',
  Home: 'Home',
  Location: 'Location',
  Inventory: 'Inventory',
  Journal: 'Journal',
  Merchant: 'Merchant',
  ReviveOffer: 'ReviveOffer',
  Loot: 'Loot',
  Storage: 'Storage',
  Workbench: 'Workbench',
  Seeds: 'Seeds',
  LocationSelect: 'LocationSelect',
} as const;

export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];

/** Данные, с которыми запускается сцена локации. */
export interface LocationSceneData {
  locationId: string;
  /** Забег за вещами (PRD §4): вход бесплатный, зачищенное не возрождается. */
  corpseRun?: boolean;
  /** Вылазка на сервере (T-605): id и параметры; нет — `?offline`. */
  sortie?: Sortie;
}
