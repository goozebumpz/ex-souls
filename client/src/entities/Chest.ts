import Phaser from 'phaser';
import { COLORS } from '../config.ts';
import { LootContainer } from '../loot/LootContainer.ts';
import { LOOT_TABLES, type LootTableId, rollLoot } from '../loot/tables.ts';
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

  prompt(): string | null {
    if (!this.container) return 'открыть';
    return this.container.empty ? null : 'обыскать';
  }

  title(): string {
    return 'Сундук';
  }

  open(): LootContainer {
    this.container ??= new LootContainer(rollLoot(LOOT_TABLES[this.table]));
    return this.container;
  }

  onClosed(): void {
    // Открытый сундук темнеет, пустой — ещё сильнее.
    this.setTint(this.container?.empty ? COLORS.chestEmpty : COLORS.chestOpened);
    this.lid.setFillStyle(COLORS.chestEmpty);
  }
}
