import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { addText } from '../ui/text.ts';
import { type LocationSceneData, SceneKey } from './keys.ts';
import { fadeIn, fadeToScene } from './transition.ts';

/** Дом: безопасная база. Пока плейсхолдер; наполнение — в этапе 3 (T-301+). */
export class HomeScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Home);
  }

  create(): void {
    fadeIn(this);
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.homeGround).setOrigin(0);

    addText(this, GAME_WIDTH / 2, 20, 'Дом — окраина леса', { size: 16 });
    addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 16, '[Enter] в вылазку    [Esc] меню', {
      color: COLORS.textDim,
    });

    // Временно: сразу в деревню. Экран выбора локации — T-202.
    const data: LocationSceneData = { locationId: 'village' };
    this.input.keyboard?.once('keydown-ENTER', () => fadeToScene(this, SceneKey.Location, data));
    this.input.keyboard?.once('keydown-ESC', () => fadeToScene(this, SceneKey.MainMenu));
  }
}
