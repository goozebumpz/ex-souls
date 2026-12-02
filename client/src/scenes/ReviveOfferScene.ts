import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { input } from '../input/index.ts';
import { bindDeviceText } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';

export interface ReviveOfferData {
  price: number;
  coins: number;
  onAccept: () => void;
  onDecline: () => void;
}

/**
 * Экран смерти с предложением воскрешения за монеты (PRD §4). Игра на паузе, пока игрок решает.
 */
export class ReviveOfferScene extends Phaser.Scene {
  private data_!: ReviveOfferData;
  private decided = false;

  constructor() {
    super(SceneKey.ReviveOffer);
  }

  init(data: ReviveOfferData): void {
    this.data_ = data;
    this.decided = false;
  }

  create(): void {
    const { price, coins } = this.data_;
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.8).setOrigin(0);
    addText(this, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 34, 'ТЛЕН ЗАБИРАЕТ ТЕБЯ', {
      size: 32,
      color: COLORS.death,
    });
    addText(
      this,
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2 + 4,
      `Талисман уже сгорел. Заплатить ${price} монет и встать?\nВ кошельке: ${coins}. Следующий раз — дороже.`,
      { color: COLORS.text },
    ).setAlign('center');
    const accept = addText(this, GAME_WIDTH / 2 - 70, GAME_HEIGHT / 2 + 40, '', {
      color: COLORS.accent,
    })
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.decide(true));
    const decline = addText(this, GAME_WIDTH / 2 + 70, GAME_HEIGHT / 2 + 40, '', {
      color: COLORS.textDim,
    })
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.decide(false));
    bindDeviceText(this, accept, () => `${input.label('confirm')} — заплатить ${price}`);
    bindDeviceText(this, decline, () => `${input.label('back')} — умереть`);
  }

  update(): void {
    if (input.justPressed('confirm')) this.decide(true);
    else if (input.justPressed('back')) this.decide(false);
  }

  private decide(accept: boolean): void {
    if (this.decided) return;
    this.decided = true;
    input.consume('confirm', 'back', 'pause', 'interact', 'attack');
    this.scene.stop();
    if (accept) this.data_.onAccept();
    else this.data_.onDecline();
  }
}
