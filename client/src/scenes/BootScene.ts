import { LOCATION_IDS, LOCATIONS } from '@ex-souls/shared/locations/config.ts';
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, TILE_SIZE } from '../config.ts';
import { HOME_MAP, TILESET_TEXTURE } from '../world/World.ts';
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
    // Дом и карты играбельных локаций из конфига (позже — конфиг с сервера, T-604).
    const playable = LOCATION_IDS.filter((id) => LOCATIONS[id].playable);
    for (const key of [HOME_MAP, ...playable.map((id) => LOCATIONS[id].map)]) {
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
    this.createVignette();
    this.createNightShade();
    const g = this.make.graphics({}, false);
    g.fillStyle(0xffffff).fillRect(0, 0, TILE_SIZE, TILE_SIZE);
    g.generateTexture('block', TILE_SIZE, TILE_SIZE);
    g.destroy();
  }

  /**
   * Ночная тьма: круг света вокруг игрока, дальше — темнота. Вдвое больше экрана: центр
   * текстуры держится на игроке, где бы он ни был на экране.
   */
  private createNightShade(): void {
    const w = GAME_WIDTH * 2;
    const h = GAME_HEIGHT * 2;
    const texture = this.textures.createCanvas('nightShade', w, h);
    const ctx = texture?.getContext();
    if (!texture || !ctx) return;
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 36, w / 2, h / 2, 130);
    gradient.addColorStop(0, 'rgba(4, 6, 18, 0)');
    gradient.addColorStop(1, 'rgba(4, 6, 18, 1)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    texture.refresh();
  }

  /** Виньетка заражения: прозрачный центр, тёмно-фиолетовые края. */
  private createVignette(): void {
    const texture = this.textures.createCanvas('vignette', GAME_WIDTH, GAME_HEIGHT);
    const ctx = texture?.getContext();
    if (!texture || !ctx) return;
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const gradient = ctx.createRadialGradient(
      cx,
      cy,
      GAME_HEIGHT * 0.25,
      cx,
      cy,
      GAME_WIDTH * 0.62,
    );
    gradient.addColorStop(0, 'rgba(40, 10, 40, 0)');
    gradient.addColorStop(1, 'rgba(40, 10, 40, 1)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    texture.refresh();
  }
}
