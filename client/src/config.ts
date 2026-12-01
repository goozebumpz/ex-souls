/** Внутреннее разрешение игры (PRD §15: тайл 16×16, 480×270, целочисленный масштаб). */
export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 270;
export const TILE_SIZE = 16;

/** Палитра плейсхолдеров прототипа (цветные блоки до появления спрайтов). */
export const COLORS = {
  background: 0x14110f,
  text: '#c9c2b0',
  textDim: '#7a7366',
  accent: '#d9a441',
  homeGround: 0x2f3a24,
  locationGround: 0x3a2f2a,
  loaderBar: 0xd9a441,
  player: 0xe8dcc0,
  hudBackground: 'rgba(11, 9, 8, 0.75)',
} as const;

/** Длительность затемнения при смене сцен, мс. */
export const FADE_MS = 250;

/** Скорость ходьбы игрока, px/с (бег и стамина — T-105). */
export const PLAYER_SPEED = 90;
