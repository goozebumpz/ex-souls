import type { CorpseState } from '@ex-souls/shared/death/corpse.ts';
import type Phaser from 'phaser';
import { COLORS } from '../config.ts';
import { LootContainer } from '../loot/LootContainer.ts';
import type { Interactable } from './Interactable.ts';

/**
 * Останки игрока с инвентарём вылазки. Подобранное убирается из состояния трупа;
 * когда труп пуст — он исчезает (и в T-206 закрывается бесплатный вход за вещами).
 */
export class Corpse implements Interactable {
  readonly x: number;
  readonly y: number;
  private readonly state: CorpseState;
  private readonly container: LootContainer;
  private readonly onEmptied: () => void;
  private readonly parts: Phaser.GameObjects.GameObject[];
  destroyed = false;

  constructor(scene: Phaser.Scene, state: CorpseState, onEmptied: () => void) {
    this.x = state.x;
    this.y = state.y;
    this.state = state;
    this.onEmptied = onEmptied;
    this.container = new LootContainer(state.stacks);
    const body = scene.add.rectangle(state.x, state.y + 2, 12, 5, COLORS.corpse).setDepth(4);
    // Уголёк души над останками — их видно издалека.
    const ember = scene.add.circle(state.x, state.y - 4, 2, COLORS.swingHeavy).setDepth(4);
    scene.tweens.add({
      targets: ember,
      alpha: 0.3,
      y: state.y - 7,
      duration: 700,
      yoyo: true,
      repeat: -1,
    });
    this.parts = [body, ember];
  }

  prompt(): string | null {
    return this.container.empty ? null : 'забрать вещи';
  }

  title(): string {
    return 'Твои останки';
  }

  open(): LootContainer {
    return this.container;
  }

  onClosed(): void {
    this.state.stacks = this.container.stacks.map((s) => ({ ...s }));
    if (!this.container.empty) return;
    this.destroyed = true;
    for (const part of this.parts) part.destroy();
    this.onEmptied();
  }
}
