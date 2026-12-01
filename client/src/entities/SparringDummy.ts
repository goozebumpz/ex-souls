import type Phaser from 'phaser';
import type { HitOutcome } from '../combat/PlayerCombat.ts';
import { COLORS } from '../config.ts';
import { floatText } from '../ui/floatText.ts';
import { TrainingDummy } from './TrainingDummy.ts';

/** Параметры спарринга: как у моба сложности 1 (PRD §6: урон 10–15, анонс удара 300–500 мс). */
const SPARRING = {
  triggerRange: 44,
  strikeReach: 30,
  damage: 12,
  windupMs: 450,
  recoverMs: 300,
  cooldownMs: 1400,
  stunMs: 1500,
};

type Phase =
  | { kind: 'idle'; cooldownMs: number }
  | { kind: 'windup'; elapsedMs: number }
  | { kind: 'recover'; remainingMs: number }
  | { kind: 'stunned'; remainingMs: number };

export interface SparringTarget {
  x: number;
  y: number;
  receiveHit(damage: number, from: { x: number; y: number }, infection?: number): HitOutcome;
}

/** Манекен, который замахивается и бьёт по кругу — для тренировки блока, парирования и переката. */
export class SparringDummy extends TrainingDummy {
  private phase: Phase = { kind: 'idle', cooldownMs: 0 };
  private readonly target: SparringTarget;
  private readonly fx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x: number, y: number, target: SparringTarget) {
    super(scene, x, y, COLORS.sparring);
    this.target = target;
    this.fx = scene.add.graphics().setDepth(4);
  }

  tick(dtMs: number): void {
    const p = this.phase;
    switch (p.kind) {
      case 'idle':
        p.cooldownMs -= dtMs;
        if (p.cooldownMs <= 0 && this.distanceToTarget() <= SPARRING.triggerRange) {
          this.phase = { kind: 'windup', elapsedMs: 0 };
        }
        break;
      case 'windup':
        p.elapsedMs += dtMs;
        if (p.elapsedMs >= SPARRING.windupMs) this.strike();
        break;
      case 'recover':
      case 'stunned':
        p.remainingMs -= dtMs;
        if (p.remainingMs <= 0) this.phase = { kind: 'idle', cooldownMs: SPARRING.cooldownMs };
        break;
    }
    this.draw();
  }

  private strike(): void {
    this.flashRing();
    this.phase = { kind: 'recover', remainingMs: SPARRING.recoverMs };
    if (this.distanceToTarget() > SPARRING.strikeReach) return;
    const outcome = this.target.receiveHit(SPARRING.damage, { x: this.home.x, y: this.home.y });
    if (outcome === 'parried') {
      this.phase = { kind: 'stunned', remainingMs: SPARRING.stunMs };
      floatText(this.scene, this.home.x, this.home.y - 14, 'оглушён', { color: COLORS.textDim });
    }
  }

  private distanceToTarget(): number {
    return Math.hypot(this.target.x - this.home.x, this.target.y - this.home.y);
  }

  private flashRing(): void {
    const ring = this.scene.add.graphics().setDepth(4);
    ring
      .lineStyle(2, COLORS.sparringWindup, 0.9)
      .strokeCircle(this.home.x, this.home.y, SPARRING.strikeReach);
    this.scene.tweens.add({
      targets: ring,
      alpha: 0,
      duration: 200,
      onComplete: () => ring.destroy(),
    });
  }

  private draw(): void {
    this.fx.clear();
    const p = this.phase;
    if (this.flashing) return;
    if (p.kind === 'windup') {
      // Анонс удара: краснеет, а круг досягаемости сжимается к моменту удара.
      const t = p.elapsedMs / SPARRING.windupMs;
      this.setTint(COLORS.sparringWindup);
      this.fx.lineStyle(1, COLORS.sparringWindup, 0.4 + 0.5 * t);
      this.fx.strokeCircle(this.home.x, this.home.y, SPARRING.strikeReach * (1.6 - 0.6 * t));
    } else if (p.kind === 'stunned') {
      this.setTint(COLORS.stunned);
    } else {
      this.setTint(this.baseColor);
    }
  }
}
