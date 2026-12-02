import Phaser from 'phaser';
import { COLORS } from '../config.ts';
import type { Stack } from '../items/Inventory.ts';
import { LootContainer } from '../loot/LootContainer.ts';
import { LOOT_TABLES, type LootTableId, rollLoot } from '../loot/tables.ts';
import { clock } from '../time/clock.ts';
import { emptyLootWeight } from '../time/dayNight.ts';
import type { Interactable } from './Interactable.ts';

const WIDTH = 14;
const HEIGHT = 11;

/**
 * Сундук: содержимое бросается из таблицы при первом открытии и не обновляется, пока игрок в локации.
 * Ограничение: при новом входе в локацию сундук снова полный — сохранение состояния локации в T-501/T-206.
 */
export class Chest extends Phaser.GameObjects.Sprite implements Interactable {
  private readonly table: LootTableId;
  private container: LootContainer | null = null;
  private readonly lid: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, x: number, y: number, table: LootTableId) {
    super(scene, x, y, 'block');
    this.table = table;
    this.setTint(COLORS.chest).setDisplaySize(WIDTH, HEIGHT).setDepth(5);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    // Крышка с «замком» — чтобы сундук отличался от манекена.
    this.lid = scene.add.rectangle(x, y - HEIGHT / 2 + 2, WIDTH, 3, COLORS.chestLid).setDepth(6);
  }

  /** Для снимка локации: null — не открывался, иначе что осталось внутри. */
  snapshot(): Stack[] | null {
    return this.container ? this.container.stacks.map((s) => ({ ...s })) : null;
  }

  /** Восстановить из снимка (забег за вещами): открытый сундук остаётся открытым с тем же содержимым. */
  restore(stacks: Stack[] | null): void {
    if (stacks === null) return;
    this.container = new LootContainer(stacks);
    this.onClosed();
  }

  prompt(): string | null {
    if (!this.container) return 'открыть';
    return this.container.empty ? null : 'обыскать';
  }

  title(): string {
    return 'Сундук';
  }

  open(): LootContainer {
    this.container ??= new LootContainer(
      rollLoot(LOOT_TABLES[this.table], Math.random, emptyLootWeight(clock.now())),
    );
    return this.container;
  }

  onClosed(): void {
    // Открытый сундук темнеет, пустой — ещё сильнее.
    this.setTint(this.container?.empty ? COLORS.chestEmpty : COLORS.chestOpened);
    this.lid.setFillStyle(COLORS.chestEmpty);
  }
}
