import Phaser from 'phaser';
import { Health } from '../combat/Health.ts';
import type { Hit, Hittable } from '../combat/Hittable.ts';
import type { HitOutcome } from '../combat/PlayerCombat.ts';
import { COLORS, DEBUG, MAX_FRAME_MS } from '../config.ts';
import { MobBrain } from '../mobs/MobBrain.ts';
import { PathFollower } from '../mobs/PathFollower.ts';
import type { MobConfig } from '../mobs/types.ts';
import { floatText } from '../ui/floatText.ts';
import { addText } from '../ui/text.ts';
import type { NavGrid } from '../world/NavGrid.ts';
import type { Vector } from './movement.ts';

const FLASH_MS = 70;
/** Запас к досягаемости удара на половину размера игрока. */
const TARGET_RADIUS = 6;

/** Цель моба (игрок). */
export interface MobTarget {
  x: number;
  y: number;
  isAlive(): boolean;
  receiveHit(damage: number, from: Vector): HitOutcome;
}

/** Моб: ИИ из MobBrain, физика Phaser, HP, анонс и удар. */
export class Mob extends Phaser.Physics.Arcade.Sprite implements Hittable {
  readonly cfg: MobConfig;
  readonly brain: MobBrain;
  readonly health: Health;
  private readonly target: MobTarget;
  private readonly canSee: (from: Vector, to: Vector) => boolean;
  private readonly follower: PathFollower;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly debugLabel: Phaser.GameObjects.Text | null;
  private flashing = false;
  private lastState = '';

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    cfg: MobConfig,
    target: MobTarget,
    canSee: (from: Vector, to: Vector) => boolean,
    nav: NavGrid,
  ) {
    super(scene, x, y, 'block');
    this.cfg = cfg;
    this.target = target;
    this.canSee = canSee;
    this.follower = new PathFollower(nav, cfg.size / 2);
    this.brain = new MobBrain(cfg, { x, y }, Math.random, (from, to) =>
      this.follower.direction(from, to),
    );
    this.health = new Health(cfg.hp);

    this.setTint(cfg.color).setDisplaySize(cfg.size, cfg.size).setDepth(8);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Игрок не может распихивать мобов.
    this.setPushable(false);
    this.fx = scene.add.graphics().setDepth(7);
    this.debugLabel = DEBUG ? addText(scene, x, y - 14, '', { size: 8 }).setDepth(60) : null;
  }

  isAlive(): boolean {
    return !this.health.dead;
  }

  hitArea(): Phaser.Geom.Rectangle {
    return this.getBounds();
  }

  tick(deltaMs: number): void {
    if (!this.isAlive()) return;
    const dt = Math.min(deltaMs, MAX_FRAME_MS);
    this.follower.tick(dt);
    const self = { x: this.x, y: this.y };
    const target = this.target.isAlive() ? { x: this.target.x, y: this.target.y } : null;
    // Дальность обзора — два радиуса агро: убежавшего дальше игрока моб перестаёт видеть
    // и через loseTargetMs теряет. Заодно не проверяем видимость до далёких целей.
    const near =
      target && Math.hypot(target.x - self.x, target.y - self.y) <= this.cfg.aggroRadius * 2;
    const intent = this.brain.update(dt, {
      self,
      target,
      canSee: target !== null && !!near && this.canSee(self, target),
    });

    this.setVelocity(intent.move.x * intent.speed, intent.move.y * intent.speed);
    if (intent.strike) this.strike(intent.strike.dir);

    const state = this.brain.state.kind;
    if (state === 'alert' && this.lastState !== 'alert') {
      floatText(this.scene, this.x, this.y - 12, '!', { size: 16, color: COLORS.mobAlert });
    }
    this.lastState = state;
    this.draw();
  }

  takeHit(hit: Hit): void {
    if (!this.isAlive()) return;
    this.health.damage(hit.damage);
    this.flash();
    floatText(this.scene, this.x, this.y - 12, String(Math.round(hit.damage)), {
      size: hit.kind === 'heavy' ? 16 : 8,
      color: hit.kind === 'heavy' ? COLORS.accent : COLORS.text,
    });
    if (this.health.dead) {
      this.die();
      return;
    }
    // Лёгкие удары замах не сбивают, тяжёлый — сбивает.
    if (hit.kind === 'heavy') this.brain.stun(this.cfg.heavyStaggerMs);
    else this.brain.provoke();
  }

  /** Удар по сектору перед собой: увернуться можно перекатом, в сторону или за спину. */
  private strike(dir: Vector): void {
    this.flashStrike(dir);
    if (!this.target.isAlive()) return;
    const dx = this.target.x - this.x;
    const dy = this.target.y - this.y;
    const distance = Math.hypot(dx, dy);
    if (distance > this.cfg.strikeReach + TARGET_RADIUS) return;
    const cos = distance < 1e-6 ? 1 : (dx * dir.x + dy * dir.y) / distance;
    if (cos < Math.cos(this.cfg.strikeHalfAngle)) return;

    const outcome = this.target.receiveHit(this.cfg.damage, { x: this.x, y: this.y });
    if (outcome === 'parried') {
      this.brain.stun(this.cfg.stunMs);
      floatText(this.scene, this.x, this.y - 14, 'оглушён', { color: COLORS.textDim });
    }
  }

  private die(): void {
    this.setVelocity(0, 0);
    if (this.body) this.body.enable = false;
    this.fx.clear();
    this.debugLabel?.destroy();
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      scale: this.scale * 0.6,
      duration: 400,
      onComplete: () => {
        this.fx.destroy();
        this.destroy();
      },
    });
  }

  private flash(): void {
    this.flashing = true;
    this.setTint(0xffffff);
    this.scene.time.delayedCall(FLASH_MS, () => {
      this.flashing = false;
    });
  }

  private flashStrike(dir: Vector): void {
    const g = this.scene.add.graphics().setDepth(7);
    const angle = Math.atan2(dir.y, dir.x);
    g.fillStyle(COLORS.mobWindup, 0.6);
    g.slice(
      this.x,
      this.y,
      this.cfg.strikeReach,
      angle - this.cfg.strikeHalfAngle,
      angle + this.cfg.strikeHalfAngle,
    );
    g.fillPath();
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 180, onComplete: () => g.destroy() });
  }

  private draw(): void {
    this.fx.clear();
    const telegraph = this.brain.telegraph;
    const state = this.brain.state.kind;

    if (!this.flashing) {
      if (telegraph) this.setTint(COLORS.mobWindup);
      else if (state === 'stunned') this.setTint(COLORS.stunned);
      else this.setTint(this.cfg.color);
    }

    if (telegraph) {
      // Анонс: сектор будущего удара наливается цветом к моменту удара.
      const angle = Math.atan2(telegraph.dir.y, telegraph.dir.x);
      const half = this.cfg.strikeHalfAngle;
      this.fx.fillStyle(COLORS.mobWindup, 0.1 + 0.3 * telegraph.progress);
      this.fx.slice(this.x, this.y, this.cfg.strikeReach, angle - half, angle + half);
      this.fx.fillPath();
    }

    if (this.debugLabel) {
      this.debugLabel.setPosition(this.x, this.y - 14).setText(`${state} ${this.health.current}`);
      // Радиус обнаружения.
      this.fx.lineStyle(1, 0xffffff, 0.15).strokeCircle(this.x, this.y, this.cfg.aggroRadius);
    }
  }
}
