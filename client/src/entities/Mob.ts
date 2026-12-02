import type { MobConfig } from '@ex-souls/shared/mobs/types.ts';
import Phaser from 'phaser';
import { Health } from '../combat/Health.ts';
import type { Hit, Hittable } from '../combat/Hittable.ts';
import type { HitOutcome } from '../combat/PlayerCombat.ts';
import { COLORS, DEBUG, MAX_FRAME_MS } from '../config.ts';
import { MobBrain } from '../mobs/MobBrain.ts';
import { PathFollower } from '../mobs/PathFollower.ts';
import { floatText } from '../ui/floatText.ts';
import { addText } from '../ui/text.ts';
import type { NavGrid } from '../world/NavGrid.ts';
import type { Vector } from './movement.ts';
import type { ProjectileSpec } from './Projectile.ts';

const FLASH_MS = 70;
/** Запас к досягаемости удара на половину размера игрока. */
const TARGET_RADIUS = 6;

/** Цель моба (игрок). */
export interface MobTarget {
  x: number;
  y: number;
  isAlive(): boolean;
  /** `infection` — сколько заражения добавит пропущенный удар. */
  receiveHit(damage: number, from: Vector, infection?: number): HitOutcome;
}

/** Что моб получает от сцены. */
export interface MobContext {
  target: MobTarget;
  nav: NavGrid;
  /** Прямая видимость между точками. */
  canSee(from: Vector, to: Vector): boolean;
  fireProjectile(spec: ProjectileSpec): void;
  /** Поднять тревогу у мобов в радиусе: цель видели в точке `at`. */
  alertAllies(source: Mob, radius: number, at: Vector): void;
  /** Моб умер — бросить его таблицу дропа. */
  dropLoot(source: Mob): void;
  /** Множитель радиуса обнаружения: ночью мобы замечают дальше (PRD §5.3). */
  detectionMultiplier(): number;
}

/** Моб: ИИ из MobBrain, физика Phaser, HP, анонс и атака (удар, рывок или выстрел). */
export class Mob extends Phaser.Physics.Arcade.Sprite implements Hittable {
  readonly cfg: MobConfig;
  readonly brain: MobBrain;
  readonly health: Health;
  /** Номер точки появления на карте — для снимка локации при смерти игрока. */
  readonly spawnIndex: number;
  private readonly ctx: MobContext;
  private readonly follower: PathFollower;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly debugLabel: Phaser.GameObjects.Text | null;
  private flashing = false;
  private lastState = '';
  /** Рывок уже попал (или ещё не начинался). */
  private lungeSpent = true;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    cfg: MobConfig,
    ctx: MobContext,
    spawnIndex: number,
  ) {
    super(scene, x, y, 'block');
    this.cfg = cfg;
    this.spawnIndex = spawnIndex;
    this.ctx = ctx;
    this.follower = new PathFollower(ctx.nav, cfg.size / 2);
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
    const { target } = this.ctx;
    const targetPos = target.isAlive() ? { x: target.x, y: target.y } : null;
    // Дальность обзора — два радиуса агро: убежавшего дальше игрока моб перестаёт видеть
    // и через loseTargetMs теряет. Заодно не проверяем видимость до далёких целей.
    const detection = this.ctx.detectionMultiplier();
    const near =
      targetPos &&
      Math.hypot(targetPos.x - self.x, targetPos.y - self.y) <=
        this.cfg.aggroRadius * 2 * detection;
    const intent = this.brain.update(dt, {
      self,
      target: targetPos,
      canSee: targetPos !== null && !!near && this.ctx.canSee(self, targetPos),
      detectionMultiplier: detection,
    });

    this.setVelocity(intent.move.x * intent.speed, intent.move.y * intent.speed);
    if (intent.strike) this.attack(intent.strike.dir);
    if (this.brain.state.kind === 'lunge') this.checkLungeHit();

    const state = this.brain.state.kind;
    if (state === 'alert' && this.lastState !== 'alert') this.onAlert(targetPos);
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
    // Тяжёлый удар сбивает атаку, если моб не устойчив (heavyStaggerMs = 0); лёгкие — нет.
    if (hit.kind === 'heavy' && this.cfg.heavyStaggerMs > 0)
      this.brain.stun(this.cfg.heavyStaggerMs);
    else this.brain.provoke();
  }

  private onAlert(targetPos: Vector | null): void {
    floatText(this.scene, this.x, this.y - 12, '!', { size: 16, color: COLORS.mobAlert });
    const radius = this.cfg.alertAlliesRadius;
    if (!radius || !targetPos) return;
    // Звон: расходящееся кольцо и тревога у мобов вокруг.
    floatText(this.scene, this.x, this.y - 24, 'ДОН-Н', { color: COLORS.accent });
    const ring = this.scene.add
      .circle(this.x, this.y, 8)
      .setStrokeStyle(2, COLORS.swingHeavy)
      .setDepth(7);
    this.scene.tweens.add({
      targets: ring,
      radius,
      alpha: 0,
      duration: 700,
      onComplete: () => ring.destroy(),
    });
    this.ctx.alertAllies(this, radius, targetPos);
  }

  private attack(dir: Vector): void {
    const a = this.cfg.attack;
    switch (a.kind) {
      case 'melee':
        this.meleeStrike(dir, a.reach, a.halfAngle);
        return;
      case 'lunge':
        this.lungeSpent = false;
        return;
      case 'ranged':
        this.ctx.fireProjectile({
          x: this.x + dir.x * (this.cfg.size / 2 + 2),
          y: this.y + dir.y * (this.cfg.size / 2 + 2),
          dir,
          speed: a.projectileSpeed,
          radius: a.projectileRadius,
          maxDistance: a.maxDistance,
          damage: this.cfg.damage,
          infection: this.rollInfection(),
          color: COLORS.mobWindup,
        });
        return;
    }
  }

  /** Удар по сектору перед собой: увернуться можно перекатом, в сторону или за спину. */
  private meleeStrike(dir: Vector, reach: number, halfAngle: number): void {
    this.flashSector(dir, reach, halfAngle);
    const { target } = this.ctx;
    if (!target.isAlive()) return;
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const distance = Math.hypot(dx, dy);
    if (distance > reach + TARGET_RADIUS) return;
    const cos = distance < 1e-6 ? 1 : (dx * dir.x + dy * dir.y) / distance;
    if (cos < Math.cos(halfAngle)) return;
    this.hitTarget();
  }

  /** Рывок попадает один раз — при касании цели. */
  private checkLungeHit(): void {
    const a = this.cfg.attack;
    if (this.lungeSpent || a.kind !== 'lunge' || !this.ctx.target.isAlive()) return;
    const { target } = this.ctx;
    if (Math.hypot(target.x - this.x, target.y - this.y) > a.hitRadius + TARGET_RADIUS) return;
    this.lungeSpent = true;
    this.hitTarget();
  }

  private hitTarget(): void {
    const outcome = this.ctx.target.receiveHit(
      this.cfg.damage,
      { x: this.x, y: this.y },
      this.rollInfection(),
    );
    if (outcome === 'parried') {
      this.brain.stun(this.cfg.stunMs);
      floatText(this.scene, this.x, this.y - 14, 'оглушён', { color: COLORS.textDim });
    }
  }

  private rollInfection(): number {
    const [min, max] = this.cfg.infection;
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  private die(): void {
    this.ctx.dropLoot(this);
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

  private flashSector(dir: Vector, reach: number, halfAngle: number): void {
    const g = this.scene.add.graphics().setDepth(7);
    const angle = Math.atan2(dir.y, dir.x);
    g.fillStyle(COLORS.mobWindup, 0.6);
    g.slice(this.x, this.y, reach, angle - halfAngle, angle + halfAngle);
    g.fillPath();
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 180, onComplete: () => g.destroy() });
  }

  private draw(): void {
    this.fx.clear();
    const telegraph = this.brain.telegraph;
    const state = this.brain.state.kind;

    if (!this.flashing) {
      if (telegraph || state === 'lunge') this.setTint(COLORS.mobWindup);
      else if (state === 'stunned') this.setTint(COLORS.stunned);
      else this.setTint(this.cfg.color);
    }
    if (telegraph) this.drawTelegraph(telegraph.dir, telegraph.progress);

    const half = this.cfg.size / 2;
    if (this.cfg.elite) {
      this.fx.lineStyle(1, COLORS.swingHeavy, 1);
      this.fx.strokeRect(
        this.x - half - 2,
        this.y - half - 2,
        this.cfg.size + 4,
        this.cfg.size + 4,
      );
    }
    // Полоска HP: у элиты всегда, у остальных — после первого попадания.
    if (this.cfg.elite || this.health.current < this.health.max) {
      const width = this.cfg.size + 4;
      const y = this.y - half - 6;
      this.fx.fillStyle(COLORS.barBackground, 0.8).fillRect(this.x - width / 2, y, width, 2);
      this.fx.fillStyle(COLORS.hp, 1).fillRect(this.x - width / 2, y, width * this.health.ratio, 2);
    }

    if (this.debugLabel) {
      this.debugLabel.setPosition(this.x, this.y - 18).setText(`${state} ${this.health.current}`);
      // Радиус обнаружения.
      this.fx.lineStyle(1, 0xffffff, 0.15).strokeCircle(this.x, this.y, this.cfg.aggroRadius);
    }
  }

  /** Анонс атаки, свой у каждого вида: сектор удара, коридор рывка, линия прицела. */
  private drawTelegraph(dir: Vector, progress: number): void {
    const a = this.cfg.attack;
    const alpha = 0.1 + 0.3 * progress;
    switch (a.kind) {
      case 'melee': {
        const angle = Math.atan2(dir.y, dir.x);
        this.fx.fillStyle(COLORS.mobWindup, alpha);
        this.fx.slice(this.x, this.y, a.reach, angle - a.halfAngle, angle + a.halfAngle);
        this.fx.fillPath();
        return;
      }
      case 'lunge':
        this.fx.lineStyle(a.hitRadius * 2, COLORS.mobWindup, alpha);
        this.fx.lineBetween(
          this.x,
          this.y,
          this.x + dir.x * a.distance,
          this.y + dir.y * a.distance,
        );
        return;
      case 'ranged':
        this.fx.lineStyle(1, COLORS.mobWindup, 0.3 + 0.6 * progress);
        this.fx.lineBetween(this.x, this.y, this.x + dir.x * a.range, this.y + dir.y * a.range);
        return;
    }
  }
}
