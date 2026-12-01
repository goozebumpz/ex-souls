import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { ACTION_NAMES, type Action, REMAPPABLE_ACTIONS } from '../input/actions.ts';
import { input } from '../input/index.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';
import { fadeIn, fadeToScene } from './transition.ts';

const COL_NAME = 28;
const COL_KEYBOARD = 250;
const COL_GAMEPAD = 380;
const ROW_TOP = 44;
/** Плотные строки: все действия помещаются на экран 270 px. */
const ROW_STEP = 11;

interface Row {
  action: Action | 'reset';
  name: Phaser.GameObjects.Text;
  keyboard?: Phaser.GameObjects.Text;
  gamepad?: Phaser.GameObjects.Text;
}

/** Экран переназначения управления (T-103). Привязки сохраняются в браузере. */
export class ControlsScene extends Phaser.Scene {
  private rows: Row[] = [];
  private selected = 0;
  private footer!: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKey.Controls);
  }

  create(): void {
    fadeIn(this);
    this.selected = 0;
    addText(this, GAME_WIDTH / 2, 14, 'Управление', { size: 16 });
    addText(this, COL_KEYBOARD, 31, 'Клавиатура / мышь', { color: COLORS.textDim, originX: 0 });
    addText(this, COL_GAMEPAD, 31, 'Геймпад', { color: COLORS.textDim, originX: 0 });

    const left = { color: COLORS.text, originX: 0 };
    this.rows = REMAPPABLE_ACTIONS.map((action, i) => {
      const y = ROW_TOP + i * ROW_STEP;
      return {
        action,
        name: addText(this, COL_NAME, y, ACTION_NAMES[action], left),
        keyboard: addText(this, COL_KEYBOARD, y, '', left),
        gamepad: addText(this, COL_GAMEPAD, y, '', left),
      };
    });
    const resetY = ROW_TOP + REMAPPABLE_ACTIONS.length * ROW_STEP + 3;
    this.rows.push({
      action: 'reset',
      name: addText(this, COL_NAME, resetY, 'Сбросить по умолчанию', left),
    });

    this.rows.forEach((row, i) => {
      row.name
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
          this.selected = i;
          this.activate();
        });
    });

    this.footer = addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 12, '', { color: COLORS.textDim });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => input.cancelCapture());
    this.render();
  }

  update(): void {
    if (input.isCapturing) {
      if (input.justPressed('back')) {
        input.cancelCapture();
        this.render();
      }
      return;
    }
    if (input.justPressed('moveUp')) this.move(-1);
    if (input.justPressed('moveDown')) this.move(1);
    if (input.justPressed('confirm')) this.activate();
    if (input.justPressed('back')) fadeToScene(this, SceneKey.MainMenu);
    this.render();
  }

  private move(delta: number): void {
    this.selected = Phaser.Math.Wrap(this.selected + delta, 0, this.rows.length);
  }

  private activate(): void {
    const row = this.rows[this.selected];
    if (!row) return;
    if (row.action === 'reset') {
      input.resetBindings();
    } else {
      const action = row.action;
      input.captureNext((result) => {
        input.rebind(action, result);
        this.render();
      });
    }
    this.render();
  }

  private render(): void {
    this.rows.forEach((row, i) => {
      const active = i === this.selected;
      const color = active ? COLORS.accent : COLORS.text;
      row.name.setColor(color);
      if (row.action === 'reset') return;
      const waiting = active && input.isCapturing;
      row.keyboard?.setText(
        waiting ? '...' : input.labels(row.action, 'keyboardMouse').join(' / ') || '—',
      );
      row.gamepad?.setText(
        waiting ? '...' : input.labels(row.action, 'gamepad').join(' / ') || '—',
      );
      row.keyboard?.setColor(color);
      row.gamepad?.setColor(color);
    });
    this.footer.setText(
      input.isCapturing
        ? 'Нажмите клавишу, кнопку мыши или геймпада   Esc — отмена'
        : `${input.label('confirm')} — переназначить   ${input.label('back')} — назад`,
    );
  }
}
