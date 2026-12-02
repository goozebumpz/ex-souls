import { type ItemId, item } from '@ex-souls/shared/items/catalog.ts';
import type { Stack } from '@ex-souls/shared/items/Inventory.ts';
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { type Player, useBlockReason } from '../entities/Player.ts';
import { input } from '../input/index.ts';
import { itemStats } from '../items/describe.ts';
import { session } from '../state/session.ts';
import { bindDeviceText } from '../ui/hint.ts';
import { addText } from '../ui/text.ts';
import { SceneKey } from './keys.ts';

const COLS = 5;
const CELL = 28;
const GRID_X = 24;
const GRID_Y = 34;
const EQUIP_X = 184;
/** Курсор: 0…19 — слоты инвентаря, 20 — оружие, 21 — броня, 22–23 — руны. */
const WEAPON = 20;
const ARMOR = 21;
const RUNES = [22, 23];
const RUNE_X = 336;
const QUICK_X = 184;
const QUICK_Y = 118;
const QUICK_SIZE = 20;

export interface InventorySceneData {
  player: Player;
  /** Выброшенная стопка — сцена кладёт её на землю. */
  onDrop: (stack: Stack) => void;
}

/**
 * Инвентарь вылазки поверх локации. Мир не на паузе (как в souls): игрок стоит и беззащитен.
 * Перекладывание: M/RB — взять и положить, или перетащить мышью. Выбросить: X/LB.
 */
export class InventoryScene extends Phaser.Scene {
  private player!: Player;
  private onDrop!: (stack: Stack) => void;
  private cursor = 0;
  /** Слот, который сейчас перекладывают (null — ничего). */
  private carrying: number | null = null;
  /** После перетаскивания мышью не считать отпускание кнопки кликом. */
  private suppressClick = false;
  private g!: Phaser.GameObjects.Graphics;
  private cellGlyphs: Phaser.GameObjects.Text[] = [];
  private cellCounts: Phaser.GameObjects.Text[] = [];
  private equipNames: Phaser.GameObjects.Text[] = [];
  private equipGlyphs: Phaser.GameObjects.Text[] = [];
  private quickGlyphs: Phaser.GameObjects.Text[] = [];
  private runeGlyphs: Phaser.GameObjects.Text[] = [];
  private runeNames: Phaser.GameObjects.Text[] = [];
  private title!: Phaser.GameObjects.Text;
  private detailName!: Phaser.GameObjects.Text;
  private detailStats!: Phaser.GameObjects.Text;
  private detailText!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;

  constructor() {
    super(SceneKey.Inventory);
  }

  init(data: InventorySceneData): void {
    this.player = data.player;
    this.onDrop = data.onDrop;
  }

  create(): void {
    session.modalOpen = true;
    this.cursor = 0;
    this.carrying = null;
    // Перетаскивание начинается после сдвига на 4 px — обычный клик остаётся кликом.
    this.input.dragDistanceThreshold = 4;
    this.input.on(
      Phaser.Input.Events.DROP,
      (
        _p: Phaser.Input.Pointer,
        _obj: Phaser.GameObjects.GameObject,
        zone: Phaser.GameObjects.Zone,
      ) => {
        const to = zone.getData('slot') as number;
        if (this.carrying !== null && to < session.inventory.size) this.placeCarried(to);
        this.suppressClick = true;
      },
    );
    this.input.on(Phaser.Input.Events.DRAG_END, () => {
      this.carrying = null;
    });
    // Почти непрозрачный фон: подсказки и HUD локации под ним не мешают читать.
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.background, 0.94).setOrigin(0);
    // Сверху и снизу — сплошные полосы: там заголовок и подсказки локации.
    this.add.rectangle(0, 0, GAME_WIDTH, 26, COLORS.background, 1).setOrigin(0);
    this.add.rectangle(0, GAME_HEIGHT - 20, GAME_WIDTH, 20, COLORS.background, 1).setOrigin(0);
    this.g = this.add.graphics();
    const left = { originX: 0 };

    this.title = addText(this, GRID_X, 14, '', { ...left, size: 16 });

    this.cellGlyphs = [];
    this.cellCounts = [];
    for (let i = 0; i < session.inventory.size; i++) {
      const { x, y } = cellPos(i);
      this.cellGlyphs.push(addText(this, x + CELL / 2, y + CELL / 2 - 2, ''));
      this.cellCounts.push(addText(this, x + CELL - 2, y + CELL - 5, '', { originX: 1 }));
      this.interactive(x, y, CELL, i);
    }

    addText(this, EQUIP_X, GRID_Y - 6, 'Экипировка', { ...left, color: COLORS.textDim });
    this.equipGlyphs = [];
    this.equipNames = [];
    [WEAPON, ARMOR].forEach((slot, k) => {
      const y = GRID_Y + 4 + k * (CELL + 4);
      this.equipGlyphs.push(addText(this, EQUIP_X + CELL / 2, y + CELL / 2 - 2, ''));
      this.equipNames.push(addText(this, EQUIP_X + CELL + 6, y + CELL / 2, '', left));
      this.interactive(EQUIP_X, y, CELL, slot);
    });

    addText(this, RUNE_X, GRID_Y - 6, 'Руны', { ...left, color: COLORS.textDim });
    this.runeGlyphs = [];
    this.runeNames = [];
    RUNES.forEach((slot, k) => {
      const y = GRID_Y + 4 + k * (CELL + 4);
      this.runeGlyphs.push(addText(this, RUNE_X + CELL / 2, y + CELL / 2 - 2, ''));
      this.runeNames.push(addText(this, RUNE_X + CELL + 6, y + CELL / 2, '', left));
      this.interactive(RUNE_X, y, CELL, slot);
    });

    addText(this, QUICK_X, QUICK_Y - 8, 'Быстрые слоты', { ...left, color: COLORS.textDim });
    this.quickGlyphs = session.quick.slots.map((_, i) => {
      const x = QUICK_X + i * (QUICK_SIZE + 4);
      addText(this, x + QUICK_SIZE / 2, QUICK_Y + QUICK_SIZE + 6, String(i + 1), {
        color: COLORS.textDim,
      });
      return addText(this, x + QUICK_SIZE / 2, QUICK_Y + QUICK_SIZE / 2, '');
    });

    this.detailName = addText(this, GRID_X, 166, '', { ...left, size: 16 });
    this.detailStats = addText(this, GRID_X, 182, '', { ...left, color: COLORS.accent });
    this.detailText = addText(this, GRID_X, 194, '', left)
      .setOrigin(0, 0)
      .setWordWrapWidth(GAME_WIDTH - GRID_X * 2);
    this.status = addText(this, GRID_X, 238, '', { ...left, color: COLORS.textDim });

    const hint = addText(this, GAME_WIDTH / 2, GAME_HEIGHT - 10, '', { color: COLORS.textDim });
    bindDeviceText(this, hint, () =>
      input.activeDevice === 'gamepad'
        ? 'A надеть/исп.  X в быстрый слот  Y сменить слот  RB переложить  LB выбросить  B закрыть'
        : `${input.label('confirm')}/клик надеть/исп.  1–4 в быстрый слот  ` +
          `${input.label('itemMove')}/мышь переложить  ${input.label('itemDrop')} выбросить  ` +
          `${input.label('inventory')} закрыть`,
    );

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      session.modalOpen = false;
    });
    this.render();
  }

  update(): void {
    if (input.justPressed('back') || input.justPressed('inventory')) {
      this.close();
      return;
    }
    if (input.justPressed('moveLeft')) this.moveCursor('left');
    if (input.justPressed('moveRight')) this.moveCursor('right');
    if (input.justPressed('moveUp')) this.moveCursor('up');
    if (input.justPressed('moveDown')) this.moveCursor('down');
    if (input.justPressed('confirm')) this.activate();

    const direct = (['quick1', 'quick2', 'quick3', 'quick4'] as const).findIndex((a) =>
      input.justPressed(a),
    );
    if (direct !== -1) this.assignQuick(direct);
    if (input.justPressed('cycleQuick')) session.quick.cycle();
    if (input.justPressed('useQuick')) this.assignQuick(session.quick.selected);
    if (input.justPressed('itemMove')) this.toggleCarry();
    if (input.justPressed('itemDrop')) this.dropSelected();
    this.render();
  }

  /** Первое нажатие берёт стопку, второе кладёт её в слот под курсором. */
  private toggleCarry(): void {
    if (this.cursor >= session.inventory.size) return;
    if (this.carrying === null) {
      if (!session.inventory.slots[this.cursor]) return;
      this.carrying = this.cursor;
      this.setStatus('Куда переложить? Выберите слот и нажмите ещё раз');
      return;
    }
    this.placeCarried(this.cursor);
  }

  private placeCarried(to: number): void {
    if (this.carrying === null) return;
    session.inventory.move(this.carrying, to);
    this.carrying = null;
    this.cursor = to;
    this.setStatus('');
  }

  private dropSelected(): void {
    if (this.cursor >= session.inventory.size) return;
    const stack = session.inventory.takeAt(this.cursor);
    if (!stack) return;
    if (this.carrying === this.cursor) this.carrying = null;
    this.onDrop(stack);
    this.setStatus(`Выброшено: ${item(stack.id).name}${stack.count > 1 ? ` ×${stack.count}` : ''}`);
  }

  private close(): void {
    // Esc/Tab, закрывшие окно, не должны в том же кадре сработать в сцене под ним.
    input.consume('back', 'inventory', 'pause');
    session.modalOpen = false;
    this.scene.stop();
  }

  private interactive(x: number, y: number, size: number, slot: number): void {
    const isCell = slot < session.inventory.size;
    this.add
      .zone(x, y, size, size)
      .setOrigin(0)
      .setData('slot', slot)
      .setInteractive({ useHandCursor: true, draggable: isCell, dropZone: isCell })
      .on(Phaser.Input.Events.GAMEOBJECT_DRAG_START, () => {
        if (session.inventory.slots[slot]) this.carrying = slot;
      })
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => {
        if (this.suppressClick) {
          this.suppressClick = false;
          return;
        }
        // Первый клик выбирает, повторный — надевает/использует.
        if (this.cursor === slot) this.activate();
        else this.cursor = slot;
      });
  }

  private moveCursor(dir: 'left' | 'right' | 'up' | 'down'): void {
    const c = this.cursor;
    const rune = RUNES.indexOf(c);
    if (rune !== -1) {
      if (dir === 'left') this.cursor = rune === 0 ? WEAPON : ARMOR;
      if (dir === 'down' && rune === 0) this.cursor = RUNES[1] ?? c;
      if (dir === 'up' && rune === 1) this.cursor = RUNES[0] ?? c;
      return;
    }
    if (c === WEAPON || c === ARMOR) {
      if (dir === 'right') this.cursor = RUNES[c === WEAPON ? 0 : 1] ?? c;
      if (dir === 'left') this.cursor = c === WEAPON ? COLS - 1 : COLS * 2 - 1;
      if (dir === 'down' && c === WEAPON) this.cursor = ARMOR;
      if (dir === 'up' && c === ARMOR) this.cursor = WEAPON;
      return;
    }
    const col = c % COLS;
    const row = Math.floor(c / COLS);
    const rows = session.inventory.size / COLS;
    if (dir === 'left' && col > 0) this.cursor = c - 1;
    if (dir === 'right') this.cursor = col < COLS - 1 ? c + 1 : row === 0 ? WEAPON : ARMOR;
    if (dir === 'up' && row > 0) this.cursor = c - COLS;
    if (dir === 'down' && row < rows - 1) this.cursor = c + COLS;
  }

  private activate(): void {
    const { inventory, equipment } = session;
    const rune = RUNES.indexOf(this.cursor);
    if (rune !== -1) {
      const id = equipment.runes[rune];
      if (!id) return;
      this.setStatus(
        equipment.unequipRune(rune, inventory)
          ? `Снято: ${item(id).name}`
          : 'Нет места в инвентаре',
      );
      return;
    }
    if (this.cursor === WEAPON || this.cursor === ARMOR) {
      const slot = this.cursor === WEAPON ? 'weapon' : 'armor';
      const id = equipment[slot];
      if (!id) return;
      this.setStatus(
        equipment.unequip(slot, inventory) ? `Снято: ${item(id).name}` : 'Нет места в инвентаре',
      );
      return;
    }
    const stack = inventory.slots[this.cursor];
    if (!stack) return;
    const def = item(stack.id);
    switch (def.kind) {
      case 'weapon':
      case 'armor':
        equipment.equipFrom(inventory, this.cursor);
        this.setStatus(`Надето: ${def.name}`);
        return;
      case 'rune':
        equipment.equipFrom(inventory, this.cursor);
        this.setStatus(`Руна в слоте: ${def.name}`);
        return;
      case 'consumable':
        this.setStatus(
          this.player.useItem(stack.id)
            ? `Используется: ${def.name}`
            : (useBlockReason(stack.id) ?? 'Сейчас нельзя'),
        );
        return;
      case 'talisman':
        this.setStatus('Талисман сработает сам при смерти в вылазке. Должен быть в инвентаре');
        return;
      case 'currency':
        this.setStatus('Монеты уходят в кошелёк');
        return;
      case 'note':
        this.setStatus('Записка. Прочитать — в журнале');
        return;
      case 'key':
        this.setStatus('Ключ. Достаточно иметь его при себе или в сейфе');
        return;
      case 'lore':
        this.setStatus('Памятная вещь. Кому-то она была дорога');
        return;
      case 'resource':
        this.setStatus('Ресурсы нужны для крафта дома');
        return;
    }
  }

  private assignQuick(index: number): void {
    const stack =
      this.cursor < session.inventory.size ? session.inventory.slots[this.cursor] : null;
    if (!stack) return;
    const def = item(stack.id);
    if (def.kind !== 'consumable') {
      this.setStatus('В быстрые слоты кладутся только расходники');
      return;
    }
    const was = session.quick.slots[index];
    session.quick.assign(index, stack.id);
    this.setStatus(
      was === stack.id ? `Слот ${index + 1} очищен` : `${def.name} → слот ${index + 1}`,
    );
  }

  private setStatus(text: string): void {
    this.status.setText(text);
  }

  private render(): void {
    const { inventory, equipment, quick } = session;
    const g = this.g;
    g.clear();
    this.title.setText(`Инвентарь вылазки  ${inventory.usedSlots}/${inventory.size}`);

    inventory.slots.forEach((stack, i) => {
      const { x, y } = cellPos(i);
      this.drawCell(x, y, CELL, stack?.id ?? null, i === this.cursor, i === this.carrying);
      this.cellGlyphs[i]?.setText(stack ? item(stack.id).glyph : '');
      this.cellCounts[i]?.setText(stack && stack.count > 1 ? String(stack.count) : '');
    });

    (['weapon', 'armor'] as const).forEach((slot, k) => {
      const id = equipment[slot];
      const y = GRID_Y + 4 + k * (CELL + 4);
      this.drawCell(EQUIP_X, y, CELL, id, this.cursor === (k === 0 ? WEAPON : ARMOR));
      this.equipGlyphs[k]?.setText(id ? item(id).glyph : '');
      this.equipNames[k]?.setText(
        id ? item(id).name : slot === 'weapon' ? 'без оружия' : 'без брони',
      );
    });

    RUNES.forEach((slot, k) => {
      const id = equipment.runes[k] ?? null;
      const y = GRID_Y + 4 + k * (CELL + 4);
      this.drawCell(RUNE_X, y, CELL, id, this.cursor === slot);
      this.runeGlyphs[k]?.setText(id ? item(id).glyph : '');
      this.runeNames[k]?.setText(
        `${input.label(k === 0 ? 'rune1' : 'rune2')}: ${id ? item(id).name : 'пусто'}`,
      );
    });

    quick.slots.forEach((id, i) => {
      const x = QUICK_X + i * (QUICK_SIZE + 4);
      this.drawCell(x, QUICK_Y, QUICK_SIZE, id, false, i === quick.selected);
      this.quickGlyphs[i]?.setText(id ? item(id).glyph : '');
    });

    const selected = this.selectedItem();
    const def = selected ? item(selected) : null;
    this.detailName.setText(def?.name ?? '');
    this.detailStats.setText(def ? itemStats(def) : '');
    this.detailText.setText(def?.description ?? '');
  }

  private selectedItem(): ItemId | null {
    if (this.cursor === WEAPON) return session.equipment.weapon;
    if (this.cursor === ARMOR) return session.equipment.armor;
    const rune = RUNES.indexOf(this.cursor);
    if (rune !== -1) return session.equipment.runes[rune] ?? null;
    return session.inventory.slots[this.cursor]?.id ?? null;
  }

  private drawCell(
    x: number,
    y: number,
    size: number,
    id: ItemId | null,
    selected: boolean,
    highlighted = false,
  ): void {
    const g = this.g;
    g.fillStyle(COLORS.barBackground, 0.9).fillRect(x, y, size, size);
    if (id) g.fillStyle(item(id).color, 1).fillRect(x + 3, y + 3, size - 6, size - 6);
    const border = selected ? COLORS.swingHeavy : highlighted ? COLORS.shield : 0x3a3530;
    g.lineStyle(selected ? 2 : 1, border, 1).strokeRect(x, y, size, size);
  }
}

function cellPos(index: number): { x: number; y: number } {
  return {
    x: GRID_X + (index % COLS) * CELL,
    y: GRID_Y + Math.floor(index / COLS) * CELL,
  };
}
