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
  playerWindup: 0xf0b860,
  dummy: 0x9c7a4a,
  swingLight: 0xffffff,
  swingHeavy: 0xd9a441,
  shield: 0x8fb3d9,
  playerHurt: 0xd96060,
  sparring: 0x7a5a8a,
  sparringWindup: 0xd04030,
  stunned: 0x6080d0,
  mobWindup: 0xd04030,
  mobAlert: '#d04030',
  heal: '#7fc06a',
  useRing: 0x7fc06a,
  chest: 0x8a5a2a,
  safe: 0x4a4a52,
  workbench: 0x6a4a2a,
  workbenchTop: 0x9a7a5a,
  safeBand: 0x8a8a92,
  chestLid: 0xd9a441,
  chestOpened: 0x5a3a1a,
  chestEmpty: 0x3a2a1a,
  barBackground: 0x0b0908,
  hp: 0xb03a2e,
  hpTrail: 0xe8d0b0,
  stamina: 0x5f9e4a,
  mana: 0x4a6ab0,
  infection: 0x8a4a8a,
  thresholdTick: 0xc9c2b0,
  infectionText: '#b070b0',
  hpLocked: 0x4a2a4a,
  corpse: 0x5a5048,
  death: '#b03a2e',
  energy: 0xd9a441,
  hudBackground: 'rgba(11, 9, 8, 0.75)',
} as const;

/** Длительность затемнения при смене сцен, мс. */
export const FADE_MS = 250;

/** Скорость ходьбы игрока, px/с (бег и стамина — T-105). */
export const PLAYER_SPEED = 90;

/** `?debug` в адресе: рамки физики и хитбоксы ударов. */
export const DEBUG = new URLSearchParams(window.location.search).has('debug');

/** Ограничение шага времени, мс: после сворачивания вкладки игрок не «телепортируется». */
export const MAX_FRAME_MS = 50;
