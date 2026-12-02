import { item } from '@ex-souls/shared/items/catalog.ts';
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { input } from '../input/index.ts';
import { NOTES } from '../lore/notes.ts';
import { session } from '../state/session.ts';
import { bindDeviceText } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';

const LIST_X = 16;
const LIST_Y = 44;
const ROW = 15;
const DETAIL_X = 210;

/**
 * Журнал (PRD §11: исследование ради истории): найденные записки и их полный текст.
 * Ненайденные — «???» с подсказкой, где искать.
 */
export class JournalScene extends Phaser.Scene {
  private cursor = 0;
  private g!: Phaser.GameObjects.Graphics;
  private rows: Phaser.GameObjects.Text[] = [];
  private title!: Phaser.GameObjects.Text;
  private body!: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKey.Journal);
  }

  create(): void {
    session.modalOpen = true;
    this.cursor = Math.max(
      0,
      NOTES.findIndex((n) => session.journal.has(n.item)),
    );
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.96).setOrigin(0);
    this.g = this.add.graphics();
    const left = { originX: 0 };
    const found = NOTES.filter((n) => session.journal.has(n.item)).length;
    addText(this, LIST_X, 14, 'Журнал', { ...left, size: 16 });
    addText(this, GAME_WIDTH - 16, 14, `Найдено ${found} из ${NOTES.length}`, {
      originX: 1,
      color: COLORS.accent,
    });
    addText(this, LIST_X, LIST_Y - 12, 'Записки', { ...left, color: COLORS.textDim });
    this.rows = NOTES.map((_, i) =>
      addText(this, LIST_X + 4, LIST_Y + i * ROW, '', left)
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
          this.cursor = i;
        }),
    );
    this.title = addText(this, DETAIL_X, LIST_Y, '', { ...left, size: 16 });
    this.body = addText(this, DETAIL_X, LIST_Y + 14, '', left)
      .setOrigin(0, 0)
      .setLineSpacing(3)
      .setWordWrapWidth(GAME_WIDTH - DETAIL_X - 16);
    const hint = addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', { color: COLORS.textDim });
    bindDeviceText(this, hint, () => `${input.label('back')}/${input.label('journal')} — закрыть`);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      session.modalOpen = false;
    });
    this.render();
  }

  update(): void {
    if (
      input.justPressed('back') ||
      input.justPressed('journal') ||
      input.justPressed('inventory')
    ) {
      input.consume('back', 'journal', 'inventory', 'pause', 'interact');
      this.scene.stop();
      return;
    }
    const n = NOTES.length;
    if (input.justPressed('moveUp')) this.cursor = (this.cursor - 1 + n) % n;
    if (input.justPressed('moveDown')) this.cursor = (this.cursor + 1) % n;
    this.render();
  }

  private render(): void {
    this.g.clear();
    NOTES.forEach((note, i) => {
      const row = this.rows[i];
      if (!row) return;
      const known = session.journal.has(note.item);
      const selected = i === this.cursor;
      if (selected)
        this.g.fillStyle(COLORS.swingHeavy, 0.15).fillRect(LIST_X, LIST_Y + i * ROW - 7, 186, 14);
      row
        .setText(`${i + 1}. ${known ? item(note.item).name : '???'}`)
        .setColor(known ? (selected ? COLORS.accent : COLORS.text) : COLORS.textDim);
    });
    const note = NOTES[this.cursor];
    if (!note) return;
    if (session.journal.has(note.item)) {
      this.title.setText(item(note.item).name);
      this.body.setText(note.text).setColor(COLORS.text);
    } else {
      this.title.setText('???');
      this.body
        .setText(`Записка ещё не найдена.\nГде искать: ${note.where}.`)
        .setColor(COLORS.textDim);
    }
  }
}
