import { describe, expect, it } from 'vitest';
import { DAILY_HARVESTS } from './config.ts';
import { dayIndex, HomeState } from './HomeState.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
// 2026-12-01 10:00 UTC
const T0 = Date.UTC(2026, 11, 1, 10, 0, 0);

describe('HomeState', () => {
  it('добыча уводит узел на восстановление', () => {
    const h = new HomeState(null, T0);
    expect(h.harvest('n1', 30 * MIN, T0)).toBe(true);
    expect(h.isReady('n1', T0 + 29 * MIN)).toBe(false);
    expect(h.blocked('n1', T0 + 29 * MIN)).toEqual({ kind: 'depleted', msLeft: MIN });
    expect(h.isReady('n1', T0 + 30 * MIN)).toBe(true);
  });

  it('суточный лимит: после N добыч — нельзя до сброса', () => {
    const h = new HomeState(null, T0, 3);
    for (let i = 0; i < 3; i++) expect(h.harvest(`n${i}`, 30 * MIN, T0)).toBe(true);
    expect(h.harvestsLeft(T0)).toBe(0);
    const block = h.blocked('n9', T0);
    expect(block?.kind).toBe('dailyLimit');
    // До полуночи UTC — 14 часов.
    expect(block && 'msToReset' in block ? block.msToReset : 0).toBe(14 * HOUR);
  });

  it('новые сутки сбрасывают лимит', () => {
    const h = new HomeState(null, T0, 3);
    for (let i = 0; i < 3; i++) h.harvest(`n${i}`, 30 * MIN, T0);
    expect(h.harvestsLeft(T0 + 14 * HOUR)).toBe(3);
  });

  it('перевод часов назад не возвращает лимит', () => {
    const h = new HomeState(null, T0, 3);
    h.harvest('n1', 30 * MIN, T0);
    expect(h.harvestsLeft(T0 - 48 * HOUR)).toBe(2);
  });

  it('сохранение и загрузка, протухшие таймеры не сохраняются', () => {
    const h = new HomeState(null, T0);
    h.harvest('a', 30 * MIN, T0);
    h.harvest('b', 5 * MIN, T0);
    const save = h.toSave(T0 + 10 * MIN);
    expect(Object.keys(save.respawnAt)).toEqual(['a']);
    const loaded = new HomeState(save, T0 + 10 * MIN);
    expect(loaded.isReady('a', T0 + 20 * MIN)).toBe(false);
    expect(loaded.harvestsToday(T0 + 10 * MIN)).toBe(2);
  });

  it('лимит по умолчанию — из конфига', () => {
    expect(new HomeState(null, T0).harvestsLeft(T0)).toBe(DAILY_HARVESTS);
  });

  it('номер суток меняется в час сброса', () => {
    const before = Date.UTC(2026, 11, 1, 23, 59);
    const after = Date.UTC(2026, 11, 2, 0, 0);
    expect(dayIndex(after) - dayIndex(before)).toBe(1);
  });
});
