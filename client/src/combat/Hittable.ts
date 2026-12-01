import type Phaser from 'phaser';
import type { Vector } from '../entities/movement.ts';
import type { SwingKind } from './PlayerCombat.ts';

export interface Hit {
  damage: number;
  dir: Vector;
  kind: SwingKind;
}

/** Всё, по чему может попасть удар игрока: манекены, позже мобы (T-106). */
export interface Hittable {
  /** Мёртвые цели удары не получают. */
  isAlive(): boolean;
  hitArea(): Phaser.Geom.Rectangle;
  takeHit(hit: Hit): void;
}
