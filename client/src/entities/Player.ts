import Phaser from 'phaser';
import { PlayerCombat, type Swing } from '../combat/PlayerCombat.ts';
import { COLORS, DEBUG, MAX_FRAME_MS, PLAYER_SPEED } from '../config.ts';
import { input } from '../input/index.ts';
import type { Vector } from './movement.ts';

/** Размер плейсхолдера игрока, px. */
const PLAYER_SIZE = 12;
/** Полуугол сектора, которым рисуется взмах, рад. */
const SWING_HALF_ANGLE = 0.9;

function normalize(v: Vector): Vector | null {
  const length = Math.hypot(v.x, v.y);
  return length < 1e-6 ? null : { x: v.x / length, y: v.y / length };
}

/** Игрок: блок-плейсхолдер с top-down движением и боем. */
export class Player extends Phaser.Physics.Arcade.Sprite {
  /** Последнее ненулевое направление движения. */
  facing: Vector = { x: 0, y: 1 };
  readonly combat = new PlayerCombat();
  private readonly fx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'block');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setTint(COLORS.player).setDisplaySize(PLAYER_SIZE, PLAYER_SIZE).setDepth(10);
    this.setCollideWorldBounds(true);
    this.fx = scene.add.graphics().setDepth(9);
  }

  /** Вызывать из update() сцены. */
  tick(deltaMs: number): void {
    const dt = Math.min(deltaMs, MAX_FRAME_MS);
    const move = input.move();
    const moveDir = normalize(move);
    if (moveDir) this.facing = moveDir;

    this.combat.update(dt, {
      attackDown: input.isDown('attack'),
      rollPressed: input.justPressed('roll'),
      aim: this.aimDirection(moveDir),
      rollDir: moveDir ?? this.facing,
    });

    const roll = this.combat.rollVelocity;
    if (roll) {
      this.setVelocity(roll.x, roll.y);
    } else {
      const speed = PLAYER_SPEED * this.combat.moveMultiplier;
      this.setVelocity(move.x * speed, move.y * speed);
    }
    this.drawState();
  }

  /** Хитбокс удара: круг перед игроком. */
  hitCircle(swing: Swing): Phaser.Geom.Circle {
    return new Phaser.Geom.Circle(
      this.x + swing.dir.x * swing.reach,
      this.y + swing.dir.y * swing.reach,
      swing.radius,
    );
  }

  /** Мышь — к курсору; геймпад — правый стик, иначе направление движения. */
  private aimDirection(moveDir: Vector | null): Vector {
    if (input.activeDevice === 'gamepad') {
      return normalize(input.aimStick() ?? { x: 0, y: 0 }) ?? moveDir ?? this.facing;
    }
    const pointer = this.scene.input.activePointer;
    const world = pointer.positionToCamera(this.scene.cameras.main) as Phaser.Math.Vector2;
    return normalize({ x: world.x - this.x, y: world.y - this.y }) ?? this.facing;
  }

  private drawState(): void {
    const s = this.combat.state;
    this.fx.clear();
    this.setAlpha(1).setTint(COLORS.player);

    if (s.kind === 'roll') {
      this.setAlpha(this.combat.invulnerable ? 0.4 : 0.75);
      return;
    }

    const charge = this.combat.chargeProgress;
    if (charge !== null) {
      // Кольцо заряда тяжёлой атаки.
      this.fx.lineStyle(2, COLORS.swingHeavy, 0.9);
      this.fx.beginPath();
      this.fx.arc(this.x, this.y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
      this.fx.strokePath();
      return;
    }

    if (s.kind !== 'attack') return;
    if (s.phase === 'windup') {
      this.setTint(COLORS.playerWindup);
      return;
    }
    if (s.phase !== 'active') return;

    const { swing } = s;
    const heavy = swing.kind === 'heavy';
    const angle = Math.atan2(swing.dir.y, swing.dir.x);
    this.fx.fillStyle(heavy ? COLORS.swingHeavy : COLORS.swingLight, heavy ? 0.5 : 0.35);
    this.fx.slice(
      this.x,
      this.y,
      swing.reach + swing.radius,
      angle - SWING_HALF_ANGLE,
      angle + SWING_HALF_ANGLE,
    );
    this.fx.fillPath();

    if (DEBUG) {
      const c = this.hitCircle(swing);
      this.fx.lineStyle(1, 0xff3030, 1).strokeCircle(c.x, c.y, c.radius);
    }
  }
}
