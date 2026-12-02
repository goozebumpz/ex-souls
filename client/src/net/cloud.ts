import { locationInfo } from '@ex-souls/shared/locations/config.ts';
import { migrateSave, SAVE_VERSION } from '@ex-souls/shared/save/migrations.ts';
import { readRawSave, writeRawSave } from '../state/localSave.ts';
import { api, getToken, setToken } from './api.ts';
import { CloudSave, type CloudTransport, type PutResult } from './CloudSave.ts';
import { resolveSortiesOnBoot } from './sortieBoot.ts';

let cloud: CloudSave | null = null;

const transport: CloudTransport = {
  async put(save, revision, keepalive): Promise<PutResult> {
    try {
      const res = await api('PUT', '/save', { save, revision }, keepalive);
      const rev = (res.data as { revision?: unknown } | null)?.revision;
      if (res.status === 200 && typeof rev === 'number') return { kind: 'ok', revision: rev };
      if (res.status === 409 && typeof rev === 'number') return { kind: 'conflict', revision: rev };
      return { kind: 'error' };
    } catch {
      return { kind: 'error' };
    }
  },
};

/** Новый гостевой аккаунт. */
async function newGuest(): Promise<void> {
  const res = await api('POST', '/auth/guest');
  const token = (res.data as { token?: unknown } | null)?.token;
  if (res.status !== 200 || typeof token !== 'string') throw new Error('guest: bad response');
  setToken(token);
}

interface ServerSave {
  save: unknown;
  revision: number;
}

async function fetchSave(): Promise<ServerSave | 'unauthorized'> {
  const res = await api('GET', '/save');
  if (res.status === 401) return 'unauthorized';
  const data = res.data as { save?: unknown; revision?: unknown } | null;
  if (res.status !== 200 || typeof data?.revision !== 'number')
    throw new Error('save: bad response');
  return { save: data.save ?? null, revision: data.revision };
}

/**
 * Старт (T-603, docs/server-plan.md §4): токен → сейв с сервера в локальный кеш (дальше сессия
 * читает его как раньше). На сервере пусто, а локальный сейв есть — один раз переносим его.
 * `retry` — сервер недоступен (вызывающий повторит); `outdated` — сейв сделан более новой
 * версией игры: грузить нельзя (затёрли бы прогресс), нужно обновить страницу.
 */
export async function bootCloudSave(): Promise<'ok' | 'retry' | 'outdated'> {
  try {
    if (!getToken()) await newGuest();
    // Брошенная вылазка — смерть: сервер меняет сейв до того, как мы его заберём (T-605).
    await resolveSortiesOnBoot((id) => locationInfo(id)?.name ?? id);
    let server = await fetchSave();
    // Токен не узнан (например, база сервера пересоздана) — новый гость, локальный сейв перенесём.
    if (server === 'unauthorized') {
      await newGuest();
      server = await fetchSave();
      if (server === 'unauthorized') return 'retry';
    }
    let revision = server.revision;
    if (server.save !== null && !migrateSave(server.save).ok) {
      const v = (server.save as { version?: unknown } | null)?.version;
      if (typeof v === 'number' && v > SAVE_VERSION) return 'outdated';
    }
    if (server.save !== null) {
      writeRawSave(server.save);
    } else {
      const local = readRawSave();
      if (local !== null) {
        const imported = await transport.put(local, revision, false);
        if (imported.kind !== 'ok') return 'retry';
        revision = imported.revision;
      }
    }
    cloud = new CloudSave(transport, revision, { onConflict: showConflictBanner });
    return 'ok';
  } catch {
    return 'retry';
  }
}

/** Перед стартом вылазки: отправить сейв и придержать записи (T-605). */
export async function holdCloud(): Promise<boolean> {
  return cloud ? cloud.hold() : true;
}

export function releaseCloud(revision?: number): void {
  cloud?.release(revision);
}

/** Отправить сейв на сервер (с паузой; без сервера — ничего). */
export function pushSave(save: unknown): void {
  cloud?.push(save);
}

/** Уход со страницы: отправить накопленное сразу. */
export function flushSaveOnExit(): void {
  cloud?.flushOnExit();
}

/** Новая игра (отладка): удалить сейв на сервере. */
export async function resetCloudSave(): Promise<void> {
  if (!getToken()) return;
  try {
    await api('DELETE', '/save');
  } catch {
    // Сервер недоступен — при следующем старте придёт старый сейв.
  }
}

/** Сейв изменили в другой вкладке или на другом устройстве: здесь больше не пишем. */
function showConflictBanner(): void {
  if (document.getElementById('save-conflict')) return;
  const el = document.createElement('div');
  el.id = 'save-conflict';
  el.textContent =
    'Игра открыта в другой вкладке или на другом устройстве — здесь прогресс больше не сохраняется. Перезагрузите страницу.';
  document.body.append(el);
}
