import Phaser from 'phaser';
import { COMBAT } from '../combat/config.ts';
import { type HitOutcome, PlayerCombat, type Swing } from '../combat/PlayerCombat.ts';
import { COLORS, DEBUG, MAX_FRAME_MS, PLAYER_SPEED } from '../config.ts';
import { input } from '../input/index.ts';
import { floatText } from '../ui/floatText.ts';
import type { Vector } from './movement.ts';

/** Размер плейсхолдера игрока, px. */
const PLAYER_SIZE = 12;
/** Полуугол сектора, которым рисуется взмах, рад. */
const SWING_HALF_ANGLE = 0.9;
const HURT_FLASH_MS = 120;

function normalize(v: Vector): Vector | null {
  const length = Math.hypot(v.x, v.y);
  return length < 1e-6 ? null : { x: v.x / length, y: v.y / length };
}

const OUTCOME_TEXT: Partial<Record<HitOutcome, { text: string; color: string }>> = {
  parried: { text: 'Парирование!', color: COLORS.accent },
  blocked: { text: 'блок', color: COLORS.textDim },
  guardBroken: { text: 'блок пробит', color: COLORS.text },
  evaded: { text: 'уклонение', color: COLORS.textDim },
};

/** Игрок: блок-плейсхолдер с top-down движением, боем, стаминой и HP. */
export class Player extends Phaser.Physics.Arcade.Sprite {
  /** Последнее ненулевое направление движения. */
  facing: Vector = { x: 0, y: 1 };
  readonly combat = new PlayerCombat();
  private readonly fx: Phaser.GameObjects.Graphics;
  /** Стамина кончилась на бегу — бег недоступен, пока не отпустят кнопку. */
  private runLocked = false;
  private hurtMs = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'block');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setTint(COLORS.player).setDisplaySize(PLAYER_SIZE, PLAYER_SIZE).setDepth(10);
    this.setCollideWorldBounds(true);
    this.fx = scene.add.graphics().setDepth(9);
  }

  get stamina() {
    return this.combat.stamina;
  }

  get health() {
    return this.combat.health;
  }

  isAlive(): boolean {
    return !this.health.dead;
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
      blockDown: input.isDown('block'),
      aim: this.aimDirection(moveDir),
      rollDir: moveDir ?? this.facing,
    });

    const roll = this.combat.rollVelocity;
    if (roll) {
      this.setVelocity(roll.x, roll.y);
    } else {
      const speed = this.moveSpeed(moveDir !== null, dt);
      this.setVelocity(move.x * speed, move.y * speed);
    }
    this.stamina.update(dt);
    this.hurtMs = Math.max(0, this.hurtMs - dt);
    this.drawState();
  }

  /** Удар по игроку от атакующего в точке `from`. */
  receiveHit(damage: number, from: { x: number; y: number }): HitOutcome {
    const toAttacker = normalize({ x: from.x - this.x, y: from.y - this.y }) ?? this.facing;
    const outcome = this.combat.receiveHit(damage, toAttacker);
    if (outcome === 'hit' || outcome === 'guardBroken') {
      this.hurtMs = HURT_FLASH_MS;
      floatText(this.scene, this.x, this.y - 12, `-${Math.round(damage)}`, {
        color: COLORS.text,
      });
    }
    const label = OUTCOME_TEXT[outcome];
    if (label) floatText(this.scene, this.x, this.y - 20, label.text, { color: label.color });
    return outcome;
  }

  /** Хитбокс удара: круг перед игроком. */
  hitCircle(swing: Swing): Phaser.Geom.Circle {
    return new Phaser.Geom.Circle(
      this.x + swing.dir.x * swing.reach,
      this.y + swing.dir.y * swing.reach,
      swing.radius,
    );
  }

  /** Ходьба или бег (бег тратит стамину; кончилась — ходьба до отпускания кнопки). */
  private moveSpeed(moving: boolean, dt: number): number {
    const runHeld = input.isDown('run');
    if (!runHeld) this.runLocked = false;
    const wantsRun = runHeld && moving && !this.runLocked && this.combat.canRun;
    if (wantsRun) {
      if (this.stamina.drain(COMBAT.cost.runPerSec, dt)) return COMBAT.player.runSpeed;
      this.runLocked = true;
    }
    return PLAYER_SPEED * this.combat.moveMultiplier;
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
    this.setAlpha(1).setTint(this.hurtMs > 0 ? COLORS.playerHurt : COLORS.player);

    switch (s.kind) {
      case 'roll':
        this.setAlpha(this.combat.invulnerable ? 0.4 : 0.75);
        return;
      case 'stagger':
        this.setTint(COLORS.playerHurt);
        return;
      case 'blocking': {
        // Щит: дуга спереди; в окне парирования — яркая.
        const angle = Math.atan2(s.dir.y, s.dir.x);
        const parry = this.combat.parrying;
        this.fx.lineStyle(parry ? 3 : 2, parry ? COLORS.swingHeavy : COLORS.shield, 1);
        this.fx.beginPath();
        this.fx.arc(this.x, this.y, 10, angle - Math.PI / 2, angle + Math.PI / 2);
        this.fx.strokePath();
        return;
      }
      case 'charging': {
        // Кольцо заряда тяжёлой атаки.
        const charge = this.combat.chargeProgress ?? 0;
        this.fx.lineStyle(2, COLORS.swingHeavy, 0.9);
        this.fx.beginPath();
        this.fx.arc(this.x, this.y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
        this.fx.strokePath();
        return;
      }
      case 'attack':
        break;
      default:
        return;
    }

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
