import Phaser from 'phaser';
import { COLORS, PLAYER_SPEED } from '../config.ts';
import { input } from '../input/index.ts';
import type { Vector } from './movement.ts';

/** Размер плейсхолдера игрока, px. */
const PLAYER_SIZE = 12;

/** Игрок: блок-плейсхолдер с top-down движением. */
export class Player extends Phaser.Physics.Arcade.Sprite {
  /** Последнее ненулевое направление движения — понадобится для ударов и переката (T-104). */
  facing: Vector = { x: 0, y: 1 };

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'block');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setTint(COLORS.player).setDisplaySize(PLAYER_SIZE, PLAYER_SIZE).setDepth(10);
    this.setCollideWorldBounds(true);
  }

  /** Вызывать из update() сцены. */
  updateMovement(): void {
    const dir = input.move();
    this.setVelocity(dir.x * PLAYER_SPEED, dir.y * PLAYER_SPEED);
    const length = Math.hypot(dir.x, dir.y);
    if (length > 0) this.facing = { x: dir.x / length, y: dir.y / length };
  }
}
