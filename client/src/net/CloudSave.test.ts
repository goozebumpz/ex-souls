import { describe, expect, it } from 'vitest';
import { CloudSave, type CloudTransport, type PutResult } from './CloudSave.ts';

/** Ручные таймеры: тест сам решает, когда «прошло время». */
function timers() {
  let next = 1;
  const active = new Map<number, () => void>();
  return {
    setTimer: (fn: () => void) => {
      const id = next++;
      active.set(id, fn);
      return id;
    },
    clearTimer: (h: unknown) => {
      active.delete(h as number);
    },
    fire: () => {
      const fns = [...active.values()];
      active.clear();
      for (const fn of fns) fn();
    },
    get count() {
      return active.size;
    },
  };
}

/** Сервер-заглушка с ревизией; ответы можно задерживать. */
function server(start = 0) {
  let revision = start;
  const calls: { save: unknown; revision: number; keepalive: boolean }[] = [];
  let hold: (() => void) | null = null;
  let holdNext = false;
  const transport: CloudTransport = {
    put: (save, rev, keepalive) => {
      calls.push({ save, revision: rev, keepalive });
      const answer = (): PutResult => {
        if (rev !== revision) return { kind: 'conflict', revision };
        revision += 1;
        return { kind: 'ok', revision };
      };
      if (holdNext) {
        holdNext = false;
        return new Promise((resolve) => {
          hold = () => resolve(answer());
        });
      }
      return Promise.resolve(answer());
    },
  };
  return {
    transport,
    calls,
    holdNextCall: () => {
      holdNext = true;
    },
    /** Ответить на удержанный запрос (как обычно — по ревизии). */
    release: () => hold?.(),
    bump: () => {
      revision += 1;
    },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('CloudSave', () => {
  it('частые сохранения сливаются в одну отправку последнего состояния', async () => {
    const t = timers();
    const s = server();
    const cloud = new CloudSave(s.transport, 0, t);
    cloud.push({ n: 1 });
    cloud.push({ n: 2 });
    cloud.push({ n: 3 });
    expect(t.count).toBe(1);
    t.fire();
    await tick();
    expect(s.calls).toEqual([{ save: { n: 3 }, revision: 0, keepalive: false }]);
    expect(cloud.revision).toBe(1);
  });

  it('запросы строго по одному: изменение во время отправки уходит следом с новой ревизией', async () => {
    const t = timers();
    const s = server();
    const cloud = new CloudSave(s.transport, 0, t);
    s.holdNextCall();
    cloud.push({ n: 1 });
    t.fire();
    await tick();
    cloud.push({ n: 2 });
    await cloud.flush(); // идёт первый запрос — второй не стартует
    expect(s.calls).toHaveLength(1);
    s.release();
    await tick();
    await tick();
    t.fire();
    await tick();
    expect(s.calls.map((c) => c.revision)).toEqual([0, 1]);
    expect(cloud.conflict).toBe(false);
  });

  it('конфликт ревизий останавливает запись и сообщает игре', async () => {
    const t = timers();
    const s = server();
    let conflicts = 0;
    const cloud = new CloudSave(s.transport, 0, {
      ...t,
      onConflict: () => {
        conflicts++;
      },
    });
    s.bump(); // другая вкладка записала
    cloud.push({ n: 1 });
    t.fire();
    await tick();
    expect(cloud.conflict).toBe(true);
    expect(conflicts).toBe(1);
    cloud.push({ n: 2 });
    expect(t.count).toBe(0);
  });

  it('уход со страницы: накопленное уходит сразу с keepalive', () => {
    const t = timers();
    const s = server();
    const cloud = new CloudSave(s.transport, 0, t);
    cloud.push({ n: 1 });
    cloud.flushOnExit();
    expect(t.count).toBe(0);
    expect(s.calls).toEqual([{ save: { n: 1 }, revision: 0, keepalive: true }]);
  });
});

describe('CloudSave: старт вылазки', () => {
  it('hold отправляет накопленное и придерживает новое; release — с ревизией сервера', async () => {
    const t = timers();
    const s = server();
    const cloud = new CloudSave(s.transport, 0, t);
    cloud.push({ n: 1 });
    expect(await cloud.hold()).toBe(true);
    expect(s.calls).toHaveLength(1);
    expect(cloud.revision).toBe(1);
    // Пока придержано — ничего не уходит.
    cloud.push({ n: 2 });
    expect(t.count).toBe(0);
    s.bump(); // сервер сам изменил сейв (списал энергию) → ревизия 2
    cloud.release(2);
    t.fire();
    await tick();
    expect(s.calls.at(-1)).toEqual({ save: { n: 2 }, revision: 2, keepalive: false });
    expect(cloud.conflict).toBe(false);
  });
});
