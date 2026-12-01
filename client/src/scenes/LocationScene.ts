import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { input } from '../input/index.ts';
import { bindDeviceText } from '../ui/hint.ts';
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

  protected mapKey(): string {
    return this.locationId;
  }

  create(): void {
    super.create();
    const name = PLACEHOLDER_NAMES[this.locationId] ?? this.locationId;
    addText(this, GAME_WIDTH / 2, 12, name, { size: 16, hud: true });
    const hint = addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', {
      color: COLORS.textDim,
      hud: true,
    });
    bindDeviceText(
      this,
      hint,
      () =>
        `${input.label('run')} бег  ${input.label('attack')} удар/удерж.  ` +
        `${input.label('block')} блок (вовремя — парирование)  ${input.label('roll')} перекат`,
    );
  }
}
