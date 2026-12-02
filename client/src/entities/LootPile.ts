import type { PileState } from '@ex-souls/shared/death/corpse.ts';
import { item } from '@ex-souls/shared/items/catalog.ts';
import type { Stack } from '@ex-souls/shared/items/Inventory.ts';
import type Phaser from 'phaser';
import { COLORS } from '../config.ts';
import { LootContainer } from '../loot/LootContainer.ts';
import type { Interactable } from './Interactable.ts';

const SIZE = 6;

/**
 * Предметы на земле: выпали с моба или выброшены игроком. Исчезает, когда опустеет.
 * Обычный вход — локация заново; при смерти кучки попадают в снимок для забега за вещами.
 */
export class LootPile implements Interactable {
  readonly x: number;
  readonly y: number;
  private readonly container: LootContainer;
  private readonly shape: Phaser.GameObjects.Rectangle;
  private readonly glow: Phaser.GameObjects.Rectangle;
  private readonly name: string;
  destroyed = false;

  constructor(scene: Phaser.Scene, x: number, y: number, stacks: Stack[], name = 'Добыча') {
    this.x = x;
    this.y = y;
    this.name = name;
    this.container = new LootContainer(stacks);
    const color = stacks[0] ? item(stacks[0].id).color : COLORS.swingHeavy;
    this.glow = scene.add
      .rectangle(x, y, SIZE + 4, SIZE + 4)
      .setStrokeStyle(1, COLORS.swingHeavy, 0.8)
      .setDepth(4);
    this.shape = scene.add.rectangle(x, y, SIZE, SIZE, color).setDepth(4);
    // Мерцание, чтобы лут было видно на земле.
    scene.tweens.add({ targets: this.glow, alpha: 0.2, duration: 600, yoyo: true, repeat: -1 });
  }

  /** Что лежит — для снимка локации при смерти. */
  state(): PileState {
    return {
      x: this.x,
      y: this.y,
      name: this.name,
      stacks: this.container.stacks.map((s) => ({ ...s })),
    };
  }

  prompt(): string | null {
    return this.container.empty ? null : 'подобрать';
  }

  title(): string {
    return this.name;
  }

  open(): LootContainer {
    return this.container;
  }

  onClosed(): void {
    if (!this.container.empty) return;
    this.destroyed = true;
    this.shape.destroy();
    this.glow.destroy();
  }
}
