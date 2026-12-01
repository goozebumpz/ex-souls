import { DEBUG } from '../config.ts';

/**
 * Источник реального времени для энергии, грядок, суточных событий.
 * Сейчас — часы браузера; в T-602 заменяется серверным временем (клиентским часам не доверяем).
 */
export interface Clock {
  now(): number;
}

class BrowserClock implements Clock {
  /** Сдвиг для отладки (`?debug`: window.clock.offsetMs += 5 * 60_000). */
  offsetMs = 0;

  now(): number {
    return Date.now() + this.offsetMs;
  }
}

export const clock = new BrowserClock();

if (DEBUG) Object.assign(window, { clock });
