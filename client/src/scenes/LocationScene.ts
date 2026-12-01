import { COLORS, GAME_WIDTH } from '../config.ts';
import { input } from '../input/index.ts';
import type { HudMode } from '../ui/Hud.ts';
import { bindFadingHint, fadeAreaTitle } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { ExplorationScene } from './ExplorationScene.ts';
import { type LocationSceneData, SceneKey } from './keys.ts';

/** Временные названия до загрузки локаций из конфига (T-501). */
const PLACEHOLDER_NAMES: Record<string, string> = {
  village: 'Заражённая деревня',
};

/** Локация вылазки. Движок локаций из конфига — T-501. */
export class LocationScene extends ExplorationScene {
  private locationId = '';

  constructor() {
    super(SceneKey.Location);
  }

  init(data: LocationSceneData): void {
    this.locationId = data.locationId;
  }

  protected hudMode(): HudMode {
    return 'sortie';
  }

  protected mapKey(): string {
    return this.locationId;
  }

  create(): void {
    super.create();
    const name = PLACEHOLDER_NAMES[this.locationId] ?? this.locationId;
    fadeAreaTitle(this, addText(this, GAME_WIDTH / 2, 14, name, { size: 16, hud: true }));
    // Под названием: внизу слева — быстрые слоты.
    const hint = addText(this, GAME_WIDTH / 2, 36, '', {
      color: COLORS.textDim,
      hud: true,
    });
    bindFadingHint(
      this,
      hint,
      () =>
        `${input.label('run')} бег  ${input.label('attack')} удар/удерж.  ` +
        `${input.label('block')} блок (вовремя — парирование)  ${input.label('roll')} перекат`,
    );
  }
}
