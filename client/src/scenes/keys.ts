export const SceneKey = {
  Boot: 'Boot',
  MainMenu: 'MainMenu',
  Home: 'Home',
  Location: 'Location',
} as const;

export type SceneKey = (typeof SceneKey)[keyof typeof SceneKey];

/** Данные, с которыми запускается сцена локации. */
export interface LocationSceneData {
  locationId: string;
}
