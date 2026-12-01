import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { addText } from '../ui/text.ts';
import { type LocationSceneData, SceneKey } from './keys.ts';
import { fadeIn, fadeToScene } from './transition.ts';

/** Временные названия до загрузки локаций из конфига (T-501). */
const PLACEHOLDER_NAMES: Record<string, string> = {
  village: 'Заражённая деревня',
};

/** Локация вылазки. Пока плейсхолдер; карта и коллизии — T-102, движок локаций — T-501. */
export class LocationScene extends Phaser.Scene {
  private locationId = '';

  constructor() {
    super(SceneKey.Location);
  }

  init(data: LocationSceneData): void {
    this.locationId = data.locationId;
  }

  create(): void {
    fadeIn(this);
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.locationGround).setOrigin(0);

    const name = PLACEHOLDER_NAMES[this.locationId] ?? this.locationId;
    addText(this, GAME_WIDTH / 2, 20, name, { size: 16 });
    addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 16, '[Enter] вернуться домой', {
      color: COLORS.textDim,
    });

    // Временно: выход по клавише. Точки выхода на карте — T-102/T-501.
    this.input.keyboard?.once('keydown-ENTER', () => fadeToScene(this, SceneKey.Home));
  }
}
