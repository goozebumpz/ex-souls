import Phaser from 'phaser';
import type { Actionable, ActionPrompt } from './Actionable.ts';
import type { Vector } from './movement.ts';

/** Костёр с чистым огнём (PRD §5.1, §8, §5.4). Стартовые значения; позже — админка (T-704). */
export const BONFIRE = {
  /** Сколько заражения снимает отдых у костра. */
  cleanse: 30,
  /** Сколько длится отдых, мс (персонаж занят, как при питье). */
  restMs: 2000,
  /** Радиус чистого огня, px: здесь Безликий теряет игрока. */
  safeRadius: 40,
};

const FIRE = 0xe08a30;
const EMBERS = 0x8a4a20;

export interface BonfireHandlers {
  /** Начать отдых; `onDone` — по завершении. false — сейчас нельзя (занят). */
  startRest(durationMs: number, onDone: () => void): boolean;
  /** Отдых завершён: снять заражение, восполнить ману. */
  rested(): void;
}

/**
 * Костёр в локации: один отдых за вылазку (−заражение, полная мана), потом догорает, но огонь
 * остаётся убежищем от Безликого. Состояние между входами — T-501.
 */
export class BonfireView extends Phaser.GameObjects.Sprite implements Actionable {
  private readonly handlers: BonfireHandlers;
  private readonly glow: Phaser.GameObjects.Arc;
  used = false;

  constructor(scene: Phaser.Scene, x: number, y: number, handlers: BonfireHandlers) {
    super(scene, x, y, 'block');
    this.handlers = handlers;
    this.setTint(FIRE).setDisplaySize(10, 10).setDepth(5);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    // Свет огня — поверх ночной тьмы: костёр видно издалека.
    this.glow = scene.add
      .circle(x, y, BONFIRE.safeRadius, FIRE, 0.12)
      .setDepth(90)
      .setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0.08, to: 0.16 },
      scale: { from: 0.95, to: 1.05 },
      duration: 700,
      yoyo: true,
      repeat: -1,
    });
  }

  /** Забег за вещами: у этого костра уже отдыхали. */
  burnDown(): void {
    this.used = true;
    this.setTint(EMBERS);
  }

  /** Игрок у огня: Безликий сюда не подходит (PRD §5.4). */
  shelters(p: Vector): boolean {
    return Math.hypot(p.x - this.x, p.y - this.y) <= BONFIRE.safeRadius;
  }

  actionPrompt(): ActionPrompt {
    return this.used
      ? { text: 'костёр догорает — у огня Безликий не тронет', actionable: false }
      : { text: `погреться у костра (−${BONFIRE.cleanse} заражения, мана)`, actionable: true };
  }

  act(): void {
    if (this.used) return;
    this.handlers.startRest(BONFIRE.restMs, () => {
      if (this.used) return;
      this.used = true;
      this.handlers.rested();
      this.setTint(EMBERS);
    });
  }
}
