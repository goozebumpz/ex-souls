import { locationInfo } from '@ex-souls/shared/locations/config.ts';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { input } from '../input/index.ts';
import { takeBootNotice } from '../net/sortieBoot.ts';
import { session } from '../state/session.ts';
import { clock } from '../time/clock.ts';
import { formatDuration } from '../ui/format.ts';
import type { HudMode } from '../ui/Hud.ts';
import { bindFadingHint, fadeAreaTitle, moveLabel } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { ExplorationScene } from './ExplorationScene.ts';
import { SceneKey } from './keys.ts';
import { fadeToScene } from './transition.ts';

/** Дом: безопасная база. Постройки и ресурсы — этап 3 (T-301+). */
/** Подсказка управления на входе — над быстрыми слотами (их подписи — на y ≈ 234). */
const CONTROLS_HINT_Y = GAME_HEIGHT - 46;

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

  private afterDeath = false;

  init(data: { afterDeath?: boolean } = {}): void {
    this.afterDeath = data.afterDeath ?? false;
  }

  create(): void {
    super.create();
    const notice = takeBootNotice();
    if (notice) this.toast(notice);
    else if (session.expireCorpse(clock.now())) {
      this.toast('Останки во временной локации рассыпались: окно открылось снова.');
    } else if (this.afterDeath) this.remindAboutCorpse();
    fadeAreaTitle(
      this,
      addText(this, GAME_WIDTH / 2, 14, 'Дом — окраина леса', { size: 16, hud: true }),
    );
    // Дорога на правом краю открывает экран выбора локации (T-202).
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
        `${moveLabel()} ходить  ${input.label('run')} бег  ${input.label('attack')} удар/удерж.  ` +
        `${input.label('block')} блок  ${input.label('roll')} перекат  ` +
        `${input.label('inventory')} инвентарь  ${input.label('pause')} меню`,
    );
  }

  /** После смерти — напоминание, где остались вещи. */
  private remindAboutCorpse(): void {
    const corpse = session.corpse;
    if (!corpse) {
      this.toast('Ты очнулся у очага. С собой ничего не было.');
      return;
    }
    const place = locationInfo(corpse.locationId)?.name ?? corpse.locationId;
    const exp = corpse.expiresAtMs;
    const until = exp === null ? '' : ` Останки пролежат ${formatDuration(exp - clock.now())}.`;
    this.toast(`Ты очнулся у очага. Вещи остались: ${place}.${until}`);
  }

  update(time: number, delta: number): void {
    super.update(time, delta);
    if (!session.modalOpen && input.justPressed('pause')) fadeToScene(this, SceneKey.MainMenu);
  }
}
