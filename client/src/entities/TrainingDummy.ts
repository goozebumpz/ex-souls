import Phaser from 'phaser';
import type { Hit, Hittable } from '../combat/Hittable.ts';
import { COLORS } from '../config.ts';
import { addText } from '../ui/text.ts';

const SIZE = 14;
const FLASH_MS = 70;

/** Тренировочный манекен: неубиваемая цель, показывает урон. */
export class TrainingDummy extends Phaser.GameObjects.Sprite implements Hittable {
  private readonly home: Phaser.Math.Vector2;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'block');
    this.home = new Phaser.Math.Vector2(x, y);
    this.setTint(COLORS.dummy).setDisplaySize(SIZE, SIZE).setDepth(5);
    scene.add.existing(this);
    // Статичное тело: игрок о манекен упирается, но сдвинуть его не может.
    scene.physics.add.existing(this, true);
  }

  hitArea(): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(this.home.x - SIZE / 2, this.home.y - SIZE / 2, SIZE, SIZE);
  }

  takeHit(hit: Hit): void {
    this.setTint(0xffffff);
    this.scene.time.delayedCall(FLASH_MS, () => this.setTint(COLORS.dummy));

    // Короткий визуальный отброс; физическое тело остаётся на месте.
    const push = hit.kind === 'heavy' ? 4 : 2;
    this.scene.tweens.killTweensOf(this);
    this.setPosition(this.home.x + hit.dir.x * push, this.home.y + hit.dir.y * push);
    this.scene.tweens.add({ targets: this, x: this.home.x, y: this.home.y, duration: 120 });

    this.floatDamage(hit);
  }

  private floatDamage(hit: Hit): void {
    const heavy = hit.kind === 'heavy';
    const text = addText(
      this.scene,
      this.home.x,
      this.home.y - 12,
      String(Math.round(hit.damage)),
      {
        size: heavy ? 16 : 8,
        color: heavy ? COLORS.accent : COLORS.text,
      },
    ).setDepth(50);
    this.scene.tweens.add({
      targets: text,
      y: text.y - 14,
      alpha: 0,
      duration: 600,
      onComplete: () => text.destroy(),
    });
  }
}
