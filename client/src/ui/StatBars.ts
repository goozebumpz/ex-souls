import type Phaser from 'phaser';
import { COLORS } from '../config.ts';

const X = 8;
const WIDTH = 80;

/** Временные полоски HP и стамины в левом верхнем углу. Полный HUD — T-111. */
export class StatBars {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(100);
  }

  draw(hpRatio: number, staminaRatio: number): void {
    this.g.clear();
    this.bar(8, 5, COLORS.hp, hpRatio);
    this.bar(15, 3, COLORS.stamina, staminaRatio);
  }

  private bar(y: number, height: number, color: number, ratio: number): void {
    this.g.fillStyle(COLORS.barBackground, 0.8).fillRect(X - 1, y - 1, WIDTH + 2, height + 2);
    this.g.fillStyle(color, 1).fillRect(X, y, Math.round(WIDTH * Math.max(0, ratio)), height);
  }
}
