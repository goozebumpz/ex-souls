import { formatCost } from '@ex-souls/shared/crafting/recipes.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import type { Inventory } from '@ex-souls/shared/items/Inventory.ts';
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { input } from '../input/index.ts';
import { itemStats } from '../items/describe.ts';
import { transferAll, transferStack } from '../items/transfer.ts';
import { session } from '../state/session.ts';
import { bindDeviceText } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';

const CELL = 22;
const TOP = 40;

type Side = 'inv' | 'safe';

interface Grid {
  side: Side;
  store: Inventory;
  x: number;
  cols: number;
  /** Размер ячейки: большой сейф рисуется мельче, чтобы влезть в экран. */
  cell: number;
  title: string;
  glyphs: Phaser.GameObjects.Text[];
  counts: Phaser.GameObjects.Text[];
}

/**
 * Хранилище дома: слева инвентарь вылазки, справа сейф (PRD §7.1).
 * Enter/повторный клик — перенести на другую сторону; E — всё в сейф; M или мышь — в конкретный слот.
 */
export class StorageScene extends Phaser.Scene {
  private grids!: Record<Side, Grid>;
  private cursor: { side: Side; index: number } = { side: 'inv', index: 0 };
  private carrying: { side: Side; index: number } | null = null;
  private suppressClick = false;
  private g!: Phaser.GameObjects.Graphics;
  private detailName!: Phaser.GameObjects.Text;
  private detailStats!: Phaser.GameObjects.Text;
  private detailText!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private titles: Record<Side, Phaser.GameObjects.Text> | null = null;
  private levelText!: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKey.Storage);
  }

  create(): void {
    session.modalOpen = true;
    this.cursor = { side: 'inv', index: 0 };
    this.carrying = null;
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.96).setOrigin(0);
    this.g = this.add.graphics();
    const left = { originX: 0 };

    this.grids = {
      inv: this.makeGrid('inv', session.inventory, 16, 5, CELL, 'Инвентарь вылазки'),
      safe: this.makeGrid('safe', session.safe, 150, ...safeLayout(session.safe.size), 'Сейф'),
    };
    this.titles = {
      inv: addText(this, 16, TOP - 10, '', { ...left, color: COLORS.textDim }),
      safe: addText(this, 150, TOP - 10, '', { ...left, color: COLORS.textDim }),
    };
    addText(this, 16, 14, 'Хранилище', { ...left, size: 16 });
    this.levelText = addText(this, GAME_WIDTH - 16, 14, '', { originX: 1, color: COLORS.textDim })
      .setAlign('right')
      .setWordWrapWidth(300);

    const detailX = 340;
    this.detailName = addText(this, detailX, TOP, '', left).setWordWrapWidth(130);
    this.detailStats = addText(this, detailX, TOP + 22, '', {
      ...left,
      color: COLORS.accent,
    }).setWordWrapWidth(130);
    this.detailText = addText(this, detailX, TOP + 34, '', left)
      .setOrigin(0, 0)
      .setWordWrapWidth(130);
    this.status = addText(this, 16, GAME_HEIGHT - 30, '', { ...left, color: COLORS.textDim });

    const hint = addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', { color: COLORS.textDim });
    bindDeviceText(this, hint, () =>
      input.activeDevice === 'gamepad'
        ? `${input.label('confirm')} перенести   ${input.label('takeAll')} всё в сейф   ` +
          `${input.label('itemMove')} в слот   ${input.label('upgrade')} улучшить   ` +
          `${input.label('back')} закрыть`
        : `${input.label('confirm')}/клик перенести   ${input.label('takeAll')} всё в сейф   ` +
          `${input.label('itemMove')}/мышь в слот   ${input.label('upgrade')} улучшить сейф   ` +
          `${input.label('back')} закрыть`,
    );

    // Перетаскивание мышью — в любой слот любой колонки.
    this.input.dragDistanceThreshold = 4;
    this.input.on(
      Phaser.Input.Events.DROP,
      (
        _p: Phaser.Input.Pointer,
        _o: Phaser.GameObjects.GameObject,
        zone: Phaser.GameObjects.Zone,
      ) => {
        this.placeCarried(zone.getData('side') as Side, zone.getData('index') as number);
        this.suppressClick = true;
      },
    );
    this.input.on(Phaser.Input.Events.DRAG_END, () => {
      this.carrying = null;
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      session.modalOpen = false;
      session.persist();
    });
    this.render();
  }

  update(): void {
    if (input.justPressed('back') || input.justPressed('inventory')) {
      input.consume('back', 'inventory', 'pause', 'interact', 'takeAll');
      this.scene.stop();
      return;
    }
    if (input.justPressed('moveLeft')) this.moveCursor(-1, 0);
    if (input.justPressed('moveRight')) this.moveCursor(1, 0);
    if (input.justPressed('moveUp')) this.moveCursor(0, -1);
    if (input.justPressed('moveDown')) this.moveCursor(0, 1);
    if (input.justPressed('takeAll')) this.depositAll();
    else if (input.justPressed('confirm')) this.transferSelected();
    if (input.justPressed('itemMove')) this.toggleCarry();
    if (input.justPressed('upgrade')) this.upgradeSafe();
    this.render();
  }

  private makeGrid(
    side: Side,
    store: Inventory,
    x: number,
    cols: number,
    cell: number,
    title: string,
  ): Grid {
    const grid: Grid = { side, store, x, cols, cell, title, glyphs: [], counts: [] };
    for (let i = 0; i < store.size; i++) {
      const cx = x + (i % cols) * cell;
      const cy = TOP + Math.floor(i / cols) * cell;
      grid.glyphs.push(addText(this, cx + cell / 2, cy + cell / 2 - 2, ''));
      grid.counts.push(addText(this, cx + cell - 2, cy + cell - 5, '', { originX: 1 }));
      this.add
        .zone(cx, cy, cell, cell)
        .setOrigin(0)
        .setData({ side, index: i })
        .setInteractive({ useHandCursor: true, draggable: true, dropZone: true })
        .on(Phaser.Input.Events.GAMEOBJECT_DRAG_START, () => {
          if (store.slots[i]) this.carrying = { side, index: i };
        })
        .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
          if (this.suppressClick) {
            this.suppressClick = false;
            return;
          }
          // Первый клик выбирает, повторный — переносит на другую сторону.
          if (this.cursor.side === side && this.cursor.index === i) this.transferSelected();
          else this.cursor = { side, index: i };
        });
    }
    return grid;
  }

  private other(side: Side): Side {
    return side === 'inv' ? 'safe' : 'inv';
  }

  private moveCursor(dx: number, dy: number): void {
    const grid = this.grids[this.cursor.side];
    const rows = Math.ceil(grid.store.size / grid.cols);
    let col = this.cursor.index % grid.cols;
    let row = Math.floor(this.cursor.index / grid.cols);
    col += dx;
    row = Math.max(0, Math.min(rows - 1, row + dy));
    // Через край — в соседнюю колонку.
    if (col < 0 && grid.side === 'safe') {
      const inv = this.grids.inv;
      const r = Math.min(row, Math.ceil(inv.store.size / inv.cols) - 1);
      this.cursor = { side: 'inv', index: r * inv.cols + inv.cols - 1 };
      return;
    }
    if (col >= grid.cols && grid.side === 'inv') {
      const safe = this.grids.safe;
      const r = Math.min(row, Math.ceil(safe.store.size / safe.cols) - 1);
      this.cursor = { side: 'safe', index: r * safe.cols };
      return;
    }
    col = Math.max(0, Math.min(grid.cols - 1, col));
    this.cursor = { side: grid.side, index: Math.min(grid.store.size - 1, row * grid.cols + col) };
  }

  private transferSelected(): void {
    const { side, index } = this.cursor;
    const from = this.grids[side].store;
    const stack = from.slots[index];
    if (!stack) return;
    const name = item(stack.id).name;
    const moved = transferStack(from, index, this.grids[this.other(side)].store);
    const where = side === 'inv' ? 'в сейф' : 'в инвентарь';
    this.status.setText(moved > 0 ? `${name} ×${moved} → ${where}` : `Нет места ${where}`);
  }

  private upgradeSafe(): void {
    const check = session.buildings.check('safe', [session.safe, session.inventory]);
    if (!check.ok) {
      this.status.setText(
        check.reason === 'maxLevel'
          ? 'Сейф максимального уровня'
          : `Для улучшения не хватает: ${formatCost(check.missing, (id) => item(id).name)}`,
      );
      return;
    }
    session.upgradeBuilding('safe');
    // Сетка сейфа пересоздаётся: появились новые слоты.
    this.scene.restart();
  }

  private depositAll(): void {
    const moved = transferAll(session.inventory, session.safe);
    const left = session.inventory.usedSlots;
    this.status.setText(
      left > 0 ? `В сейф: ${moved} шт. Не влезло — осталось в инвентаре` : `В сейф: ${moved} шт.`,
    );
  }

  private toggleCarry(): void {
    if (!this.carrying) {
      if (!this.grids[this.cursor.side].store.slots[this.cursor.index]) return;
      this.carrying = { ...this.cursor };
      this.status.setText('Куда положить? Выберите слот и нажмите ещё раз');
      return;
    }
    this.placeCarried(this.cursor.side, this.cursor.index);
  }

  private placeCarried(side: Side, index: number): void {
    if (!this.carrying) return;
    const from = this.grids[this.carrying.side].store;
    transferStack(from, this.carrying.index, this.grids[side].store, index);
    this.carrying = null;
    this.cursor = { side, index };
    this.status.setText('');
  }

  private render(): void {
    this.g.clear();
    const level = session.buildings.level('safe');
    const next = session.buildings.next('safe');
    this.levelText.setText(
      next
        ? `Сейф ур. ${level} → ${level + 1}: ${next.effect}\nЦена: ${formatCost(next.cost, (id) => item(id).name)}`
        : `Сейф ур. ${level} (максимум)`,
    );
    for (const grid of Object.values(this.grids)) {
      this.titles?.[grid.side].setText(`${grid.title}  ${grid.store.usedSlots}/${grid.store.size}`);
      const { cell } = grid;
      grid.store.slots.forEach((stack, i) => {
        const x = grid.x + (i % grid.cols) * cell;
        const y = TOP + Math.floor(i / grid.cols) * cell;
        const selected = this.cursor.side === grid.side && this.cursor.index === i;
        const carried = this.carrying?.side === grid.side && this.carrying.index === i;
        this.g.fillStyle(COLORS.barBackground, 0.9).fillRect(x, y, cell, cell);
        if (stack)
          this.g.fillStyle(item(stack.id).color, 1).fillRect(x + 3, y + 3, cell - 6, cell - 6);
        const border = selected ? COLORS.swingHeavy : carried ? COLORS.shield : 0x3a3530;
        this.g.lineStyle(selected ? 2 : 1, border, 1).strokeRect(x, y, cell, cell);
        grid.glyphs[i]?.setText(stack ? item(stack.id).glyph : '');
        grid.counts[i]?.setText(stack && stack.count > 1 ? String(stack.count) : '');
      });
    }
    const stack = this.grids[this.cursor.side].store.slots[this.cursor.index];
    const def = stack ? item(stack.id) : null;
    this.detailName.setText(
      def ? `${def.name}${stack && stack.count > 1 ? ` ×${stack.count}` : ''}` : '',
    );
    this.detailStats.setText(def ? itemStats(def) : '');
    this.detailText.setText(def?.description ?? '');
  }
}

/** Колонки и размер ячейки сейфа по вместимости: 40 → 8×5 по 22, 60 → 10×6 по 18, 80 → 10×8 по 17. */
function safeLayout(size: number): [cols: number, cell: number] {
  if (size <= 40) return [8, CELL];
  return size <= 60 ? [10, 18] : [10, 17];
}
