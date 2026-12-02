import { item } from '@ex-souls/shared/items/catalog.ts';
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import type { Interactable } from '../entities/Interactable.ts';
import { input } from '../input/index.ts';
import { itemStats } from '../items/describe.ts';
import type { LootContainer } from '../loot/LootContainer.ts';
import { session } from '../state/session.ts';
import { bindDeviceText } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';

const LIST_X = 40;
const LIST_Y = 44;
const ROW = 16;
const MAX_ROWS = 8;

export interface LootSceneData {
  source: Interactable;
}

/** Окно лута сундука или кучки: взять выбранное или всё. Мир не на паузе. */
export class LootScene extends Phaser.Scene {
  private source!: Interactable;
  private container!: LootContainer;
  private cursor = 0;
  private g!: Phaser.GameObjects.Graphics;
  private rows: { glyph: Phaser.GameObjects.Text; name: Phaser.GameObjects.Text }[] = [];
  private capacity!: Phaser.GameObjects.Text;
  private details!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKey.Loot);
  }

  init(data: LootSceneData): void {
    this.source = data.source;
  }

  create(): void {
    session.modalOpen = true;
    this.container = this.source.open();
    this.cursor = 0;
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.9).setOrigin(0);
    // Сплошные полосы под заголовком и подсказкой: HUD локации под ними не просвечивает.
    this.add.rectangle(0, 0, GAME_WIDTH, 28, COLORS.background, 1).setOrigin(0);
    this.add.rectangle(0, GAME_HEIGHT - 20, GAME_WIDTH, 20, COLORS.background, 1).setOrigin(0);
    this.g = this.add.graphics();
    const left = { originX: 0 };

    addText(this, LIST_X - 16, 18, this.source.title(), { ...left, size: 16 });
    this.capacity = addText(this, GAME_WIDTH - 24, 18, '', { originX: 1, color: COLORS.textDim });

    this.rows = Array.from({ length: MAX_ROWS }, (_, i) => {
      const y = LIST_Y + i * ROW;
      this.add
        .zone(LIST_X - 16, y - ROW / 2, 300, ROW)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
          // Первый клик выбирает, повторный — берёт.
          if (this.cursor === i) this.takeSelected();
          else this.cursor = i;
        });
      return {
        glyph: addText(this, LIST_X, y, ''),
        name: addText(this, LIST_X + 14, y, '', left),
      };
    });

    this.details = addText(this, LIST_X - 16, LIST_Y + MAX_ROWS * ROW + 6, '', {
      ...left,
      color: COLORS.accent,
    });
    this.status = addText(this, LIST_X - 16, GAME_HEIGHT - 32, '', {
      ...left,
      color: COLORS.textDim,
    });
    const hint = addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', { color: COLORS.textDim });
    bindDeviceText(
      this,
      hint,
      () =>
        `${input.label('confirm')} — взять   ${input.label('takeAll')} — взять всё   ` +
        `${input.label('back')} — закрыть`,
    );

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      session.modalOpen = false;
      this.source.onClosed();
    });
    this.render();
  }

  update(): void {
    if (input.justPressed('back') || input.justPressed('inventory')) {
      this.close();
      return;
    }
    const n = this.container.stacks.length;
    if (input.justPressed('moveUp')) this.cursor = Math.max(0, this.cursor - 1);
    if (input.justPressed('moveDown')) this.cursor = Math.min(n - 1, this.cursor + 1);
    if (input.justPressed('takeAll')) this.takeAll();
    else if (input.justPressed('confirm')) this.takeSelected();
    this.render();
  }

  private takeSelected(): void {
    const stack = this.container.stacks[this.cursor];
    if (!stack) return;
    const { name } = item(stack.id);
    const taken = this.container.take(this.cursor, session.inventory);
    this.status.setText(taken > 0 ? `Взято: ${name} ×${taken}` : 'Нет места в инвентаре');
    this.afterTake();
  }

  private takeAll(): void {
    const before = this.container.stacks.length;
    const taken = this.container.takeAll(session.inventory);
    if (taken === 0 && before > 0) this.status.setText('Нет места в инвентаре');
    else if (!this.container.empty) this.status.setText('Не всё влезло — остальное осталось здесь');
    this.afterTake();
  }

  private afterTake(): void {
    if (this.container.empty) {
      this.close();
      return;
    }
    this.cursor = Math.min(this.cursor, this.container.stacks.length - 1);
  }

  private close(): void {
    input.consume('back', 'inventory', 'pause', 'interact', 'takeAll');
    this.scene.stop();
  }

  private render(): void {
    const { inventory } = session;
    this.g.clear();
    this.capacity.setText(`Инвентарь ${inventory.usedSlots}/${inventory.size}`);
    this.rows.forEach((row, i) => {
      const stack = this.container.stacks[i];
      const y = LIST_Y + i * ROW;
      if (!stack) {
        row.glyph.setText('');
        row.name.setText('');
        return;
      }
      const def = item(stack.id);
      const selected = i === this.cursor;
      if (selected) this.g.fillStyle(COLORS.swingHeavy, 0.15).fillRect(LIST_X - 16, y - 7, 300, 14);
      this.g.fillStyle(def.color, 1).fillRect(LIST_X - 6, y - 6, 12, 12);
      row.glyph.setText(def.glyph);
      const fits = inventory.spaceFor(stack.id) > 0;
      row.name
        .setText(`${def.name}${stack.count > 1 ? `  ×${stack.count}` : ''}`)
        .setColor(selected ? COLORS.accent : fits ? COLORS.text : COLORS.textDim);
    });
    const selected = this.container.stacks[this.cursor];
    this.details.setText(selected ? itemStats(item(selected.id)) : '');
  }
}
