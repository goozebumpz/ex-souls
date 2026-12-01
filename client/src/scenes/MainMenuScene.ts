import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';
import { fadeIn, fadeToScene } from './transition.ts';

export class MainMenuScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.MainMenu);
  }

  create(): void {
    fadeIn(this);
    const cx = GAME_WIDTH / 2;

    addText(this, cx, GAME_HEIGHT * 0.35, 'ex-souls', { size: 32 });
    addText(this, cx, GAME_HEIGHT * 0.35 + 26, 'те, чьи души уже ушли', { color: COLORS.textDim });

    const start = addText(this, cx, GAME_HEIGHT * 0.68, '[ Начать ]', {
      size: 16,
      color: COLORS.accent,
    }).setInteractive({ useHandCursor: true });
    addText(this, cx, GAME_HEIGHT * 0.68 + 18, 'Enter или клик', { color: COLORS.textDim });

    const begin = () => fadeToScene(this, SceneKey.Home);
    start.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, begin);
    this.input.keyboard?.once('keydown-ENTER', begin);
  }
}
