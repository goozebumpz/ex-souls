/**
 * Игра: Phaser, сцены, ввод, сохранение при уходе. Загружается из main.ts после синхронизации
 * часов с сервером — сессия и сейв сразу видят серверное время.
 */
import Phaser from 'phaser';
import { COLORS, DEBUG, GAME_HEIGHT, GAME_WIDTH } from './config.ts';
import { input } from './input/index.ts';
import { flushSaveOnExit, resetCloudSave } from './net/cloud.ts';
import { flushTelemetry } from './net/telemetry.ts';
import { BootScene } from './scenes/BootScene.ts';
import { ControlsScene } from './scenes/ControlsScene.ts';
import { HomeScene } from './scenes/HomeScene.ts';
import { InventoryScene } from './scenes/InventoryScene.ts';
import { JournalScene } from './scenes/JournalScene.ts';
import { LocationScene } from './scenes/LocationScene.ts';
import { LocationSelectScene } from './scenes/LocationSelectScene.ts';
import { LootScene } from './scenes/LootScene.ts';
import { MainMenuScene } from './scenes/MainMenuScene.ts';
import { MerchantScene } from './scenes/MerchantScene.ts';
import { ReviveOfferScene } from './scenes/ReviveOfferScene.ts';
import { SeedScene } from './scenes/SeedScene.ts';
import { StorageScene } from './scenes/StorageScene.ts';
import { WorkbenchScene } from './scenes/WorkbenchScene.ts';
import { session } from './state/session.ts';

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
    StorageScene,
    WorkbenchScene,
    JournalScene,
    MerchantScene,
    ReviveOfferScene,
    SeedScene,
    LocationSelectScene,
  ],
});

const surface = document.getElementById('app');
if (surface) input.attach(surface);
// Уход со страницы (перезагрузка, закрытие, сворачивание вкладки) — сохраняемся.
// На сервер — сразу, без паузы: страница может не дожить до отложенной отправки.
const saveNow = () => {
  session.persist();
  flushSaveOnExit();
  flushTelemetry(true);
};
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveNow();
});
// Ввод опрашивается раз в кадр до update() сцен.
game.events.on(Phaser.Core.Events.PRE_STEP, () => input.update());

// Отладка из консоли браузера (?debug): window.game, window.session, window.resetSave().
if (DEBUG) {
  Object.assign(window, {
    game,
    session,
    /** Новая игра: удалить сейв и перезагрузить, не записывая текущее состояние при уходе. */
    resetSave: async () => {
      session.persist = () => {};
      await resetCloudSave();
      window.localStorage.removeItem('ex-souls.save.v1');
      window.location.reload();
    },
  });
}
