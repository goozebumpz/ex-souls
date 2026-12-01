import type { EnergySave } from '../energy/Energy.ts';
import type { HomeSave } from '../home/HomeState.ts';

/**
 * Временное локальное сохранение (localStorage) до серверных сейвов (T-603).
 * Хранилище может быть недоступно или содержать мусор — тогда игра стартует с нуля.
 */
export interface LocalSave {
  version: 1;
  energy?: EnergySave;
  home?: HomeSave;
}

const KEY = 'ex-souls.save.v1';

export function loadLocalSave(): LocalSave | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<LocalSave>;
    if (data.version !== 1) return null;
    const energy = data.energy;
    const validEnergy =
      energy && typeof energy.value === 'number' && typeof energy.anchorMs === 'number';
    const home = data.home;
    const validHome =
      home &&
      typeof home.day === 'number' &&
      typeof home.harvests === 'number' &&
      typeof home.respawnAt === 'object' &&
      home.respawnAt !== null;
    return {
      version: 1,
      energy: validEnergy ? energy : undefined,
      home: validHome ? home : undefined,
    };
  } catch {
    return null;
  }
}

export function writeLocalSave(save: LocalSave): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Не сохранилось — прогресс энергии потеряется при перезагрузке, игра продолжает работать.
  }
}
