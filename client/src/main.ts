import './style.css';
import { bootCloudSave } from './net/cloud.ts';
import { loadGameConfig } from './net/config.ts';
import { OFFLINE, startClockResync, syncClock } from './time/clock.ts';

/** Пауза между попытками связаться с сервером. */
const RETRY_MS = 3000;

/** Строка состояния поверх пустой страницы — до того, как появится Phaser. */
function showStatus(text: string | null): void {
  let el = document.getElementById('boot-status');
  if (!text) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'boot-status';
    document.body.append(el);
  }
  el.textContent = text;
}

/**
 * Запуск: серверное время (T-602), сейв (T-603), конфиг игры (T-604), потом игра. Без сервера игра не стартует
 * (docs/server-plan.md); `?offline` — часы браузера, только для разработки.
 */
async function boot(): Promise<void> {
  if (OFFLINE) {
    console.warn('[ex-souls] ?offline: время — часы браузера, сервер не используется');
  } else {
    showStatus('Связь с сервером…');
    while (!(await syncClock())) {
      showStatus('Нет связи с сервером. Пробуем снова…');
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
    showStatus('Загрузка сохранения…');
    for (;;) {
      const result = await bootCloudSave();
      if (result === 'ok') break;
      if (result === 'outdated') {
        // Новый сейв на старом клиенте не грузим: игра с нуля затёрла бы прогресс.
        showStatus('Сохранение сделано более новой версией игры. Обновите страницу.');
        return;
      }
      showStatus('Не удалось загрузить сохранение. Пробуем снова…');
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
    showStatus('Загрузка мира…');
    while (!(await loadGameConfig())) {
      showStatus('Не удалось загрузить мир. Пробуем снова…');
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
    showStatus(null);
    startClockResync();
  }
  await import('./game.ts');
}

void boot();
