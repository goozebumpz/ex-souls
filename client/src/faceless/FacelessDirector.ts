import { nightFactor } from '@ex-souls/shared/time/dayNight.ts';
import type Phaser from 'phaser';
import { COMBAT } from '../combat/config.ts';
import { COLORS } from '../config.ts';
import type { Vector } from '../entities/movement.ts';
import type { Player } from '../entities/Player.ts';
import { PathFollower } from '../mobs/PathFollower.ts';
import { clock } from '../time/clock.ts';
import { floatText } from '../ui/floatText.ts';
import type { NavGrid } from '../world/NavGrid.ts';
import { FACELESS, pickSpawnPoint, touchOutcome } from './rules.ts';

const SIZE = 14;
/** Бледный силуэт: виден и в ночной тьме. */
const BODY_COLOR = 0xc8c8d4;

export interface FacelessHost {
  scene: Phaser.Scene;
  player: Player;
  nav: NavGrid;
  walls: Phaser.Tilemaps.TilemapLayer;
  canSee(from: Vector, to: Vector): boolean;
  toast(text: string, ms?: number): void;
  /** Игрок у чистого огня (костёр): Безликий теряет его (PRD §5.4). */
  sheltered(p: Vector): boolean;
  /** Появился (телеметрия, T-606). */
  onSpawned?: () => void;
  /** Отладка: появляться и днём. */
  ignoreNight?: boolean;
}

type Phase =
  | { kind: 'waiting' }
  | { kind: 'warned' }
  | { kind: 'hunting'; sprite: Phaser.Physics.Arcade.Sprite; unseenMs: number; pauseMs: number }
  | { kind: 'gone' };

/**
 * Безликий (PRD §5.4): неубиваемый, приходит ночью. Сигнал за 10 с, появление вдали от игрока
 * в достижимом месте, погоня на 90% скорости бега, касания: первое калечит, второе убивает.
 * Уходит, потеряв игрока из виду на 30 с или у костра; спасение — выход из локации (его ведёт сцена).
 * Урон и магия по нему не проходят: он не в списке целей сцены.
 */
export class FacelessDirector {
  private readonly host: FacelessHost;
  /** Когда появиться, мс от входа; null — не в эту вылазку. */
  private readonly spawnAtMs: number | null;
  private elapsedMs = 0;
  private touches = 0;
  private phase: Phase = { kind: 'waiting' };
  private follower: PathFollower | null = null;

  constructor(host: FacelessHost, spawnAtMs: number | null) {
    this.host = host;
    this.spawnAtMs = spawnAtMs;
    if (spawnAtMs === null) this.phase = { kind: 'gone' };
  }

  get hunting(): boolean {
    return this.phase.kind === 'hunting';
  }

  update(dtMs: number): void {
    this.elapsedMs += dtMs;
    const phase = this.phase;
    if (phase.kind === 'gone' || this.spawnAtMs === null) return;
    if (phase.kind === 'waiting' && this.elapsedMs >= this.spawnAtMs - FACELESS.warningMs) {
      this.warn();
      return;
    }
    if (phase.kind === 'warned' && this.elapsedMs >= this.spawnAtMs) {
      this.spawn();
      return;
    }
    if (phase.kind === 'hunting') this.hunt(phase, dtMs);
  }

  /** Только ночью (PRD §5.4): если к сигналу ночь не наступила — в эту вылазку не придёт. */
  private warn(): void {
    if (!this.host.ignoreNight && nightFactor(clock.now()) < 0.5) {
      this.phase = { kind: 'gone' };
      return;
    }
    this.phase = { kind: 'warned' };
    this.host.toast('Где-то глухо звенит колокол… Что-то идёт сюда. Уходи к выходу.', 4000);
    this.host.scene.cameras.main.shake(600, 0.003);
  }

  private spawn(): void {
    const { scene, player, nav, walls } = this.host;
    const at = pickSpawnPoint(nav, { x: player.x, y: player.y }, FACELESS.minSpawnDistance);
    if (!at || player.health.dead) {
      this.phase = { kind: 'gone' };
      return;
    }
    const sprite = scene.physics.add.sprite(at.x, at.y, 'block');
    sprite.setTint(BODY_COLOR).setDisplaySize(SIZE, SIZE).setDepth(92).setAlpha(0);
    scene.physics.add.collider(sprite, walls);
    scene.tweens.add({ targets: sprite, alpha: 0.85, duration: 800 });
    this.follower = new PathFollower(nav, SIZE / 2);
    this.phase = { kind: 'hunting', sprite, unseenMs: 0, pauseMs: 0 };
    this.host.toast('Безликий здесь. Его не убить — беги.', 3000);
    this.host.onSpawned?.();
  }

  private hunt(phase: Extract<Phase, { kind: 'hunting' }>, dtMs: number): void {
    const { player } = this.host;
    const { sprite } = phase;
    const self = { x: sprite.x, y: sprite.y };
    const target = { x: player.x, y: player.y };
    // Мерцание: не совсем существо.
    sprite.setAlpha(0.65 + 0.2 * Math.sin(this.elapsedMs / 90));

    if (player.health.dead) {
      sprite.setVelocity(0, 0);
      return;
    }
    // У костра — отступает: чистый огонь он не выносит.
    if (this.host.sheltered(target)) {
      this.vanish('Безликий отступил от огня.');
      return;
    }
    // Потерял из виду на 30 с — уходит.
    phase.unseenMs = this.host.canSee(self, target) ? 0 : phase.unseenMs + dtMs;
    if (phase.unseenMs >= FACELESS.loseSightMs) {
      this.vanish('Безликий потерял след.');
      return;
    }

    phase.pauseMs = Math.max(0, phase.pauseMs - dtMs);
    if (phase.pauseMs > 0) {
      sprite.setVelocity(0, 0);
      return;
    }
    const follower = this.follower;
    if (!follower) return;
    follower.tick(dtMs);
    const dir = follower.direction(self, target);
    const speed = COMBAT.player.runSpeed * FACELESS.speedRatio;
    sprite.setVelocity(dir.x * speed, dir.y * speed);

    const dist = Math.hypot(target.x - self.x, target.y - self.y);
    if (dist <= FACELESS.touchDistance && !player.combat.invulnerable) this.touch(phase);
  }

  private touch(phase: Extract<Phase, { kind: 'hunting' }>): void {
    const { player, scene } = this.host;
    const outcome = touchOutcome(this.touches, player.health.max);
    this.touches++;
    phase.pauseMs = FACELESS.touchPauseMs;
    phase.sprite.setVelocity(0, 0);
    scene.cameras.main.shake(300, 0.008);
    if (outcome.kind === 'kill') {
      player.health.damage(player.health.current);
      return;
    }
    player.health.damage(outcome.damage);
    floatText(scene, player.x, player.y - 12, `-${Math.round(outcome.damage)}`, {
      color: COLORS.death,
    });
    player.infect(outcome.infection);
    if (!player.health.dead) this.host.toast('Второе касание убьёт. К выходу!', 3000);
  }

  private vanish(text: string): void {
    if (this.phase.kind !== 'hunting') return;
    const { sprite } = this.phase;
    sprite.setVelocity(0, 0);
    this.host.scene.tweens.add({
      targets: sprite,
      alpha: 0,
      duration: 1000,
      onComplete: () => sprite.destroy(),
    });
    this.phase = { kind: 'gone' };
    this.host.toast(text, 2500);
  }
}
