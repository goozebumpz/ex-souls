import Phaser from 'phaser';
import type { Hittable } from '../combat/Hittable.ts';
import { DEBUG } from '../config.ts';
import { Mob, type MobContext } from '../entities/Mob.ts';
import { Player } from '../entities/Player.ts';
import { Projectile } from '../entities/Projectile.ts';
import { SparringDummy } from '../entities/SparringDummy.ts';
import { TrainingDummy } from '../entities/TrainingDummy.ts';
import { input } from '../input/index.ts';
import { isMobType, MOB_TYPES } from '../mobs/types.ts';
import { session } from '../state/session.ts';
import { QuickBar } from '../ui/QuickBar.ts';
import { StatBars } from '../ui/StatBars.ts';
import { createWorld, type Exit, hasLineOfSight, type World } from '../world/World.ts';
import { SceneKey } from './keys.ts';
import { fadeIn, fadeToScene } from './transition.ts';

/** Сцена, по которой игрок ходит: карта из Tiled, коллизии, камера, выходы, бой. Общая база для Дома и Локаций. */
export abstract class ExplorationScene extends Phaser.Scene {
  protected world!: World;
  protected player!: Player;
  protected hittables: Hittable[] = [];
  private sparrings: SparringDummy[] = [];
  private mobs: Mob[] = [];
  private projectiles: Projectile[] = [];
  private bars!: StatBars;
  private quickBar!: QuickBar;

  /** Ключ Tiled-карты для этой сцены. */
  protected abstract mapKey(): string;

  create(): void {
    fadeIn(this);
    this.world = createWorld(this, this.mapKey());
    this.player = new Player(this, this.world.spawn.x, this.world.spawn.y);
    this.physics.add.collider(this.player, this.world.walls);

    const dummies = this.world.dummies.map((p) => new TrainingDummy(this, p.x, p.y));
    this.sparrings = this.world.sparrings.map(
      (p) => new SparringDummy(this, p.x, p.y, this.player),
    );
    this.mobs = this.spawnMobs();
    const obstacles = [...dummies, ...this.sparrings];
    this.physics.add.collider(this.player, [...obstacles, ...this.mobs]);
    this.physics.add.collider(this.mobs, [this.world.walls, ...obstacles]);
    this.physics.add.collider(this.mobs, this.mobs);
    this.hittables = [...dummies, ...this.sparrings, ...this.mobs];
    this.bars = new StatBars(this);
    this.quickBar = new QuickBar(this);
    // Сцена уходит (смерть, выход) — окно инвентаря закрывается вместе с ней.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.stop(SceneKey.Inventory);
      session.modalOpen = false;
    });

    this.cameras.main.startFollow(this.player, true, 0.15, 0.15);
  }

  update(_time: number, delta: number): void {
    this.player.tick(delta);
    for (const sparring of this.sparrings) sparring.tick(delta);
    for (const mob of this.mobs) mob.tick(delta);
    for (const projectile of this.projectiles) projectile.tick(delta);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.resolvePlayerHits();
    this.bars.draw(this.player.health.ratio, this.player.stamina.ratio);
    this.quickBar.draw();
    if (!session.modalOpen && input.justPressed('inventory')) {
      input.consume('inventory');
      session.modalOpen = true;
      this.scene.launch(SceneKey.Inventory, { player: this.player });
    }

    // Временно: при смерти — домой с полным HP. Труп и потеря инвентаря — T-205.
    if (this.player.health.dead) {
      fadeToScene(this, SceneKey.Home);
      return;
    }
    const exit = this.world.exits.find((e) => e.area.contains(this.player.x, this.player.y));
    if (exit) this.leaveThrough(exit);
  }

  /** Активный удар игрока бьёт каждую цель в хитбоксе один раз за взмах. */
  private resolvePlayerHits(): void {
    const swing = this.player.combat.activeSwing;
    if (!swing) return;
    const circle = this.player.hitCircle(swing);
    for (const target of this.hittables) {
      if (!target.isAlive() || swing.hitTargets.has(target)) continue;
      if (!Phaser.Geom.Intersects.CircleToRectangle(circle, target.hitArea())) continue;
      swing.hitTargets.add(target);
      target.takeHit({ damage: swing.damage, dir: swing.dir, kind: swing.kind });
      if (DEBUG)
        console.debug(`[combat] ${swing.kind} step=${swing.comboStep} dmg=${swing.damage}`);
    }
  }

  private spawnMobs(): Mob[] {
    const { walls, nav } = this.world;
    const ctx: MobContext = {
      target: this.player,
      nav,
      canSee: (a, b) => hasLineOfSight(walls, a, b),
      fireProjectile: (spec) => {
        // Снаряд гаснет о стены и деревья, над водой пролетает.
        const blocks = (x: number, y: number) =>
          Boolean(walls.getTileAtWorldXY(x, y)?.properties?.opaque);
        this.projectiles.push(new Projectile(this, spec, this.player, blocks));
      },
      alertAllies: (source, radius, at) => {
        for (const mob of this.mobs) {
          if (mob === source || !mob.isAlive()) continue;
          if (Math.hypot(mob.x - source.x, mob.y - source.y) <= radius) mob.brain.notify(at);
        }
      },
    };
    return this.world.mobs.map(({ pos, type }) => {
      if (!isMobType(type)) throw new Error(`Unknown mob type "${type}" on map "${this.mapKey()}"`);
      return new Mob(this, pos.x, pos.y, MOB_TYPES[type], ctx);
    });
  }

  private leaveThrough(exit: Exit): void {
    if (exit.target === 'home') {
      fadeToScene(this, SceneKey.Home);
    } else {
      fadeToScene(this, SceneKey.Location, { locationId: exit.target });
    }
  }
}
