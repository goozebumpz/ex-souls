import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { input } from '../input/index.ts';
import { bindDeviceText } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';
import { fadeIn, fadeToScene } from './transition.ts';

interface MenuItem {
  label: string;
  target: SceneKey;
  text?: Phaser.GameObjects.Text;
}

export class MainMenuScene extends Phaser.Scene {
  private items: MenuItem[] = [];
  private selected = 0;

  constructor() {
    super(SceneKey.MainMenu);
  }

  create(): void {
    fadeIn(this);
    const cx = GAME_WIDTH / 2;

    addText(this, cx, GAME_HEIGHT * 0.3, 'ex-souls', { size: 32 });
    addText(this, cx, GAME_HEIGHT * 0.3 + 26, 'те, чьи души уже ушли', { color: COLORS.textDim });

    this.items = [
      { label: 'Начать', target: SceneKey.Home },
      { label: 'Управление', target: SceneKey.Controls },
    ];
    this.selected = 0;
    this.items.forEach((item, i) => {
      item.text = addText(this, cx, GAME_HEIGHT * 0.6 + i * 20, '', { size: 16 })
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => this.select(i))
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => this.activate(i));
    });
    this.select(0);

    const hint = addText(this, cx, GAME_HEIGHT - 14, '', { color: COLORS.textDim });
    bindDeviceText(this, hint, () => `${input.label('confirm')} — выбрать`);
  }

  update(): void {
    if (input.justPressed('moveUp')) this.select(this.selected - 1);
    if (input.justPressed('moveDown')) this.select(this.selected + 1);
    if (input.justPressed('confirm')) this.activate(this.selected);
  }

  private select(index: number): void {
    this.selected = Phaser.Math.Wrap(index, 0, this.items.length);
    this.items.forEach((item, i) => {
      const active = i === this.selected;
      item.text
        ?.setText(active ? `[ ${item.label} ]` : item.label)
        .setColor(active ? COLORS.accent : COLORS.text);
    });
  }

  private activate(index: number): void {
    const item = this.items[index];
    if (item) fadeToScene(this, item.target);
  }
}
