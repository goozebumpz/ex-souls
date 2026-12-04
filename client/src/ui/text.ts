import Phaser from 'phaser';
import { COLORS } from '../config.ts';

interface TextOptions {
  size?: number;
  color?: string;
  originX?: number;
  /** Тёмная подложка и привязка к экрану — для надписей поверх карты. */
  hud?: boolean;
}

/**
 * Игра рисуется в 480×270 и растягивается; текст — в 4× и сжимается в эту сетку. С фильтром
 * «ближайший пиксель» (pixelArt) при сжатии выпадают колонки глифов: «ч» в конце строки
 * становилась «L», от «М» оставалась половина. Сглаживание сохраняет все штрихи.
 * WebGL-текстура текста пересоздаётся при смене размера — с фильтром по умолчанию (pixelArt),
 * поэтому фильтр ставится после каждого обновления текста.
 */
function smoothText(text: Phaser.GameObjects.Text): void {
  const update = text.updateText.bind(text);
  text.updateText = () => {
    const result = update();
    text.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return result;
  };
  text.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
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
  smoothText(text);
  if (hud) {
    text.setBackgroundColor(COLORS.hudBackground).setPadding(4, 1).setScrollFactor(0).setDepth(100);
  }
  return text;
}
