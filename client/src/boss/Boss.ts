import Phaser from 'phaser';
import { Health } from '../combat/Health.ts';
import type { Hit, Hittable } from '../combat/Hittable.ts';
import { COLORS, MAX_FRAME_MS } from '../config.ts';
import type { MobTarget } from '../entities/Mob.ts';
import type { Vector } from '../entities/movement.ts';
import type { ProjectileSpec } from '../entities/Projectile.ts';
import { PathFollower } from '../mobs/PathFollower.ts';
import { floatText } from '../ui/floatText.ts';
import type { NavGrid } from '../world/NavGrid.ts';
import { BossBrain } from './BossBrain.ts';
import type { BossAttackId, BossConfig } from './keeper.ts';

const FLASH_MS = 70;
/** Запас к досягаемости удара на половину размера игрока. */
const TARGET_RADIUS = 6;

export interface BossContext {
  target: MobTarget;
  nav: NavGrid;
  fireProjectile(spec: ProjectileSpec): void;
  /** Босс заметил игрока: барьер закрывается. */
  onEngaged(): void;
  /** Новая фаза: строка о том, как Тлен берёт верх. */
  onPhase(line: string): void;
  onDefeated(boss: Boss): void;
}

/**
 * Босс (PRD §6): HP, фазы и атаки — из BossBrain; здесь физика, телеграфы и попадания.
 * Не сбивается ударами (нет стаггера), удар по сектору парируется — короткое оглушение.
 */
export class Boss extends Phaser.Physics.Arcade.Sprite implements Hittable {
  readonly cfg: BossConfig;
  readonly brain: BossBrain;
  readonly health: Health;
  private readonly ctx: BossContext;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly follower: PathFollower;
  private flashing = false;
  /** Рывок ещё может попасть (попадает один раз). */
  private chargeArmed = false;
  private announced = false;

  constructor(scene: Phaser.Scene, x: number, y: number, cfg: BossConfig, ctx: BossContext) {
    super(scene, x, y, 'block');
    this.cfg = cfg;
    this.ctx = ctx;
    this.brain = new BossBrain(cfg);
    this.health = new Health(cfg.hp);
    this.follower = new PathFollower(ctx.nav, cfg.size / 2);
    this.setTint(cfg.color).setDisplaySize(cfg.size, cfg.size).setDepth(8);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setPushable(false);
    this.fx = scene.add.graphics().setDepth(7);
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
    const { target } = this.ctx;
    const self = { x: this.x, y: this.y };
    const intent = this.brain.update(dt, {
      self,
      target: target.isAlive() ? { x: target.x, y: target.y } : null,
      hpRatio: this.health.ratio,
    });
    if (this.brain.engaged && !this.announced) {
      this.announced = true;
      this.ctx.onEngaged();
      this.ctx.onPhase(this.brain.currentPhase.line);
    }
    if (intent.phaseChanged !== undefined) this.onPhaseChange();

    // Сближение — по маршруту в обход колонн; рывок — строго по прямой.
    const charging = this.brain.state.kind === 'charging';
    const dir =
      charging || intent.speed === 0 ? intent.move : this.follower.direction(self, target);
    this.setVelocity(dir.x * intent.speed, dir.y * intent.speed);
    if (charging) this.checkCharge();
    if (intent.strike) this.strike(intent.strike.attack, intent.strike.dir);
    this.draw();
  }

  takeHit(hit: Hit): void {
    if (!this.isAlive()) return;
    this.health.damage(hit.damage);
    this.flash();
    floatText(this.scene, this.x, this.y - 18, String(Math.round(hit.damage)), {
      size: hit.kind === 'heavy' ? 16 : 8,
      color: hit.kind === 'heavy' ? COLORS.accent : COLORS.text,
    });
    if (this.health.dead) this.die();
  }

  private damageOf(attack: BossAttackId): number {
    return Math.round(this.cfg.attacks[attack].damage * this.brain.currentPhase.damage);
  }

  private strike(attack: BossAttackId, dir: Vector): void {
    const a = this.cfg.attacks;
    switch (attack) {
      case 'sweep': {
        this.flashShape((g) => {
          const angle = Math.atan2(dir.y, dir.x);
          g.slice(
            this.x,
            this.y,
            a.sweep.reach,
            angle - a.sweep.halfAngle,
            angle + a.sweep.halfAngle,
          );
          g.fillPath();
        });
        if (this.inSector(dir, a.sweep.reach, a.sweep.halfAngle)) this.hitTarget('sweep', true);
        return;
      }
      case 'slam': {
        this.flashShape((g) => g.fillCircle(this.x, this.y, a.slam.radius));
        this.scene.cameras.main.shake(200, 0.006);
        if (this.distToTarget() <= a.slam.radius + TARGET_RADIUS) this.hitTarget('slam', false);
        return;
      }
      case 'charge':
        this.chargeArmed = true;
        return;
      case 'spores': {
        const base = Math.atan2(dir.y, dir.x);
        const { count, spread } = a.spores;
        for (let i = 0; i < count; i++) {
          const angle = base - spread / 2 + (spread * i) / Math.max(1, count - 1);
          const d = { x: Math.cos(angle), y: Math.sin(angle) };
          this.ctx.fireProjectile({
            x: this.x + d.x * (this.cfg.size / 2 + 2),
            y: this.y + d.y * (this.cfg.size / 2 + 2),
            dir: d,
            speed: a.spores.speed,
            radius: a.spores.projectileRadius,
            maxDistance: a.spores.range + 40,
            damage: this.damageOf('spores'),
            infection: a.spores.infection,
            color: COLORS.infection,
          });
        }
        return;
      }
    }
  }

  /** Рывок: упёрся в стену — останавливается; касание — удар (один раз). */
  private checkCharge(): void {
    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (body && (body.blocked.left || body.blocked.right || body.blocked.up || body.blocked.down)) {
      this.brain.endCharge();
      this.scene.cameras.main.shake(150, 0.004);
      return;
    }
    if (!this.chargeArmed) return;
    if (this.distToTarget() > this.cfg.attacks.charge.hitRadius + TARGET_RADIUS) return;
    this.chargeArmed = false;
    this.hitTarget('charge', false);
  }

  private hitTarget(attack: BossAttackId, parryable: boolean): void {
    const outcome = this.ctx.target.receiveHit(
      this.damageOf(attack),
      { x: this.x, y: this.y },
      this.cfg.attacks[attack].infection,
    );
    if (outcome === 'parried' && parryable) {
      this.brain.stun(this.cfg.parryStunMs);
      floatText(this.scene, this.x, this.y - 20, 'оглушён', { color: COLORS.textDim });
    }
  }

  private distToTarget(): number {
    const { target } = this.ctx;
    return Math.hypot(target.x - this.x, target.y - this.y);
  }

  private inSector(dir: Vector, reach: number, halfAngle: number): boolean {
    const { target } = this.ctx;
    if (!target.isAlive()) return false;
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const distance = Math.hypot(dx, dy);
    if (distance > reach + TARGET_RADIUS) return false;
    const cos = distance < 1e-6 ? 1 : (dx * dir.x + dy * dir.y) / distance;
    return cos >= Math.cos(halfAngle);
  }

  private onPhaseChange(): void {
    this.ctx.onPhase(this.brain.currentPhase.line);
    this.scene.cameras.main.shake(400, 0.005);
    floatText(this.scene, this.x, this.y - 24, 'РЁВ', { size: 16, color: COLORS.mobWindup });
  }

  private die(): void {
    this.setVelocity(0, 0);
    if (this.body) this.body.enable = false;
    this.fx.clear();
    this.ctx.onDefeated(this);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      scale: this.scale * 0.5,
      duration: 900,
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

  private flashShape(draw: (g: Phaser.GameObjects.Graphics) => void): void {
    const g = this.scene.add.graphics().setDepth(7);
    g.fillStyle(COLORS.mobWindup, 0.55);
    draw(g);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
  }

  /** Телеграф: контур будущего удара заполняется по мере замаха. */
  private draw(): void {
    this.fx.clear();
    const t = this.brain.telegraph;
    const state = this.brain.state.kind;
    if (!this.flashing) {
      if (t || state === 'charging') this.setTint(COLORS.mobWindup);
      else if (state === 'stunned') this.setTint(COLORS.stunned);
      else this.setTint(this.cfg.color);
    }
    // Обводка босса — как у элиты.
    const half = this.cfg.size / 2;
    this.fx
      .lineStyle(1, COLORS.swingHeavy, 1)
      .strokeRect(this.x - half - 2, this.y - half - 2, this.cfg.size + 4, this.cfg.size + 4);
    if (!t) return;
    const a = this.cfg.attacks;
    const alpha = 0.15 + 0.35 * t.progress;
    this.fx.lineStyle(1, COLORS.mobWindup, 0.9);
    this.fx.fillStyle(COLORS.mobWindup, alpha);
    const angle = Math.atan2(t.dir.y, t.dir.x);
    switch (t.attack) {
      case 'sweep':
        this.fx.slice(
          this.x,
          this.y,
          a.sweep.reach * t.progress,
          angle - a.sweep.halfAngle,
          angle + a.sweep.halfAngle,
        );
        this.fx.fillPath();
        this.fx.slice(
          this.x,
          this.y,
          a.sweep.reach,
          angle - a.sweep.halfAngle,
          angle + a.sweep.halfAngle,
        );
        this.fx.strokePath();
        return;
      case 'slam':
        this.fx.fillCircle(this.x, this.y, a.slam.radius * t.progress);
        this.fx.strokeCircle(this.x, this.y, a.slam.radius);
        return;
      case 'charge': {
        const len = a.charge.distance;
        this.fx.lineStyle(a.charge.hitRadius * 2 * t.progress, COLORS.mobWindup, alpha);
        this.fx.lineBetween(this.x, this.y, this.x + t.dir.x * len, this.y + t.dir.y * len);
        return;
      }
      case 'spores': {
        const { spread, count } = a.spores;
        for (let i = 0; i < count; i++) {
          const ang = angle - spread / 2 + (spread * i) / Math.max(1, count - 1);
          const len = 40 * t.progress + 10;
          this.fx.lineBetween(
            this.x,
            this.y,
            this.x + Math.cos(ang) * len,
            this.y + Math.sin(ang) * len,
          );
        }
        return;
      }
    }
  }
}
