import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { addText } from '../ui/text.ts';
import { ExplorationScene } from './ExplorationScene.ts';
import { SceneKey } from './keys.ts';
import { fadeToScene } from './transition.ts';

/** Дом: безопасная база. Постройки и ресурсы — этап 3 (T-301+). */
export class HomeScene extends ExplorationScene {
  constructor() {
    super(SceneKey.Home);
  }

  protected mapKey(): string {
    return 'home';
  }

  create(): void {
    super.create();
    addText(this, GAME_WIDTH / 2, 12, 'Дом — окраина леса', { size: 16, hud: true });
    // Временно: дорога на правом краю ведёт сразу в деревню. Экран выбора локации — T-202.
    const hint = 'WASD — ходить   дорога справа — вылазка   Esc — меню';
    addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, hint, { color: COLORS.textDim, hud: true });

    this.input.keyboard?.once('keydown-ESC', () => fadeToScene(this, SceneKey.MainMenu));
  }
}
