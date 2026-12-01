import Phaser from 'phaser';
import { COLORS } from '../config.ts';
import type { Actionable, ActionPrompt } from './Actionable.ts';

const WIDTH = 16;
const HEIGHT = 13;

/** Сейф на участке: по «Взаимодействию» открывает хранилище (перенос между инвентарём и сейфом). */
export class SafeView extends Phaser.GameObjects.Sprite implements Actionable {
  private readonly onOpen: () => void;

  constructor(scene: Phaser.Scene, x: number, y: number, onOpen: () => void) {
    super(scene, x, y, 'block');
    this.onOpen = onOpen;
    this.setTint(COLORS.safe).setDisplaySize(WIDTH, HEIGHT).setDepth(5);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    // Окованный сейф: металлическая полоса и замок.
    scene.add.rectangle(x, y, WIDTH, 2, COLORS.safeBand).setDepth(6);
    scene.add.rectangle(x, y + 2, 3, 4, COLORS.chestLid).setDepth(6);
  }

  actionPrompt(): ActionPrompt {
    return { text: 'сейф', actionable: true };
  }

  act(): void {
    this.onOpen();
  }
}
