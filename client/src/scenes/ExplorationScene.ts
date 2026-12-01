import Phaser from 'phaser';
import { Player } from '../entities/Player.ts';
import { createWorld, type Exit, type World } from '../world/World.ts';
import { SceneKey } from './keys.ts';
import { fadeIn, fadeToScene } from './transition.ts';

/** Сцена, по которой игрок ходит: карта из Tiled, коллизии, камера, выходы. Общая база для Дома и Локаций. */
export abstract class ExplorationScene extends Phaser.Scene {
  protected world!: World;
  protected player!: Player;

  /** Ключ Tiled-карты для этой сцены. */
  protected abstract mapKey(): string;

  create(): void {
    fadeIn(this);
    this.world = createWorld(this, this.mapKey());
    this.player = new Player(this, this.world.spawn.x, this.world.spawn.y);
    this.physics.add.collider(this.player, this.world.walls);
    this.cameras.main.startFollow(this.player, true, 0.15, 0.15);
  }

  update(): void {
    this.player.updateMovement();
    const exit = this.world.exits.find((e) => e.area.contains(this.player.x, this.player.y));
    if (exit) this.leaveThrough(exit);
  }

  private leaveThrough(exit: Exit): void {
    if (exit.target === 'home') {
      fadeToScene(this, SceneKey.Home);
    } else {
      fadeToScene(this, SceneKey.Location, { locationId: exit.target });
    }
  }
}
