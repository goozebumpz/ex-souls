import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config.ts';

/** Временная стартовая сцена: проверяет, что Phaser поднимается. Заменится в T-101. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'ex-souls', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#c9c2b0',
      })
      .setOrigin(0.5)
      .setResolution(1);
  }
}
