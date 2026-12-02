import Phaser from 'phaser';
import type { Actionable, ActionPrompt } from './Actionable.ts';

const WIDTH = 12;
const HEIGHT = 14;
const COAT = 0x6a5a7a;
const PACK = 0xa08050;

/** Торговец: Старый Брен у сторожки (lore.md) или бродячий меняла в локации. По «Взаимодействию» — торговля. */
export class MerchantView extends Phaser.GameObjects.Sprite implements Actionable {
  private readonly onOpen: () => void;
  private readonly name_: string;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    name: string,
    onOpen: () => void,
    coat = COAT,
  ) {
    super(scene, x, y, 'block');
    this.onOpen = onOpen;
    this.name_ = name;
    this.setTint(coat).setDisplaySize(WIDTH, HEIGHT).setDepth(5);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    // Заплечный мешок — чтобы отличать от сундука и станков.
    scene.add.rectangle(x + 5, y - 2, 6, 8, PACK).setDepth(6);
  }

  actionPrompt(): ActionPrompt {
    return { text: `${this.name_}: торговать`, actionable: true };
  }

  act(): void {
    this.onOpen();
  }
}
