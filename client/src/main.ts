import Phaser from 'phaser';
import './style.css';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from './config.ts';
import { BootScene } from './scenes/BootScene.ts';
import { HomeScene } from './scenes/HomeScene.ts';
import { LocationScene } from './scenes/LocationScene.ts';
import { MainMenuScene } from './scenes/MainMenuScene.ts';

new Phaser.Game({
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
    arcade: { debug: false },
  },
  scene: [BootScene, MainMenuScene, HomeScene, LocationScene],
});
