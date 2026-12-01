import Phaser from 'phaser';
import type { Hit, Hittable } from '../combat/Hittable.ts';
import { COLORS } from '../config.ts';
import { floatText } from '../ui/floatText.ts';

const SIZE = 14;
const FLASH_MS = 70;

/** Тренировочный манекен: неубиваемая цель, показывает урон. */
export class TrainingDummy extends Phaser.GameObjects.Sprite implements Hittable {
  protected readonly home: Phaser.Math.Vector2;
  protected baseColor: number;
  /** Идёт белая вспышка попадания — наследники не должны перекрашивать. */
  protected flashing = false;

  constructor(scene: Phaser.Scene, x: number, y: number, color: number = COLORS.dummy) {
    super(scene, x, y, 'block');
    this.home = new Phaser.Math.Vector2(x, y);
    this.baseColor = color;
    this.setTint(color).setDisplaySize(SIZE, SIZE).setDepth(5);
    scene.add.existing(this);
    // Статичное тело: игрок о манекен упирается, но сдвинуть его не может.
    scene.physics.add.existing(this, true);
  }

  isAlive(): boolean {
    return true;
  }

  hitArea(): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(this.home.x - SIZE / 2, this.home.y - SIZE / 2, SIZE, SIZE);
  }

  takeHit(hit: Hit): void {
    this.setTint(0xffffff);
    this.flashing = true;
    this.scene.time.delayedCall(FLASH_MS, () => {
      this.flashing = false;
      this.setTint(this.baseColor);
    });

    // Короткий визуальный отброс; физическое тело остаётся на месте.
    const push = hit.kind === 'heavy' ? 4 : 2;
    this.scene.tweens.killTweensOf(this);
    this.setPosition(this.home.x + hit.dir.x * push, this.home.y + hit.dir.y * push);
    this.scene.tweens.add({ targets: this, x: this.home.x, y: this.home.y, duration: 120 });

    const heavy = hit.kind === 'heavy';
    floatText(this.scene, this.home.x, this.home.y - 12, String(Math.round(hit.damage)), {
      size: heavy ? 16 : 8,
      color: heavy ? COLORS.accent : COLORS.text,
    });
  }
}
