import type Phaser from 'phaser';
import { COLORS } from '../config.ts';

interface TextOptions {
  size?: number;
  color?: string;
  originX?: number;
  /** Тёмная подложка и привязка к экрану — для надписей поверх карты. */
  hud?: boolean;
}

/** Текст в едином стиле прототипа. */
export function addText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  content: string,
  { size = 8, color = COLORS.text, originX = 0.5, hud = false }: TextOptions = {},
): Phaser.GameObjects.Text {
  const text = scene.add
    .text(x, y, content, { fontFamily: 'monospace', fontSize: `${size}px`, color })
    .setOrigin(originX, 0.5)
    .setResolution(4);
  if (hud) {
    text.setBackgroundColor(COLORS.hudBackground).setPadding(4, 1).setScrollFactor(0).setDepth(100);
  }
  return text;
}
