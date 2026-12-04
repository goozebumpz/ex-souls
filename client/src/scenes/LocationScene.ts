import { locationInfo } from '@ex-souls/shared/locations/config.ts';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { input } from '../input/index.ts';
import type { Sortie } from '../net/sortie.ts';
import type { HudMode } from '../ui/Hud.ts';
import { bindFadingHint, fadeAreaTitle } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { ExplorationScene } from './ExplorationScene.ts';
import { type LocationSceneData, SceneKey } from './keys.ts';

/** Локация вылазки. Движок локаций из конфига — T-501. */
/** Подсказка управления на входе — над быстрыми слотами (их подписи — на y ≈ 234). */
const CONTROLS_HINT_Y = GAME_HEIGHT - 46;

export class LocationScene extends ExplorationScene {
  private locationId = '';
  private corpseRun = false;
  private sortie: Sortie | null = null;

  constructor() {
    super(SceneKey.Location);
  }

  init(data: LocationSceneData): void {
    this.locationId = data.locationId;
    this.corpseRun = data.corpseRun ?? false;
    this.sortie = data.sortie ?? null;
  }

  protected isCorpseRun(): boolean {
    return this.corpseRun;
  }

  protected currentSortie(): Sortie | null {
    return this.sortie;
  }

  protected hudMode(): HudMode {
    return 'sortie';
  }

  protected mapKey(): string {
    return this.locationId;
  }

  /** Шаблон локации — карта из её конфига. */
  protected tilemapKey(): string {
    return locationInfo(this.locationId)?.map ?? this.locationId;
  }

  create(): void {
    super.create();
    const name = locationInfo(this.locationId)?.name ?? this.locationId;
    fadeAreaTitle(this, addText(this, GAME_WIDTH / 2, 14, name, { size: 16, hud: true }));
    // Под названием: внизу слева — быстрые слоты.
    // Внизу, над быстрыми слотами: верх экрана занят HUD (энергия, чума, день/ночь, знамение).
    const hint = addText(this, GAME_WIDTH / 2, CONTROLS_HINT_Y, '', {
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
