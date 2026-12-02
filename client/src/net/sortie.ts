import type { EnergySave } from '@ex-souls/shared/energy/Energy.ts';
import type { SortieParams } from '@ex-souls/shared/sortie/rules.ts';
import type { SortieSummary } from '@ex-souls/shared/telemetry/events.ts';
import { session } from '../state/session.ts';
import { api } from './api.ts';
import { holdCloud, releaseCloud } from './cloud.ts';
import { savePendingEnd, sendEnd } from './sortieBoot.ts';

/** Вылазка, начатая сервером (T-605). */
export interface Sortie {
  id: string;
  corpseRun: boolean;
  params: SortieParams;
}

export type StartResult = { ok: true; sortie: Sortie } | { ok: false; message: string };

const REFUSALS: Record<string, string> = {
  energy: 'Не хватает энергии',
  locked: 'Сюда пока не пройти: условие не выполнено',
  soon: 'Локация появится позже',
  unknown: 'Такой дороги нет',
};

/**
 * Старт вылазки на сервере: сейв отправляется и придерживается, сервер проверяет вход, сам
 * списывает энергию и выдаёт параметры (сид, ночь, знамение, стадию). `force` — отладка
 * «включить для теста» (сервер примет его только в режиме разработки).
 */
export async function startSortie(locationId: string, force: boolean): Promise<StartResult> {
  session.persist();
  if (!(await holdCloud())) {
    releaseCloud();
    return { ok: false, message: 'Нет связи с сервером: не удалось сохраниться перед дорогой' };
  }
  try {
    const res = await api('POST', '/sortie/start', { locationId, force });
    const data = res.data as {
      sortieId?: string;
      corpseRun?: boolean;
      params?: SortieParams;
      energy?: EnergySave | null;
      revision?: number;
      reason?: string;
      error?: string;
    } | null;
    if (res.status !== 200 || !data?.sortieId || !data.params) {
      releaseCloud();
      const reason = data?.reason ?? data?.error ?? '';
      return {
        ok: false,
        message:
          REFUSALS[reason] ??
          (data?.error === 'sortie_open'
            ? 'Прошлая вылазка ещё не закрыта — перезагрузите страницу'
            : 'Сервер не пустил в дорогу'),
      };
    }
    releaseCloud(data.revision);
    if (data.energy) session.applyServerEnergy(data.energy);
    session.persist();
    return {
      ok: true,
      sortie: { id: data.sortieId, corpseRun: data.corpseRun === true, params: data.params },
    };
  } catch {
    releaseCloud();
    return { ok: false, message: 'Нет связи с сервером' };
  }
}

/** Конец вылазки (выход или смерть): запомнить до отправки — см. sortieBoot.ts. */
export function endSortie(
  sortieId: string,
  outcome: 'exit' | 'death',
  summary?: SortieSummary,
): void {
  const end = { sortieId, outcome, summary };
  savePendingEnd(end);
  void sendEnd(end);
}
