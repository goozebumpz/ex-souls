import Phaser from 'phaser';
import './style.css';
import { COLORS, DEBUG, GAME_HEIGHT, GAME_WIDTH } from './config.ts';
import { input } from './input/index.ts';
import { BootScene } from './scenes/BootScene.ts';
import { ControlsScene } from './scenes/ControlsScene.ts';
import { HomeScene } from './scenes/HomeScene.ts';
import { InventoryScene } from './scenes/InventoryScene.ts';
import { LocationScene } from './scenes/LocationScene.ts';
import { LootScene } from './scenes/LootScene.ts';
import { MainMenuScene } from './scenes/MainMenuScene.ts';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: COLORS.background,
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    snap: { width: GAME_WIDTH, height: GAME_HEIGHT },
  },
  physics: {
    default: 'arcade',
    arcade: { debug: DEBUG },
  },
  // Клавиатуру обрабатывает наш InputController; Phaser оставляем только указатель (клики по меню).
  input: { keyboard: false },
  scene: [
    BootScene,
    MainMenuScene,
    ControlsScene,
    HomeScene,
    LocationScene,
    InventoryScene,
    LootScene,
  ],
});

const surface = document.getElementById('app');
if (surface) input.attach(surface);
// Ввод опрашивается раз в кадр до update() сцен.
game.events.on(Phaser.Core.Events.PRE_STEP, () => input.update());

// Отладка из консоли браузера: window.game.
if (DEBUG) Object.assign(window, { game });
