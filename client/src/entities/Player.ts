import Phaser from 'phaser';
import { COLORS, PLAYER_SPEED } from '../config.ts';
import { movementVector } from './movement.ts';

/** Размер плейсхолдера игрока, px. */
const PLAYER_SIZE = 12;

/** Игрок: блок-плейсхолдер с top-down движением. Ввод временно прямой (абстракция действий — T-103). */
export class Player extends Phaser.Physics.Arcade.Sprite {
  private readonly keys: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key[]>;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'block');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setTint(COLORS.player).setDisplaySize(PLAYER_SIZE, PLAYER_SIZE).setDepth(10);
    this.setCollideWorldBounds(true);

    const K = Phaser.Input.Keyboard.KeyCodes;
    const kb = scene.input.keyboard;
    if (!kb) throw new Error('Keyboard input is not available');
    const add = (...codes: number[]) => codes.map((code) => kb.addKey(code));
    this.keys = {
      up: add(K.W, K.UP),
      down: add(K.S, K.DOWN),
      left: add(K.A, K.LEFT),
      right: add(K.D, K.RIGHT),
    };
  }

  /** Вызывать из update() сцены. */
  updateMovement(): void {
    const held = (keys: Phaser.Input.Keyboard.Key[]) => keys.some((k) => k.isDown);
    const dir = movementVector({
      up: held(this.keys.up),
      down: held(this.keys.down),
      left: held(this.keys.left),
      right: held(this.keys.right),
    });
    this.setVelocity(dir.x * PLAYER_SPEED, dir.y * PLAYER_SPEED);
  }
}
