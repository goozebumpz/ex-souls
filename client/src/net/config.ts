import { applyGameConfig } from '@ex-souls/shared/config/gameConfig.ts';
import { api } from './api.ts';

/** Версия конфига, с которой идёт игра (для телеметрии, T-606). null — встроенный (offline). */
export let configVersion: number | null = null;

/**
 * Конфиг игры с сервера (T-604): применить до загрузки игры — сцены и правила читают уже
 * серверные значения. false — сервер недоступен (вызывающий повторит).
 */
export async function loadGameConfig(): Promise<boolean> {
  try {
    const res = await api('GET', '/config');
    const body = res.data as { version?: unknown; data?: unknown } | null;
    if (res.status !== 200 || typeof body?.version !== 'number') return false;
    const report = applyGameConfig(body.data);
    configVersion = body.version;
    if (report.skipped.length > 0) {
      console.warn(`[ex-souls] конфиг v${body.version}: пропущено`, report.skipped);
    }
    return true;
  } catch {
    return false;
  }
}
