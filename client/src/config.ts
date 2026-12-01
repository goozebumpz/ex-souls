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
} as const;

/** Длительность затемнения при смене сцен, мс. */
export const FADE_MS = 250;
