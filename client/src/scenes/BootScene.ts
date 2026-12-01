import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, TILE_SIZE } from '../config.ts';
import { MAP_KEYS, TILESET_TEXTURE } from '../world/World.ts';
import { SceneKey } from './keys.ts';

/** Загрузка ассетов с полосой прогресса и генерация текстур-плейсхолдеров. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SceneKey.Boot);
  }

  preload(): void {
    const barWidth = 160;
    const x = (GAME_WIDTH - barWidth) / 2;
    const y = GAME_HEIGHT / 2;
    const bar = this.add.rectangle(x, y, 0, 4, COLORS.loaderBar).setOrigin(0, 0.5);
    this.add.rectangle(x, y, barWidth, 4).setOrigin(0, 0.5).setStrokeStyle(1, COLORS.loaderBar);

    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      bar.width = barWidth * value;
    });

    this.load.image(TILESET_TEXTURE, 'tilesets/placeholder.png');
    for (const key of MAP_KEYS) {
      this.load.tilemapTiledJSON(key, `maps/${key}.tmj`);
    }
    // Спрайты и звуки — T-006.
  }

  create(): void {
    this.createPlaceholderTextures();
    this.scene.start(SceneKey.MainMenu);
  }

  /** Белый блок размером с тайл: красится через setTint в цвет нужного объекта. */
  private createPlaceholderTextures(): void {
    const g = this.make.graphics({}, false);
    g.fillStyle(0xffffff).fillRect(0, 0, TILE_SIZE, TILE_SIZE);
    g.generateTexture('block', TILE_SIZE, TILE_SIZE);
    g.destroy();
  }
}
