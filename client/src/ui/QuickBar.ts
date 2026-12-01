import type Phaser from 'phaser';
import { COLORS } from '../config.ts';
import { item } from '../items/catalog.ts';
import { session } from '../state/session.ts';
import { addText } from './text.ts';

const X = 8;
const Y = 24;
const SIZE = 16;
const GAP = 3;

/** Быстрые слоты под полосками HP и стамины. Полный HUD — T-111. */
export class QuickBar {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly glyphs: Phaser.GameObjects.Text[];
  private readonly counts: Phaser.GameObjects.Text[];

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(100);
    const n = session.quick.slots.length;
    const at = (i: number) => X + i * (SIZE + GAP) + SIZE / 2;
    this.glyphs = Array.from({ length: n }, (_, i) =>
      addText(scene, at(i), Y + SIZE / 2, '', { size: 8 })
        .setScrollFactor(0)
        .setDepth(101),
    );
    this.counts = Array.from({ length: n }, (_, i) =>
      addText(scene, at(i) + SIZE / 2, Y + SIZE + 4, '', { size: 8, originX: 1 })
        .setScrollFactor(0)
        .setDepth(101),
    );
  }

  draw(): void {
    const { quick, inventory } = session;
    this.g.clear();
    quick.slots.forEach((id, i) => {
      const x = X + i * (SIZE + GAP);
      const count = id ? inventory.count(id) : 0;
      this.g.fillStyle(COLORS.barBackground, 0.8).fillRect(x, Y, SIZE, SIZE);
      if (id)
        this.g
          .fillStyle(item(id).color, count > 0 ? 1 : 0.25)
          .fillRect(x + 2, Y + 2, SIZE - 4, SIZE - 4);
      const selected = i === quick.selected;
      this.g.lineStyle(1, selected ? COLORS.swingHeavy : 0x3a3530, 1).strokeRect(x, Y, SIZE, SIZE);
      this.glyphs[i]?.setText(id ? item(id).glyph : String(i + 1)).setAlpha(id ? 1 : 0.4);
      this.counts[i]?.setText(id ? String(count) : '');
    });
  }
}
