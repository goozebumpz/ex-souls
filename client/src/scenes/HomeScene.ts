import { COLORS, GAME_WIDTH } from '../config.ts';
import { input } from '../input/index.ts';
import { session } from '../state/session.ts';
import type { HudMode } from '../ui/Hud.ts';
import { bindFadingHint, fadeAreaTitle, moveLabel } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { ExplorationScene } from './ExplorationScene.ts';
import { SceneKey } from './keys.ts';
import { fadeToScene } from './transition.ts';

/** Дом: безопасная база. Постройки и ресурсы — этап 3 (T-301+). */
export class HomeScene extends ExplorationScene {
  constructor() {
    super(SceneKey.Home);
  }

  protected hudMode(): HudMode {
    return 'home';
  }

  protected mapKey(): string {
    return 'home';
  }

  create(): void {
    super.create();
    fadeAreaTitle(
      this,
      addText(this, GAME_WIDTH / 2, 14, 'Дом — окраина леса', { size: 16, hud: true }),
    );
    // Временно: дорога на правом краю ведёт сразу в деревню. Экран выбора локации — T-202.
    // Под названием: внизу слева — быстрые слоты.
    const hint = addText(this, GAME_WIDTH / 2, 36, '', {
      color: COLORS.textDim,
      hud: true,
    });
    bindFadingHint(
      this,
      hint,
      () =>
        `${moveLabel()} ходить  ${input.label('run')} бег  ${input.label('attack')} удар/удерж.  ` +
        `${input.label('block')} блок  ${input.label('roll')} перекат  ` +
        `${input.label('inventory')} инвентарь  ${input.label('pause')} меню`,
    );
  }

  update(time: number, delta: number): void {
    super.update(time, delta);
    if (!session.modalOpen && input.justPressed('pause')) fadeToScene(this, SceneKey.MainMenu);
  }
}
