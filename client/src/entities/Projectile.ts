import type Phaser from 'phaser';
import { MAX_FRAME_MS } from '../config.ts';
import type { MobTarget } from './Mob.ts';
import type { Vector } from './movement.ts';

/** Запас к радиусу снаряда на половину размера игрока. */
const TARGET_RADIUS = 6;

export interface ProjectileSpec {
  x: number;
  y: number;
  /** Единичный вектор полёта. */
  dir: Vector;
  speed: number;
  radius: number;
  maxDistance: number;
  damage: number;
  /** Заражение при попадании. */
  infection: number;
  color: number;
}

/**
 * Снаряд моба. Летит по прямой, гаснет о непрозрачные тайлы (над водой пролетает).
 * Блок и парирование гасят снаряд; перекат сквозь него — снаряд пролетает мимо.
 */
export class Projectile {
  alive = true;
  private readonly spec: ProjectileSpec;
  private readonly target: MobTarget;
  private readonly blocks: (x: number, y: number) => boolean;
  private readonly shape: Phaser.GameObjects.Arc;
  private travelled = 0;
  /** Игрок увернулся перекатом — повторно этот снаряд его не заденет. */
  private dodged = false;

  constructor(
    scene: Phaser.Scene,
    spec: ProjectileSpec,
    target: MobTarget,
    blocks: (x: number, y: number) => boolean,
  ) {
    this.spec = spec;
    this.target = target;
    this.blocks = blocks;
    this.shape = scene.add.circle(spec.x, spec.y, spec.radius, spec.color).setDepth(9);
  }

  tick(deltaMs: number): void {
    if (!this.alive) return;
    const step = (this.spec.speed * Math.min(deltaMs, MAX_FRAME_MS)) / 1000;
    const { dir } = this.spec;
    this.shape.setPosition(this.shape.x + dir.x * step, this.shape.y + dir.y * step);
    this.travelled += step;

    if (this.travelled >= this.spec.maxDistance || this.blocks(this.shape.x, this.shape.y)) {
      this.destroy();
      return;
    }
    if (this.dodged || !this.target.isAlive()) return;
    const distance = Math.hypot(this.target.x - this.shape.x, this.target.y - this.shape.y);
    if (distance > this.spec.radius + TARGET_RADIUS) return;

    // Удар «прилетает» оттуда, откуда летел снаряд: блок держит его только спереди.
    const from = { x: this.shape.x - dir.x * 16, y: this.shape.y - dir.y * 16 };
    const outcome = this.target.receiveHit(this.spec.damage, from, this.spec.infection);
    if (outcome === 'evaded') this.dodged = true;
    else this.destroy();
  }

  destroy(): void {
    this.alive = false;
    this.shape.destroy();
  }
}
