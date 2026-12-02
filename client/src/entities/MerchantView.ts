import Phaser from 'phaser';
import type { Actionable, ActionPrompt } from './Actionable.ts';

const WIDTH = 12;
const HEIGHT = 14;
const COAT = 0x6a5a7a;
const PACK = 0xa08050;

/** Старый Брен (lore.md): бродячий торговец у сторожки. По «Взаимодействию» — торговля. */
export class MerchantView extends Phaser.GameObjects.Sprite implements Actionable {
  private readonly onOpen: () => void;

  constructor(scene: Phaser.Scene, x: number, y: number, onOpen: () => void) {
    super(scene, x, y, 'block');
    this.onOpen = onOpen;
    this.setTint(COAT).setDisplaySize(WIDTH, HEIGHT).setDepth(5);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    // Заплечный мешок — чтобы отличать от сундука и станков.
    scene.add.rectangle(x + 5, y - 2, 6, 8, PACK).setDepth(6);
  }

  actionPrompt(): ActionPrompt {
    return { text: 'Старый Брен: торговать', actionable: true };
  }

  act(): void {
    this.onOpen();
  }
}
