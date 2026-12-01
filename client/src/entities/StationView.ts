import Phaser from 'phaser';
import type { Actionable, ActionPrompt } from './Actionable.ts';

/** Станок на участке (верстак; позже кухня, печь, алтарь): по «Взаимодействию» открывает окно крафта. */
export class StationView extends Phaser.GameObjects.Sprite implements Actionable {
  private readonly label: string;
  private readonly onOpen: () => void;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    label: string,
    color: number,
    accent: number,
    onOpen: () => void,
  ) {
    super(scene, x, y, 'block');
    this.label = label;
    this.onOpen = onOpen;
    this.setTint(color).setDisplaySize(18, 11).setDepth(5);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    // Столешница с инструментом — чтобы отличать от сундука и сейфа.
    scene.add.rectangle(x, y - 4, 18, 3, accent).setDepth(6);
  }

  actionPrompt(): ActionPrompt {
    return { text: this.label, actionable: true };
  }

  act(): void {
    this.onOpen();
  }
}
